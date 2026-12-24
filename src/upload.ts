import { api } from './api';

/** Sends a file straight to storage in parts. A part that fails is tried again on its own. */
export async function upload(file: Blob, name: string, onProgress: (share: number) => void): Promise<string> {
  const { id, partSize, parts } = await api<{ id: string; partSize: number; parts: number }>('files/start', {
    name, mime: file.type, size: file.size,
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
