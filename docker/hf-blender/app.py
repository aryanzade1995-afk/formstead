import base64
import gzip
import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import urllib.request
from contextlib import nullcontext
from pathlib import Path, PurePosixPath

import gradio as gr
import spaces

APP_DIR = Path(__file__).resolve().parent
VILLA_ONLY = os.environ.get("FORMSTEAD_VILLA_ONLY") == "1"
# Use a Blender release with Blackwell support for the dedicated ZeroGPU Space.
BLENDER_VERSION = "4.5.16" if VILLA_ONLY else "4.3.2"
BLENDER_DIR = Path(f"/tmp/formstead-blender-{BLENDER_VERSION}")
BLENDER_BIN = BLENDER_DIR / "blender"
BLENDER_URL = f"https://download.blender.org/release/Blender{BLENDER_VERSION.rsplit('.', 1)[0]}/blender-{BLENDER_VERSION}-linux-x64.tar.xz"
VILLA_ARTIFACTS = Path(tempfile.gettempdir()) / "formstead-villa-artifacts"

install_lock = threading.Lock()
render_lock = threading.Lock()


def _basename(raw: str) -> str:
    return PurePosixPath(str(raw).replace("\\", "/")).name


def ensure_blender() -> Path:
    if BLENDER_BIN.is_file():
        return BLENDER_BIN
    with install_lock:
        if BLENDER_BIN.is_file():
            return BLENDER_BIN
        tar_path = Path("/tmp/blender.tar.xz")
        extract_dir = Path("/tmp/blender-extract")
        shutil.rmtree(extract_dir, ignore_errors=True)
        extract_dir.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(BLENDER_URL, tar_path)
        subprocess.run(["tar", "-xJf", str(tar_path), "-C", str(extract_dir)], check=True)
        tar_path.unlink(missing_ok=True)
        extracted = next(extract_dir.glob("blender-*"))
        shutil.rmtree(BLENDER_DIR, ignore_errors=True)
        shutil.move(str(extracted), str(BLENDER_DIR))
        shutil.rmtree(extract_dir, ignore_errors=True)
    return BLENDER_BIN


def rewrite_args(args: list[str], input_path: Path, out_dir: Path, files_dir: Path) -> tuple[list[str], Path | None]:
    rewritten: list[str] = []
    explicit_out_file: Path | None = None
    skip_next = False
    for i, token in enumerate(args):
        if skip_next:
            skip_next = False
            continue
        if token in ("--input", "--scene", "--replay") and i + 1 < len(args):
            rewritten.extend([token, str(input_path)])
            skip_next = True
        elif token == "--source" and i + 1 < len(args):
            source_name = _basename(args[i + 1])
            rewritten.extend(["--source", str(files_dir / source_name)])
            skip_next = True
        elif token in ("--out-dir", "--output") and i + 1 < len(args):
            rewritten.extend([token, str(out_dir)])
            skip_next = True
        elif token == "--out" and i + 1 < len(args):
            raw_out = args[i + 1]
            out_name = _basename(raw_out)
            if Path(out_name).suffix.lower() in (".webp", ".png", ".jpg", ".jpeg", ".glb"):
                explicit_out_file = out_dir / out_name
                rewritten.extend(["--out", str(explicit_out_file)])
            else:
                rewritten.extend(["--out", str(out_dir)])
            skip_next = True
        else:
            rewritten.append(token)
    return rewritten, explicit_out_file


def render_blender(payload_json: str, *, device: str = "CPU", artifact_dir: Path | None = None) -> str:
    try:
        body = json.loads(payload_json)
        input_json = body.get("inputJson")
        input_files = body.get("inputFiles") or {}
        input_files_gz = body.get("inputFilesGz") or {}
        args = body.get("args") or []
        script_rel = str(body.get("script") or "blender/generator.py")

        script_path = (APP_DIR / script_rel).resolve()
        if not str(script_path).startswith(str((APP_DIR / "blender").resolve())) or not script_path.is_file():
            return json.dumps({"ok": False, "error": "Invalid blender script path"})

        if not isinstance(input_json, dict):
            return json.dumps({"ok": False, "error": "inputJson object is required"})

        blender_exe = ensure_blender()

        with (render_lock if device == "CPU" else nullcontext()):
            with tempfile.TemporaryDirectory(prefix="bp_render_") as tmp:
                tmp_path = Path(tmp)
                files_dir = tmp_path / "files"
                files_dir.mkdir(parents=True, exist_ok=True)
                normalized_files: set[str] = set()
                for fname, b64 in input_files.items():
                    safe = _basename(fname)
                    if safe:
                        (files_dir / safe).write_bytes(base64.b64decode(str(b64)))
                        normalized_files.add(safe)
                for fname, b64 in input_files_gz.items():
                    safe = _basename(fname)
                    if safe:
                        (files_dir / safe).write_bytes(gzip.decompress(base64.b64decode(str(b64))))
                        normalized_files.add(safe)

                # Remap relative helper paths inside replay/appearance JSON if uploaded in inputFiles
                for key in ("baseBlend", "baseManifest", "payloadPath", "structurePath", "sourcePath"):
                    if key in input_json:
                        helper_name = _basename(input_json[key])
                        if helper_name in normalized_files:
                            input_json[key] = str(files_dir / helper_name)

                # Remap local public/ texture paths inside any input JSON (walkthrough appearance, interior finishes, etc.)
                def _remap_public(obj):
                    if isinstance(obj, dict):
                        for k, v in obj.items():
                            if isinstance(v, str) and (k == "image" or "public" in v.replace("\\", "/")):
                                norm = v.replace("\\", "/")
                                idx = norm.rfind("/public/")
                                rel = norm[idx + 1:] if idx >= 0 else (norm.lstrip("/") if norm.startswith("/public/") else f"public/{norm.lstrip('/')}")
                                if rel:
                                    cand = APP_DIR / rel
                                    if cand.is_file():
                                        obj[k] = str(cand)
                            else:
                                _remap_public(v)
                    elif isinstance(obj, list):
                        for item in obj:
                            _remap_public(item)

                _remap_public(input_json)

                input_path = tmp_path / "input.json"
                out_dir = tmp_path / "out"
                out_dir.mkdir(parents=True, exist_ok=True)
                input_path.write_text(json.dumps(input_json), encoding="utf-8")

                cli_args, _ = rewrite_args([str(a) for a in args], input_path, out_dir, files_dir)
                cmd = [
                    str(blender_exe),
                    "-b",
                    "--factory-startup",
                    "--threads",
                    "2",
                    "--python-exit-code",
                    "1",
                    "--python",
                    str(script_path),
                    "--",
                    *cli_args,
                ]
                env = {
                    **os.environ,
                    "LIBGL_ALWAYS_SOFTWARE": "1" if device == "CPU" else "0",
                    "VILLA_CYCLES_DEVICE": device,
                    "VILLA_REQUIRE_CYCLES_GPU": "0" if device == "CPU" else "1",
                    "VILLA_HEADLESS_ENGINE": "CYCLES",
                    "BLENDER_HEADLESS_ENGINE": "CYCLES",
                    "VILLA_DISABLE_EEVEE_RAYTRACING": "1",
                }
                proc = subprocess.run(
                    cmd,
                    cwd=str(APP_DIR),
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=600,
                )
                log_text = (proc.stdout or "") + "\n" + (proc.stderr or "")
                if proc.returncode != 0:
                    return json.dumps(
                        {
                            "ok": False,
                            "error": f"Blender failed ({proc.returncode})",
                            "log": log_text[-8000:],
                        }
                    )

                if artifact_dir is not None:
                    for item in out_dir.iterdir():
                        if item.is_file():
                            shutil.move(item, artifact_dir / item.name)
                    return json.dumps({"ok": True, "stdout": log_text[-4000:]})

                files_b64: dict[str, str] = {}
                files_gz_b64: dict[str, str] = {}
                for item in out_dir.iterdir():
                    if item.is_file():
                        raw_bytes = item.read_bytes()
                        if len(raw_bytes) > 65536:
                            gz_bytes = gzip.compress(raw_bytes, compresslevel=6)
                            if len(gz_bytes) < len(raw_bytes) * 0.9:
                                files_gz_b64[item.name] = base64.b64encode(gz_bytes).decode("ascii")
                                continue
                        files_b64[item.name] = base64.b64encode(raw_bytes).decode("ascii")

                return json.dumps({"ok": True, "files": files_b64, "filesGz": files_gz_b64, "stdout": log_text[-4000:]})
    except Exception as exc:
        return json.dumps({"ok": False, "error": f"Worker exception: {exc}"})


def check_status():
    return f"Blender {BLENDER_VERSION} ready: {BLENDER_BIN.is_file()}"


def villa_job(payload_json: str) -> str:
    if len(payload_json) > 4_000_000:
        raise ValueError("The villa scene is too large")
    body = json.loads(payload_json)
    if not isinstance(body, dict):
        raise ValueError("A villa render request is required")
    scene = body.get("inputJson")
    view, quality = body.get("view"), body.get("quality")
    if not isinstance(scene, dict) or view not in ("hero", "all") or quality not in ("preview", "final"):
        raise ValueError("A villa scene, view and render quality are required")
    building, design = scene.get("buildingModel"), scene.get("villaDesignDNA")
    if not isinstance(building, dict) or not isinstance(building.get("planId"), str) or not isinstance(design, dict):
        raise ValueError("The scene does not identify a villa plan")
    seed = design.get("seed")
    if type(seed) is not int or abs(seed) > 2**53 - 1:
        raise ValueError("The villa seed is out of range")

    args = ["--input", "input.json", "--out-dir", "out", "--name", f"villa_{seed}",
            "--production-names", "--quality", quality, "--engine", "CYCLES"]
    args.extend(["--direction-image", "--render"] if view == "hero" else ["--render-all"])
    samples = body.get("samples")
    if samples is not None:
        if not re.fullmatch(r"\d{1,3}", str(samples)) or not 1 <= int(samples) <= 256:
            raise ValueError("Render samples must be between 1 and 256")
        args.extend(["--samples", str(samples)])
    resolution = body.get("resolution")
    if resolution is not None:
        match = re.fullmatch(r"(\d{2,4})x(\d{2,4})", str(resolution))
        if not match or not all(64 <= int(side) <= 4096 for side in match.groups()):
            raise ValueError("Render dimensions must be between 64 and 4096 pixels")
        args.extend(["--resolution", resolution])
    return json.dumps({"inputJson": scene, "args": args})


@spaces.GPU(duration=120)
def render_villa_on_gpu(prepared_job: str, artifact_dir: str | None) -> str:
    return render_blender(prepared_job, device="CUDA", artifact_dir=Path(artifact_dir) if artifact_dir else None)


def render_villa(payload_json: str) -> tuple[str, list[str]]:
    artifact_dir = None
    try:
        prepared_job = villa_job(payload_json)
        ensure_blender()
        if json.loads(payload_json).get("artifactFiles") is True:
            VILLA_ARTIFACTS.mkdir(parents=True, exist_ok=True)
            expires_before = time.time() - 3600
            for entry in VILLA_ARTIFACTS.iterdir():
                try:
                    if entry.is_dir() and not entry.is_symlink() and entry.stat().st_mtime < expires_before:
                        shutil.rmtree(entry, ignore_errors=True)
                except FileNotFoundError:
                    pass
            artifact_dir = Path(tempfile.mkdtemp(prefix="villa-", dir=VILLA_ARTIFACTS))
        result = render_villa_on_gpu(prepared_job, str(artifact_dir) if artifact_dir else None)
        if artifact_dir is not None:
            if json.loads(result).get("ok"):
                return result, [str(file) for file in sorted(artifact_dir.iterdir()) if file.is_file()]
            shutil.rmtree(artifact_dir, ignore_errors=True)
        return result, []
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        if artifact_dir is not None:
            shutil.rmtree(artifact_dir, ignore_errors=True)
        return json.dumps({"ok": False, "error": str(error)}), []


with gr.Blocks(title="Formstead Blender Worker", delete_cache=(600, 1800)) as demo:
    gr.Markdown(f"# Formstead Blender {BLENDER_VERSION} Worker")
    status_box = gr.Textbox(label="Worker Status", value=lambda: f"Blender ready: {BLENDER_BIN.is_file()}")
    gr.Button("Refresh Status").click(check_status, outputs=status_box)

    api_in = gr.Textbox(visible=False)
    api_out = gr.Textbox(visible=False)
    api_btn = gr.Button("Render API", visible=False)
    if VILLA_ONLY:
        villa_files = gr.File(file_count="multiple", visible=False)
        api_btn.click(render_villa, inputs=api_in, outputs=[api_out, villa_files], api_name="render_villa", concurrency_limit=4)
    else:
        api_btn.click(render_blender, inputs=api_in, outputs=api_out, api_name="render_blender")


if __name__ == "__main__":
    threading.Thread(target=ensure_blender, daemon=True).start()
    demo.launch(
        server_name="0.0.0.0",
        server_port=int(os.environ.get("PORT", "7860")),
    )
