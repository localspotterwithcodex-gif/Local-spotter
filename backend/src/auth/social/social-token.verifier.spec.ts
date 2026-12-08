import { HttpException, UnauthorizedException } from '@nestjs/common';
import { SocialTokenVerifier } from './social-token.verifier';

const env: Record<string, string> = { FACEBOOK_APP_ID: '123', FACEBOOK_APP_SECRET: 'shh' };
const verifier = (vars = env) => new SocialTokenVerifier({ get: (k: string) => vars[k] } as any);

function mockGraph(debug: Record<string, unknown>, me: Record<string, unknown>) {
  const calls: string[] = [];
  jest.spyOn(global, 'fetch').mockImplementation(async (url: any) => {
    calls.push(String(url));
    const body = String(url).includes('/debug_token') ? { data: debug } : me;
    return { ok: true, json: async () => body } as Response;
  });
  return calls;
}

describe('SocialTokenVerifier (facebook)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns the profile for a valid token issued to our app', async () => {
    const calls = mockGraph({ is_valid: true, app_id: '123', user_id: 'fb-1' }, { id: 'fb-1', name: 'Emma', email: 'Emma@Example.nl' });
    const p = await verifier().verify('facebook', 'tok');
    expect(p).toEqual({ provider: 'facebook', providerAccountId: 'fb-1', email: 'emma@example.nl', emailVerified: true, name: 'Emma' });
    expect(calls[1]).toContain('appsecret_proof=');
  });

  it('rejects a token issued to another app', async () => {
    mockGraph({ is_valid: true, app_id: '999', user_id: 'fb-1' }, { id: 'fb-1' });
    await expect(verifier().verify('facebook', 'tok')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects when the profile does not belong to the token user', async () => {
    mockGraph({ is_valid: true, app_id: '123', user_id: 'fb-1' }, { id: 'fb-2', email: 'x@example.nl' });
    await expect(verifier().verify('facebook', 'tok')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('treats a missing e-mail as unverified', async () => {
    mockGraph({ is_valid: true, app_id: '123', user_id: 'fb-1' }, { id: 'fb-1', name: 'No Mail' });
    const p = await verifier().verify('facebook', 'tok');
    expect(p.email).toBeNull();
    expect(p.emailVerified).toBe(false);
  });

  it('answers 503 when Facebook is not configured', async () => {
    await expect(verifier({}).verify('facebook', 'tok')).rejects.toMatchObject({ status: 503 } as Partial<HttpException>);
  });
});
