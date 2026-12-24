import { AwsClient } from 'aws4fetch';
import { Fail } from './http.js';

/** Cloudflare R2 through its S3 interface. The browser only ever gets short-lived signed links. */
export const PART_SIZE = 16 * 1024 * 1024;
const MAX_PARTS = 10_000;
export const MAX_FILE = PART_SIZE * MAX_PARTS;

const env = (k: string) => process.env[k] ?? '';
export const storageReady = () =>
  !!(env('R2_ENDPOINT') && env('R2_ACCESS_KEY_ID') && env('R2_SECRET_ACCESS_KEY') && env('R2_BUCKET'));

function aws(): AwsClient {
  if (!storageReady()) throw new Fail(503, 'storage_not_connected');
  return new AwsClient({
    accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY'), service: 's3', region: 'auto',
  });
}

function address(key: string, params: Record<string, string> = {}, bucket = env('R2_BUCKET')): string {
  const u = new URL(`${env('R2_ENDPOINT').replace(/\/+$/, '')}/${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}

async function send(url: string, init: RequestInit = {}): Promise<string> {
  const res = await aws().fetch(url, init);
  const body = await res.text();
  // CompleteMultipartUpload can answer 200 with an error inside
  if (!res.ok || /<Error>/.test(body)) throw new Error(`storage: ${res.status} ${/<Code>(\w+)/.exec(body)?.[1] ?? ''}`);
  return body;
}

const tag = (xml: string, name: string) => new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml)?.[1] ?? '';

export async function startUpload(key: string, mime: string): Promise<string> {
  const id = tag(await send(address(key, { uploads: '' }), { method: 'POST', headers: { 'content-type': mime } }), 'UploadId');
  if (!id) throw new Error('storage: no upload id');
  return id;
}

export async function signPart(key: string, uploadId: string, part: number): Promise<string> {
  const url = address(key, { partNumber: String(part), uploadId, 'X-Amz-Expires': '3600' });
  return (await aws().sign(url, { method: 'PUT', aws: { signQuery: true } })).url;
}

export interface Part { number: number; etag: string; size: number }

export async function listParts(key: string, uploadId: string): Promise<Part[]> {
  const parts: Part[] = [];
  for (let marker = '';;) {
    const xml = await send(address(key, { uploadId, ...(marker && { 'part-number-marker': marker }) }));
    for (const [, p] of xml.matchAll(/<Part>([\s\S]*?)<\/Part>/g)) {
      parts.push({ number: Number(tag(p, 'PartNumber')), etag: tag(p, 'ETag'), size: Number(tag(p, 'Size')) });
    }
    marker = tag(xml, 'NextPartNumberMarker');
    if (tag(xml, 'IsTruncated') !== 'true' || !marker) return parts.sort((a, b) => a.number - b.number);
  }
}

export async function finishUpload(key: string, uploadId: string, parts: Part[]): Promise<void> {
  const xml = parts.map((p) => `<Part><PartNumber>${p.number}</PartNumber><ETag>${p.etag}</ETag></Part>`).join('');
  await send(address(key, { uploadId }), { method: 'POST', body: `<CompleteMultipartUpload>${xml}</CompleteMultipartUpload>` });
}

export async function cancelUpload(key: string, uploadId: string): Promise<void> {
  await send(address(key, { uploadId }), { method: 'DELETE' }).catch((e: Error) => {
    if (!/NoSuchUpload/.test(e.message)) throw e;
  });
}

export async function readLink(key: string, name: string, download: boolean): Promise<string> {
  const url = address(key, {
    'X-Amz-Expires': '21600',
    ...(download && { 'response-content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` }),
  });
  return (await aws().sign(url, { aws: { signQuery: true } })).url;
}

export async function removeObject(key: string): Promise<void> {
  await send(address(key), { method: 'DELETE' });
}

export async function writeBackup(key: string, body: Uint8Array<ArrayBuffer>): Promise<boolean> {
  const bucket = env('R2_BACKUP_BUCKET');
  if (!bucket || !storageReady()) return false;
  await send(address(key, {}, bucket), { method: 'PUT', body, headers: { 'content-type': 'application/gzip' } });
  return true;
}
