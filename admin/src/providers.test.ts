import { afterEach, describe, expect, it, vi } from 'vitest';
import { authProvider, getPendingMfaToken } from './authProvider';
import { accessControlProvider } from './accessControlProvider';
import { RESOURCE_API, dataProvider, listUrl } from './dataProvider';

type Reply = { status?: number; body?: unknown };
function mockFetch(routes: Record<string, Reply | Reply[]>) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    calls.push(key);
    const r = routes[key];
    const reply = Array.isArray(r) ? r.shift() : r;
    if (!reply) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200, headers: { 'content-type': 'application/json' } });
  }));
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe('authProvider', () => {
  it('accepts a super admin', async () => {
    mockFetch({ 'POST /api/v1/auth/login': { body: { user: { id: '1', role: 'SUPER_ADMIN' } } } });
    expect(await authProvider.login({ identifier: 'a', password: 'b' })).toMatchObject({ success: true, redirectTo: '/' });
  });

  it('rejects a non-admin and logs the session out', async () => {
    const calls = mockFetch({ 'POST /api/v1/auth/login': { body: { user: { id: '2', role: 'CUSTOMER' } } }, 'POST /api/v1/auth/logout': {} });
    const res = await authProvider.login({ identifier: 'a', password: 'b' });
    expect(res.success).toBe(false);
    expect(calls).toContain('POST /api/v1/auth/logout');
  });

  it('refuses the SMS step (customers / owners)', async () => {
    mockFetch({ 'POST /api/v1/auth/login': { body: { otpRequired: true, otpToken: 't' } } });
    expect((await authProvider.login({ identifier: 'a', password: 'b' })).success).toBe(false);
  });

  it('runs the two-step TOTP flow', async () => {
    mockFetch({
      'POST /api/v1/auth/login': { body: { mfaRequired: true, mfaToken: 'tok' } },
      'POST /api/v1/auth/mfa/verify': { body: { user: { id: '1', role: 'SUPER_ADMIN' } } },
    });
    const first = await authProvider.login({ identifier: 'a', password: 'b' });
    expect(first.error?.name).toBe('MFA_REQUIRED');
    expect(getPendingMfaToken()).toBe('tok');
    expect((await authProvider.login({ code: '123456' })).success).toBe(true);
    expect(getPendingMfaToken()).toBeNull();
  });

  it('check(): 401 means signed out, non-admin means signed out', async () => {
    mockFetch({ 'GET /api/v1/auth/me': { status: 401 } });
    expect((await authProvider.check({} as any)).authenticated).toBe(false);
    mockFetch({ 'GET /api/v1/auth/me': { body: { id: '1', role: 'BUSINESS_OWNER' } }, 'POST /api/v1/auth/logout': {} });
    expect((await authProvider.check({} as any)).authenticated).toBe(false);
  });
});

describe('accessControlProvider', () => {
  it('denies anyone who is not a super admin', async () => {
    mockFetch({ 'GET /api/v1/auth/me': { body: { id: '1', role: 'CUSTOMER' } } });
    expect((await accessControlProvider.can({ resource: 'users', action: 'list' })).can).toBe(false);
  });
});

describe('dataProvider', () => {
  it('computes limit/offset and maps known filters only', () => {
    const url = listUrl(RESOURCE_API.users, { pagination: { currentPage: 3, pageSize: 20 }, filters: [{ field: 'role', operator: 'eq', value: 'CUSTOMER' }, { field: 'evil', operator: 'eq', value: 'x' }] });
    expect(url).toContain('limit=20');
    expect(url).toContain('offset=40');
    expect(url).toContain('role=CUSTOMER');
    expect(url).not.toContain('evil');
  });

  it('unwraps the envelope and total', async () => {
    mockFetch({ 'GET /api/v1/admin/users?limit=10&offset=0': { body: { data: { users: [{ id: 'u1' }], meta: { total: 7 } } } } });
    const res = await dataProvider.getList({ resource: 'users', pagination: { currentPage: 1, pageSize: 10 } } as any);
    expect(res).toEqual({ data: [{ id: 'u1' }], total: 7 });
  });

  it('maps report rows to an id and refuses writes', async () => {
    mockFetch({ 'GET /api/v1/admin/reports/businesses?page=1': { body: { items: [{ businessId: 'b1' }], total: 1 } } });
    const res = await dataProvider.getList({ resource: 'report-shops', pagination: { currentPage: 1, pageSize: 50 } } as any);
    expect(res.data[0]).toMatchObject({ id: 'b1' });
    await expect((dataProvider as any).update()).rejects.toThrow();
  });
});
