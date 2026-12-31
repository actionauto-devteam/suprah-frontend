const failedAvatarKeys = new Set<string>();

export function avatarFailureKey(src: string): string {
  try {
    const url = new URL(src, "https://suprah.local");
    url.searchParams.delete("v");
    return `${url.origin}${url.pathname}${url.search}`;
  } catch {
    return src.replace(/[?&]v=\d+/g, "");
  }
}

export function rememberFailedAvatar(src: string): void {
  if (!src) return;
  failedAvatarKeys.add(avatarFailureKey(src));
}

export function hasFailedAvatar(src: string | undefined | null): boolean {
  if (!src) return false;
  return failedAvatarKeys.has(avatarFailureKey(src));
}

export function clearFailedAvatars(): void {
  failedAvatarKeys.clear();
}
