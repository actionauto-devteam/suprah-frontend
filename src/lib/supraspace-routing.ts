export const SUPRASPACE_SUBDOMAIN = "space.suprah-app.com";
export const SUPRASPACE_EMBEDDED_PATH = "/crm/supra-space";

export function isSupraSpaceEmbeddedPath(pathname: string | null | undefined): boolean {
  return pathname === SUPRASPACE_EMBEDDED_PATH
    || !!pathname?.startsWith(`${SUPRASPACE_EMBEDDED_PATH}/`);
}

/**
 * On space.suprah-app.com the conversation lives at `/`. Embedded main-app
 * links still use `/crm/supra-space`, which 404s after the subdomain rewrite
 * unless they are remapped first. Query strings stay intact.
 */
export function remapSupraSpaceSubdomainPath(pathname: string): string {
  if (pathname === SUPRASPACE_EMBEDDED_PATH) return "/";
  if (pathname.startsWith(`${SUPRASPACE_EMBEDDED_PATH}/`)) {
    const rest = pathname.slice(SUPRASPACE_EMBEDDED_PATH.length);
    return rest || "/";
  }
  return pathname;
}

export function remapSupraSpaceSubdomainHref(
  href: string,
  origin: string,
): string {
  try {
    const url = new URL(href, origin);
    if (url.hostname !== SUPRASPACE_SUBDOMAIN && new URL(origin).hostname !== SUPRASPACE_SUBDOMAIN) {
      return href;
    }
    if (!isSupraSpaceEmbeddedPath(url.pathname)) return href;
    url.pathname = remapSupraSpaceSubdomainPath(url.pathname);
    return url.href;
  } catch {
    return href;
  }
}
