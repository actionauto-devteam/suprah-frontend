type SearchMember = { _id?: string | null; fullName?: string | null; username?: string | null };

type SearchConversation = {
  _id: string;
  type?: 'direct' | 'group' | string | null;
  name?: string | null;
  members?: SearchMember[] | null;
  lastMessageAt?: string | null;
  lastMessage?: { createdAt?: string | null } | null;
};

export type SearchPerson = {
  _id: string;
  fullName?: string | null;
  username?: string | null;
};

export function normalizeSupraSpaceConversationSearch(value: string | null | undefined): string {
  return (value || '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase();
}

function personSearchFields(person: SearchPerson | SearchMember | null | undefined): string[] {
  return [person?.fullName || '', person?.username || '']
    .map(normalizeSupraSpaceConversationSearch)
    .filter(Boolean);
}

export function supraSpacePersonSearchScore(
  person: SearchPerson | SearchMember | null | undefined,
  query: string | null | undefined,
): number | null {
  const needle = normalizeSupraSpaceConversationSearch(query);
  if (!needle) return 0;
  const candidates = personSearchFields(person);
  if (!candidates.length) return null;
  if (candidates.some(candidate => candidate === needle)) return 0;
  if (candidates.some(candidate => candidate.startsWith(needle))) return 1;
  const firstNames = candidates.map(candidate => candidate.split(' ')[0] || '');
  if (firstNames.some(firstName => firstName.startsWith(needle))) return 1;
  if (candidates.some(candidate => candidate.includes(needle))) return 2;
  const combined = candidates.join(' ');
  return needle.split(' ').every(term => combined.includes(term)) ? 3 : null;
}

export function supraSpaceConversationSearchScore(
  conversation: SearchConversation,
  displayName: string,
  query: string | null | undefined,
): number | null {
  const needle = normalizeSupraSpaceConversationSearch(query);
  if (!needle) return 0;
  const terms = needle.split(' ');
  const candidates = [displayName, conversation.name || '', ...(conversation.members || []).flatMap(member => [member.fullName || '', member.username || ''])]
    .map(normalizeSupraSpaceConversationSearch)
    .filter(Boolean);
  const exact = candidates.some(candidate => candidate === needle);
  if (exact) return 0;
  const starts = candidates.some(candidate => candidate.startsWith(needle));
  if (starts) return 1;
  const contains = candidates.some(candidate => candidate.includes(needle));
  if (contains) return 2;
  const combined = candidates.join(' ');
  return terms.every(term => combined.includes(term)) ? 3 : null;
}

function otherDirectMember(conversation: SearchConversation, viewerId?: string | null): SearchMember | null {
  if (conversation.type !== 'direct') return null;
  const members = conversation.members || [];
  if (viewerId) {
    const other = members.find(member => member._id && member._id !== viewerId);
    if (other) return other;
  }
  return members.find(member => member._id !== viewerId) || members[0] || null;
}

export function supraSpaceDirectChatSearchRank(
  conversation: SearchConversation,
  query: string | null | undefined,
  viewerId?: string | null,
): number | null {
  if (conversation.type !== 'direct') return null;
  return supraSpacePersonSearchScore(otherDirectMember(conversation, viewerId), query);
}

export function filterSupraSpaceConversations<T extends SearchConversation>(
  conversations: T[],
  displayName: (conversation: T) => string,
  query: string | null | undefined,
  viewerId?: string | null,
): T[] {
  const normalizedQuery = normalizeSupraSpaceConversationSearch(query);
  if (!normalizedQuery) return conversations;
  return conversations
    .map((conversation, index) => ({
      conversation,
      index,
      score: supraSpaceConversationSearchScore(conversation, displayName(conversation), normalizedQuery),
      directRank: supraSpaceDirectChatSearchRank(conversation, normalizedQuery, viewerId),
    }))
    .filter((entry): entry is { conversation: T; index: number; score: number; directRank: number | null } => entry.score !== null)
    .sort((a, b) => {
      const aDirect = a.directRank === null ? 1 : 0;
      const bDirect = b.directRank === null ? 1 : 0;
      if (aDirect !== bDirect) return aDirect - bDirect;
      if (a.directRank !== null && b.directRank !== null && a.directRank !== b.directRank) {
        return a.directRank - b.directRank;
      }
      return a.score - b.score || a.index - b.index;
    })
    .map(entry => entry.conversation);
}

export function peopleWithoutDirectChat<T extends SearchPerson>(
  people: T[],
  conversations: SearchConversation[],
  query: string | null | undefined,
  viewerId?: string | null,
): T[] {
  const normalizedQuery = normalizeSupraSpaceConversationSearch(query);
  if (!normalizedQuery) return [];
  const directPeerIds = new Set(
    conversations
      .filter(conversation => conversation.type === 'direct')
      .flatMap(conversation => (conversation.members || []).map(member => member._id).filter((id): id is string => !!id && id !== viewerId)),
  );
  return people
    .filter(person => person._id && person._id !== viewerId && !directPeerIds.has(person._id))
    .map((person, index) => ({ person, index, score: supraSpacePersonSearchScore(person, normalizedQuery) }))
    .filter((entry): entry is { person: T; index: number; score: number } => entry.score !== null)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map(entry => entry.person);
}

export function recentSupraSpaceConversations<T extends SearchConversation>(conversations: T[], limit = 8): T[] {
  const seen = new Set<string>();
  return conversations
    .filter(conversation => {
      if (!conversation._id || seen.has(conversation._id)) return false;
      seen.add(conversation._id);
      return true;
    })
    .sort((a, b) => new Date(b.lastMessageAt || b.lastMessage?.createdAt || 0).getTime() - new Date(a.lastMessageAt || a.lastMessage?.createdAt || 0).getTime())
    .slice(0, limit);
}
