/**
 * The only way this app talks to the world: same-origin `/api/v1/*` (Vercel rewrites it to the NestJS API), with the
 * HttpOnly `ls_session` cookie. No token is ever stored in or readable from JavaScript.
 */
export const API_BASE = '/api/v1';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: unknown,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch (err) {
    throw new ApiError('Could not reach the API', 0, err);
  }
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
  const body: any = isJson ? await res.json().catch(() => null) : await res.text().catch(() => null);
  if (!res.ok) {
    const m = body && typeof body === 'object' ? (body.message ?? body.error) : undefined;
    throw new ApiError(Array.isArray(m) ? m.join(', ') : (m ?? res.statusText ?? 'Request failed'), res.status, body);
  }
  return body as T;
}

/** `?a=1&b=2`, skipping empty values. */
export const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};
