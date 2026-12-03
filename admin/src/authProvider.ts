import type { AuthProvider } from '@refinedev/core';
import { ApiError, api } from './api';

export interface AdminIdentity {
  id: string;
  role: string;
  email?: string;
  username?: string;
  displayName?: string;
  mfaSetupRequired?: boolean;
}

/** Held in memory only (never storage): the 5-minute second-step token between password and authenticator code. */
let pendingMfaToken: string | null = null;
export const getPendingMfaToken = () => pendingMfaToken;
export const MFA_REQUIRED = 'MFA_REQUIRED';
const NOT_ALLOWED = 'This account cannot sign in here.';

async function acceptOnlySuperAdmin(user: AdminIdentity) {
  if (user.role === 'SUPER_ADMIN') return { success: true as const, redirectTo: user.mfaSetupRequired ? '/mfa-setup' : '/' };
  // Neutral message: do not reveal whether the account exists or which role it has.
  await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
  return { success: false as const, error: { name: 'LoginError', message: NOT_ALLOWED } };
}

export const authProvider: AuthProvider = {
  async login(params: { identifier?: string; password?: string; code?: string }) {
    try {
      if (pendingMfaToken && params.code) {
        const res = await api<{ user: AdminIdentity }>('/auth/mfa/verify', { method: 'POST', body: { mfaToken: pendingMfaToken, code: params.code.trim() } });
        pendingMfaToken = null;
        return acceptOnlySuperAdmin(res.user);
      }
      const res = await api<{ user?: AdminIdentity; mfaRequired?: true; mfaToken?: string; otpRequired?: true }>('/auth/login', {
        method: 'POST',
        body: { identifier: params.identifier, password: params.password },
      });
      if (res.mfaRequired && res.mfaToken) {
        pendingMfaToken = res.mfaToken;
        return { success: false, error: { name: MFA_REQUIRED, message: 'Enter the code from your authenticator app.' } };
      }
      if (res.user) return acceptOnlySuperAdmin(res.user);
      // customers and shop owners get an SMS step: they do not belong here
      return { success: false, error: { name: 'LoginError', message: NOT_ALLOWED } };
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) return { success: false, error: { name: 'LoginError', message: 'Too many attempts. Try again later.' } };
      return { success: false, error: { name: 'LoginError', message: 'Sign-in failed. Check your details and try again.' } };
    }
  },

  async check() {
    try {
      const me = await api<AdminIdentity>('/auth/me');
      if (me.role !== 'SUPER_ADMIN') {
        await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
        return { authenticated: false, redirectTo: '/login', error: { name: 'Forbidden', message: NOT_ALLOWED } };
      }
      return { authenticated: true };
    } catch {
      return { authenticated: false, redirectTo: '/login' };
    }
  },

  async logout() {
    pendingMfaToken = null;
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    return { success: true, redirectTo: '/login' };
  },

  async getIdentity() {
    try {
      const me = await api<AdminIdentity>('/auth/me');
      return { id: me.id, name: me.displayName || me.username || me.email || 'Admin', role: me.role, mfaSetupRequired: me.mfaSetupRequired === true };
    } catch {
      return null;
    }
  },

  async getPermissions() {
    try {
      return (await api<AdminIdentity>('/auth/me')).role;
    } catch {
      return null;
    }
  },

  async onError(error) {
    const status = (error as { status?: number })?.status;
    if (status === 401) return { logout: true, redirectTo: '/login', error: error as Error };
    return { error: error as Error };
  },
};
