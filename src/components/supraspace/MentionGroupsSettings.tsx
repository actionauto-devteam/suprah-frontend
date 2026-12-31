'use client';

import * as React from 'react';
import { Loader2, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { toast } from '@/lib/readable-toast';
import { canManageSupraSpaceMentionGroups, mentionGroupHandleFromName, mentionGroupMemberNames, type SupraSpaceMentionGroup } from '@/lib/supraspace-mention-groups';
import { useSupraSpaceMentionGroups } from '@/hooks/useSupraSpaceMentionGroups';

type TeamUser = { _id: string; fullName: string; username?: string };

function GroupEditor({
  initial,
  users,
  saving,
  onCancel,
  onSave,
}: {
  initial?: SupraSpaceMentionGroup;
  users: TeamUser[];
  saving: boolean;
  onCancel: () => void;
  onSave: (payload: { name: string; handle: string; memberIds: string[] }) => Promise<void>;
}) {
  const [name, setName] = React.useState(initial?.name || '');
  const [handle, setHandle] = React.useState(initial?.handle || '');
  const [memberIds, setMemberIds] = React.useState<string[]>(initial?.memberIds || []);
  const [memberSearch, setMemberSearch] = React.useState('');
  const [error, setError] = React.useState('');

  const filteredUsers = React.useMemo(() => {
    const query = memberSearch.trim().toLowerCase();
    if (!query) return users;
    return users.filter(user => `${user.fullName} ${user.username || ''}`.toLowerCase().includes(query));
  }, [memberSearch, users]);

  const toggleMember = (id: string) => {
    setMemberIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  };

  return (
    <div className="rounded-xl p-3" style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-1)' }}>
      <div className="flex items-center justify-between gap-2">
        <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{initial ? 'Edit mention group' : 'New mention group'}</p>
        <button type="button" onClick={onCancel} className="ss4-icon-btn h-7 w-7" aria-label="Cancel">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <label className="mt-3 block" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
        Group name
        <input
          value={name}
          onChange={event => {
            const next = event.target.value;
            setName(next);
            setHandle(current => (!initial && (!current || current === mentionGroupHandleFromName(name)) ? mentionGroupHandleFromName(next) : current));
          }}
          placeholder="e.g. Store Finance"
          className="mt-1 w-full rounded-lg px-3 py-2"
          style={{ fontSize: 13, background: 'var(--bg-elevated)', border: '1px solid var(--border-2)', color: 'var(--text-primary)' }}
        />
      </label>
      <label className="mt-2 block" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
        Mention handle
        <input
          value={handle}
          onChange={event => setHandle(event.target.value.replace(/^@/, ''))}
          placeholder="store-finance"
          className="mt-1 w-full rounded-lg px-3 py-2"
          style={{ fontSize: 13, background: 'var(--bg-elevated)', border: '1px solid var(--border-2)', color: 'var(--text-primary)' }}
        />
      </label>
      <label className="mt-2 block" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
        Members
        <input
          value={memberSearch}
          onChange={event => setMemberSearch(event.target.value)}
          placeholder="Search people"
          className="mt-1 w-full rounded-lg px-3 py-2"
          style={{ fontSize: 13, background: 'var(--bg-elevated)', border: '1px solid var(--border-2)', color: 'var(--text-primary)' }}
        />
      </label>
      <div className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-lg p-2" style={{ border: '1px solid var(--border-1)' }}>
        {filteredUsers.map(user => (
          <label key={user._id} className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1" style={{ fontSize: 12, color: 'var(--text-primary)' }}>
            <input type="checkbox" checked={memberIds.includes(user._id)} onChange={() => toggleMember(user._id)} />
            <span className="truncate">{user.fullName}</span>
          </label>
        ))}
        {filteredUsers.length === 0 && <p style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>No people match that search.</p>}
      </div>
      {error && <p className="mt-2" style={{ fontSize: 11, color: 'var(--danger, #ef4444)' }}>{error}</p>}
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="ss4-pill-btn h-8 px-3 text-xs">Cancel</button>
        <button
          type="button"
          disabled={saving}
          className="ss4-send-btn h-8 px-3 text-xs font-semibold"
          onClick={() => {
            if (!name.trim()) {
              setError('Group name is required.');
              return;
            }
            if (memberIds.length === 0) {
              setError('Add at least one person.');
              return;
            }
            setError('');
            void onSave({
              name: name.trim(),
              handle: (handle || mentionGroupHandleFromName(name)).trim(),
              memberIds,
            }).catch(() => setError('Could not save this group.'));
          }}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

export function MentionGroupsSettings({
  role,
  users,
}: {
  role?: string | null;
  users: TeamUser[];
}) {
  const canManage = canManageSupraSpaceMentionGroups(role);
  const { groups, loading, error, unavailable, createGroup, updateGroup, deleteGroup } = useSupraSpaceMentionGroups();
  const [creating, setCreating] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  if (!canManage) return null;

  return (
    <div className="mt-6">
      <span className="ss4-section-label inline-flex">Mention groups</span>
      <p className="mt-2" style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
        Named teams you can @mention in a chat, such as a store finance team. Typing @ then the group name notifies everyone in the group.
      </p>
      {unavailable && (
        <p className="mt-2 rounded-lg px-3 py-2" style={{ fontSize: 12, color: 'var(--text-secondary)', background: 'var(--bg-hover)' }}>
          Mention groups will be available after the matching backend update is released.
        </p>
      )}
      {error && <p className="mt-2" style={{ fontSize: 12, color: 'var(--danger, #ef4444)' }}>{error}</p>}
      <div className="mt-3 space-y-2">
        {loading && (
          <div className="flex items-center gap-2 py-3" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading groups…
          </div>
        )}
        {groups.map(group => (
          editingId === group._id ? (
            <GroupEditor
              key={group._id}
              initial={group}
              users={users}
              saving={saving}
              onCancel={() => setEditingId(null)}
              onSave={async payload => {
                setSaving(true);
                try {
                  await updateGroup(group._id, payload);
                  setEditingId(null);
                  toast.success('Mention group updated');
                } finally {
                  setSaving(false);
                }
              }}
            />
          ) : (
            <div key={group._id} className="flex items-start justify-between gap-2 rounded-xl px-3 py-2.5" style={{ border: '1px solid var(--border-1)' }}>
              <div className="min-w-0">
                <p className="truncate" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{group.name}</p>
                <p className="truncate" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>@{group.handle || mentionGroupHandleFromName(group.name)}</p>
                <p className="mt-0.5" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                  {mentionGroupMemberNames(group, users).join(', ') || `${group.memberIds.length} members`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" className="ss4-icon-btn h-8 w-8" title="Edit" onClick={() => { setCreating(false); setEditingId(group._id); }}>
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  className="ss4-icon-btn h-8 w-8"
                  title="Delete"
                  onClick={() => {
                    void deleteGroup(group._id).then(() => toast.success('Mention group deleted')).catch(() => toast.error('Could not delete this group.'));
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )
        ))}
        {!loading && groups.length === 0 && !creating && !unavailable && (
          <p className="py-2" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No mention groups yet.</p>
        )}
        {creating ? (
          <GroupEditor
            users={users}
            saving={saving}
            onCancel={() => setCreating(false)}
            onSave={async payload => {
              setSaving(true);
              try {
                await createGroup(payload);
                setCreating(false);
                toast.success('Mention group created');
              } finally {
                setSaving(false);
              }
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => { setEditingId(null); setCreating(true); }}
            className="ss4-pill-btn mt-1 inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold"
            disabled={unavailable}
          >
            <Plus className="h-3.5 w-3.5" /> New group
          </button>
        )}
      </div>
      <p className="mt-2 flex items-center gap-1.5" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
        <Users className="h-3 w-3" /> Only admins and managers can change these groups.
      </p>
    </div>
  );
}
