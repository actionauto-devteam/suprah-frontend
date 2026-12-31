'use client';

import * as React from 'react';
import Link from 'next/link';
import { Expand, ExternalLink, MessageCircle, MessagesSquare } from 'lucide-react';
import { LeadQuickViewPanel, LeadQuickViewSheet } from '@/components/leads/LeadQuickView';
import { ThreadPanel } from './ThreadPanel';
import { Button, LiveDot } from './ui';
import { cn } from '@/lib/deal-desk/format';
import {
  DEAL_CRM_UNLINKED_HINT,
  DEAL_CRM_UNLINKED_TITLE,
  dealCrmLeadHref,
} from '@/lib/deal-desk/crmConversation';
import type { DealMessage } from '@/lib/deal-desk/types';
import type { MentionPerson } from '@/lib/deal-desk/mentions';

type ConversationPane = 'thread' | 'crm';

/**
 * Link from the deal's conversation panel to the customer's full CRM conversation
 * (the Lead Inbox deep link, opened in a new tab so the deal stays open).
 * Hidden when the deal has no linked CRM lead.
 */
export function CustomerConversationLink({ leadId }: { leadId: string | null }) {
  if (!leadId) return null;
  return (
    <a
      href={dealCrmLeadHref(leadId)}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="deal-customer-conversation"
      title="Open the CRM conversation with this customer"
      className="inline-flex min-w-0 max-w-[9.75rem] items-center gap-1 text-xs font-medium text-emerald-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:max-w-[11.5rem] dark:text-emerald-400"
    >
      <span className="truncate">Customer conversation</span>
      <ExternalLink className="size-3 shrink-0" aria-hidden />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export function DealCrmChatButton({
  leadId,
  onOpen,
}: {
  leadId: string | null;
  onOpen: () => void;
}) {
  const disabled = !leadId;
  return (
    <Button
      variant="outline"
      icon={<MessageCircle className="size-4" />}
      disabled={disabled}
      onClick={onOpen}
      title={disabled ? DEAL_CRM_UNLINKED_HINT : 'Open the linked lead CRM conversation'}
      data-testid="deal-crm-chat"
    >
      <span className="hidden sm:inline">CRM Chat</span>
      <span className="sm:hidden">CRM</span>
    </Button>
  );
}

export function DealCrmConversationDrawer({
  leadId,
  open,
  onOpenChange,
}: {
  leadId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <LeadQuickViewSheet
      leadId={leadId}
      open={open && Boolean(leadId)}
      onOpenChange={onOpenChange}
      wide
      inboxHref={leadId ? dealCrmLeadHref(leadId) : undefined}
    />
  );
}

export function DealConversationPanel({
  dealId,
  leadId,
  messages,
  meId,
  onSent,
  typing,
  participants = [],
  className,
  onExpandCrm,
}: {
  dealId: string;
  leadId: string | null;
  messages: DealMessage[];
  meId?: string;
  onSent: (m: DealMessage) => void;
  typing?: { name: string; at: number } | null;
  participants?: MentionPerson[];
  className?: string;
  onExpandCrm: () => void;
}) {
  const [pane, setPane] = React.useState<ConversationPane>('thread');
  const crmReady = Boolean(leadId);

  React.useEffect(() => {
    if (!crmReady && pane === 'crm') setPane('thread');
  }, [crmReady, pane]);

  return (
    <div className={cn('flex min-h-0 flex-col', className)} data-testid="deal-conversation-panel">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-border/70 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-1" role="tablist" aria-label="Deal conversations">
          <PaneTab
            selected={pane === 'thread'}
            onClick={() => setPane('thread')}
            icon={<MessagesSquare className="size-3.5" />}
            testId="deal-thread-tab"
          >
            Deal Thread
          </PaneTab>
          <PaneTab
            selected={pane === 'crm'}
            onClick={() => crmReady && setPane('crm')}
            disabled={!crmReady}
            title={crmReady ? 'Customer SMS, email, and replies' : DEAL_CRM_UNLINKED_HINT}
            icon={<MessageCircle className="size-3.5" />}
            testId="deal-crm-conversation-tab"
          >
            CRM Conversation
          </PaneTab>
        </div>
        <div className="flex min-w-0 shrink items-center justify-end gap-1.5">
          <CustomerConversationLink leadId={leadId} />
          {pane === 'thread' ? <LiveDot className="text-emerald-500" /> : null}
          {pane === 'crm' && crmReady ? (
            <button
              type="button"
              onClick={onExpandCrm}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2.5 text-xs font-medium text-foreground transition hover:bg-muted"
              title="Open the full CRM conversation"
              data-testid="deal-crm-expand"
            >
              <Expand className="size-3.5" />
              Expand
            </button>
          ) : null}
        </div>
      </div>

      {pane === 'thread' ? (
        <ThreadPanel
          dealId={dealId}
          messages={messages}
          meId={meId}
          onSent={onSent}
          typing={typing}
          participants={participants}
          className="min-h-0 flex-1"
        />
      ) : crmReady && leadId ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-1.5 text-[11px] text-muted-foreground sm:px-4">
            <span>Customer conversation for the linked lead</span>
            <Link
              href={dealCrmLeadHref(leadId)}
              className="font-medium text-emerald-700 hover:underline dark:text-emerald-300"
              data-testid="deal-crm-open-lead"
            >
              Open lead
            </Link>
          </div>
          <LeadQuickViewPanel
            leadId={leadId}
            inboxHref={dealCrmLeadHref(leadId)}
            className="h-full min-h-0 flex-1 rounded-none border-0"
          />
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center" data-testid="deal-crm-unlinked">
          <div className="text-sm font-semibold">{DEAL_CRM_UNLINKED_TITLE}</div>
          <p className="max-w-xs text-sm text-muted-foreground">{DEAL_CRM_UNLINKED_HINT}</p>
        </div>
      )}
    </div>
  );
}

function PaneTab({
  selected,
  onClick,
  disabled,
  title,
  icon,
  testId,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  icon: React.ReactNode;
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      disabled={disabled}
      title={title}
      onClick={onClick}
      data-testid={testId}
      className={cn(
        'relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors',
        selected ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        disabled && 'cursor-not-allowed opacity-45 hover:bg-transparent hover:text-muted-foreground',
      )}
    >
      {icon}
      {children}
      {selected ? <span className="absolute inset-x-2 -bottom-2 h-0.5 rounded-full bg-emerald-500 shadow-[0_0_8px] shadow-emerald-500/60" /> : null}
    </button>
  );
}
