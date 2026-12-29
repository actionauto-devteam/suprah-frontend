const EMPTY_SUPRASPACE_MESSAGES: never[] = [];

type VisibleMessage = {
  sender?: { _id?: string } | null;
};

/**
 * Hide messages from blocked senders without allocating a new array when
 * nothing is blocked. MessageTimeline is memoized on this array's identity.
 */
export function visibleSupraSpaceMessages<T extends VisibleMessage>(
  messages: T[] | undefined,
  blockedIds: Set<string>,
): T[] {
  if (!messages) return EMPTY_SUPRASPACE_MESSAGES as T[];
  if (!blockedIds.size) return messages;
  return messages.filter((message) => !blockedIds.has(String(message.sender?._id || "")));
}
