/**
 * Blob URLs are for workers, media, and downloads. A top-level navigation to
 * one replaces the app with a blank document. Chrome does that when an
 * anchor whose href is a blob URL is activated without a download attribute,
 * or when window.open targets the current tab. Location itself is locked in
 * Chrome, so those click and open paths are the ones this guard can stop.
 */

const GUARD_FLAG = "__suprahBlobNavigationGuard";

export function isBlobUrl(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^blob:/i.test(trimmed)) return true;
  try {
    return new URL(trimmed, "https://suprah.local").protocol === "blob:";
  } catch {
    return false;
  }
}

export function isUnsafeNavigationUrl(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim().toLowerCase();
  return (
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("data:")
  );
}

/** True when activating this anchor would replace the current document. */
export function blobAnchorWouldNavigateTop(anchor: {
  href?: string;
  getAttribute?: (name: string) => string | null;
  hasAttribute?: (name: string) => boolean;
  target?: string;
  download?: string;
}): boolean {
  const href = anchor.getAttribute?.("href") || anchor.href || "";
  if (!isBlobUrl(href)) return false;
  const downloads = Boolean(
    anchor.hasAttribute?.("download") || (anchor.download && anchor.download.length > 0),
  );
  if (downloads) return false;
  const target = (anchor.target || "").trim().toLowerCase();
  if (target && target !== "_self" && target !== "_top" && target !== "_parent") return false;
  return true;
}

function currentWindow(): (Window & { [GUARD_FLAG]?: boolean }) | null {
  return typeof window === "undefined" ? null : (window as Window & { [GUARD_FLAG]?: boolean });
}

export function installBlobNavigationGuard(): void {
  const win = currentWindow();
  if (!win || win[GUARD_FLAG]) return;
  win[GUARD_FLAG] = true;

  const blockAnchor = (anchor: HTMLAnchorElement, event?: Event) => {
    if (!blobAnchorWouldNavigateTop(anchor)) return false;
    // A blob link with no download attribute navigates the tab. Force a
    // download so previews that forgot the attribute still save the file
    // instead of blanking the app.
    if (!anchor.hasAttribute("download")) anchor.setAttribute("download", "");
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    return true;
  };

  win.document.addEventListener(
    "click",
    (event) => {
      const target = event.target;
      const anchor =
        target instanceof Element ? target.closest("a") : null;
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (!blobAnchorWouldNavigateTop(anchor)) return;
      blockAnchor(anchor, event);
      // preventDefault stops the navigation; start the download ourselves
      // because the click was cancelled.
      const href = anchor.href;
      const filename = anchor.getAttribute("download") || "download";
      const link = win.document.createElement("a");
      link.href = href;
      link.download = filename;
      link.rel = "noopener";
      win.document.body.appendChild(link);
      HTMLAnchorElement.prototype.click.call(link);
      link.remove();
    },
    true,
  );

  const nativeClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function clickWithBlobGuard() {
    if (blobAnchorWouldNavigateTop(this) && !this.hasAttribute("download")) {
      this.setAttribute("download", this.download || "download");
    }
    return nativeClick.call(this);
  };

  const nativeOpen = win.open.bind(win);
  win.open = ((url?: string | URL, target?: string, features?: string) => {
    if (url != null && isBlobUrl(String(url))) {
      const name = (target || "_blank").trim().toLowerCase();
      if (!name || name === "_self" || name === "_top" || name === "_parent") {
        return nativeOpen(String(url), "_blank", features);
      }
    }
    return nativeOpen(url as string, target, features);
  }) as typeof window.open;
}
