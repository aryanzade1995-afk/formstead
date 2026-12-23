# Private villa rendering on Hugging Face

Formstead validates and prepares the villa. A private ZeroGPU Space renders
the accepted scene and sends the image, GLB, and Blender project back to the
web service. The mobile client uses the same API.

## Space

Create a private **Gradio** Space and select **ZeroGPU**. At the root of the Space
repository, use this header in its `README.md`.

```yaml
---
title: Formstead Blender
sdk: gradio
python_version: "3.12.12"
app_file: app.py
---
```

Copy `app.py`, `packages.txt`, and `requirements.txt` from this directory into
the Space root. Copy Formstead's `blender/` directory, including its assets, and
the `public/` assets referenced by those scenes into the matching paths.
Set the Space variable `FORMSTEAD_VILLA_ONLY=1` before building. The Space
downloads Blender 4.5 LTS on startup and exposes `/render_villa` for Cycles CUDA
rendering. The status button reports when Blender has been downloaded.

## Cloud Run

Set `BLENDER_VILLA_REMOTE_URL` to the Space's HTTPS origin, such as
`https://owner-space.hf.space`. Bind `HF_TOKEN` to a Secret Manager secret with
permission to call the private Space. The Cloud Run runtime service account
needs the Secret Accessor role on that secret.

Keep `BLENDER_DISABLE_REMOTE=1` if you want the shared Blender runner to stay
local. The dedicated Space is used for exterior direction previews and
exact-seed villa jobs. Cloud Run applies the realized geometry checks before
accepting the result.

To verify the connection, generate a direction on a fresh plan and wait for its
hero image. Pin the direction and open the Blender model. Check the resulting
job for a completed status and a downloadable GLB.

## Render

Deploy the root `Dockerfile` with the repository's [Blueprint](../../render.yaml).
Add the replacement `HF_TOKEN` in the service's Environment settings. For an
existing service, set `BLENDER_VILLA_REMOTE_URL=https://rnzzz-formstead-blender.hf.space`,
`BLENDER_DISABLE_REMOTE=1`, and `VILLA_RENDER_CONCURRENCY=4`. Set
`VILLA_PREVIEW_RESOLUTION=960x720` and `VILLA_PREVIEW_SAMPLES=16` to match the
laptop preview settings. Remove any older `BLENDER_REMOTE_URL` override to
keep other Blender work local.

The Space can accept four jobs at a time. Its file outputs let Render show each
checked hero image while streaming the corresponding GLB and Blender project
from the same render. Render settings and the geometry checks apply to each
direction. The ZeroGPU queue and Render Free cold starts affect the time before
generation begins.
