export type SupraSpaceMentionGroupMember = {
  _id: string;
  fullName?: string | null;
  username?: string | null;
  avatar?: string | null;
};

export type SupraSpaceMentionGroup = {
  _id: string;
  name: string;
  handle?: string | null;
  description?: string | null;
  memberIds: string[];
  members?: SupraSpaceMentionGroupMember[];
};

export type MentionGroupSuggestion = {
  id: string;
  kind: 'group';
  name: string;
  fullName: string;
  handle: string;
  memberNames: string[];
};

export function formatSupraSpaceGroupMention(group: Pick<SupraSpaceMentionGroup, '_id' | 'name' | 'handle'>): string {
  const name = (group.name || '').trim() || (group.handle || '').trim().replace(/^@/, '');
  if (group._id && name) return `@[${name}](group:${group._id})`;
  return name;
}

export function formatSupraSpaceGroupMentionLabel(group: Pick<SupraSpaceMentionGroup, 'name' | 'handle'>): string {
  const name = (group.name || '').trim();
  if (name) return name;
  return (group.handle || '').trim().replace(/^@/, '');
}

export function unwrapSupraSpaceMentionTokens(content: string | null | undefined): string {
  return (content || '').replace(/@\[([^\]]+)\]\((?:group:)?[^)]+\)/g, '@$1');
}

export function serializeSupraSpaceGroupMentions(content: string, groups: SupraSpaceMentionGroup[]): string {
  if (!content || !groups.length) return content;
  if (/@\[[^\]]+\]\(group:[^)]+\)/.test(content)) return content;
  let next = content;
  const ranked = [...groups].sort((a, b) => formatSupraSpaceGroupMentionLabel(b).length - formatSupraSpaceGroupMentionLabel(a).length);
  ranked.forEach(group => {
    const token = formatSupraSpaceGroupMention(group);
    mentionGroupAliases(group).forEach(alias => {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      next = next.replace(new RegExp(`(^|[^\\w@])@\\s*${escaped}(?=$|[^\\w])`, 'gi'), `$1${token}`);
    });
  });
  return next;
}

export function normalizeMentionGroupText(value: string | null | undefined): string {
  return (value || '')
    .normalize('NFKC')
    .replace(/['’]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase();
}

export function mentionGroupHandleFromName(name: string): string {
  return normalizeMentionGroupText(name).replace(/\s+/g, '-');
}

export function mentionGroupAliases(group: Pick<SupraSpaceMentionGroup, 'name' | 'handle'>): string[] {
  const aliases = new Set<string>();
  const name = (group.name || '').trim();
  const handle = (group.handle || '').trim().replace(/^@/, '');
  if (name) aliases.add(name);
  if (handle) aliases.add(handle);
  const compact = normalizeMentionGroupText(name).replace(/\s+/g, '');
  if (compact) aliases.add(compact);
  return [...aliases];
}

export function mentionGroupSearchScore(
  group: Pick<SupraSpaceMentionGroup, 'name' | 'handle'>,
  query: string | null | undefined,
): number | null {
  const needle = normalizeMentionGroupText(query);
  if (!needle) return 0;
  const haystacks = mentionGroupAliases(group).map(normalizeMentionGroupText).filter(Boolean);
  if (!haystacks.length) return null;
  if (haystacks.some(value => value === needle)) return 0;
  if (haystacks.some(value => value.startsWith(needle) || value.replace(/\s+/g, '').startsWith(needle.replace(/\s+/g, '')))) return 1;
  const needleTokens = needle.split(' ').filter(Boolean);
  const tokenMatch = haystacks.some(value => {
    const tokens = value.split(' ').filter(Boolean);
    return needleTokens.every(needleToken => tokens.some(token => token.startsWith(needleToken) || needleToken.startsWith(token)));
  });
  if (tokenMatch) return 2;
  if (haystacks.some(value => value.includes(needle) || value.replace(/\s+/g, '').includes(needle.replace(/\s+/g, '')))) return 3;
  return null;
}

export function filterMentionGroups<T extends Pick<SupraSpaceMentionGroup, 'name' | 'handle'>>(
  groups: T[],
  query: string | null | undefined,
): T[] {
  return groups
    .map((group, index) => ({ group, index, score: mentionGroupSearchScore(group, query) }))
    .filter((entry): entry is { group: T; index: number; score: number } => entry.score !== null)
    .sort((a, b) => a.score - b.score || a.group.name.localeCompare(b.group.name) || a.index - b.index)
    .map(entry => entry.group);
}

export function mentionGroupMemberNames(
  group: SupraSpaceMentionGroup,
  users: Array<{ _id: string; fullName?: string | null; username?: string | null }> = [],
): string[] {
  const byId = new Map(users.map(user => [user._id, user]));
  const fromMembers = (group.members || [])
    .map(member => (member.fullName || member.username || '').trim())
    .filter(Boolean);
  if (fromMembers.length) return fromMembers;
  return (group.memberIds || [])
    .map(id => {
      const user = byId.get(id);
      return (user?.fullName || user?.username || '').trim();
    })
    .filter(Boolean);
}

export function toMentionGroupSuggestion(
  group: SupraSpaceMentionGroup,
  users: Array<{ _id: string; fullName?: string | null; username?: string | null }> = [],
): MentionGroupSuggestion {
  const memberNames = mentionGroupMemberNames(group, users);
  const insertName = formatSupraSpaceGroupMention(group);
  return {
    id: `group:${group._id}`,
    kind: 'group',
    name: formatSupraSpaceGroupMentionLabel(group),
    fullName: group.name,
    handle: (group.handle || mentionGroupHandleFromName(group.name)).replace(/^@/, ''),
    memberNames,
  };
}

export function contentMentionsGroup(
  content: string | null | undefined,
  group: Pick<SupraSpaceMentionGroup, 'name' | 'handle'>,
): boolean {
  if (!content) return false;
  const mentionText = (content || '')
    .normalize('NFKC')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ');
  return mentionGroupAliases(group).some(alias => {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    return new RegExp(`(^|[^\\w@])@\\s*${escaped}(?=$|[^\\w])`, 'i').test(mentionText);
  });
}

export function userBelongsToMentionedGroup(
  content: string | null | undefined,
  userId: string | null | undefined,
  groups: SupraSpaceMentionGroup[],
): boolean {
  if (!userId) return false;
  return groups.some(group => (group.memberIds || []).includes(userId) && contentMentionsGroup(content, group));
}

export function canManageSupraSpaceMentionGroups(role?: string | null): boolean {
  const normalized = (role || '').trim().toLowerCase();
  return normalized === 'admin' || normalized === 'manager';
}

export function unwrapMentionGroupsPayload(payload: unknown): SupraSpaceMentionGroup[] {
  const root = payload as { data?: unknown } | unknown[] | null;
  const list = Array.isArray(root)
    ? root
    : Array.isArray((root as { data?: unknown })?.data)
      ? ((root as { data: unknown[] }).data)
      : Array.isArray((root as { data?: { groups?: unknown[] } })?.data?.groups)
        ? ((root as { data: { groups: unknown[] } }).data.groups)
        : [];
  return list.map(normalizeMentionGroup).filter((group): group is SupraSpaceMentionGroup => !!group);
}

export function normalizeMentionGroup(raw: unknown): SupraSpaceMentionGroup | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const id = String(value._id || value.id || '').trim();
  const name = String(value.name || '').trim();
  if (!id || !name) return null;
  const memberIds = Array.isArray(value.memberIds)
    ? value.memberIds.map(item => String(item)).filter(Boolean)
    : Array.isArray(value.members)
      ? value.members.map(item => String((item as { _id?: string; id?: string })?._id || (item as { id?: string })?.id || item)).filter(Boolean)
      : [];
  const members = Array.isArray(value.members)
    ? value.members
      .map(item => {
        if (!item || typeof item !== 'object') return null;
        const member = item as Record<string, unknown>;
        const memberId = String(member._id || member.id || '').trim();
        if (!memberId) return null;
        return {
          _id: memberId,
          fullName: typeof member.fullName === 'string' ? member.fullName : null,
          username: typeof member.username === 'string' ? member.username : null,
          avatar: typeof member.avatar === 'string' ? member.avatar : null,
        };
      })
      .filter((member): member is NonNullable<typeof member> => !!member)
    : undefined;
  return {
    _id: id,
    name,
    handle: typeof value.handle === 'string' ? value.handle : mentionGroupHandleFromName(name),
    description: typeof value.description === 'string' ? value.description : null,
    memberIds,
    members,
  };
}

/** Default REST paths. Align with docs/space-mention-groups-api.md when it lands. */
export const SUPRA_SPACE_MENTION_GROUPS_PATH = '/api/supraspace/mention-groups';
