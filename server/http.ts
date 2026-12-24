/** An error the person may see. `code` is translated by the page. */
export class Fail extends Error {
  constructor(public status: number, public code: string, public extra: Record<string, unknown> = {}) {
    super(code);
  }
}

export interface Ctx {
  req: Request;
  url: URL;
  ip: string;
  body: Record<string, unknown>;
  setCookie: (value: string) => void;
}

export function json(data: unknown, status = 200, headers?: Headers): Response {
  const h = new Headers(headers);
  h.set('content-type', 'application/json; charset=utf-8');
  h.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), { status, headers: h });
}

export function text(v: unknown, max: number): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw new Fail(400, 'bad_request');
  if (v.length > max) throw new Fail(400, 'too_long');
  return v;
}

export function oneOf<T extends string>(v: unknown, list: readonly T[]): T {
  if (typeof v === 'string' && (list as readonly string[]).includes(v)) return v as T;
  throw new Fail(400, 'bad_request');
}

export function bool(v: unknown): boolean {
  if (typeof v !== 'boolean') throw new Fail(400, 'bad_request');
  return v;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuid(v: unknown): string {
  if (typeof v === 'string' && UUID.test(v)) return v.toLowerCase();
  throw new Fail(400, 'bad_request');
}

/** A small JSON object (settings of one item), refused when it is too big. */
export function object(v: unknown, maxBytes = 20_000): Record<string, unknown> {
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) throw new Fail(400, 'bad_request');
  if (JSON.stringify(v).length > maxBytes) throw new Fail(400, 'too_long');
  return v as Record<string, unknown>;
}
