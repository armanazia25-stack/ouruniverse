import { api, ApiError } from './api';

/** Sends a file straight to storage in parts. A part that fails is tried again on its own. */
export async function upload(file: Blob, name: string, onProgress: (share: number) => void, copy?: { original: string; variant: string }): Promise<string> {
  const { id, partSize, parts } = await api<{ id: string; partSize: number; parts: number }>('files/start', {
    name, mime: file.type, size: file.size, ...copy,
  });
  for (let n = 1; n <= parts; n++) {
    for (let tries = 0; ; tries++) {
      try {
        const { urls } = await api<{ urls: string[] }>('files/sign', { id, parts: [n] });
        const res = await fetch(urls[0]!, { method: 'PUT', body: file.slice((n - 1) * partSize, n * partSize) });
        if (!res.ok) throw new Error(`part ${n}: ${res.status}`);
        break;
      } catch (e) {
        if (tries === 4) throw e;
        await new Promise((ok) => setTimeout(ok, 1000 * 2 ** tries));
      }
    }
    onProgress(n / parts);
  }
  await api('files/finish', { id });
  return id;
}

/** The photo exactly as it is, and a lighter copy for the walls. */
export async function uploadPhoto(file: File, onProgress: (share: number) => void): Promise<{ photo: string; preview: string }> {
  const full = await createImageBitmap(file).catch(() => { throw new ApiError('photo_unreadable'); });
  const k = Math.min(1, 1200 / Math.max(full.width, full.height)), c = document.createElement('canvas');
  c.width = Math.round(full.width * k); c.height = Math.round(full.height * k);
  const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(full, 0, 0, c.width, c.height); full.close();
  const less = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new ApiError('photo_unreadable'))), 'image/jpeg', 0.88));
  const photo = await upload(file, file.name, (s) => onProgress(s * 0.9));
  const preview = await upload(less, file.name, (s) => onProgress(0.9 + s * 0.1), { original: photo, variant: 'preview' });
  return { photo, preview };
}
