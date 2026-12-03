import type { AccessControlProvider } from '@refinedev/core';
import { authProvider } from './authProvider';

/** UX only (hides what a non-admin would not be allowed to open anyway): the API is the real authorization boundary. */
export const accessControlProvider: AccessControlProvider = {
  async can() {
    const role = await authProvider.getPermissions?.();
    return role === 'SUPER_ADMIN' ? { can: true } : { can: false, reason: 'Super admins only' };
  },
};
