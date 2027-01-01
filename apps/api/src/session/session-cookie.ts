import type { CookieOptions } from 'express';

/** With this prefix, a browser only accepts the cookie from this very site, over HTTPS. */
export const SESSION_COOKIE = '__Host-session';

/** No script can read it, and no other site can make the browser send it. */
export const COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/',
};

export function readSessionToken(header = ''): string | undefined {
  const start = `${SESSION_COOKIE}=`;
  const tokens = header
    .split(';')
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(start))
    .map((cookie) => cookie.slice(start.length));
  return tokens.length === 1 && tokens[0] !== '' ? tokens[0] : undefined;
}
