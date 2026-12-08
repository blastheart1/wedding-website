/**
 * Pure rules for the admin session: how long it lasts, and where sign-in may
 * send the guest next. No secrets and no I/O, so they can be tested directly.
 */

/** "Keep me signed in": the longest an admin session ever lasts. */
export const REMEMBER_SECONDS = 60 * 60 * 24 * 30
/** Not ticked: the token is good for a working day, and the cookie goes when the browser closes. */
export const SHORT_SECONDS = 60 * 60 * 12

export interface SessionLength {
  /** Cookie Max-Age in seconds; undefined makes it a browser-session cookie. */
  cookieMaxAge: number | undefined
  /** How long the signed token is valid. Always equal to the cookie when the cookie has a lifetime. */
  tokenSeconds: number
}

/** The server decides the lengths. Only a real `true` keeps the guest in; anything else is the short session. */
export function sessionLength(remember: unknown): SessionLength {
  return remember === true
    ? { cookieMaxAge: REMEMBER_SECONDS, tokenSeconds: REMEMBER_SECONDS }
    : { cookieMaxAge: undefined, tokenSeconds: SHORT_SECONDS }
}

export const DEFAULT_ADMIN_PATH = '/admin'
export const LOGIN_PATH = '/admin/login'

const ADMIN_PATH = /^\/admin(\/[A-Za-z0-9_-]+)*$/
const MAX_PATH_LENGTH = 200

/**
 * Where to go after signing in. Only a plain path inside the admin is accepted:
 * letters, digits, dashes, underscores and slashes. Anything else (another site,
 * a scheme, dot segments, encoded tricks, a query) falls back to the admin home,
 * so the `next` address can never become an open redirect or a sign-in loop.
 */
export function safeAdminPath(next: unknown): string {
  if (typeof next !== 'string' || next.length > MAX_PATH_LENGTH || !ADMIN_PATH.test(next)) return DEFAULT_ADMIN_PATH
  if (next === LOGIN_PATH || next.startsWith(`${LOGIN_PATH}/`)) return DEFAULT_ADMIN_PATH
  return next
}

/** The sign-in address that brings the guest back to `path` afterwards. Just the sign-in page when there is nothing useful to return to. */
export function loginUrlFor(path: unknown): string {
  const target = safeAdminPath(path)
  return target === DEFAULT_ADMIN_PATH ? LOGIN_PATH : `${LOGIN_PATH}?next=${encodeURIComponent(target)}`
}
