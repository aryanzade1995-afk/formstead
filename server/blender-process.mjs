import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, statSync, createWriteStream } from 'node:fs'
import { readFile, writeFile, mkdir, rename, stat, unlink } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { gzipSync, gunzipSync } from 'node:zlib'
import { pipeline } from 'node:stream/promises'

const DEFAULT_REMOTE_BLENDER = 'https://dhruvplayz-brickpilot-blender.hf.space'

export const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export function blenderExecutable() {
  if (process.env.BLENDER_BIN) return process.env.BLENDER_BIN
  const windows = process.platform === 'win32'
  const executable = windows ? 'blender.exe' : 'blender'
  const roots = [resolve(PROJECT_ROOT, 'output/tools')]
  if (windows && process.env.ProgramFiles) roots.push(resolve(process.env.ProgramFiles, 'Blender Foundation'))
  for (const root of roots) {
    if (!existsSync(root)) continue
    const installed = readdirSync(root).filter((name) => /^blender[- ]/i.test(name))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map((name) => resolve(root, name, executable)).find((path) => existsSync(path))
    if (installed) return installed
  }
  return 'blender'
}

export function localBlenderInstalled() {
  const executable = blenderExecutable()
  if (existsSync(executable) && statSync(executable).isFile()) return true
  return spawnSync(executable, ['--version'], { windowsHide: true, timeout: 3000 }).status === 0
}

export function resolveRemoteBlenderUrl() {
  const explicit = (process.env.BLENDER_REMOTE_URL || '').trim()
  if (explicit) return explicit
  if (process.env.BLENDER_DISABLE_REMOTE === '1') return ''
  return localBlenderInstalled() ? '' : DEFAULT_REMOTE_BLENDER
}

export function villaRemoteBlender() {
  const value = (process.env.BLENDER_VILLA_REMOTE_URL || '').trim()
  if (!value) return null
  let url
  try { url = new URL(value) } catch { throw new Error('BLENDER_VILLA_REMOTE_URL must be a Hugging Face Space HTTPS URL.') }
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.hf.space') || url.port ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('BLENDER_VILLA_REMOTE_URL must be the HTTPS origin of your Hugging Face Space.')
  }
  const token = (process.env.HF_TOKEN || '').trim()
  if (!token) throw new Error('Set the server-side HF_TOKEN secret for the private Blender Space.')
  return { origin: url.origin, token }
}
/** CPU threads for one Blender process: VILLA_BLENDER_THREADS, else every core */
export const blenderThreads = () => process.env.VILLA_BLENDER_THREADS || String(availableParallelism())

async function downloadVillaFiles(files, { seed, isDirectionImage, outDir, origin, requestOptions, signal, onPreview }) {
  const name = `villa_${seed}`
  const expected = [`${name}.json`, `${name}_hero.png`,
    ...(!isDirectionImage ? [`${name}_front.png`, `${name}_aerial.png`] : []),
    `${name}.glb`, `${name}.blend`]
  const returned = new Map(files.map(file => [file?.orig_name, file]))
  for (const filename of expected) {
    const file = returned.get(filename)?.path
    if (typeof file !== 'string' || !file.startsWith('/') || !file.endsWith(`/${filename}`) ||
        file.includes('\\') || file.split('/').includes('..')) {
      throw new Error(`The villa renderer did not return ${filename}.`)
    }
  }
  for (const filename of expected) {
    const artifact = returned.get(filename)
    const file = artifact.path.split('/').map(encodeURIComponent).join('/')
    const response = await fetch(`${origin}/gradio_api/file=${file}`, { ...requestOptions, signal })
    if (!response.ok || !response.body) {
      throw new Error(`The villa renderer could not deliver ${filename} (HTTP ${response.status}).`)
    }
    const target = resolve(outDir, filename)
    const temporary = `${target}.part`
    try {
      await pipeline(response.body, createWriteStream(temporary), { signal })
      const { size } = await stat(temporary)
      if (size === 0 || Number.isSafeInteger(artifact.size) && size !== artifact.size) {
        throw new Error(`The downloaded villa artifact ${filename} is incomplete.`)
      }
      await rename(temporary, target)
    } catch (error) {
      await unlink(temporary).catch(() => {})
      throw error
    }
    if (isDirectionImage && filename === `${name}_hero.png`) await onPreview?.()
  }
}

async function runRemoteBlender(remoteBase, args, logPath, timeoutMs, signal, script, onOutput, villaRemote, onPreview) {
  const flagValue = (flags) => {
    for (const f of flags) {
      const idx = args.indexOf(f)
      if (idx >= 0 && idx + 1 < args.length) return args[idx + 1]
    }
    return null
  }
  const inputPath = flagValue(['--input', '--scene', '--replay'])
  const sourcePath = flagValue(['--source'])
  const outTarget = flagValue(['--out-dir', '--out', '--output'])
  if ((!inputPath && !sourcePath) || !outTarget) {
    throw new Error('Remote Blender requires an input (--input/--scene/--replay/--source) and output (--out-dir/--out/--output)')
  }
  const isOutFile = /\.(webp|png|jpe?g|glb)$/i.test(outTarget)
  const outDir = isOutFile ? dirname(outTarget) : outTarget
  const inputJson = inputPath ? JSON.parse(await readFile(inputPath, 'utf8')) : {}
  const inputFiles = {}
  const inputFilesGz = {}
  const attachFile = async (p) => {
    if (!p || !existsSync(p)) return
    const name = p.split(/[\\/]/).pop()
    const raw = await readFile(p)
    if (raw.length > 65536) {
      const gz = gzipSync(raw, { level: 6 })
      if (gz.length < raw.length * 0.9) {
        inputFilesGz[name] = gz.toString('base64')
        return
      }
    }
    inputFiles[name] = raw.toString('base64')
  }
  if (!villaRemote) {
    await attachFile(sourcePath)
    for (const k of ['baseBlend', 'baseManifest', 'payloadPath', 'structurePath', 'sourcePath']) {
      if (typeof inputJson?.[k] === 'string') await attachFile(inputJson[k])
    }
  }
  await mkdir(outDir, { recursive: true })
  // Remote worker runs each request in an ephemeral workspace, so strip --resume and --facade-base <dir>
  const cleanArgs = []
  for (let i = 0; i < args.length; i++) {
    const token = args[i]
    if (token === '--resume') continue
    if (token === '--facade-base') {
      i++
      continue
    }
    cleanArgs.push(token)
  }
  const isDirectionImage = cleanArgs.includes('--direction-image')
  if (!villaRemote && script === 'blender/generator.py' && (cleanArgs.includes('--render') || cleanArgs.includes('--render-all') || isDirectionImage)) {
    if (!cleanArgs.includes('--engine')) {
      cleanArgs.push('--engine', (process.env.BLENDER_REMOTE_ENGINE || 'CYCLES').toUpperCase())
    }
    const qIdx = cleanArgs.indexOf('--quality')
    const quality = qIdx >= 0 ? cleanArgs[qIdx + 1] : 'preview'
    if (isDirectionImage) {
      if (!cleanArgs.includes('--samples')) {
        cleanArgs.push('--samples', process.env.BLENDER_REMOTE_DIRECTION_SAMPLES || '8')
      }
      if (!cleanArgs.includes('--resolution')) {
        cleanArgs.push('--resolution', process.env.BLENDER_REMOTE_DIRECTION_RESOLUTION || '640x480')
      }
    } else if (quality === 'preview') {
      if (!cleanArgs.includes('--samples')) {
        cleanArgs.push('--samples', process.env.BLENDER_REMOTE_PREVIEW_SAMPLES || '12')
      }
      if (!cleanArgs.includes('--resolution')) {
        cleanArgs.push('--resolution', process.env.BLENDER_REMOTE_PREVIEW_RESOLUTION || '960x720')
      }
    } else if (quality === 'final') {
      if (!cleanArgs.includes('--samples')) {
        cleanArgs.push('--samples', process.env.BLENDER_REMOTE_FINAL_SAMPLES || '24')
      }
      if (!cleanArgs.includes('--resolution')) {
        cleanArgs.push('--resolution', process.env.BLENDER_REMOTE_FINAL_RESOLUTION || '1280x960')
      }
    }
  }

  const timeout = AbortSignal.timeout(timeoutMs)
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
  const endpoint = `${remoteBase.replace(/\/+$/, '')}/gradio_api/call/${villaRemote ? 'render_villa' : 'render_blender'}`
  const requestOptions = villaRemote ? { headers: { authorization: `Bearer ${villaRemote.token}` }, redirect: 'error' } : {}
  const payload = villaRemote ? {
    inputJson,
    artifactFiles: true,
    view: isDirectionImage ? 'hero' : 'all',
    quality: flagValue(['--quality']) || 'preview',
    samples: flagValue(['--samples']),
    resolution: flagValue(['--resolution']),
  } : { inputJson, ...(Object.keys(inputFiles).length ? { inputFiles } : {}), ...(Object.keys(inputFilesGz).length ? { inputFilesGz } : {}), args: cleanArgs, script }
  const callRes = await fetch(endpoint, {
    ...requestOptions,
    method: 'POST',
    headers: { ...requestOptions.headers, 'content-type': 'application/json' },
    body: JSON.stringify({ data: [JSON.stringify(payload)] }),
    signal: combined,
  })
  const callText = await callRes.text()
  if (!callRes.ok) throw new Error(`Remote Blender submit failed (${callRes.status})${villaRemote ? '' : `: ${callText.slice(0, 200)}`}`)
  const { event_id: eventId } = JSON.parse(callText)
  if (typeof eventId !== 'string' || !/^[\w-]+$/.test(eventId)) throw new Error('Remote Blender did not return a valid event ID')

  const streamRes = await fetch(`${endpoint}/${eventId}`, { ...requestOptions, signal: combined })
  const sseText = await streamRes.text()
  if (!streamRes.ok) throw new Error(`Remote Blender stream failed (${streamRes.status})${villaRemote ? '' : `: ${sseText.slice(0, 200)}`}`)

  let lastEvent = ''
  let payloadLine = ''
  for (const line of sseText.split(/\r?\n/)) {
    if (line.startsWith('event:')) lastEvent = line.slice(6).trim()
    else if (line.startsWith('data:')) payloadLine = line.slice(5).trim()
  }
  if (lastEvent === 'error') throw new Error(`Remote Blender job error: ${payloadLine}`)
  const arr = JSON.parse(payloadLine)
  const data = JSON.parse(Array.isArray(arr) ? arr[0] : arr)
  if (!data?.ok) {
    if (data?.log) await writeFile(logPath, String(data.log), 'utf8').catch(() => {})
    throw new Error(data?.error || 'Remote Blender failed')
  }
  if (data.stdout) {
    await writeFile(logPath, String(data.stdout), 'utf8').catch(() => {})
    if (onOutput) onOutput(String(data.stdout))
  }
  if (villaRemote && Array.isArray(arr[1]) && arr[1].length) {
    return downloadVillaFiles(arr[1], {
      seed: inputJson.villaDesignDNA?.seed, isDirectionImage, outDir, origin: villaRemote.origin,
      requestOptions, signal: combined, onPreview,
    })
  }
  const writeReturned = async (entries, decompress) => {
    for (const [name, b64] of entries) {
      const safeName = name.replace(/[\\/]/g, '')
      if (!safeName) continue
      if (villaRemote && !/^villa_-?\d+(?:\.(?:blend|glb|json)|_(?:hero|front|aerial)\.png)$/.test(name)) {
        throw new Error('The villa render returned an unexpected file name.')
      }
      const dest = isOutFile ? outTarget : resolve(outDir, safeName)
      const buf = Buffer.from(String(b64), 'base64')
      await writeFile(dest, decompress ? gunzipSync(buf) : buf)
    }
  }
  await writeReturned(Object.entries(data.files || {}), false)
  await writeReturned(Object.entries(data.filesGz || {}), true)
}

export function runBlender(args, logPath, timeoutMs = 90 * 60 * 1000, threads = blenderThreads(), signal = undefined, script = 'blender/generator.py', onOutput = undefined, runtime = {}) {
  const villaRemote = runtime.exteriorVilla ? villaRemoteBlender() : null
  const remoteBase = villaRemote?.origin || resolveRemoteBlenderUrl()
  if (remoteBase) {
    return runRemoteBlender(remoteBase, args, logPath, timeoutMs, signal, script, onOutput, villaRemote, runtime.onPreview)
  }
  return new Promise((accept, reject) => {
    const log = createWriteStream(logPath, { flags: 'a' })
    const child = spawn(blenderExecutable(), ['-b', '--factory-startup', '--threads', String(threads), ...(runtime.fallback ? ['--gpu-backend','opengl'] : []),
      '--python-exit-code', '1', '--python', resolve(PROJECT_ROOT, script), '--', ...args],
    // signal: a parallel candidate no longer needed is stopped, not waited for
    { cwd: PROJECT_ROOT, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...(runtime.fallback && process.platform === 'linux' ? {env:{...process.env,LIBGL_ALWAYS_SOFTWARE:'1'}} : {}), ...(signal ? { signal } : {}) })
    child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false })
    if (onOutput) child.stdout.on('data', chunk => onOutput(chunk.toString()))
    const timer = setTimeout(() => { child.kill(); reject(new Error('Blender generation timed out; previous design is retained')) }, timeoutMs)
    child.on('error', (error) => { clearTimeout(timer); log.end(); reject(new Error(`Blender could not start: ${error.message}`)) })
    child.on('exit', (code) => { clearTimeout(timer); log.end(); if (code === 0) accept(); else reject(new Error(`Blender failed (${code}); see generation log`)) })
  })
}
