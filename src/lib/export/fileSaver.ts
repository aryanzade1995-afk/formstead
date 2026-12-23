import { Capacitor } from '@capacitor/core'

/**
 * Safe client-side file saver utilities.
 */

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a)
    URL.revokeObjectURL(url)
  }, 4000)
}

export async function shareOrSaveBlob(blob: Blob, filename: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    saveBlob(blob, filename)
    return
  }

  const [{ Directory, Filesystem }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ])
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
  const safeName = filename.replace(/[\\/]/g, '-')
  const { uri } = await Filesystem.writeFile({
    path: `exports/${crypto.randomUUID()}/${safeName}`,
    data,
    directory: Directory.Cache,
    recursive: true,
  })
  await Share.share({ title: safeName, files: [uri] })
}

export function saveDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a)
  }, 4000)
}

export async function downloadUrl(url: string, filename: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Download failed (${response.status})`)
    await shareOrSaveBlob(await response.blob(), filename)
    return
  }
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Fetch failed: ${res.statusText}`)
    const blob = await res.blob()
    saveBlob(blob, filename)
  } catch {
    // Fallback: direct download link
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    document.body.appendChild(a)
    a.click()
    setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a)
    }, 4000)
  }
}
