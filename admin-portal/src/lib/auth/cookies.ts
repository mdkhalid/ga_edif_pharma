/**
 * Refresh-cookie constants.
 *
 * Copied from the website rather than shared. The two apps are separate
 * deployables with different threat models — the admin portal is expected to gain a
 * stricter session policy (shorter TTL, idle timeout, IP allow-list) — and a shared
 * constant would force them to move together. The *names* must still match what the
 * backend and the BFF routes use, so this is pinned by the same test in both apps.
 *
 * Kept dependency-free: `proxy.ts` runs ahead of every matched request and must
 * not pull in `next/headers`.
 */

/** Name of the refresh-token cookie. HttpOnly; never readable from the browser. */
export const REFRESH_COOKIE = 'mc_admin_refresh';

/**
 * Scoped to the whole origin (`/`).
 *
 * Must be readable by `proxy.ts` on every protected page request; a narrower
 * scope (e.g. `/api/auth`) is never sent on page navigations, so the proxy could
 * never see it and every login bounced back to `/login`. The cookie stays HttpOnly
 * and `SameSite=strict`.
 */
export const REFRESH_COOKIE_PATH = '/';

export interface RefreshCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: 'strict';
  path: string;
  maxAge: number;
}

export function refreshCookieOptions(maxAgeSeconds: number, secure: boolean): RefreshCookieOptions {
  return {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
    maxAge: maxAgeSeconds,
  };
}
