/** Query param that carries the page a visitor asked for before the age check. */
export const RETURN_URL_PARAM = 'returnUrl';

/**
 * Returns `value` only if it is an in-app path ("/product/617?x=1"); otherwise null.
 * Rejects absolute and protocol-relative URLs ("https://…", "//evil.com", "/\evil.com"),
 * other schemes ("javascript:…") and anything that resolves to a different origin.
 */
export function toSafeInternalUrl(value: unknown, origin: string): string | null {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) {
    return null;
  }
  // Backslashes and control characters can be normalized into "//host" by browsers.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) {
    return null;
  }
  try {
    const resolved = new URL(value, origin);
    if (resolved.origin !== new URL(origin).origin) {
      return null;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return null;
  }
}
