/**
 * Whether the header Notifications panel is open. The floating toast stack
 * reads this so it can step aside instead of covering the panel header.
 */

export const NOTIFICATION_DRAWER_ID = "notification-drawer";
export const NOTIFICATION_DRAWER_OPEN_DATASET = "notificationDrawer";

/** Header sits at z-40; the open panel is z-70 on desktop and z-80 on a phone. */
export const NOTIFICATION_DRAWER_Z_INDEX = 70;
export const NOTIFICATION_DRAWER_MOBILE_Z_INDEX = 80;
/** Toasts stay above dialogs while the panel is closed. */
export const TOAST_DECK_Z_INDEX = 999999999;
/** While the panel is open, any leftover toast sits under the panel, above the header. */
export const TOAST_DECK_Z_INDEX_BEHIND_DRAWER = 60;

type DrawerDocument = {
  documentElement: { dataset: { notificationDrawer?: string } };
  getElementById: (id: string) => unknown;
};

const pageDocument = (): DrawerDocument | undefined =>
  typeof document === "undefined" ? undefined : document;

export function markNotificationDrawerOpen(open: boolean, doc: DrawerDocument | undefined = pageDocument()): void {
  if (!doc) return;
  if (open) doc.documentElement.dataset.notificationDrawer = "open";
  else delete doc.documentElement.dataset.notificationDrawer;
}

export function isNotificationDrawerOpen(doc: DrawerDocument | undefined = pageDocument()): boolean {
  if (!doc) return false;
  return doc.documentElement.dataset.notificationDrawer === "open"
    || Boolean(doc.getElementById(NOTIFICATION_DRAWER_ID));
}

export function toastDeckZIndex(notificationDrawerOpen: boolean): number {
  return notificationDrawerOpen ? TOAST_DECK_Z_INDEX_BEHIND_DRAWER : TOAST_DECK_Z_INDEX;
}

export function subscribeNotificationDrawerOpen(
  onChange: (open: boolean) => void,
  doc: Document | undefined = typeof document === "undefined" ? undefined : document,
): () => void {
  if (!doc) return () => {};
  const sync = () => onChange(isNotificationDrawerOpen(doc));
  sync();
  const observer = new MutationObserver(sync);
  observer.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ["data-notification-drawer"],
  });
  observer.observe(doc.body, { childList: true });
  return () => observer.disconnect();
}
