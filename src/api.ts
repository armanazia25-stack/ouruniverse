export type ProfileId = 'alia' | 'zangar';
export interface Look { hair?: string; skin?: string; top?: string; bottom?: string }
export interface Profile { id: ProfileId; name: string; look: Look; avatar: string | null; hasPin?: boolean; lastSeen?: string | null }
export interface Me {
  role: 'none' | 'gate' | 'admin' | 'guest';
  profile?: ProfileId | null;
  editUntil?: string | null;
  guestsOpen?: boolean;
  profiles?: Profile[];
}

export class ApiError extends Error {
  constructor(public code: string, public info: { wait?: number } = {}) { super(code); }
}

export async function api<T>(path: string, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, body
      ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-our-universe': '1' }, body: JSON.stringify(body) }
      : {});
  } catch {
    throw new ApiError('offline');
  }
  const data = await res.json().catch(() => ({ error: 'server_error' }));
  if (!res.ok) throw new ApiError(data.error ?? 'server_error', data);
  return data as T;
}

/** Marks this browser, so the control room can count visitors. Holds nothing about the person. */
export function deviceId(): string {
  try {
    const saved = localStorage.getItem('ou_device');
    if (saved) return saved;
    const made = crypto.randomUUID();
    localStorage.setItem('ou_device', made);
    return made;
  } catch {
    return crypto.randomUUID();
  }
}
