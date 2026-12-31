'use client';

import { loadSupraSpaceMessageTarget, revealSupraSpaceMessage, supraSpaceSearchExcerpt } from '@/lib/supraspace-message-navigation';

import * as React from 'react';
import { useMessageSearch } from '@/components/supraspace/useMessageSearch';
import { isAxiosError, type AxiosRequestConfig } from 'axios';
import { createMessageId, type ComposerDraft, type FailedSend } from '@/components/supraspace/composer/send-state';
import { reconcileSupraSpaceDelivery } from '@/components/supraspace/composer/delivery-reconciliation';
import { getSupraSpaceDeliveryFailureMessage, SUPRA_SPACE_DELIVERY_TIMEOUT_MS } from '@/components/supraspace/composer/delivery-feedback';
import { ComposerCounter } from '@/components/supraspace/composer/ComposerCounter';
import { createComposerMetrics } from '@/components/supraspace/composer/composer-metrics';
import { mergeMessages, reconcileMessage } from '@/components/supraspace/messages/message-state';
import { MessageTimeline } from '@/components/supraspace/messages/MessageTimeline';
import { UnreadMessagesDivider } from '@/components/supraspace/messages/UnreadMessagesDivider';
import { EventModal, PollModal } from '@/components/supraspace/ConversationCreationModals';
import { ThreadReportModal, type ThreadReportAction } from '@/components/supraspace/ThreadReportModal';
import { MessageSafetyActions } from '@/components/app-safety/MessageSafetyActions';
import { isSenderCurrentlyBlocked } from '@/lib/app-safety-runtime';
import { useIsNativeApp } from '@/components/mobile/useIsNativeApp';
import { useAppSafety } from '@/hooks/useAppSafety';
import { ManageMembersModal } from '@/components/supraspace/ManageMembersModal';
import { ConversationSettingsModal } from '@/components/supraspace/ConversationSettingsModal';
import { NotificationSettingsModal } from '@/components/supraspace/NotificationSettingsModal';
import { ActiveUsersModal } from '@/components/supraspace/ActiveUsersModal';
import { NewConversationModal } from '@/components/supraspace/NewConversationModal';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import {
  Search, Plus, Users, MessageSquare, Send, Paperclip, Home, User, Menu, ChevronRight,
  X, ChevronLeft, ChevronDown, Download, FileText,
  Loader2, CheckCheck, Hash, Reply, Trash2,
  AlertCircle,
  ArrowLeft, Radio, Bot, Video, Phone, Camera,
  Sun, Moon, Sparkles, SmilePlus,
  Smile, Pin, PinOff, Info, ImageIcon,
  Pencil, Check as CheckIcon,
  Mic, BarChart3, CalendarPlus, Archive, ArchiveRestore,
  UserPlus, UserMinus, Palette, Film, Wifi, Clock, MapPin, LogOut, Play, Pause,
  MoreHorizontal, MoreVertical, Copy, GripVertical, Link2, Star, MailOpen, Share2, Flag, Ban,
  Bell, VolumeX, EyeOff, Volume2, Settings as SettingsIcon,
  Bold, Italic, Underline, Strikethrough, List, ListOrdered, TextQuote, Code2, Table2, Type, ZoomIn, ZoomOut,
  ExternalLink, Maximize2,
  Folder,
} from 'lucide-react';
import EmojiPicker, { Theme as EmojiTheme, EmojiClickData } from 'emoji-picker-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,

} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api-client';
import { recoverCrmToken } from '@/lib/crm-token';
import { showShortStatusNotice } from '@/components/layout/SystemStatusBanner';
import { useAuth } from '@/providers/AuthProvider';
import { SSConversation, SSMessage, SSAttachment, SSLastReaction, PresenceMap, SSOnlineStatus } from '@/hooks/useSupraSpaceSocket';
import { PresenceAvatarDot } from '@/app/(dashboard)/team-pulse/_components/StatusDot';
import { S } from '@/app/(dashboard)/team-pulse/_components/team-pulse-constants';
import { useSupraSpaceMessenger, useSupraSpaceRealtime, SSSpace, type SSConv } from '@/context/SupraSpaceMessengerContext';
import { useTheme } from '@/context/ThemeContext';
import { cn, resolveImageUrl } from '@/lib/utils';
import { isSupraSpaceInstalled } from '@/lib/supraspace-install';
import { findSupraSpaceUnreadBoundary } from '@/lib/supraspace-unread-boundary';
import { visibleSupraSpaceMessages } from '@/lib/supraspace-visible-messages';
import { getSupraSpaceLatestReadReceiptMessageIds } from '@/lib/supraspace-read-receipts';
import { isSoundEnabled, setSoundEnabled } from '@/lib/notification-sound';
import { useCrmWebPush } from '@/hooks/useCrmWebPush';
import { unregisterStoredNativePush } from '@/lib/native-push-client';
import { CrmPushPrompt } from '@/components/crm/CrmPushPrompt';
import { SupraSpacePushStatus } from '@/components/supraspace/SupraSpacePushStatus';
import { HideInNativeApp } from '@/components/mobile/HideInNativeApp';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePersistentPromptDismissal } from '@/hooks/usePersistentPromptDismissal';

import { EmojiReactionPicker, MobileEmojiReactionSheet } from '@/components/supraspace/EmojiReactionPicker';
import { MDT_TZ, fmtTimeMDT, isTodayMDT, isYesterdayMDT, todayStrMDT } from '@/lib/timezone';
import { MountainTimeClock } from '@/components/layout/MountainTimeClock';
import { SupraSpaceLogo } from '@/components/supraspace/SupraSpaceLogo';
import { SupraSpaceDayRail } from '@/components/supraspace/SupraSpaceDayRail';
import { GrokChannelBadge } from '@/components/supraspace/GrokChannelBadge';
import { BotAuthorTag } from '@/components/supraspace/BotAuthorTag';
import { GrokChannelControl } from '@/components/supraspace/GrokChannelControl';
import { grokToggleErrorMessage, isBotMessageAuthor, isGrokEnabled, mergeConversationUpdate } from '@/lib/supraspace-grok';
import { getOperationalMessageKind, OperationalMessageCard, type OperationalMessageKind } from '@/components/supraspace/OperationalMessageCard';
import { InstallSupraSpaceButton, isRunningAsSupraSpaceStandalone } from '@/components/supraspace/InstallSupraSpaceButton';
import { AutrixHeaderButton } from '@/components/supra-leo-ai/AutrixHeaderButton';
import { SupraLeoAI } from '@/components/supra-leo-ai/SupraLeoAI';
import { containsSupraSpaceControlMarkup, supraSpaceMessageToPlainText, normalizeSupraSpaceBoldMarkerRuns, normalizeSupraSpaceExternalQuoteArtifacts, normalizeSupraSpaceLegacyMarkup, prepareSupraSpaceMarkupForDisplay, stripResidualSupraSpaceInlineControlMarkers, stripSupraSpaceControlMarkup } from '@/lib/supra-space-message-formatting';
import { getSupraSpaceConversationPreview, getSupraSpaceMessagePreviewText } from '@/lib/supra-space-conversation-preview';
import { getSupraSpaceClipboardSemanticClassFormatting, isSupraSpaceEditorPlaceholderBreak, keepSupraSpaceListMarkerOnSelectionEdit, scrollSupraSpaceEditorCaretIntoView, writeSupraSpaceMessageToClipboard, removeSupraSpaceInvisibleMarkersBeforeCaret, supraSpaceClipboardHeadingLooksBold, getSupraSpaceClipboardTextColor, getSupraSpaceSelectionClipboardData, hasSupraSpaceTextSelection, isSupraSpacePlainTextPasteShortcut, sanitizeSupraSpacePastedEditorHtml, stripSupraSpaceSemanticListMarker, supraSpaceClipboardTextLosesPlainText } from '@/lib/supra-space-rich-paste';
import { createSupraSpaceEditorTableHtml, parseSupraSpaceMarkdownTable, serializeSupraSpaceEditorTable, supraSpaceTablesToComparableText } from '@/lib/supra-space-tables';
import { findSupraSpaceMarkdownLink, isSafeSupraSpaceLinkHref, normalizeSupraSpaceSplitUrlFormatting, stripSupraSpaceMarkdownLinksToLabels, supraSpaceMarkdownToEditorInlineHtml } from '@/lib/supra-space-links';
import { renderSupraSpaceRichTextInline } from '@/components/supraspace/SupraSpaceRichTextInline';
import { mapSupraSpaceMarkupOutsideCode, supraSpaceMarkupToComparableText } from '@/lib/supra-space-rich-paste';
import { getSupraSpaceCacheUserIdFromToken, readSupraSpaceCache, writeSupraSpaceCache } from '@/lib/supraspace-cache';
import { PreSendMediaPreview } from '@/components/supraspace/PreSendMediaPreview';
import { AdaptiveAttachmentImage, getSupraSpaceImageFileDimensions } from '@/components/supraspace/AdaptiveAttachmentImage';
import { SeenBySummary } from '@/components/supraspace/SeenBySummary';
import { getSupraSpaceMessageTextSizeOptions, getSupraSpaceMessageTextStyle, type SupraSpaceMessageTextSize } from '@/lib/supraspace-message-text-size';
import { runSupraSpaceBulkOperation } from '@/lib/supraspace-bulk-operations';
import { filterSupraSpaceConversations, peopleWithoutDirectChat, recentSupraSpaceConversations, supraSpaceDirectChatSearchRank } from '@/lib/supraspace-conversation-search';
import { filterMentionGroups, mentionGroupAliases, mentionGroupMemberNames, serializeSupraSpaceGroupMentions, toMentionGroupSuggestion, unwrapSupraSpaceMentionTokens, userBelongsToMentionedGroup, type SupraSpaceMentionGroup } from '@/lib/supraspace-mention-groups';
import { useSupraSpaceMentionGroups } from '@/hooks/useSupraSpaceMentionGroups';
import { MentionGroupsSettings } from '@/components/supraspace/MentionGroupsSettings';
import type { SupraSpaceGroupMentionRender } from '@/components/supraspace/SupraSpaceRichTextInline';
import { createSupraSpaceVoiceRecordingIntent, getSupportedSupraSpaceVoiceMimeType, setSupraSpaceVoiceRecordingSendIntent, type SupraSpaceVoiceRecordingIntent } from '@/lib/supraspace-voice-recording';

const SS4_MAX_UPLOAD_FILES = 10;
const SS4_MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024;
const SS4_MAX_VIDEO_UPLOAD_SIZE_BYTES = 100 * 1024 * 1024;
const SS4_MAX_MESSAGE_CHARS = 10000;
const SS4_MESSAGE_LIMIT_WARNING_CHARS = 9500;
const SS4_MESSAGE_LIMIT_ERROR = 'Messages can be up to 10,000 characters. Send the rest in a new message.';
const SS4_MESSAGE_PAGE_SIZE = 40;
const SS4_CONVERSATION_PAGE_SIZE = 80;
const SS4_OPEN_BOTTOM_STABILIZATION_MS = 1200;
type RichTextFormat = 'bold' | 'italic' | 'underline' | 'strike' | 'list' | 'numbered' | 'quote' | 'code';
type PasteMode = 'formatted' | 'plain';

type SS4InlineTypingFormat = 'bold' | 'italic' | 'underline' | 'strike';
type SS4InlineTypingPreferences = Record<
  SS4InlineTypingFormat,
  boolean | null
>;

const EMPTY_MEMBERS_ARRAY: Array<{ _id: string; fullName: string; avatar?: string; displayNickname?: string }> = [];

function shallowEqualFlat<T extends Record<string, unknown>>(a: T, b: T): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every(k => a[k] === b[k as keyof T]);
}

function createSS4InlineTypingPreferences(): SS4InlineTypingPreferences {
  return {
    bold: null,
    italic: null,
    underline: null,
    strike: null,
  };
}

function ss4InlineCommandForFormat(
  format: SS4InlineTypingFormat,
): 'bold' | 'italic' | 'underline' | 'strikeThrough' {
  return format === 'strike' ? 'strikeThrough' : format;
}

type SS4FontFamilyId =
  | 'default'
  | 'arial'
  | 'aptos'
  | 'calibri'
  | 'georgia'
  | 'times'
  | 'verdana'
  | 'trebuchet'
  | 'tahoma'
  | 'courier';
type SS4FontSize = 10 | 12 | 14 | 16 | 18 | 20 | 24 | 28 | 32 | 36;

const SUPRASPACE_SUBDOMAIN = 'space.suprah-app.com';
const SUPRASPACE_SUBDOMAIN_URL = `https://${SUPRASPACE_SUBDOMAIN}/?install=1`;
const SUPRASPACE_MOBILE_INSTALL_GATE_DISMISSED_KEY = 'supraspace-mobile-install-gate-dismissed';
const SS4_UNREAD_COLOR_STORAGE_KEY = 'ss4_unread_dot_color';
const SS4_LAST_CONVERSATION_STORAGE_KEY = 'ss4_last_conversation_id';
const SS4_UNREAD_COLOR_CHANGED_EVENT = 'ss4_unread_color_changed';
const SS4_UNREAD_DOT_COLOR = '#3b82f6';
const SS4_UNREAD_COLOR_PRESETS = ['#3b82f6', '#ef4444', '#f59e0b', '#22c55e', '#a855f7', '#ec4899', '#ffffff'];

function isTextEntryElement(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  const target = element.closest('input, textarea, [contenteditable="true"]') as HTMLElement | null;
  if (!target) return false;
  const style = window.getComputedStyle(target);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  const rect = target.getBoundingClientRect();
  const viewportHeight = window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight || 0;
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < viewportHeight;
}

function isIOSLikeDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isMobileSupraSpaceViewport(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
}

function readSafeAreaInsetBottom(): number {
  if (typeof document === 'undefined' || !document.body) return 0;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;bottom:0;height:env(safe-area-inset-bottom,0px);width:1px;visibility:hidden;pointer-events:none;';
  document.body.appendChild(probe);
  const value = Math.round(probe.getBoundingClientRect().height || 0);
  probe.remove();
  return Number.isFinite(value) ? Math.max(0, Math.min(value, 40)) : 0;
}

function getUnreadDotColor(): string {
  if (typeof window === 'undefined') return SS4_UNREAD_DOT_COLOR;
  return localStorage.getItem(SS4_UNREAD_COLOR_STORAGE_KEY) || SS4_UNREAD_DOT_COLOR;
}

function setUnreadDotColor(color: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SS4_UNREAD_COLOR_STORAGE_KEY, color);
  window.dispatchEvent(new CustomEvent(SS4_UNREAD_COLOR_CHANGED_EVENT, { detail: color }));
}

function lastConversationStorageKey(userId?: string | null): string {
  const id = (userId || '').trim();
  return id ? `${SS4_LAST_CONVERSATION_STORAGE_KEY}:${id}` : SS4_LAST_CONVERSATION_STORAGE_KEY;
}

function getStoredSupraSpaceConversationId(userId?: string | null): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(lastConversationStorageKey(userId))
      || localStorage.getItem(SS4_LAST_CONVERSATION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function setStoredSupraSpaceConversationId(conversationId: string, userId?: string | null): void {
  if (typeof window === 'undefined') return;
  const id = conversationId.trim();
  if (!id) return;
  try {
    localStorage.setItem(SS4_LAST_CONVERSATION_STORAGE_KEY, id);
    if ((userId || '').trim()) localStorage.setItem(lastConversationStorageKey(userId), id);
  } catch { }
}

function clearStoredSupraSpaceConversationId(conversationId?: string | null, userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    [SS4_LAST_CONVERSATION_STORAGE_KEY, lastConversationStorageKey(userId)].forEach(key => {
      const current = localStorage.getItem(key);
      if (!conversationId || current === conversationId) localStorage.removeItem(key);
    });
  } catch { }
}

function clearSupraSpaceConversationParam(...keys: string[]): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  const params = keys.length ? keys : ['convId'];
  let changed = false;
  params.forEach(key => {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  });
  if (!changed) return;
  const next = `${url.pathname}${url.search}${url.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) window.history.replaceState(window.history.state, '', next);
}
const SS4_DEFAULT_FONT_FAMILY: SS4FontFamilyId = 'default';
const SS4_DEFAULT_FONT_SIZE: SS4FontSize = 16;
const SS4_FONT_FAMILIES: Array<{
  id: SS4FontFamilyId;
  label: string;
  css: string;
}> = [
  { id: 'default', label: 'Default', css: "'Geist', sans-serif" },
  { id: 'arial', label: 'Arial', css: 'Arial, Helvetica, sans-serif' },
  { id: 'aptos', label: 'Aptos', css: 'Aptos, Arial, sans-serif' },
  { id: 'calibri', label: 'Calibri', css: 'Calibri, Arial, sans-serif' },
  { id: 'georgia', label: 'Georgia', css: 'Georgia, serif' },
  { id: 'times', label: 'Times New Roman', css: "'Times New Roman', Times, serif" },
  { id: 'verdana', label: 'Verdana', css: 'Verdana, sans-serif' },
  { id: 'trebuchet', label: 'Trebuchet MS', css: "'Trebuchet MS', sans-serif" },
  { id: 'tahoma', label: 'Tahoma', css: 'Tahoma, sans-serif' },
  { id: 'courier', label: 'Courier New', css: "'Courier New', monospace" },
];
const SS4_FONT_SIZES: SS4FontSize[] = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36];

function ss4FontFamilyOption(id: SS4FontFamilyId) {
  return SS4_FONT_FAMILIES.find(option => option.id === id)
    || SS4_FONT_FAMILIES[0];
}

function ss4FontFamilyCss(id: SS4FontFamilyId): string {
  return ss4FontFamilyOption(id).css;
}

function ss4FontFamilyIdFromCss(value?: string | null): SS4FontFamilyId | null {
  const normalized = (value || '')
    .toLowerCase()
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return null;
  if (normalized.includes('courier')) return 'courier';
  if (normalized.includes('trebuchet')) return 'trebuchet';
  if (normalized.includes('times new roman') || normalized === 'times') return 'times';
  if (normalized.includes('georgia')) return 'georgia';
  if (normalized.includes('verdana')) return 'verdana';
  if (normalized.includes('tahoma')) return 'tahoma';
  if (normalized.includes('calibri')) return 'calibri';
  if (normalized.includes('aptos')) return 'aptos';
  if (normalized.includes('arial') || normalized.includes('helvetica')) return 'arial';
  if (normalized.includes('geist')) return 'default';
  return null;
}

function ss4FontSizeFromCss(value?: string | null): SS4FontSize | null {
  const raw = (value || '').trim().toLowerCase();
  if (!raw) return null;

  const numeric = Number.parseFloat(raw);
  if (!Number.isFinite(numeric)) return null;

  let pixels = numeric;
  if (raw.endsWith('pt')) pixels = numeric * (96 / 72);
  else if (raw.endsWith('em') || raw.endsWith('rem')) pixels = numeric * 16;
  else if (raw.endsWith('%')) pixels = (numeric / 100) * 16;

  return SS4_FONT_SIZES.reduce((closest, candidate) => (
    Math.abs(candidate - pixels) < Math.abs(closest - pixels)
      ? candidate
      : closest
  ), SS4_DEFAULT_FONT_SIZE);
}

function ss4FontSizeFromLegacyAttribute(value?: string | null): SS4FontSize | null {
  const legacy = Number.parseInt(value || '', 10);
  const mapping: Record<number, SS4FontSize> = {
    1: 10,
    2: 12,
    3: 16,
    4: 18,
    5: 24,
    6: 32,
    7: 36,
  };
  return mapping[legacy] || null;
}

function normalizeRichEditorFontSizeElements(
  root: HTMLElement | null,
  selectedSize: SS4FontSize,
): void {
  if (!root) return;

  root.querySelectorAll<HTMLElement>('font[size]').forEach(element => {
    const resolved = element.getAttribute('size') === '7'
      ? selectedSize
      : ss4FontSizeFromLegacyAttribute(element.getAttribute('size'));
    if (resolved) element.style.fontSize = `${resolved}px`;
    element.removeAttribute('size');
  });
}

function clampSupraSpaceMessageText(value: string, maxLength = SS4_MAX_MESSAGE_CHARS): string {
  const next = value.slice(0, Math.max(0, maxLength));
  return /[\uD800-\uDBFF]$/.test(next) ? next.slice(0, -1) : next;
}

function getContentEditableSelectionLength(root: HTMLElement): number {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return 0;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return 0;
  return range.toString().length;
}

function readSupraSpaceConversationPayload(payload: unknown) {
  if (Array.isArray(payload)) {
    return {
      conversations: payload as SSConversation[],
      hasMore: false,
      nextOffset: payload.length,
    };
  }

  const data = payload as { conversations?: unknown; hasMore?: unknown; nextOffset?: unknown } | null;
  const conversations = Array.isArray(data?.conversations) ? data.conversations as SSConversation[] : [];
  const nextOffset = typeof data?.nextOffset === 'number' ? data.nextOffset : conversations.length;

  return {
    conversations,
    hasMore: Boolean(data?.hasMore),
    nextOffset,
  };
}

function normalizeSupraSpaceConversation(conversation: SSConversation | SSConv): SSConversation {
  const fullConversation = conversation as SSConversation;
  return {
    ...fullConversation,
    admins: conversation.admins || [],
    members: conversation.members || [],
    createdBy: conversation.createdBy || '',
    theme: {
      accent: conversation.theme?.accent ?? null,
      bubble: fullConversation.theme?.bubble ?? null,
      wallpaper: fullConversation.theme?.wallpaper ?? null,
      emoji: conversation.theme?.emoji ?? null,
    },
  } as SSConversation;
}

function mergeSupraSpaceConversations(
  primary: Array<SSConversation | SSConv>,
  secondary: Array<SSConversation | SSConv> = [],
  viewerId?: string | null,
) {
  const byId = new Map<string, SSConversation>();
  secondary.forEach((conversation) => {
    if (conversation?._id) byId.set(conversation._id, normalizeSupraSpaceConversation(conversation));
  });
  primary.forEach((conversation) => {
    if (conversation?._id) byId.set(conversation._id, normalizeSupraSpaceConversation(conversation));
  });
  return sortSupraSpaceConversations(Array.from(byId.values()), viewerId);
}

function supraSpaceReactionAffectsViewer(reaction: SSLastReaction | null | undefined, viewerId?: string | null): boolean {
  if (!reaction || !viewerId) return false;
  // Do not promote a conversation just because the viewer reacted to it.
  return String(reaction.targetUserId) === viewerId;
}

function supraSpaceConversationActivityAt(conversation: SSConversation, viewerId?: string | null): number {
  const messageAt = new Date(conversation.lastMessageAt || conversation.lastMessage?.createdAt || 0).getTime();
  const reaction = conversation.lastReaction;
  if (!supraSpaceReactionAffectsViewer(reaction, viewerId)) return messageAt;
  return Math.max(messageAt, new Date(reaction?.createdAt || 0).getTime());
}

function sortSupraSpaceConversations(conversations: SSConversation[], viewerId?: string | null): SSConversation[] {
  return [...conversations].sort(
    (a, b) => supraSpaceConversationActivityAt(b, viewerId) - supraSpaceConversationActivityAt(a, viewerId),
  );
}

function insertPreselectedTypographyText(
  event: React.FormEvent<HTMLDivElement>,
  fontFamily: SS4FontFamilyId | null,
  fontSize: SS4FontSize | null,
  inlineFormats: SS4InlineTypingPreferences,
  color?: string | null,
  textOverride?: string,
): boolean {
  const inputEvent = event.nativeEvent as InputEvent;
  const inputText = textOverride ?? inputEvent.data;
  if (
    ![
      'insertText',
      'insertCompositionText',
      'insertReplacementText',
    ].includes(inputEvent.inputType)
    || !inputText
  ) {
    return false;
  }

  const normalizedColor = color
    ? color.toLowerCase()
    : null;
  const hasExplicitInlineChoice = Object.values(inlineFormats)
    .some(value => value !== null);
  const hasExplicitTypography = Boolean(
    fontFamily
    || fontSize
    || normalizedColor
    || hasExplicitInlineChoice,
  );
  if (!hasExplicitTypography) return false;

  const root = event.currentTarget;
  const selection = window.getSelection();
  if (!selection?.rangeCount) return false;

  const range = selection.getRangeAt(0);
  if (
    !root.contains(range.startContainer)
    || !root.contains(range.endContainer)
  ) {
    return false;
  }

  const anchorElement = range.startContainer instanceof HTMLElement
    ? range.startContainer
    : range.startContainer.parentElement;
  const activeTypingSpan = anchorElement?.closest<HTMLElement>(
    'span[data-ss4-typing-style="true"]',
  );

  const desiredFamily = fontFamily || '';
  const desiredSize = fontSize ? String(fontSize) : '';
  const desiredColor = normalizedColor || '';
  const desiredBold = inlineFormats.bold === null
    ? ''
    : String(inlineFormats.bold);
  const desiredItalic = inlineFormats.italic === null
    ? ''
    : String(inlineFormats.italic);
  const desiredUnderline = inlineFormats.underline === null
    ? ''
    : String(inlineFormats.underline);
  const desiredStrike = inlineFormats.strike === null
    ? ''
    : String(inlineFormats.strike);

  if (
    range.collapsed
    && activeTypingSpan
    && (activeTypingSpan.dataset.ss4FontFamily || '') === desiredFamily
    && (activeTypingSpan.dataset.ss4FontSize || '') === desiredSize
    && (activeTypingSpan.dataset.ss4TextColor || '') === desiredColor
    && (activeTypingSpan.dataset.ss4Bold || '') === desiredBold
    && (activeTypingSpan.dataset.ss4Italic || '') === desiredItalic
    && (activeTypingSpan.dataset.ss4Underline || '') === desiredUnderline
    && (activeTypingSpan.dataset.ss4Strike || '') === desiredStrike
  ) {
    // The caret is already inside the correct persistent formatting run.
    // Let the browser append the next character to that same span.
    return false;
  }

  event.preventDefault();
  range.deleteContents();

  const span = document.createElement('span');
  span.dataset.ss4TypingStyle = 'true';
  span.dataset.ss4FontFamily = desiredFamily;
  span.dataset.ss4FontSize = desiredSize;
  span.dataset.ss4TextColor = desiredColor;
  span.dataset.ss4Bold = desiredBold;
  span.dataset.ss4Italic = desiredItalic;
  span.dataset.ss4Underline = desiredUnderline;
  span.dataset.ss4Strike = desiredStrike;

  if (fontFamily) span.style.fontFamily = ss4FontFamilyCss(fontFamily);
  if (fontSize) span.style.fontSize = `${fontSize}px`;
  if (normalizedColor) span.style.color = normalizedColor;

  if (inlineFormats.bold !== null) {
    span.style.fontWeight = inlineFormats.bold ? '700' : '400';
  }
  if (inlineFormats.italic !== null) {
    span.style.fontStyle = inlineFormats.italic ? 'italic' : 'normal';
  }

  if (
    inlineFormats.underline !== null
    || inlineFormats.strike !== null
  ) {
    const decorations: string[] = [];
    if (inlineFormats.underline) decorations.push('underline');
    if (inlineFormats.strike) decorations.push('line-through');
    span.style.textDecorationLine = decorations.length
      ? decorations.join(' ')
      : 'none';
  }

  const textNode = document.createTextNode(inputText);
  span.appendChild(textNode);
  range.insertNode(span);
  range.setStart(textNode, textNode.data.length);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}


type SS4CaretFormattingSnapshot = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  boldExplicit: boolean;
  italicExplicit: boolean;
  underlineExplicit: boolean;
  strikeExplicit: boolean;
  fontFamily: SS4FontFamilyId;
  fontSize: SS4FontSize;
  color: string;
  fontFamilyExplicit: boolean;
  fontSizeExplicit: boolean;
  colorExplicit: boolean;
};

function ss4TypingPreferencesFromCaretSnapshot(
  caret: SS4CaretFormattingSnapshot | null,
): SS4InlineTypingPreferences {
  if (!caret) return createSS4InlineTypingPreferences();

  return {
    bold: caret.bold ? true : caret.boldExplicit ? false : null,
    italic: caret.italic ? true : caret.italicExplicit ? false : null,
    underline: caret.underline
      ? true
      : caret.underlineExplicit
        ? false
        : null,
    strike: caret.strike ? true : caret.strikeExplicit ? false : null,
  };
}

function getRichEditorCaretFormattingSnapshot(
  root: HTMLElement | null,
): SS4CaretFormattingSnapshot | null {
  if (!root) return null;

  const selection = window.getSelection();
  if (
    !selection
    || selection.rangeCount === 0
    || !selection.anchorNode
    || !root.contains(selection.anchorNode)
  ) {
    return null;
  }

  const anchorElement = selection.anchorNode instanceof HTMLElement
    ? selection.anchorNode
    : selection.anchorNode.parentElement;
  const effectiveElement = anchorElement && root.contains(anchorElement)
    ? anchorElement
    : root;

  const typingSpan = effectiveElement.closest<HTMLElement>(
    'span[data-ss4-typing-style="true"]',
  );

  const ancestors: HTMLElement[] = [];
  let current: HTMLElement | null = effectiveElement;
  while (current) {
    ancestors.push(current);
    if (current === root) break;
    current = current.parentElement;
  }

  const firstInlineStyle = (
    getter: (element: HTMLElement) => string | null | undefined,
  ): string | null => {
    for (const element of ancestors) {
      const value = getter(element)?.trim();
      if (value) return value;
    }
    return null;
  };

  const dataBoolean = (
    key: 'ss4Bold' | 'ss4Italic' | 'ss4Underline' | 'ss4Strike',
  ): boolean | null => {
    const raw = typingSpan?.dataset[key];
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return null;
  };

  const hasAncestorTag = (tags: string[]): boolean =>
    ancestors.some(element => tags.includes(element.tagName.toLowerCase()));

  const hasInlineWeight = ancestors.some(element => {
    const value = element.style.fontWeight.trim();
    return value === 'bold' || value === 'bolder' || Number.parseInt(value || '0', 10) >= 600;
  });
  const hasInlineItalic = ancestors.some(
    element => element.style.fontStyle.trim() === 'italic',
  );
  const hasInlineUnderline = ancestors.some(element => (
    `${element.style.textDecoration} ${element.style.textDecorationLine}`
      .toLowerCase()
      .includes('underline')
  ));
  const hasInlineStrike = ancestors.some(element => (
    `${element.style.textDecoration} ${element.style.textDecorationLine}`
      .toLowerCase()
      .includes('line-through')
  ));

  const boldData = dataBoolean('ss4Bold');
  const italicData = dataBoolean('ss4Italic');
  const underlineData = dataBoolean('ss4Underline');
  const strikeData = dataBoolean('ss4Strike');

  const bold = boldData ?? (
    hasAncestorTag(['b', 'strong'])
    || hasInlineWeight
  );
  const italic = italicData ?? (
    hasAncestorTag(['i', 'em'])
    || hasInlineItalic
    || document.queryCommandState('italic')
  );
  const underline = underlineData ?? (
    hasAncestorTag(['u'])
    || hasInlineUnderline
    || document.queryCommandState('underline')
  );
  const strike = strikeData ?? (
    hasAncestorTag(['s', 'strike', 'del'])
    || hasInlineStrike
    || document.queryCommandState('strikeThrough')
  );

  const explicitFontFamilyValue =
    typingSpan?.dataset.ss4FontFamily
    || firstInlineStyle(element =>
      element.style.fontFamily || element.getAttribute('face')
    );
  const explicitFontSizeValue =
    typingSpan?.dataset.ss4FontSize
    || firstInlineStyle(element =>
      element.style.fontSize || element.getAttribute('size')
    );
  const explicitColorValue =
    typingSpan?.dataset.ss4TextColor
    || firstInlineStyle(element =>
      element.style.color
      || element.style.getPropertyValue('-webkit-text-fill-color')
      || element.getAttribute('color')
    );

  const computed = window.getComputedStyle(effectiveElement);
  const queryFontFamily = String(
    document.queryCommandValue('fontName') || '',
  );
  const queryFontSize = String(
    document.queryCommandValue('fontSize') || '',
  );
  const queryColor = String(
    document.queryCommandValue('foreColor') || '',
  );

  const fontFamily =
    ss4FontFamilyIdFromCss(explicitFontFamilyValue)
    || ss4FontFamilyIdFromCss(queryFontFamily)
    || ss4FontFamilyIdFromCss(computed.fontFamily)
    || SS4_DEFAULT_FONT_FAMILY;

  const fontSize =
    ss4FontSizeFromCss(explicitFontSizeValue)
    || ss4FontSizeFromLegacyAttribute(explicitFontSizeValue)
    || ss4FontSizeFromLegacyAttribute(queryFontSize)
    || ss4FontSizeFromCss(computed.fontSize)
    || SS4_DEFAULT_FONT_SIZE;

  const color =
    cssColorToHex(explicitColorValue)
    || cssColorToHex(queryColor)
    || cssColorToHex(computed.color)
    || '#ffffff';

  return {
    bold,
    italic,
    underline,
    strike,
    boldExplicit: boldData !== null,
    italicExplicit: italicData !== null,
    underlineExplicit: underlineData !== null,
    strikeExplicit: strikeData !== null,
    fontFamily,
    fontSize,
    color,
    fontFamilyExplicit: Boolean(explicitFontFamilyValue),
    fontSizeExplicit: Boolean(explicitFontSizeValue),
    colorExplicit: Boolean(explicitColorValue),
  };
}

function insertTypingStyleCaretMarker(
  root: HTMLElement,
  fontFamily: SS4FontFamilyId | null,
  fontSize: SS4FontSize | null,
  inlineFormats: SS4InlineTypingPreferences,
  color?: string | null,
): boolean {
  const normalizedColor = color?.toLowerCase() || null;
  const hasExplicitInlineChoice = Object.values(inlineFormats).some(
    value => value !== null,
  );
  if (
    !fontFamily
    && !fontSize
    && !normalizedColor
    && !hasExplicitInlineChoice
  ) {
    return false;
  }

  const selection = window.getSelection();
  if (!selection?.rangeCount) return false;

  const liveRange = selection.getRangeAt(0);
  if (
    !root.contains(liveRange.startContainer)
    || !root.contains(liveRange.endContainer)
  ) {
    return false;
  }

  const anchorElement = liveRange.startContainer instanceof HTMLElement
    ? liveRange.startContainer
    : liveRange.startContainer.parentElement;
  const existingTypingSpan = anchorElement?.closest<HTMLElement>(
    'span[data-ss4-typing-style="true"]',
  );
  const existingSpanIsMarkerOnly = Boolean(
    existingTypingSpan
    && stripSupraSpaceTypingMarkers(existingTypingSpan.textContent || '').trim() === '',
  );

  let span: HTMLElement;
  let marker: Text;

  if (existingTypingSpan && existingSpanIsMarkerOnly) {
    span = existingTypingSpan;
    span.removeAttribute('style');
    marker = Array.from(span.childNodes)
      .find((node): node is Text => node.nodeType === Node.TEXT_NODE)
      || document.createTextNode('\u200B');

    if (!marker.parentNode) span.appendChild(marker);
    marker.data = '\u200B';
  } else {
    span = document.createElement('span');
    marker = document.createTextNode('\u200B');
    span.appendChild(marker);

    const insertionRange = liveRange.cloneRange();

    if (
      existingTypingSpan
      && existingTypingSpan.parentNode
      && liveRange.collapsed
    ) {
      const contentsRange = document.createRange();
      contentsRange.selectNodeContents(existingTypingSpan);
      const atEnd = liveRange.compareBoundaryPoints(
        Range.END_TO_END,
        contentsRange,
      ) === 0;

      if (atEnd) {
        insertionRange.setStartAfter(existingTypingSpan);
        insertionRange.collapse(true);
      }
    }

    insertionRange.insertNode(span);
  }

  span.dataset.ss4TypingStyle = 'true';
  span.dataset.ss4FontFamily = fontFamily || '';
  span.dataset.ss4FontSize = fontSize ? String(fontSize) : '';
  span.dataset.ss4TextColor = normalizedColor || '';
  span.dataset.ss4Bold = inlineFormats.bold === null
    ? ''
    : String(inlineFormats.bold);
  span.dataset.ss4Italic = inlineFormats.italic === null
    ? ''
    : String(inlineFormats.italic);
  span.dataset.ss4Underline = inlineFormats.underline === null
    ? ''
    : String(inlineFormats.underline);
  span.dataset.ss4Strike = inlineFormats.strike === null
    ? ''
    : String(inlineFormats.strike);

  if (fontFamily) span.style.fontFamily = ss4FontFamilyCss(fontFamily);
  if (fontSize) span.style.fontSize = `${fontSize}px`;
  if (normalizedColor) span.style.color = normalizedColor;

  if (inlineFormats.bold !== null) {
    span.style.fontWeight = inlineFormats.bold ? '700' : '400';
  }
  if (inlineFormats.italic !== null) {
    span.style.fontStyle = inlineFormats.italic ? 'italic' : 'normal';
  }

  if (
    inlineFormats.underline !== null
    || inlineFormats.strike !== null
  ) {
    const decorations: string[] = [];
    if (inlineFormats.underline) decorations.push('underline');
    if (inlineFormats.strike) decorations.push('line-through');
    span.style.textDecorationLine = decorations.length
      ? decorations.join(' ')
      : 'none';
  }

  const nextRange = document.createRange();
  nextRange.setStart(marker, marker.data.length);
  nextRange.collapse(true);
  selection.removeAllRanges();
  selection.addRange(nextRange);
  return true;
}

function insertSoftLineBreakWithCaretFormatting(
  root: HTMLElement,
  fontFamily: SS4FontFamilyId | null,
  fontSize: SS4FontSize | null,
  inlineFormats: SS4InlineTypingPreferences,
  color?: string | null,
): boolean {
  root.focus();

  const selection = window.getSelection();
  if (!selection?.rangeCount) return false;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return false;
  }

  range.deleteContents();
  const br = document.createElement('br');
  // Keep an intentional Shift+Enter distinguishable from a terminal <br>
  // WebKit inserts for an otherwise non-empty block. Edit drafts are rebuilt
  // as blocks, so without this marker the edit serializer can discard the
  // user's soft break when it sits at the end of a line.
  br.setAttribute('data-ss4-soft-break', 'true');
  range.insertNode(br);
  const boldAncestor = br.parentElement?.closest<HTMLElement>('strong, b');
  if (boldAncestor && root.contains(boldAncestor)) {
    const trailingRange = document.createRange();
    trailingRange.setStartAfter(br);
    trailingRange.setEnd(boldAncestor, boldAncestor.childNodes.length);
    if (!stripSupraSpaceTypingMarkers(trailingRange.toString()).trim()) {
      boldAncestor.parentNode?.insertBefore(br, boldAncestor.nextSibling);
      inlineFormats = { ...inlineFormats, bold: false };
    }
  }
  const typingSpan = br.parentElement?.closest<HTMLElement>(
    'span[data-ss4-typing-style="true"]',
  );
  if (
    typingSpan
    && typingSpan.parentNode
    && stripSupraSpaceTypingMarkers(typingSpan.textContent || '').trim() === ''
  ) {
    typingSpan.parentNode.insertBefore(br, typingSpan.nextSibling);
  }

  const nextRange = document.createRange();
  nextRange.setStartAfter(br);
  nextRange.collapse(true);
  selection.removeAllRanges();
  selection.addRange(nextRange);

  if (insertTypingStyleCaretMarker(
    root,
    fontFamily,
    fontSize,
    inlineFormats,
    color,
  )) return true;

  const marker = document.createElement('span');
  marker.setAttribute('data-ss4-caret-anchor', 'true');
  marker.append(document.createTextNode('\u200B'));
  nextRange.insertNode(marker);
  nextRange.setStartAfter(marker);
  nextRange.collapse(true);
  selection.removeAllRanges();
  selection.addRange(nextRange);
  return true;
}

function stripCopiedTextArtifacts(value: string): string {
  if (!value) return '';
  return value
    .replace(/[\uFFFC\uFFFD]/g, '')
    .replace(/[\u200B\u2060\uFEFF\u00AD]/g, '')
    .replace(/\\(["'“”‘’])/g, '$1');
}

function stripSupraSpaceTypingMarkers(value: string): string {
  return stripCopiedTextArtifacts(value);
}

function clipboardElementIsHidden(element: HTMLElement): boolean {
  const style = element.style;
  return Boolean(
    element.hidden
    || style.display === 'none'
    || style.visibility === 'hidden'
    || style.opacity === '0'
    || (element.tagName.toLowerCase() === 'input'
      && (element as HTMLInputElement).type === 'hidden')
  );
}

function clipboardControlValue(element: HTMLElement): string {
  const tag = element.tagName.toLowerCase();
  if (tag === 'input') return (element as HTMLInputElement).value || '';
  if (tag === 'textarea') return (element as HTMLTextAreaElement).value || '';
  if (tag === 'select') {
    const select = element as HTMLSelectElement;
    return select.selectedOptions?.[0]?.textContent || select.value || '';
  }
  return '';
}

function clipboardElementIsDecorativeMarker(element: HTMLElement): boolean {
  const className = String(element.className || '').toLowerCase();
  const rawStyle = (element.getAttribute('style') || '').toLowerCase();
  const text = (element.textContent || '')
    .replace(/[\u200B\u2060\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .trim();
  const markerOnly = /^(?:[-*+•·‣⁃◦▪▫●○■□◆◇–—✓✔☑→➤»›]|\d+[.)])$/u.test(text);

  return Boolean(
    element.hasAttribute('data-list-marker')
    || element.hasAttribute('data-marker')
    || className.includes('ss4-list-marker')
    || className.includes('list-marker')
    || className.includes('bullet-marker')
    || className.includes('ql-ui')
    || className.includes('mso-list-ignore')
    || rawStyle.includes('mso-list:ignore')
    || (element.getAttribute('aria-hidden') === 'true' && markerOnly)
  );
}

const CLIPBOARD_METADATA_TEXT_RE = /^(?:now|today|yesterday|\d{1,2}:\d{2}(?:\s?[ap]\.?m\.?)?|(?:mon|tue|wed|thu|fri|sat|sun)(?:day)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\.?\s+\d{1,2}(?:,\s*\d{4})?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)$/i;

function clipboardElementIsMetadata(element: HTMLElement): boolean {
  const tag = element.tagName.toLowerCase();
  const className = String(element.className || '').toLowerCase();
  const role = (element.getAttribute('role') || '').toLowerCase();
  const aria = (element.getAttribute('aria-label') || '').toLowerCase();
  const data = Array.from(element.attributes).map(attribute => `${attribute.name}=${attribute.value}`).join(' ').toLowerCase();
  const hasMetadataHint = tag === 'time'
    || element.hasAttribute('datetime')
    || /\b(?:timestamp|time|date|message-time|sent-at|created-at|metadata|meta)\b/.test(`${className} ${role} ${aria} ${data}`)
    || (className.includes('ss4-mono') && className.includes('tabular-nums'));
  if (!hasMetadataHint) return false;
  const text = stripCopiedTextArtifacts(element.textContent || '').replace(/\s+/g, ' ').trim();
  return !text || CLIPBOARD_METADATA_TEXT_RE.test(text);
}

function stripLeadingSemanticListMarker(root: HTMLElement, ordered: boolean): void {
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent || parent.closest('ul ul, ul ol, ol ul, ol ol')) {
          return NodeFilter.FILTER_REJECT;
        }
        return node.textContent?.trim()
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP;
      },
    },
  );

  const firstText = walker.nextNode() as Text | null;
  if (!firstText) return;
  firstText.data = stripSupraSpaceSemanticListMarker(firstText.data, ordered).replace(
    /^\s*(?:[-*+•·‣⁃◦▪▫●○■□◆◇–—✓✔☑→➤»›]|\d+[.)])\s+/u,
    '',
  );
}

const SS4_BULLET_GLYPHS = ['•', '◦', '▪'];
const SS4_LIST_INDENT_STEP = '  ';
function ss4BulletGlyphForDepth(depth: number): string {
  const i = ((depth % SS4_BULLET_GLYPHS.length) + SS4_BULLET_GLYPHS.length) % SS4_BULLET_GLYPHS.length;
  return SS4_BULLET_GLYPHS[i];
}
function ss4FindPriorNumberedSibling(value: string, lineStart: number, indentLen: number): number {
  const before = value.slice(0, Math.max(0, lineStart - 1));
  const lines = before.length ? before.split('\n') : [];
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (!l.trim()) continue;
    const m = l.match(/^(\s*)(\d+)\.(\s+)(.*)$/);
    if (!m) break;
    if (m[1].length === indentLen) return parseInt(m[2], 10);
    if (m[1].length < indentLen) break;
  }
  return 0;
}
const SS4_VIDEO_EXTENSIONS = new Set([
  '.mp4', '.mov', '.webm', '.m4v', '.avi', '.mkv', '.wmv', '.flv', '.3gp', '.mpeg', '.mpg', '.ogv',
]);
const SS4_IMAGE_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif', '.bmp', '.tif', '.tiff', '.avif',
]);
const SS4_PASTED_ATTACHMENT_EXTENSIONS = new Set([
  ...SS4_IMAGE_EXTENSIONS,
  ...SS4_VIDEO_EXTENSIONS,
  '.pdf',
]);
const SS4_MEDIA_EXTENSION_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.bmp': 'image/bmp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.m4v': 'video/x-m4v',
  '.avi': 'video/x-msvideo',
  '.mkv': 'video/x-matroska',
  '.wmv': 'video/x-ms-wmv',
  '.flv': 'video/x-flv',
  '.3gp': 'video/3gpp',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
  '.ogv': 'video/ogg',
  '.pdf': 'application/pdf',
};
const SS4_CLIPBOARD_TYPE_MIME: Record<string, string> = {
  'public.mpeg-4': 'video/mp4',
  'public.movie': 'video/quicktime',
  'public.video': 'video/quicktime',
  'com.apple.quicktime-movie': 'video/quicktime',
  'com.apple.m4v-video': 'video/x-m4v',
  'public.avi': 'video/x-msvideo',
  'public.mpeg': 'video/mpeg',
  'public.3gpp': 'video/3gpp',
  'public.jpeg': 'image/jpeg',
  'public.jpg': 'image/jpeg',
  'public.png': 'image/png',
  'public.gif': 'image/gif',
  'com.compuserve.gif': 'image/gif',
  'public.heic': 'image/heic',
  'public.heif': 'image/heif',
};
const SS4_MIME_EXTENSION_PREFERENCE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'image/bmp': '.bmp',
  'image/tiff': '.tiff',
  'image/avif': '.avif',
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/x-quicktime': '.mov',
  'video/webm': '.webm',
  'video/x-m4v': '.m4v',
  'video/x-msvideo': '.avi',
  'video/x-matroska': '.mkv',
  'video/x-ms-wmv': '.wmv',
  'video/x-flv': '.flv',
  'video/3gpp': '.3gp',
  'video/mpeg': '.mpeg',
  'video/ogg': '.ogv',
  'application/pdf': '.pdf',
};
const SS4_MEDIA_INPUT_ACCEPT = 'image/*,video/*';
const SS4_VIDEO_INPUT_ACCEPT = 'video/*';
const SS4_REACTIONS = [
  '\u{1f44d}', '\u{2764}\u{fe0f}', '\u{1f602}', '\u{1f62e}', '\u{1f622}', '\u{1f64f}',
  '\u{1f525}', '\u{1f389}', '\u{1f44f}', '\u{1f60d}', '\u{1f914}', '\u{1f440}',
  '\u{1f4af}', '\u{1f64c}', '\u{1f60e}', '\u{1f480}',
];
const GIPHY_FALLBACK_KEY = process.env.NEXT_PUBLIC_GIPHY_API_KEY || '';
const SS4_TEXT_COLORS = ['#ffffff', '#f87171', '#fb923c', '#facc15', '#34d399', '#60a5fa', '#a78bfa', '#f472b6'];
const SS4_MORE_TEXT_COLORS = [
  '#ffffff', '#f3f4f6', '#94a3b8', '#64748b', '#111827',
  '#ef4444', '#f87171', '#fb7185', '#f97316', '#fb923c',
  '#f59e0b', '#facc15', '#84cc16', '#22c55e', '#34d399',
  '#14b8a6', '#06b6d4', '#38bdf8', '#3b82f6', '#60a5fa',
  '#6366f1', '#818cf8', '#8b5cf6', '#a78bfa', '#d946ef',
  '#f472b6', '#ec4899', '#be185d',
];
const SS4_MOBILE_TEXT_COLORS = [
  { value: '#ffffff', swatch: '#ffffff', label: 'White' },
  { value: '#ef4444', swatch: '#ef4444', label: 'Red' },
  { value: '#3b82f6', swatch: '#3b82f6', label: 'Blue' },
  { value: '#22c55e', swatch: '#22c55e', label: 'Green' },
  { value: '#facc15', swatch: '#facc15', label: 'Yellow' },
  { value: '#94a3b8', swatch: '#94a3b8', label: 'Gray' },
];


if (typeof document !== 'undefined') {
  let link = document.getElementById('ss4-fonts') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = 'ss4-fonts';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500&family=Cabinet+Grotesk:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(link);
  }

  let s = document.getElementById('supraspace-page-styles') as HTMLStyleElement | null;
  if (!s) {
    s = document.createElement('style');
    s.id = 'supraspace-page-styles';
    document.head.appendChild(s);
  }
  s.textContent = `
    .ss4[data-theme="dark"] {
      --bg-base:#0e0f11; --bg-elevated:#141618; --bg-overlay:#1a1d21;
      --bg-hover:rgba(255,255,255,0.04); --bg-active:rgba(255,255,255,0.07); --bg-subtle:rgba(255,255,255,0.03);
      --surface-1:#1e2126; --surface-2:#252a31; --surface-3:#2d3340;
      --border-1:rgba(255,255,255,0.06); --border-2:rgba(255,255,255,0.10); --border-3:rgba(255,255,255,0.14);
      --accent:#16a34a; --accent-muted:rgba(22,163,74,0.15); --accent-hover:#22c55e; --accent-text:#5fe0a0;
      --positive:#34c97d; --positive-muted:rgba(52,201,125,0.12); --warning:#f0a855; --warning-text:#f0a855; --danger:#f05c5c; --danger-muted:rgba(240,92,92,0.12);
      --text-primary:rgba(255,255,255,0.92); --text-secondary:rgba(255,255,255,0.52); --text-tertiary:rgba(255,255,255,0.28); --text-disabled:rgba(255,255,255,0.16);
      --bubble-own-bg:linear-gradient(145deg,#15803d,#16a34a); --bubble-own-shadow:0 4px 20px rgba(22,163,74,0.25);
      --bubble-other-bg:var(--surface-2); --bubble-other-border:var(--border-2);
      --sidebar-bg:#111316; --sidebar-border:rgba(255,255,255,0.055);
      --input-bg:var(--surface-1); --input-border:var(--border-2); --input-focus:rgba(22,163,74,0.35);
      --scrollbar:rgba(255,255,255,0.07);
      --editor-caret:#f8fafc;
      --shadow-sm:0 1px 3px rgba(0,0,0,0.4),0 1px 2px rgba(0,0,0,0.3);
      --shadow-md:0 4px 16px rgba(0,0,0,0.5),0 2px 6px rgba(0,0,0,0.3);
      --shadow-lg:0 20px 60px rgba(0,0,0,0.7),0 8px 24px rgba(0,0,0,0.4);
      --wallpaper:none;
    }
    .ss4[data-theme="light"] {
      --bg-base:#f4f5f7; --bg-elevated:#ffffff; --bg-overlay:#f9fafb;
      --bg-hover:rgba(0,0,0,0.03); --bg-active:rgba(22,163,74,0.08); --bg-subtle:rgba(0,0,0,0.02);
      --surface-1:#ffffff; --surface-2:#f4f5f7; --surface-3:#eaecf0;
      --border-1:rgba(0,0,0,0.06); --border-2:rgba(0,0,0,0.09); --border-3:rgba(0,0,0,0.14);
      --accent:#15803d; --accent-muted:rgba(21,128,61,0.1); --accent-hover:#166534; --accent-text:#15803d;
      --positive:#22b060; --positive-muted:rgba(34,176,96,0.1); --warning:#e0922a; --warning-text:#a16207; --danger:#dc3545; --danger-muted:rgba(220,53,69,0.08);
      --text-primary:#111827; --text-secondary:#4b5563; --text-tertiary:#64748b; --text-disabled:#6b7280;
      --bubble-own-bg:linear-gradient(145deg,#15803d,#16a34a); --bubble-own-shadow:0 3px 14px rgba(21,128,61,0.22);
      --bubble-other-bg:#ffffff; --bubble-other-border:rgba(0,0,0,0.09);
      --sidebar-bg:#ffffff; --sidebar-border:rgba(0,0,0,0.08);
      --input-bg:#ffffff; --input-border:rgba(0,0,0,0.1); --input-focus:rgba(21,128,61,0.3);
      --scrollbar:rgba(0,0,0,0.1);
      --editor-caret:#111827;
      --shadow-sm:0 1px 3px rgba(0,0,0,0.08),0 1px 2px rgba(0,0,0,0.06);
      --shadow-md:0 4px 16px rgba(0,0,0,0.1),0 2px 6px rgba(0,0,0,0.06);
      --shadow-lg:0 20px 60px rgba(0,0,0,0.2),0 8px 24px rgba(0,0,0,0.1);
      --wallpaper:none;
    }
    .ss4 { font-family:'Geist',-apple-system,BlinkMacSystemFont,sans-serif; background:var(--bg-base); color:var(--text-primary); -webkit-font-smoothing:antialiased; -moz-osx-font-smoothing:grayscale; }
    .ss4-display { font-family:'Cabinet Grotesk',sans-serif; }
    .ss4-mono { font-family:'Geist Mono',monospace; }
    .ss4-topbar { background:var(--bg-elevated); border-bottom:1px solid var(--border-1); }
    .ss4-sidebar { background:var(--sidebar-bg); border-right:1px solid var(--sidebar-border); }
    .ss4-conv { border-radius:10px; cursor:pointer; transition:box-shadow .15s ease; position:relative; }
    .ss4-conv:hover { background:var(--bg-hover); }
    .ss4-conv-active { background:rgba(22,163,74,0.18)!important; }
    .ss4-conv-name { color:var(--text-primary); }
    .ss4-conv-preview { color:var(--text-secondary); }
    .ss4-context-menu [data-slot="dropdown-menu-item"]:is(:focus,[data-highlighted]) { background:var(--bg-hover); }
    .ss4-context-menu [data-slot="dropdown-menu-item"][data-disabled] { opacity:1; color:var(--text-tertiary); }
    .ss4-conv-active::before { content:''; position:absolute; left:0; top:50%; transform:translateY(-50%); height:60%; width:3px; background:var(--accent); border-radius:0 3px 3px 0; }
    /* Standalone-app mobile card look for conversation rows — only applied
       via ss4-conv--card (set when isStandaloneApp), so desktop's plain list
       rows are untouched. */
    .ss4-conv--card { margin:0 0 8px; padding:12px!important; border-radius:16px; border:1px solid var(--border-1); background:var(--bg-subtle); box-shadow:0 1px 2px rgba(0,0,0,0.12); }
    .ss4-conv--card:hover { background:var(--bg-hover); }
    /* Pinned no longer gets its own tint — it read as a permanent "selected"
       highlight even after opening a different conversation, since it looked
       identical to ss4-conv-active's tint; the pin icon in the row already
       says "pinned" on its own. Only unread and truly-active state get a
       tinted card now — bg-blue-500/5 is a Tailwind utility applied inline
       via cn(), but ss4-conv--card's own background wins the cascade (its
       CSS is injected after Tailwind's stylesheet), so it needs its own rule
       here to actually show through. */
    .ss4-conv--card.ss4-conv--unread { background:rgba(22,163,74,0.08); border-color:rgba(22,163,74,0.22); }
    .ss4-conv--card.ss4-conv-active { border-color:var(--accent); }
    .ss4-conv--card.ss4-conv-active::before { display:none; }
    .ss4-search-input { background:var(--input-bg); border:1px solid var(--input-border); color:var(--text-primary); border-radius:8px; transition:border-color .15s ease,box-shadow .15s ease; }
    .ss4-search-input::placeholder { color:var(--text-tertiary); }
    .ss4-search-input:focus { outline:none; border-color:var(--accent); box-shadow:0 0 0 3px var(--input-focus); }
    .ss4-search-icon { color:var(--text-tertiary); }
    .ss4-search-field .ss4-search-input { height:44px; border-radius:16px; padding-left:46px; padding-right:42px; font-size:15px; background:color-mix(in srgb,var(--input-bg) 86%,var(--bg-hover)); border-color:var(--border-2); box-shadow:inset 0 1px 0 rgba(255,255,255,0.03); transition:background-color .15s ease,border-color .15s ease,box-shadow .15s ease,color .15s ease; }
    .ss4-search-field .ss4-search-input::placeholder { color:var(--text-tertiary); opacity:.95; }
    .ss4-search-field .ss4-search-icon { left:16px; width:18px; height:18px; color:var(--text-tertiary); transition:color .15s ease; pointer-events:none; }
    .ss4-search-field:hover .ss4-search-input { background:var(--bg-hover); border-color:var(--border-3); }
    .ss4-search-field:focus-within .ss4-search-input { background:var(--bg-base); border-color:var(--accent); box-shadow:0 0 0 3px var(--input-focus),inset 0 1px 0 rgba(255,255,255,0.04); }
    .ss4-search-field:focus-within .ss4-search-icon { color:var(--accent); }
    .ss4-search-clear { background:transparent; color:var(--text-tertiary); transition:background-color .15s ease,color .15s ease; }
    .ss4-search-clear:hover { background:var(--bg-hover); color:var(--text-primary); }
    .ss4-chat-header { background:var(--bg-elevated); border-bottom:1px solid var(--border-1); }
    .ss4-bubble-own { background:var(--bubble-own-bg); box-shadow:var(--bubble-own-shadow); color:#fff; border-radius:18px 18px 4px 18px; }
    .ss4-bubble-other { background:var(--bubble-other-bg); border:1px solid var(--bubble-other-border); color:var(--text-primary); border-radius:18px 18px 18px 4px; box-shadow:var(--shadow-sm); }
    .ss4[data-theme="light"] .ss4-bubble-other .ss4-readable-light-color { color:var(--text-primary)!important; }
    .ss4[data-theme="dark"] .ss4-readable-dark-color { color:var(--text-primary)!important; }
    .ss4-msg-column { width:fit-content; max-width:min(72%,42rem); }
    .ss4-msg-bubble { width:100%; max-width:100%; overflow:hidden; font-size:16px; line-height:1.66; }
    .ss4-rich-edit { white-space:pre-wrap; }
    .ss4-rich-edit,
    .ss4-composer-editor {
      caret-color:var(--editor-caret)!important;
    }
    .ss4-bubble-own .ss4-rich-edit {
      caret-color:#ffffff!important;
    }
    .ss4-rich-edit ul,
    .ss4-rich-edit ol {
      display:block!important;
      margin:.45rem 0!important;
      padding-left:1.55rem!important;
      list-style-position:outside!important;
      white-space:normal;
    }
    .ss4-rich-edit ul { list-style-type:disc!important; }
    .ss4-rich-edit ol { list-style-type:decimal!important; }
    .ss4-rich-edit ul ul { list-style-type:circle!important; }
    .ss4-rich-edit ul ul ul { list-style-type:square!important; }
    .ss4-rich-edit li {
      display:list-item!important;
      margin:.18rem 0!important;
      padding-left:.12rem;
      white-space:pre-wrap;
    }
    .ss4-rich-edit blockquote {
      display:block;
      margin:.45rem 0!important;
      padding:.45rem .7rem!important;
      border-left:3px solid rgba(255,255,255,.72);
      border-radius:0 8px 8px 0;
      background:rgba(0,0,0,.14);
      font-style:italic;
      white-space:pre-wrap;
    }
    .ss4-rich-edit blockquote:empty::before {
      content:'Quote';
      opacity:.55;
      pointer-events:none;
    }
    .ss4-rich-edit code,
    .ss4-rich-edit font[face*="mono" i] {
      display:inline;
      padding:.08rem .3rem;
      border-radius:5px;
      background:rgba(0,0,0,.2);
      font-family:'Geist Mono',monospace!important;
    }
    .ss4-list { display:flex; flex-direction:column; gap:0; margin:.18em 0 .32em; padding:0; list-style:none; }
    .ss4-list-item { display:flex; align-items:flex-start; gap:7px; margin:0; padding:0; list-style:none; }
    .ss4-list-marker { width:1em; flex:0 0 1em; text-align:center; line-height:1.66; }
    .ss4-list-marker-num { width:auto; min-width:1.35em; flex-basis:auto; text-align:right; }
    .ss4-blockquote { display:block; margin:.5em 0; padding:.46em .72em; border-left:3px solid rgba(255,255,255,.72); border-radius:0 8px 8px 0; background:rgba(0,0,0,.14); line-height:1.66; font-style:italic; }
    .ss4-codeblock { display:block; margin:.5em 0; padding:.62em .74em; border-radius:8px; background:rgba(0,0,0,.18); overflow-x:auto; line-height:1.58; }
    .ss4-codeblock code { font-family:'Geist Mono',monospace!important; font-size:.9em; }
    .ss4-input-wrap { background:var(--input-bg); border:1.5px solid var(--input-border); border-radius:14px; transition:border-color .18s ease,box-shadow .18s ease; flex-shrink:0; }
    .ss4-input-wrap:focus-within { border-color:var(--accent); box-shadow:0 0 0 3px var(--input-focus); }
    .ss4-composer-main { display:flex!important; flex-direction:column; width:100%; max-width:100%; min-width:0; }
    .ss4-composer-pill { display:flex; align-items:flex-end; gap:8px; min-width:0; cursor:text; }
    .ss4-composer-pill .ss4-composer-editor { display:block; flex:1 1 0%; min-width:0; width:auto; max-width:100%; overflow-x:hidden; overflow-wrap:anywhere; word-break:break-word; -webkit-user-select:text; user-select:text; }
    .ss4-composer-editor { cursor:text; height:auto!important; }
    .ss4-composer-pill button { cursor:pointer; }
    .ss4-mobile-leading,.ss4-mobile-trailing,.ss4-mobile-emoji { display:none!important; }
    .ss4-desktop-toolbar { display:flex!important; }
    .ss4-send-btn { background:var(--accent); color:#fff; border-radius:10px; transition:all .15s ease; box-shadow:0 2px 8px rgba(22,163,74,0.3); }
    .ss4-send-btn:hover:not(:disabled) { background:var(--accent-hover); transform:translateY(-1px); box-shadow:0 4px 16px rgba(22,163,74,0.4); }
    .ss4-send-btn:disabled { background:var(--surface-2); box-shadow:none; cursor:not-allowed; }
    .ss4-icon-btn { border-radius:8px; color:var(--text-tertiary); transition:all .15s ease; display:flex; align-items:center; justify-content:center; }
    .ss4-icon-btn:hover { background:var(--bg-hover); color:var(--text-primary); }
    .ss4-icon-btn:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
    .ss4-pill-btn { border-radius:8px; border:1px solid var(--border-2); background:var(--bg-hover); color:var(--text-secondary); transition:all .15s ease; }
    .ss4-pill-btn:hover { background:var(--bg-active); border-color:var(--border-3); color:var(--text-primary); }
    .ss4-settings-row { border-radius:10px; margin:0 -8px; padding-left:8px; padding-right:8px; transition:background .15s ease; }
    .ss4-settings-row:hover { background:var(--bg-hover); }
    .ss4-settings-action { border-radius:999px; background:var(--accent-muted); color:var(--accent-text); border:1px solid transparent; font-weight:700; transition:all .15s ease; }
    .ss4-settings-action:hover { background:var(--accent); color:#fff; }
    .ss4-settings-action:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
    .ss4-settings-swatch { transition:transform .15s ease,box-shadow .15s ease; cursor:pointer; }
    .ss4-settings-swatch:hover { transform:scale(1.08); }
    .ss4-settings-swatch:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
    .ss4-video-btn { background:rgba(22,163,74,0.1); border:1px solid rgba(22,163,74,0.2); color:var(--accent-text); border-radius:8px; transition:all .15s ease; }
    .ss4-video-btn:hover { background:rgba(22,163,74,0.18); border-color:rgba(22,163,74,0.35); }
    .ss4-ai-btn { background:linear-gradient(135deg,rgba(120,80,220,0.12),rgba(22,163,74,0.08)); border:1px solid rgba(150,100,240,0.2); color:#b49dff; border-radius:8px; transition:all .15s ease; position:relative; overflow:hidden; }
    .ss4-ai-btn:hover { border-color:rgba(150,100,240,0.4); box-shadow:0 0 16px rgba(120,80,220,0.15); }
    @keyframes ss4-shimmer { 0%{background-position:-200% center;} 100%{background-position:200% center;} }
    .ss4-ai-text { background:linear-gradient(90deg,#b49dff 0%,#5fe0a0 40%,#c4a0ff 70%,#b49dff 100%); background-size:200% auto; -webkit-background-clip:text; -webkit-text-fill-color:transparent; background-clip:text; animation:ss4-shimmer 3s linear infinite; }
    .ss4-reply-bar { background:var(--accent-muted); border:1px solid rgba(22,163,74,0.2); border-left:3px solid var(--accent); border-radius:10px; }
    .ss4-overlay { background:rgba(0,0,0,0.6); backdrop-filter:blur(12px); -webkit-backdrop-filter:blur(12px); }
    .ss4-modal { background:var(--bg-elevated); border:1px solid var(--border-2); border-radius:16px; box-shadow:var(--shadow-lg); }
    .ss4-ava-accent { background:linear-gradient(140deg,#166534,#16a34a); }
    .ss4-ava-purple { background:linear-gradient(140deg,#7038c0,#9b6fd6); }
    .ss4-ava-teal { background:linear-gradient(140deg,#0e7c6a,#22b060); }
    @keyframes ss4-dot-bounce { 0%,80%,100%{transform:translateY(0);opacity:.4;} 40%{transform:translateY(-4px);opacity:1;} }
    .ss4-typing-dot { animation:ss4-dot-bounce 1.4s ease-in-out infinite; }
    .ss4-msg-actions { background:var(--bg-elevated); border:1px solid var(--border-2); border-radius:10px; box-shadow:var(--shadow-md); }
    @keyframes ss4-action-pop { from{opacity:0;transform:translateY(6px) scale(.92);} to{opacity:1;transform:translateY(0) scale(1);} }
    .ss4-msg-actions-pop { animation:ss4-action-pop .16s cubic-bezier(.2,.8,.2,1) both; }
    @keyframes ss4-mobile-sheet-in { from{opacity:0;transform:translateY(18px);} to{opacity:1;transform:translateY(0);} }
    @keyframes ss4-mobile-pop-in { from{opacity:0;transform:translateY(8px) scale(.96);} to{opacity:1;transform:translateY(0) scale(1);} }
    .ss4-mention-highlight { background:var(--accent-muted,rgba(22,163,74,0.09)); border-left:2px solid var(--accent); padding-left:6px; border-radius:4px; }
    /* Composer's own visual confirmation that an @mention was actually
       inserted — matches renderMessageContent's styling for the same token
       once sent, so what you see while typing is what it'll look like. */
    /* !important: confirmed via prod DevTools that --accent-text resolves
       correctly (#2e7fff) but a differently-ordered CSS rule in the
       production build's optimized/reordered stylesheet chunk was still
       winning and painting the chip near-white — dev's unoptimized CSS
       preserves source order so it never showed there. Not relying on
       cascade order anymore. */
    .ss4-mention-chip { color:var(--accent-text) !important; font-weight:700 !important; }
    .ss4-section-label { display:inline-flex; align-items:center; padding:3px 8px; border-radius:999px; background:var(--bg-subtle); border:1px solid var(--border-1); font-size:10px; letter-spacing:.12em; text-transform:uppercase; color:var(--text-secondary); font-weight:700; }
    .ss4-filter-pill { height:26px!important; padding:0 10px!important; font-size:10.5px!important; line-height:1; }
    .ss4-scroll { -webkit-overflow-scrolling:touch; overscroll-behavior-y:contain; touch-action:pan-y; }
    .ss4-scroll::-webkit-scrollbar { width:4px; }
    .ss4-scroll::-webkit-scrollbar-track { background:transparent; }
    .ss4-scroll::-webkit-scrollbar-thumb { background:var(--scrollbar); border-radius:4px; }
    .ss4-date-line { height:1px; background:var(--border-1); }
    .ss4-date-chip { background:var(--surface-2); border:1px solid var(--border-1); border-radius:20px; color:var(--text-tertiary); font-size:11px; padding:3px 12px; white-space:nowrap; }
.ss4-tab-bar {
  background: rgba(127, 127, 127, 0.08);
  border-radius: 8px;
  padding: 3px;
}

.ss4-tab {
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.03em;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    box-shadow 0.15s ease;
  color: var(--text-primary, #18181b);
}

.ss4-tab:hover {
  color: var(--text-primary, #18181b);
  background: rgba(127, 127, 127, 0.1);
}

.ss4-tab-active {
  background: var(--accent);
  color: #fff !important;
  box-shadow: 0 2px 8px rgba(22, 163, 74, 0.35);
}
    .ss4-logo-mark { background:linear-gradient(140deg,#15803d,#16a34a); box-shadow:0 0 0 1px rgba(22,163,74,0.32),0 4px 16px rgba(22,163,74,0.28); border-radius:10px; }
    .ss4-new-btn { background:rgba(22,163,74,0.15); border:1px solid rgba(22,163,74,0.25); border-radius:8px; color:var(--accent-text); transition:all .15s ease; }
    .ss4-new-btn:hover { background:rgba(22,163,74,0.25); }
    .ss4-theme-btn { background:var(--bg-hover); border:1px solid var(--border-2); border-radius:8px; color:var(--text-tertiary); transition:all .15s ease; }
    .ss4-theme-btn:hover { color:var(--text-primary); border-color:var(--border-3); }
    .ss4[data-theme="dark"] .ss4-theme-btn { color:rgba(255,255,255,0.78); }
    .ss4-file-own { background:rgba(0,0,0,0.2); border:1px solid rgba(255,255,255,0.12); border-radius:10px; }
    .ss4-file-other { background:var(--surface-2); border:1px solid var(--border-1); border-radius:10px; }
    .ss4-badge { background:var(--accent); color:#fff; font-size:9px; font-weight:700; border-radius:10px; min-width:16px; height:16px; line-height:16px; padding:0 4px; text-align:center; }
    .ss4-msg-enter { -webkit-touch-callout:default; -webkit-user-select:text; user-select:text; }
    .ss4-copyable-text { -webkit-user-select:text; user-select:text; cursor:text; line-height:inherit; }
    .ss4-empty-icon { background:var(--accent-muted); border:1px dashed rgba(22,163,74,0.25); border-radius:16px; }
    .ss4-divider { height:1px; background:var(--border-1); }
    .ss4-reaction-chip { display:inline-flex; align-items:center; gap:3px; padding:1px 7px; border-radius:999px; border:1px solid var(--border-2); background:var(--bg-hover); font-size:11px; cursor:pointer; transition:all .12s ease; }
    .ss4-reaction-chip:hover { border-color:var(--accent); }
    .ss4-reaction-mine { border-color:var(--accent); background:var(--accent-muted); color:var(--accent-text); }
    .ss4-react-pop { background:var(--bg-elevated); border:1px solid var(--border-2); border-radius:999px; box-shadow:var(--shadow-md); padding:4px; display:flex; gap:2px; }
    .ss4-react-pop button { font-size:18px; line-height:1; padding:3px 5px; border-radius:8px; transition:transform .12s ease,background .12s ease; }
    .ss4-react-pop button:hover { transform:scale(1.25); background:var(--bg-hover); }
    .ss4-card { background:var(--bubble-other-bg); border:1px solid var(--bubble-other-border); border-radius:14px; box-shadow:var(--shadow-sm); }
    .ss4-poll-opt { position:relative; overflow:hidden; border:1px solid var(--border-2); border-radius:10px; cursor:pointer; transition:border-color .12s ease; }
    .ss4-poll-opt:hover { border-color:var(--accent); }
    .ss4-poll-fill { position:absolute; left:0; top:0; bottom:0; background:var(--accent-muted); transition:width .35s ease; }
    .ss4-voice-bar { display:flex; align-items:center; gap:10px; padding:8px 12px; border-radius:14px; }
    @media (max-width:767px) {
      .ss4 input, .ss4 textarea { font-size:16px !important; }
      .ss4-chat-header { min-height:60px; gap:8px!important; padding:10px 12px!important; }
      .ss4-msg-column { max-width:min(80%,22rem); }
      .ss4-msg-bubble { font-size:var(--ss4-message-font-size,16px) !important; line-height:1.5 !important; }
      .ss4-msg-sender { font-size:12px !important; }
      .ss4-msg-actions { border-radius:18px!important; padding:5px!important; gap:3px!important; box-shadow:0 10px 30px rgba(0,0,0,.48)!important; }
      .ss4-msg-actions .ss4-action-emoji,
      .ss4-msg-actions .ss4-action-btn { height:36px!important; width:36px!important; font-size:20px!important; border-radius:13px!important; }
      .ss4-msg-actions .ss4-action-btn svg { height:18px!important; width:18px!important; }
      .ss4-msg-actions .ss4-action-divider { height:22px!important; margin-left:3px!important; margin-right:3px!important; }
      .ss4-mobile-no-select,
      .ss4-mobile-no-select .ss4-copyable-text,
      .ss4-mobile-no-select .ss4-msg-bubble {
        -webkit-touch-callout:none!important;
        -webkit-user-select:none!important;
        user-select:none!important;
      }
      .ss4-mobile-no-select .ss4-rich-edit[contenteditable="true"] {
        -webkit-touch-callout:default!important;
        -webkit-user-select:text!important;
        user-select:text!important;
      }
      .ss4-date-chip { font-size:12px; }
      .ss4-composer-editor { font-size:16px !important; line-height:1.5 !important; min-height:30px; height:auto!important; }
      .ss4-composer-placeholder { font-size:16px !important; top:1px; }
      .ss4-input-wrap { border:0; background:transparent; box-shadow:none; }
      .ss4-input-wrap:focus-within { box-shadow:none; }
      .ss4-mobile-composer-shell { display:flex; align-items:center; gap:10px; padding:4px 0; }
      .ss4-mobile-round-action { height:44px; width:44px; border-radius:999px; flex-shrink:0; background:var(--bubble-other-bg); color:var(--text-primary); display:flex; align-items:center; justify-content:center; transition:transform .12s ease,background-color .12s ease; }
      .ss4-mobile-round-action:active, .ss4-mobile-send:active { transform:scale(.94); }
      .ss4-composer-main { display:grid!important; grid-template-columns:44px minmax(0,1fr) auto; align-items:end; gap:8px; width:100%; max-width:100%; min-width:0; padding:4px 0; }
      .ss4-mobile-leading,.ss4-mobile-trailing,.ss4-mobile-emoji { display:flex!important; align-items:center; justify-content:center; }
      .ss4-mobile-leading { position:relative; }
      .ss4-mobile-trailing { gap:4px; min-width:0; color:var(--text-primary); flex-shrink:0; }
      .ss4-composer-pill { min-height:44px; width:100%; max-width:100%; align-items:center; border-radius:24px; padding:8px 8px 8px 16px; background:var(--bubble-other-bg); min-width:0; overflow:hidden; }
      .ss4-composer-pill .ss4-composer-placeholder { left:16px; top:50%; transform:translateY(-50%); }
      .ss4-composer-pill .ss4-composer-editor { flex:1 1 0%; min-width:0; min-height:24px; max-height:96px; padding:0 !important; }
      .ss4-mobile-emoji { flex:0 0 32px; width:32px; min-width:32px; }
      .ss4-mobile-format-trigger { flex:0 0 28px; width:28px; min-width:28px; height:28px; border-radius:999px; color:var(--text-secondary); display:flex; align-items:center; justify-content:center; }
      .ss4-mobile-format-trigger[aria-pressed="true"] { background:var(--bg-hover); color:var(--accent); }
      .ss4-mobile-media-action { height:40px; width:34px; flex-shrink:0; border-radius:999px; }
      .ss4-mobile-emoji-sheet .EmojiPickerReact {
        width:100% !important; height:100% !important; max-width:100% !important; border:none !important; border-radius:0 !important;
        --epr-bg-color:var(--bg-elevated); --epr-dark-bg-color:var(--bg-elevated);
        --epr-category-label-bg-color:var(--bg-elevated); --epr-dark-category-label-bg-color:var(--bg-elevated);
        --epr-text-color:var(--text-primary); --epr-dark-text-color:var(--text-primary);
        --epr-category-label-text-color:var(--text-tertiary);
        --epr-category-icon-active-color:var(--accent); --epr-dark-category-icon-active-color:var(--accent);
        --epr-highlight-color:var(--accent); --epr-dark-highlight-color:var(--accent);
        --epr-hover-bg-color:var(--bg-hover); --epr-dark-hover-bg-color:var(--bg-hover);
        --epr-focus-bg-color:var(--bg-hover); --epr-dark-focus-bg-color:var(--bg-hover);
        --epr-search-input-bg-color:var(--input-bg); --epr-dark-search-input-bg-color:var(--input-bg);
        --epr-search-input-bg-color-active:var(--input-bg); --epr-dark-search-input-bg-color-active:var(--input-bg);
        --epr-search-input-text-color:var(--text-primary);
        --epr-search-border-color:var(--accent); --epr-dark-picker-border-color:transparent;
        --epr-picker-border-color:transparent;
      }
      .ss4-mobile-send { height:44px; width:44px; border-radius:999px; flex-shrink:0; background:var(--accent); color:white; display:flex; align-items:center; justify-content:center; transition:transform .12s ease,background-color .12s ease; }
      .ss4-mobile-format-toolbar { display:flex; align-items:center; gap:8px; height:50px; margin:0 -1px; padding:0 8px; background:var(--bg-elevated); border-top:1px solid var(--border-1); border-bottom:1px solid var(--border-1); overflow-x:auto; overscroll-behavior-x:contain; scrollbar-width:none; }
      .ss4-mobile-format-toolbar::-webkit-scrollbar { display:none; }
      .ss4-mobile-format-btn { height:42px; min-width:36px; border-radius:10px; color:var(--text-secondary); display:flex; align-items:center; justify-content:center; flex-shrink:0; }
      .ss4-mobile-format-btn svg { height:18px; width:18px; }
      .ss4-mobile-format-divider { height:24px; width:1px; flex-shrink:0; background:var(--border-1); }
      .ss4-mobile-format-color-pop { display:flex; align-items:center; gap:8px; flex:0 0 auto; height:42px; padding:0 2px; }
      .ss4-mobile-color-swatch { position:relative; height:24px; width:24px; min-width:24px; border-radius:999px; display:flex; align-items:center; justify-content:center; border:0; box-shadow:0 0 0 1px rgba(255,255,255,0.28); }
      .ss4-mobile-color-swatch[aria-pressed="true"] { box-shadow:0 0 0 2px var(--bg-elevated),0 0 0 4px rgba(255,255,255,0.72); }
      .ss4-mobile-color-swatch svg { height:16px; width:16px; }
      .ss4-chat-composer-dock { transform:translateZ(0); will-change:transform; backface-visibility:hidden; }
      .ss4-chat-messages { overscroll-behavior-y:contain; scroll-padding-bottom:calc(var(--ss4-composer-height, 76px) + 12px); }
      .ss4-chat-composer-dock { background:var(--bg-base); border-top:1px solid var(--border-1); }
      .ss4-desktop-toolbar { display:none!important; }
      .ss4-conv { gap:12px; padding-top:10px; padding-bottom:10px; }
      .ss4-section-label { font-size:11px; letter-spacing:.08em; }
      .ss4-sidebar .ss4-search-input { height:38px; font-size:16px !important; }
      .ss4-sidebar .ss4-search-field .ss4-search-input { height:44px; font-size:16px !important; }
    }
    @media (max-width:767px) and (hover:none) and (pointer:coarse) {
      .ss4-conv-name { font-size:16px !important; line-height:1.25 !important; }
      .ss4-conv-preview { font-size:14px !important; line-height:1.35 !important; }
      .ss4-conv-time { font-size:12px !important; }
    }
    @media (min-width:768px) {
      .ss4-mobile-composer-shell { display:none; }
    }
    .ss4-msg-column > :has(.ss4-message-table-wrap) { max-width:100%; }
    .ss4-message-table-wrap { max-width:100%; margin:.45rem 0; overflow-x:auto; border:1px solid var(--border-2); border-radius:.55rem; }
    .ss4-message-table { width:max-content; min-width:100%; border-collapse:collapse; font-size:.82em; }
    .ss4-message-table th, .ss4-message-table td { min-width:5rem; padding:.42rem .55rem; border:1px solid var(--border-2); text-align:left; vertical-align:top; }
    .ss4-message-table th { background:var(--bg-hover); font-weight:700; }
  `;
}

const ini = (n: string) => (n || '?').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
const fmtTime = (d: string) => fmtTimeMDT(d);
function fmtDate(d: string) {
  const date = new Date(d);
  if (isTodayMDT(date)) return 'Today';
  if (isYesterdayMDT(date)) return 'Yesterday';
  const dayKey = (value: Date) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: MDT_TZ,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(value);
    const valueFor = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(part => part.type === type)?.value || 0);
    return Date.UTC(valueFor('year'), valueFor('month') - 1, valueFor('day'));
  };
  const days = Math.floor((dayKey(new Date()) - dayKey(date)) / 86400000);
  if (days < 7) return date.toLocaleDateString('en-US', { weekday: 'long', timeZone: MDT_TZ });
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: MDT_TZ });
}
function fmtRelative(d?: string, now = Date.now()) {
  if (!d) return '';
  try {
    const diff = now - new Date(d).getTime();
    if (diff < 60_000) return 'now';
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`;
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: MDT_TZ });
  } catch { return ''; }
}
const fmtSize = (b: number) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`;
const fmtDuration = (s: number) => {
  const m = Math.floor(s / 60); const ss = Math.floor(s % 60);
  return `${m}:${ss.toString().padStart(2, '0')}`;
};

function cssColorToHex(color: string | null | undefined): string | null {
  if (!color) return null;

  const raw = color.trim().toLowerCase();
  if (!raw || raw === 'transparent') return null;

  const namedColors: Record<string, string> = {
    black: '#000000',
    white: '#ffffff',
    red: '#ff0000',
    green: '#008000',
    blue: '#0000ff',
    yellow: '#ffff00',
    orange: '#ffa500',
    purple: '#800080',
    pink: '#ffc0cb',
    gray: '#808080',
    grey: '#808080',
    brown: '#a52a2a',
    cyan: '#00ffff',
    magenta: '#ff00ff',
  };
  if (namedColors[raw]) return namedColors[raw];

  const hexMatch = raw.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i)?.[1];
  if (hexMatch) {
    const expanded = hexMatch.length <= 4
      ? hexMatch.split('').map(character => character + character).join('')
      : hexMatch;
    const alpha = expanded.length === 8
      ? Number.parseInt(expanded.slice(6, 8), 16)
      : 255;

    if (alpha === 0) return null;
    return `#${expanded.slice(0, 6)}`.toLowerCase();
  }

  const rgbMatch = raw.match(
    /^rgba?\(\s*([+-]?(?:\d*\.?\d+)%?)\s*(?:,|\s)\s*([+-]?(?:\d*\.?\d+)%?)\s*(?:,|\s)\s*([+-]?(?:\d*\.?\d+)%?)(?:\s*(?:\/|,)\s*([+-]?(?:\d*\.?\d+)%?))?\s*\)$/i,
  );
  if (!rgbMatch) return null;

  const parseChannel = (value: string): number => {
    const numeric = Number.parseFloat(value);
    const resolved = value.endsWith('%') ? (numeric / 100) * 255 : numeric;
    return Math.max(0, Math.min(255, Math.round(resolved)));
  };

  const parseAlpha = (value?: string): number => {
    if (!value) return 1;
    const numeric = Number.parseFloat(value);
    return Math.max(
      0,
      Math.min(1, value.endsWith('%') ? numeric / 100 : numeric),
    );
  };

  if (parseAlpha(rgbMatch[4]) === 0) return null;

  return `#${rgbMatch.slice(1, 4)
    .map(parseChannel)
    .map(value => value.toString(16).padStart(2, '0'))
    .join('')}`;
}

function getCopiedElementVisibleText(element: HTMLElement): string {
  const tag = element.tagName.toLowerCase();
  if (tag === 'input') {
    const input = element as HTMLInputElement;
    if (input.type === 'hidden') return '';
    return input.value || element.getAttribute('value') || '';
  }
  if (tag === 'textarea') {
    const textarea = element as HTMLTextAreaElement;
    return textarea.value || element.getAttribute('value') || element.textContent || '';
  }
  if (tag === 'select') {
    const select = element as HTMLSelectElement;
    return select.selectedOptions?.[0]?.textContent || select.value || '';
  }
  // Empty metadata-only elements are not visible copied text. Returning
  // data-label/data-text here can insert UI labels that the user never selected.
  return '';
}

function getActiveSelectionColor(root: HTMLElement): string {
  const commandColor = cssColorToHex(String(document.queryCommandValue('foreColor') || ''));
  if (commandColor && SS4_MORE_TEXT_COLORS.includes(commandColor)) return commandColor;

  const selection = window.getSelection();
  const node = selection?.anchorNode;
  const element = node?.nodeType === Node.ELEMENT_NODE ? node as HTMLElement : node?.parentElement;
  if (element && root.contains(element)) {
    const computedColor = cssColorToHex(window.getComputedStyle(element).color);
    if (computedColor && SS4_MORE_TEXT_COLORS.includes(computedColor)) return computedColor;
  }

  return '#ffffff';
}


function getRichEditorSelectionRange(root: HTMLElement, savedRange: Range | null): Range {
  const currentSelection = window.getSelection();
  const hasSavedSelection = Boolean(
    savedRange
    && root.contains(savedRange.startContainer)
    && root.contains(savedRange.endContainer),
  );
  if (currentSelection?.rangeCount) {
    const currentRange = currentSelection.getRangeAt(0);
    if (
      root.contains(currentRange.startContainer)
      && root.contains(currentRange.endContainer)
    ) {
      // Native selects can collapse the live editor range while their menu is
      // open. Keep the pre-toolbar highlighted range for the formatting action.
      if (currentRange.collapsed && hasSavedSelection && !savedRange!.collapsed) {
        return savedRange!.cloneRange();
      }
      return currentRange.cloneRange();
    }
  }

  if (hasSavedSelection) {
    return savedRange!.cloneRange();
  }

  const fallbackRange = document.createRange();
  fallbackRange.selectNodeContents(root);
  fallbackRange.collapse(false);
  return fallbackRange;
}

function executeRichEditorCommandPreservingSelection(
  root: HTMLElement,
  savedRange: Range | null,
  command: () => void,
  options: { normalizeListExit?: boolean } = {},
): Range | null {
  const sourceRange = getRichEditorSelectionRange(root, savedRange);
  const selection = window.getSelection();
  if (!selection) return null;

  const createTextBookmark = (range: Range) => {
    const startProbe = document.createRange();
    startProbe.selectNodeContents(root);
    startProbe.setEnd(range.startContainer, range.startOffset);

    const endProbe = document.createRange();
    endProbe.selectNodeContents(root);
    endProbe.setEnd(range.endContainer, range.endOffset);

    return {
      start: startProbe.toString().length,
      end: endProbe.toString().length,
      collapsed: range.collapsed,
    };
  };

  const restoreTextBookmark = (
    bookmark: { start: number; end: number; collapsed: boolean },
  ): Range | null => {
    const textNodes: Text[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

    let current = walker.nextNode();
    while (current) {
      const node = current as Text;
      const parent = node.parentElement;
      if (
        node.data
        && !parent?.closest('[data-rich-editor-selection-marker]')
      ) {
        textNodes.push(node);
      }
      current = walker.nextNode();
    }

    if (!textNodes.length) {
      const fallback = document.createRange();
      fallback.selectNodeContents(root);
      fallback.collapse(false);
      selection.removeAllRanges();
      selection.addRange(fallback);
      return fallback.cloneRange();
    }

    const locate = (target: number) => {
      let consumed = 0;

      for (let index = 0; index < textNodes.length; index += 1) {
        const node = textNodes[index];
        const nextConsumed = consumed + node.data.length;

        if (target < nextConsumed) {
          return {
            node,
            offset: Math.max(0, target - consumed),
          };
        }

        if (target === nextConsumed) {
          const nextNode = textNodes[index + 1];
          return nextNode
            ? { node: nextNode, offset: 0 }
            : { node, offset: node.data.length };
        }

        consumed = nextConsumed;
      }

      const lastNode = textNodes[textNodes.length - 1];
      return { node: lastNode, offset: lastNode.data.length };
    };

    const start = locate(bookmark.start);
    const end = bookmark.collapsed
      ? start
      : locate(Math.max(bookmark.start, bookmark.end));

    const restored = document.createRange();
    restored.setStart(start.node, start.offset);
    restored.setEnd(end.node, end.offset);

    selection.removeAllRanges();
    selection.addRange(restored);
    return restored.cloneRange();
  };

  const isVisuallyEmpty = (element: Element): boolean => {
    const visibleText = (element.textContent || '')
      .replace(/[\u200B\u2060]/g, '')
      .trim();

    return (
      !visibleText
      && !element.querySelector(
        'img,video,audio,canvas,svg,input,textarea,button,a[href]',
      )
    );
  };

  const removeLeadingPhantomBlocks = () => {
    // Remove any legacy temporary markers left by an interrupted command.
    root
      .querySelectorAll('[data-rich-editor-selection-marker]')
      .forEach(node => node.remove());

    while (
      root.firstChild?.nodeType === Node.TEXT_NODE
      && !(root.firstChild.textContent || '').trim()
    ) {
      root.firstChild.remove();
    }

    let firstElement = root.firstElementChild;

    while (
      firstElement
      && root.children.length > 1
      && ['DIV', 'P'].includes(firstElement.tagName)
      && isVisuallyEmpty(firstElement)
    ) {
      firstElement.remove();
      firstElement = root.firstElementChild;
    }

    if (
      firstElement
      && ['UL', 'OL'].includes(firstElement.tagName)
    ) {
      let firstItem = firstElement.firstElementChild;

      while (
        firstItem
        && firstElement.children.length > 1
        && firstItem.tagName === 'LI'
        && isVisuallyEmpty(firstItem)
      ) {
        firstItem.remove();
        firstItem = firstElement.firstElementChild;
      }
    }

    firstElement = root.firstElementChild;
    if (
      firstElement
      && root.children.length > 1
      && ['UL', 'OL'].includes(firstElement.tagName)
      && isVisuallyEmpty(firstElement)
    ) {
      firstElement.remove();
    }
  };

  const bookmark = createTextBookmark(sourceRange);

  root.focus();
  selection.removeAllRanges();
  selection.addRange(sourceRange);

  command();
  removeLeadingPhantomBlocks();

  if (options.normalizeListExit) {
    normalizeRichEditorListExitArtifacts(root);
  }

  return restoreTextBookmark(bookmark);
}


function applyTextColorToRichEditorSelection(root: HTMLElement, color: string): void {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;

  const range = selection.getRangeAt(0);
  if (
    !root.contains(range.startContainer)
    || !root.contains(range.endContainer)
  ) {
    return;
  }

  if (range.collapsed) {
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand('foreColor', false, color);
    return;
  }

  const selectedTextNodes: Text[] = [];
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        const textNode = node as Text;
        const value = textNode.data;
        const parent = textNode.parentElement;

        if (
          !value
          || !parent
          || parent.closest('[data-rich-editor-selection-marker]')
          || !range.intersectsNode(textNode)
        ) {
          return NodeFilter.FILTER_REJECT;
        }

        return NodeFilter.FILTER_ACCEPT;
      },
    },
  );

  let current = walker.nextNode();
  while (current) {
    selectedTextNodes.push(current as Text);
    current = walker.nextNode();
  }

  // Process from the end so splitting a text node cannot invalidate a later node.
  selectedTextNodes.reverse().forEach(textNode => {
    const originalLength = textNode.data.length;
    let startOffset = textNode === range.startContainer ? range.startOffset : 0;
    let endOffset = textNode === range.endContainer ? range.endOffset : originalLength;

    startOffset = Math.max(0, Math.min(startOffset, originalLength));
    endOffset = Math.max(startOffset, Math.min(endOffset, originalLength));
    if (startOffset === endOffset) return;

    if (endOffset < textNode.data.length) {
      textNode.splitText(endOffset);
    }

    const selectedNode = startOffset > 0
      ? textNode.splitText(startOffset)
      : textNode;

    const parent = selectedNode.parentElement;
    const parentColor = parent
      ? cssColorToHex(parent.style.color || parent.getAttribute('color'))
      : null;

    if (
      parent
      && parent.tagName.toLowerCase() === 'span'
      && parent.childNodes.length === 1
      && parentColor
    ) {
      parent.style.color = color;
      return;
    }

    const colorSpan = document.createElement('span');
    colorSpan.style.color = color;
    selectedNode.parentNode?.insertBefore(colorSpan, selectedNode);
    colorSpan.appendChild(selectedNode);
  });

  root.querySelectorAll<HTMLElement>('span[style*="color"]').forEach(span => {
    if (!span.textContent && !span.querySelector('br')) span.remove();
  });
}

function htmlToMarkdown(el: HTMLElement): string {
  type InheritedFormats = { bold: boolean; italic: boolean; underline: boolean; strike: boolean };
  const NO_FORMATS: InheritedFormats = { bold: false, italic: false, underline: false, strike: false };

  const walk = (node: Node, listDepth = 0, inherited: InheritedFormats = NO_FORMATS): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return stripCopiedTextArtifacts(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const element = node as HTMLElement;
    if (
      element.hasAttribute('data-rich-editor-selection-marker')
      || clipboardElementIsHidden(element)
      || clipboardElementIsDecorativeMarker(element)
      || clipboardElementIsMetadata(element)
    ) return '';

    const tag = element.tagName.toLowerCase();
    if (tag === 'br') return isSupraSpaceEditorPlaceholderBreak(element, el) ? '' : '\n';
    if (tag === 'img') {
      return stripCopiedTextArtifacts(
        element.getAttribute('alt')
        || element.getAttribute('aria-label')
        || element.getAttribute('title')
        || '',
      );
    }
    if (['input', 'textarea', 'select'].includes(tag)) {
      return stripCopiedTextArtifacts(clipboardControlValue(element));
    }

    const fontWeight = element.style.fontWeight;
    const decoration = `${element.style.textDecoration} ${element.style.textDecorationLine}`.toLowerCase();
    const elementIsBold = tag === 'strong' || tag === 'b' || /^h[1-6]$/.test(tag)
      || fontWeight === 'bold' || fontWeight === 'bolder' || Number.parseInt(fontWeight || '0', 10) >= 600;
    const elementIsItalic = tag === 'em' || tag === 'i' || /^(?:italic|oblique)$/i.test(element.style.fontStyle);
    const elementIsUnderline = tag === 'u' || decoration.includes('underline');
    const elementIsStrike = tag === 's' || tag === 'strike' || tag === 'del' || decoration.includes('line-through');
    const childInherited: InheritedFormats = {
      bold: inherited.bold || elementIsBold,
      italic: inherited.italic || elementIsItalic,
      underline: inherited.underline || elementIsUnderline,
      strike: inherited.strike || elementIsStrike,
    };

    if (tag === 'table') {
      const table = serializeSupraSpaceEditorTable(element as HTMLTableElement, cell =>
        Array.from(cell.childNodes).map(child => walk(child, listDepth, childInherited)).join(''),
      );
      return table ? `\n${table}\n` : '';
    }

    if (tag === 'ul' || tag === 'ol') {
      const serializedList = Array.from(element.children)
        .filter(child => child.tagName.toLowerCase() === 'li')
        .map(child => walk(child, listDepth, childInherited))
        .join('');

      const isNestedList = element.parentElement?.tagName.toLowerCase() === 'li';
      // `li` already terminates each item. Do not add another trailing block
      // break for a top-level list: the following editor paragraph supplies
      // its own boundary, and the two together used to create a phantom blank
      // line after sent/edited numbered lists.
      return isNestedList || !serializedList ? serializedList : `\n${serializedList.trimEnd()}`;
    }

    if (tag === 'li') {
      const parent = element.parentElement;
      const ordered = parent?.tagName.toLowerCase() === 'ol';
      const siblings = parent
        ? Array.from(parent.children).filter(child => child.tagName.toLowerCase() === 'li')
        : [];
      const itemIndex = Math.max(0, siblings.indexOf(element));
      const startAt = ordered ? Number(parent?.getAttribute('start') || 1) : 1;
      const marginLeft = element.style.marginLeft.trim();
      const marginMatch = marginLeft.match(/^([\d.]+)(em|rem|px|pt)$/i);
      let marginDepth = 0;
      if (marginMatch) {
        const marginValue = Number.parseFloat(marginMatch[1]);
        const marginUnit = marginMatch[2].toLowerCase();
        if (Number.isFinite(marginValue)) {
          marginDepth = marginUnit === 'em' || marginUnit === 'rem'
            ? Math.max(0, Math.round(marginValue / 1.1))
            : marginUnit === 'px'
              ? Math.max(0, Math.round(marginValue / 18))
              : Math.max(0, Math.round(marginValue / 13.5));
        }
      }
      const visualDepth = Math.max(listDepth, marginDepth);
      const marker = ordered ? `${startAt + itemIndex}.` : ss4BulletGlyphForDepth(visualDepth);
      const indent = SS4_LIST_INDENT_STEP.repeat(visualDepth);

      let ownContent = '';
      let nestedContent = '';
      Array.from(element.childNodes).forEach(child => {
        if (
          child.nodeType === Node.ELEMENT_NODE
          && ['ul', 'ol'].includes((child as HTMLElement).tagName.toLowerCase())
        ) {
          nestedContent += walk(child, visualDepth + 1, childInherited);
        } else {
          ownContent += walk(child, visualDepth, childInherited);
        }
      });

      const itemText = ownContent
        .replace(/^\s*(?:[-*+•·‣⁃◦▪▫●○■□◆◇–—✓✔☑→➤»›]|\d+[.)])\s+/u, '')
        .replace(/\n+/g, ' ')
        .trim();
      return `${indent}${marker}${itemText ? ` ${itemText}` : ''}\n${nestedContent}`;
    }

    let inner = Array.from(element.childNodes)
      .map(child => walk(child, listDepth, childInherited))
      .join('');
    if (!inner.trim() && ['input', 'textarea', 'select'].includes(tag)) {
      inner = stripCopiedTextArtifacts(clipboardControlValue(element));
    }

    const href = tag === 'a' ? element.getAttribute('href') : null;
    const rawFontFamily = `${element.style.fontFamily || ''} ${element.getAttribute('face') || ''}`;
    const hasExplicitFontFamily = Boolean(
      element.style.fontFamily.trim()
      || element.getAttribute('face'),
    );
    const hasExplicitFontSize = Boolean(
      element.style.fontSize.trim()
      || element.getAttribute('size'),
    );
    const fontFamily = ss4FontFamilyIdFromCss(rawFontFamily);
    const fontSize = ss4FontSizeFromCss(element.style.fontSize)
      || ss4FontSizeFromLegacyAttribute(element.getAttribute('size'));
    const isMonospace = !fontFamily
      && /(monospace|courier|consolas|menlo|monaco)/i.test(rawFontFamily);

    // Keep line breaks outside style markers so saving a styled soft break
    // cannot produce orphaned markdown controls or lose the surrounding style.
    let leadingBreaks = '';
    let trailingBreaks = '';
    if (tag !== 'blockquote' && tag !== 'pre') {
      leadingBreaks = inner.match(/^\n+/)?.[0] || '';
      inner = inner.slice(leadingBreaks.length);
      trailingBreaks = inner.match(/\n+$/)?.[0] || '';
      if (trailingBreaks) inner = inner.slice(0, -trailingBreaks.length);
    }

    const hasInlineContent = Boolean(inner.trim());
    const wrapEachLine = (value: string, marker: string) => value
      .split('\n')
      .map(line => {
        const body = line.trim();
        if (!body) return line;
        const start = line.indexOf(body);
        return `${line.slice(0, start)}${marker}${body}${marker}${line.slice(start + body.length)}`;
      })
      .join('\n');
    if (hasInlineContent && elementIsBold && !inherited.bold) inner = wrapEachLine(inner, '**');
    if (hasInlineContent && elementIsItalic && !inherited.italic) inner = wrapEachLine(inner, '_');
    if (hasInlineContent && elementIsUnderline && !inherited.underline) inner = wrapEachLine(inner, '__');
    if (hasInlineContent && elementIsStrike && !inherited.strike) inner = wrapEachLine(inner, '~~');
    if (tag === 'pre' && hasInlineContent) inner = `\`\`\`\n${inner.replace(/```/g, '')}\n\`\`\``;
    else if ((tag === 'code' || isMonospace) && hasInlineContent && !element.closest('pre')) inner = '`' + inner.replace(/`/g, '') + '`';
    else if (tag === 'blockquote') inner = inner
      .split('\n')
      .map(line => line ? `> ${line}` : '>')
      .join('\n');
    else if (href && /^(?:https?:|mailto:)/i.test(href)) {
      inner = `[${inner || href}](${href})`;
    }

    if (
      fontFamily
      && hasExplicitFontFamily
      && inner.trim()
    ) inner = `{font:${fontFamily}}${inner}{/font}`;
    if (
      fontSize
      && hasExplicitFontSize
      && inner.trim()
    ) inner = `{size:${fontSize}}${inner}{/size}`;

    const color = getSupraSpaceClipboardTextColor(element, cssColorToHex);
    if (color && inner.trim()) inner = `{color:${color}}${inner}{/color}`;

    inner = `${leadingBreaks}${inner}${trailingBreaks}`;

    if (
      ['div', 'p', 'section', 'article', 'blockquote', 'pre'].includes(tag)
      || /^h[1-6]$/.test(tag)
    ) {
      inner = `\n${inner}`;
    }
    return inner;
  };

  const markdown = normalizeListExitLineSpacing(
    Array.from(el.childNodes)
      .map(child => walk(child, 0))
      .join('')
      .replace(/\u00A0/g, ' ')
      .replace(/[\u200B\u2060\uFEFF\uFFFC\uFFFD]/g, '')
      .trim(),
  );
  const serialized = normalizeSupraSpaceLegacyMarkup(canonicalizeColorMarkup(markdown));
  const visibleText = stripCopiedTextArtifacts(el.innerText || '');
  return richTextSerializationDropsVisibleText(visibleText, serialized)
    ? normalizeSupraSpaceLegacyMarkup(visibleText.trim())
    : serialized;
}

function clipboardHtmlToPlainText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return stripCopiedTextArtifacts(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const element = node as HTMLElement;
    if (
      clipboardElementIsHidden(element)
      || clipboardElementIsDecorativeMarker(element)
      || clipboardElementIsMetadata(element)
    ) return '';

    const tag = element.tagName.toLowerCase();
    if (tag === 'br') return '\n';
    if (tag === 'img') {
      return stripCopiedTextArtifacts(
        element.getAttribute('alt')
        || element.getAttribute('aria-label')
        || element.getAttribute('title')
        || '',
      );
    }
    if (['input', 'textarea', 'select'].includes(tag)) {
      return stripCopiedTextArtifacts(clipboardControlValue(element));
    }

    let inner = Array.from(element.childNodes).map(walk).join('');
    if (tag === 'li') {
      inner = inner.replace(
        /^\s*(?:[-*+•·‣⁃◦▪▫●○■□◆◇–—✓✔☑→➤»›]|\d+[.)])\s+/u,
        '',
      );
      return `${inner}\n`;
    }
    if (['div', 'p', 'section', 'article', 'header', 'footer'].includes(tag)) {
      return `${inner}\n`;
    }
    return inner;
  };

  return Array.from(doc.body.childNodes)
    .map(walk)
    .join('')
    .replace(/\u00A0/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
}

function applyFontSizeToRichEditorSelection(
  root: HTMLElement,
  fontSize: SS4FontSize,
): void {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;

  const range = selection.getRangeAt(0);
  if (
    !root.contains(range.startContainer)
    || !root.contains(range.endContainer)
    || range.collapsed
  ) {
    return;
  }

  const selectedTextNodes: Text[] = [];
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        const textNode = node as Text;
        const parent = textNode.parentElement;
        return textNode.data
          && parent
          && !parent.closest('[data-rich-editor-selection-marker]')
          && range.intersectsNode(textNode)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      },
    },
  );

  let current = walker.nextNode();
  while (current) {
    selectedTextNodes.push(current as Text);
    current = walker.nextNode();
  }

  selectedTextNodes.reverse().forEach(textNode => {
    const originalLength = textNode.data.length;
    let startOffset = textNode === range.startContainer ? range.startOffset : 0;
    let endOffset = textNode === range.endContainer ? range.endOffset : originalLength;

    startOffset = Math.max(0, Math.min(startOffset, originalLength));
    endOffset = Math.max(startOffset, Math.min(endOffset, originalLength));
    if (startOffset === endOffset) return;

    if (endOffset < textNode.data.length) textNode.splitText(endOffset);
    const selectedNode = startOffset > 0
      ? textNode.splitText(startOffset)
      : textNode;
    const parent = selectedNode.parentElement;

    if (parent?.tagName.toLowerCase() === 'span' && parent.childNodes.length === 1) {
      parent.style.fontSize = `${fontSize}px`;
      return;
    }

    const sizeSpan = document.createElement('span');
    sizeSpan.style.fontSize = `${fontSize}px`;
    selectedNode.parentNode?.insertBefore(sizeSpan, selectedNode);
    sizeSpan.appendChild(selectedNode);
  });
}

function applyFontFamilyToRichEditorSelection(
  root: HTMLElement,
  fontFamily: SS4FontFamilyId,
): void {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;

  const range = selection.getRangeAt(0);
  if (
    !root.contains(range.startContainer)
    || !root.contains(range.endContainer)
    || range.collapsed
  ) {
    return;
  }

  const selectedTextNodes: Text[] = [];
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        const textNode = node as Text;
        const parent = textNode.parentElement;
        return textNode.data
          && parent
          && !parent.closest('[data-rich-editor-selection-marker]')
          && range.intersectsNode(textNode)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      },
    },
  );

  let current = walker.nextNode();
  while (current) {
    selectedTextNodes.push(current as Text);
    current = walker.nextNode();
  }

  selectedTextNodes.reverse().forEach(textNode => {
    const originalLength = textNode.data.length;
    let startOffset = textNode === range.startContainer ? range.startOffset : 0;
    let endOffset = textNode === range.endContainer ? range.endOffset : originalLength;

    startOffset = Math.max(0, Math.min(startOffset, originalLength));
    endOffset = Math.max(startOffset, Math.min(endOffset, originalLength));
    if (startOffset === endOffset) return;

    if (endOffset < textNode.data.length) textNode.splitText(endOffset);
    const selectedNode = startOffset > 0
      ? textNode.splitText(startOffset)
      : textNode;
    const parent = selectedNode.parentElement;

    if (parent?.tagName.toLowerCase() === 'span' && parent.childNodes.length === 1) {
      parent.style.fontFamily = ss4FontFamilyCss(fontFamily);
      return;
    }

    const familySpan = document.createElement('span');
    familySpan.style.fontFamily = ss4FontFamilyCss(fontFamily);
    selectedNode.parentNode?.insertBefore(familySpan, selectedNode);
    familySpan.appendChild(selectedNode);
  });
}

function serializeVisibleRichText(el: HTMLElement): string {
  const serializedText = stripCopiedTextArtifacts(htmlToMarkdown(el));

  return normalizeMessageMarkdownText(
    canonicalizeColorMarkup(serializedText),
  );
}

function insertTextAtRichEditorSelection(
  root: HTMLElement,
  text: string,
  fallbackRange?: Range | null,
): Range {
  const selection = window.getSelection();
  const selectedRange = selection?.rangeCount ? selection.getRangeAt(0) : null;
  const range = selectedRange
    && root.contains(selectedRange.startContainer)
    && root.contains(selectedRange.endContainer)
    ? selectedRange.cloneRange()
    : fallbackRange
      && root.contains(fallbackRange.startContainer)
      && root.contains(fallbackRange.endContainer)
      ? fallbackRange.cloneRange()
      : document.createRange();

  if (!range.commonAncestorContainer || !root.contains(range.commonAncestorContainer)) {
    range.selectNodeContents(root);
    range.collapse(false);
  }

  const inserted = document.createTextNode(text);
  range.deleteContents();
  range.insertNode(inserted);
  range.setStartAfter(inserted);
  range.collapse(true);
  root.focus();
  selection?.removeAllRanges();
  selection?.addRange(range);
  return range.cloneRange();
}

/**
 * Plain clipboard newlines must become DOM soft breaks. Raw LF characters in
 * a text node survive serialization but collapse visibly in contentEditable,
 * making a pasted draft look different from the message that is sent.
 */
function insertPlainTextWithSoftBreaksAtRichEditorSelection(
  root: HTMLElement,
  text: string,
): Range {
  const selection = window.getSelection();
  const selectedRange = selection?.rangeCount ? selection.getRangeAt(0) : null;
  const range = selectedRange
    && root.contains(selectedRange.startContainer)
    && root.contains(selectedRange.endContainer)
    ? selectedRange.cloneRange()
    : document.createRange();

  if (!range.commonAncestorContainer || !root.contains(range.commonAncestorContainer)) {
    range.selectNodeContents(root);
    range.collapse(false);
  }

  const fragment = document.createDocumentFragment();
  let lastInserted: Node | null = null;
  text.replace(/\r\n?/g, '\n').split('\n').forEach((line, index) => {
    if (index > 0) {
      const softBreak = document.createElement('br');
      softBreak.setAttribute('data-ss4-soft-break', 'true');
      lastInserted = softBreak;
      fragment.appendChild(softBreak);
    }
    if (line) {
      lastInserted = document.createTextNode(line);
      fragment.appendChild(lastInserted);
    }
  });
  if (!lastInserted) return range.cloneRange();

  range.deleteContents();
  range.insertNode(fragment);
  range.setStartAfter(lastInserted);
  range.collapse(true);
  root.focus();
  selection?.removeAllRanges();
  selection?.addRange(range);
  return range.cloneRange();
}

function insertRichHtmlAtRichEditorSelection(root: HTMLElement, html: string): Range {
  const selection = window.getSelection();
  const selectedRange = selection?.rangeCount ? selection.getRangeAt(0) : null;
  const range = selectedRange
    && root.contains(selectedRange.startContainer)
    && root.contains(selectedRange.endContainer)
    ? selectedRange.cloneRange()
    : document.createRange();

  if (!range.commonAncestorContainer || !root.contains(range.commonAncestorContainer)) {
    range.selectNodeContents(root);
    range.collapse(false);
  }

  const template = root.ownerDocument.createElement('template');
  template.innerHTML = html;
  const fragment = template.content;
  const firstContent = Array.from(fragment.childNodes).find(node => node.nodeType !== Node.TEXT_NODE || node.textContent?.trim());
  if (
    firstContent
    && firstContent.nodeType === Node.ELEMENT_NODE
    && /^(?:DIV|P)$/.test(firstContent.nodeName)
    && !(firstContent as Element).querySelector('div, p, ul, ol, li, table, blockquote, pre, h1, h2, h3, h4, h5, h6')
  ) {
    (firstContent as Element).replaceWith(...Array.from(firstContent.childNodes));
  }
  const lastInserted = fragment.lastChild;
  if (!lastInserted) return range.cloneRange();

  range.deleteContents();
  range.insertNode(fragment);
  range.setStartAfter(lastInserted);
  range.collapse(true);
  root.focus();
  selection?.removeAllRanges();
  selection?.addRange(range);
  return range.cloneRange();
}

function restoreRichEditorHtmlSnapshot(root: HTMLElement, html: string): void {
  root.innerHTML = html;
  root.focus();
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(root);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

function canonicalizeColorMarkup(value: string): string {
  return mapSupraSpaceMarkupOutsideCode(value, canonicalizeColorMarkupProse);
}

function canonicalizeColorMarkupProse(value: string): string {
  const tagPattern = /\{\s*(\/)?\s*color(?:\s*:\s*(#[0-9a-f]{3,8}))?\s*\}/gi;
  let result = '';
  let cursor = 0;
  let activeColor: string | null = null;
  let match: RegExpExecArray | null;

  while ((match = tagPattern.exec(value)) !== null) {
    result += value.slice(cursor, match.index);
    const isClosing = Boolean(match[1]);
    const nextColor = match[2]?.toLowerCase() || null;

    if (isClosing) {
      if (activeColor) result += '{/color}';
      activeColor = null;
    } else if (nextColor && nextColor !== activeColor) {
      if (activeColor) result += '{/color}';
      result += `{color:${nextColor}}`;
      activeColor = nextColor;
    }

    cursor = match.index + match[0].length;
  }

  result += value.slice(cursor);
  if (activeColor) result += '{/color}';

  result = result.replace(
    /\{color:(#[0-9a-f]{3,8})\}[ \t]*\{\/color\}/gi,
    '',
  );

  let previous = '';
  while (previous !== result) {
    previous = result;
    result = result.replace(
      /\{color:(#[0-9a-f]{3,8})\}([^{}\r\n]*)\{\/color\}([ \t]*)\{color:\1\}/gi,
      '{color:$1}$2$3',
    );
  }

  return result;
}

function richPasteDropsVisibleText(plainText: string, html: string): boolean {
  if (!html) return false;
  const htmlText = clipboardHtmlToPlainText(html);
  if (!supraSpaceClipboardTextLosesPlainText(plainText, htmlText)) return false;

  // Clipboard producers such as ChatGPT provide Markdown in text/plain and
  // rendered markup in text/html. Compare their visible text only after
  // removing syntax from the comparison copy; never alter the original text
  // used for the actual paste or the generic visible-content safeguard.
  if (!hasRichMarkdownClipboardSyntax(plainText)) return true;
  return supraSpaceClipboardTextLosesPlainText(
    richPasteComparablePlainText(plainText),
    htmlText,
  );
}

function shouldPreferPlainTextLayout(plainText: string, editorHtml: string): boolean {
  if (!plainText.trim() || !editorHtml.trim()) return false;
  const normalizedPlainText = normalizePastedListArtifacts(plainText)
    .replace(/\r\n?/g, '\n')
    .trim();
  const originalPlainText = plainText
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .trim();
  if (normalizedPlainText && normalizedPlainText !== originalPlainText) return true;
  const plainBreaks = (plainText.replace(/\r\n/g, '\n').match(/\n/g) || []).length;
  if (plainBreaks < 2) return false;
  const htmlBreaks = (editorHtml.match(/<br\s*\/?>/gi) || []).length
    + (editorHtml.match(/<\/(?:div|p|li|blockquote|h[1-6])>/gi) || []).length;
  return plainBreaks > htmlBreaks + 1;
}

function stripListMarkerNoise(value: string): string {
  return stripCopiedTextArtifacts(value)
    .replace(/[\u200b\ufeff]/g, '')
    .replace(/\u00a0/g, ' ');
}

const SS4_SOURCE_BULLET_RE = /^([ \t]*)([\-*+•·‣⁃◦▪▫●○■□◆◇–—✓✔☑→➤»›]{1,4})\s+(.+)$/u;

function normalizeListExitLineSpacing(value: string): string {
  const lines = value.replace(/\r\n?/g, '\n').split('\n');
  const isListLine = (line: string): boolean =>
    SS4_SOURCE_BULLET_RE.test(line) || /^\s*\d+\.\s+\S/.test(line);

  return lines.map((line, index) => {
    let nextLine = line.replace(/^[\u200B\u2060\uFEFF]+/, '');

    if (
      index > 0
      && nextLine.trim()
      && isListLine(lines[index - 1])
      && !isListLine(nextLine)
      && !/^\s*>/.test(nextLine)
    ) {
      nextLine = nextLine.replace(/^\u00A0/, '');
      if (/^ [^ \t]/.test(nextLine)) nextLine = nextLine.slice(1);
    }

    return nextLine;
  }).join('\n');
}

function firstVisibleTextNode(element: Element): Text | null {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();

  while (current) {
    const textNode = current as Text;
    if (textNode.data) return textNode;
    current = walker.nextNode();
  }

  return null;
}

function normalizeRichEditorListExitArtifacts(root: HTMLElement | null): boolean {
  if (!root) return false;

  let changed = false;
  const topLevelBlocks = Array.from(root.children);

  topLevelBlocks.forEach((element, index) => {
    if (['UL', 'OL'].includes(element.tagName)) return;

    const previous = topLevelBlocks[index - 1];
    if (!previous || !['UL', 'OL'].includes(previous.tagName)) return;

    const htmlElement = element as HTMLElement;
    ['margin-left', 'padding-left', 'text-indent'].forEach(property => {
      if (htmlElement.style.getPropertyValue(property)) {
        htmlElement.style.removeProperty(property);
        changed = true;
      }
    });

    const firstText = firstVisibleTextNode(element);
    if (!firstText) return;

    const original = firstText.data;
    let normalized = original.replace(
      /^[\u00A0\u200B\u2060\uFEFF]+/,
      '',
    );

    if (/^ [^ \t]/.test(normalized)) normalized = normalized.slice(1);

    if (normalized !== original) {
      firstText.data = normalized;
      changed = true;
    }
  });

  return changed;
}

function sanitizePastedEditorHtmlForTheme(html: string): string {
  return sanitizeSupraSpacePastedEditorHtml(html, cssColorToHex, {
    getTypographyStyles: getSupraSpaceClipboardTypographyStyles,
  });
}

function getSupraSpaceClipboardTypographyStyles(element: HTMLElement): string[] {
  const styles: string[] = [];
  const family = ss4FontFamilyIdFromCss(
    `${element.style.fontFamily || ''} ${element.getAttribute('face') || ''}`,
  );
  if (family && family !== SS4_DEFAULT_FONT_FAMILY) {
    styles.push(`font-family:${ss4FontFamilyCss(family)}`);
  }

  const size = ss4FontSizeFromCss(element.style.fontSize)
    || ss4FontSizeFromLegacyAttribute(element.getAttribute('size'));
  if (size && size !== SS4_DEFAULT_FONT_SIZE) styles.push(`font-size:${size}px`);
  return styles;
}

function plainTextHasListMarkers(text: string): boolean {
  const normalized = stripListMarkerNoise(text).replace(/\r\n?/g, '\n');
  return normalized.split('\n').some(line => SS4_SOURCE_BULLET_RE.test(line) || /^\s*\d+\.\s+\S/.test(line));
}

function applySourceBulletMarkers(structuredText: string, sourceText: string): string {
  const sourceMarkers = stripListMarkerNoise(sourceText)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line.match(SS4_SOURCE_BULLET_RE)?.[2])
    .filter((marker): marker is string => Boolean(marker));

  if (!sourceMarkers.length) return structuredText;

  let markerIndex = 0;
  return structuredText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => {
      const match = line.match(SS4_SOURCE_BULLET_RE);
      if (!match) return line;
      const sourceMarker = sourceMarkers[markerIndex++] || match[2];
      return `${match[1]}${sourceMarker} ${match[3]}`;
    })
    .join('\n');
}

function editorHtmlHasListMarkers(html: string): boolean {
  return /(^|<br\s*\/?>)\s*(?:[-*+\u2022\u00b7\u2023\u2043\u25e6\u25aa\u25ab\u25cf\u25cb\u2013\u2014]|\d+\.)\s+\S/i.test(stripListMarkerNoise(html));
}

function shouldUsePlainTextListLayout(plainText: string, editorHtml: string): boolean {
  if (!plainText.trim()) return false;
  if (!plainTextHasListMarkers(plainText)) return false;
  return !editorHtml.trim() || !editorHtmlHasListMarkers(editorHtml);
}

function normalizeEditorHtmlListArtifacts(html: string): string {
  const marker = String.raw`[\u2022\u00b7\u2023\u2043\u25aa\u25ab\u25cf\u25cb\-*+\u2013\u2014]`;
  const markerOnlyLineRe = new RegExp(
    String.raw`(^|<br\s*\/?>)\s*(${marker})(?:&nbsp;|\s|[\u200b\ufeff])*<br\s*\/?>\s*`,
    'gi',
  );

  let normalized = html;
  let previous = '';
  while (previous !== normalized) {
    previous = normalized;
    normalized = normalized.replace(markerOnlyLineRe, (_match, prefix: string, listMarker: string) => {
      const cleanPrefix = /^<br/i.test(prefix) ? '<br>' : '';
      return `${cleanPrefix}${listMarker} `;
    });
  }

  return normalized
    .replace(/(?:&nbsp;|\s|[\u200b\ufeff])+(<br\s*\/?>)/gi, '$1')
    .replace(/(<br\s*\/?>){3,}/gi, '<br><br>')
    .replace(/^(<br\s*\/?>)+/gi, '')
    .replace(/(<br\s*\/?>)+$/gi, '');
}

function escapeHtmlText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function hasRichFormatting(html: string): boolean {
  return /<(b|strong|i|em|u|s|strike|del|code|li|blockquote|ol|ul|table|tr|t[dh]|h[1-6])\b/i.test(html)
    || /<font\b[^>]*(?:color|face|size)\s*=/i.test(html)
    || /style\s*=\s*["'][^"']*(?:font-weight\s*:\s*(?:bold|bolder|\d{3,})|font-style\s*:\s*(?:italic|oblique)|text-decoration(?:-line)?\s*:\s*[^"';]*(?:underline|line-through)|font-family\s*:|font-size\s*:|color\s*:\s*[^"';\s][^"';]*|background-color\s*:\s*[^"';\s][^"';]*)/i.test(html)
    || Array.from(html.matchAll(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi))
      .some(match => {
        const semantic = getSupraSpaceClipboardSemanticClassFormatting(match[1] || match[2] || match[3]);
        return semantic.bold || semantic.italic || semantic.underline || semantic.strike;
      });
}

function htmlAppearsToContainLists(html: string): boolean {
  return /<(?:ul|ol|li)\b/i.test(html)
    || /display\s*:\s*list-item/i.test(html)
    || /mso-list\s*:/i.test(html)
    || /list-style(?:-type)?\s*:/i.test(html)
    || /(?:^|[>\n\r])\s*(?:&bull;|&#8226;|&#x2022;|[\u2022\u00b7\u2023\u2043\u25aa\u25ab\u25cf\u25cb])\s*/i.test(html);
}

function clipboardHtmlToListAwareText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const lines: string[] = [];

  const pushBlankLine = () => {
    if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('');
  };

  const pushLine = (value: string) => {
    const clean = stripCopiedTextArtifacts(value)
      .replace(/[\u200b\ufeff]/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]*\n[ \t]*/g, ' ')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
    if (clean) lines.push(clean);
  };

  const wrapInlineStyle = (element: HTMLElement, innerValue: string): string => {
    let inner = innerValue;
    if (!inner) return inner;

    const tag = element.tagName.toLowerCase();
    const style = (element.getAttribute('style') || '').toLowerCase();
    const href = tag === 'a' ? element.getAttribute('href') : null;
    const weight = style.match(/font-weight\s*:\s*([^;]+)/)?.[1]?.trim() || '';
    const isBold = tag === 'strong' || tag === 'b' || /^h[1-6]$/.test(tag)
      || weight === 'bold' || weight === 'bolder' || Number.parseInt(weight || '0', 10) >= 600;
    const isItalic = tag === 'em' || tag === 'i' || /font-style\s*:\s*(?:italic|oblique)/.test(style);
    const isUnderline = tag === 'u' || /text-decoration(?:-line)?\s*:[^;]*underline/.test(style);
    const isStrike = tag === 's' || tag === 'strike' || tag === 'del'
      || /text-decoration(?:-line)?\s*:[^;]*line-through/.test(style);

    if (tag === 'code') inner = `\`${inner.replace(/`/g, '')}\``;
    if (href && /^https?:\/\//i.test(href)) inner = `[${inner || href}](${href})`;
    if (isBold && !/^\*\*[\s\S]*\*\*$/.test(inner)) inner = `**${inner}**`;
    if (isItalic && !/^_[\s\S]*_$/.test(inner)) inner = `_${inner}_`;
    if (isUnderline && !/^__[\s\S]*__$/.test(inner)) inner = `__${inner}__`;
    if (isStrike && !/^~~[\s\S]*~~$/.test(inner)) inner = `~~${inner}~~`;

    const rawFontFamily = `${element.style.fontFamily || ''} ${element.getAttribute('face') || ''}`;
    const fontFamily = ss4FontFamilyIdFromCss(rawFontFamily);
    const fontSize = ss4FontSizeFromCss(element.style.fontSize)
      || ss4FontSizeFromLegacyAttribute(element.getAttribute('size'));
    if (fontFamily && inner.trim()) inner = `{font:${fontFamily}}${inner}{/font}`;
    if (fontSize && inner.trim()) inner = `{size:${fontSize}}${inner}{/size}`;

    const color = getSupraSpaceClipboardTextColor(element, cssColorToHex);
    if (color && inner.trim()) inner = `{color:${color}}${inner}{/color}`;
    return inner;
  };

  const renderInline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return stripCopiedTextArtifacts(node.textContent || '');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const element = node as HTMLElement;
    const tag = element.tagName.toLowerCase();
    if (
      tag === 'script'
      || tag === 'style'
      || tag === 'ul'
      || tag === 'ol'
      || clipboardElementIsHidden(element)
      || clipboardElementIsDecorativeMarker(element)
      || clipboardElementIsMetadata(element)
    ) return '';
    if (tag === 'br') return '\n';
    if (tag === 'img') return stripCopiedTextArtifacts(element.getAttribute('alt') || element.getAttribute('aria-label') || element.getAttribute('title') || '');
    if (['input', 'textarea', 'select'].includes(tag)) {
      return stripCopiedTextArtifacts(clipboardControlValue(element));
    }

    const inner = Array.from(element.childNodes).map(renderInline).join('');
    return wrapInlineStyle(element, inner);
  };

  const normalizeListItemText = (value: string): string => value
    .replace(/[\uFFFC\uFFFD]/g, '')
    .replace(/[\u200b\ufeff]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^(?:&bull;|&#8226;|&#x2022;|[-*+\u2022\u00b7\u2023\u2043\u25e6\u25aa\u25ab\u25cf\u25cb\u2013\u2014])\s+/i, '')
    .trim();

  const directListItemText = (item: HTMLElement): string => normalizeListItemText(
    Array.from(item.childNodes).map(renderInline).join(''),
  );

  const directNestedLists = (item: HTMLElement): HTMLElement[] =>
    Array.from(item.querySelectorAll('ul,ol')).filter((list): list is HTMLElement => list.closest('li') === item);

  const walkList = (list: HTMLElement, depth: number) => {
    const ordered = list.tagName.toLowerCase() === 'ol';
    const startAt = ordered ? Number.parseInt(list.getAttribute('start') || '1', 10) || 1 : 1;
    const items = Array.from(list.children).filter((child): child is HTMLElement => child.tagName.toLowerCase() === 'li');

    items.forEach((item, index) => {
      const content = stripSupraSpaceSemanticListMarker(directListItemText(item), ordered);
      const indent = SS4_LIST_INDENT_STEP.repeat(depth);
      const marker = ordered ? `${startAt + index}.` : ss4BulletGlyphForDepth(depth);
      if (content) lines.push(`${indent}${marker} ${content}`);

      const nestedLists = directNestedLists(item);
      nestedLists.forEach(nested => walkList(nested, depth + 1));

      if (depth === 0 && nestedLists.length > 0 && index < items.length - 1) pushBlankLine();
    });
  };

  const isPseudoListItem = (element: HTMLElement): boolean => {
    const style = (element.getAttribute('style') || '').toLowerCase();
    return style.includes('display:list-item')
      || style.includes('display: list-item')
      || style.includes('mso-list:')
      || style.includes('list-style');
  };

  const pseudoListDepth = (element: HTMLElement): number => {
    const style = (element.getAttribute('style') || '').toLowerCase();
    const level = style.match(/mso-list:[^;]*level(\d+)/)?.[1];
    if (level) return Math.max(0, Number.parseInt(level, 10) - 1);
    const margin = style.match(/margin-left\s*:\s*([\d.]+)(px|pt|in|cm)?/)?.[1];
    if (!margin) return 0;
    return Math.max(0, Math.round(Number.parseFloat(margin) / 36) - 1);
  };

  const walkBlock = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushLine(node.textContent || '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const element = node as HTMLElement;
    const tag = element.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style') return;
    if (tag === 'ul' || tag === 'ol') {
      walkList(element, 0);
      return;
    }

    if (isPseudoListItem(element)) {
      const raw = normalizeListItemText(renderInline(element));
      if (!raw) return;
      const numbered = raw.match(/^(\d+)[.)]\s+(.+)$/);
      const depth = pseudoListDepth(element);
      const indent = SS4_LIST_INDENT_STEP.repeat(depth);
      lines.push(numbered
        ? `${indent}${numbered[1]}. ${numbered[2]}`
        : `${indent}${ss4BulletGlyphForDepth(depth)} ${raw}`);
      return;
    }

    const isHeading = /^h[1-6]$/.test(tag);
    const isBlock = ['div', 'p', 'section', 'article', 'header', 'footer', 'main', 'aside', 'blockquote', 'pre'].includes(tag) || isHeading;
    if (!isBlock) {
      pushLine(renderInline(element));
      return;
    }

    if (isHeading) pushBlankLine();

    let inlineBuffer = '';
    let producedContent = false;
    const flushInline = () => {
      const clean = normalizeListItemText(inlineBuffer);
      inlineBuffer = '';
      if (!clean) return;
      pushLine(isHeading && supraSpaceClipboardHeadingLooksBold(element) && !/^\*\*[\s\S]*\*\*$/.test(clean) ? `**${clean}**` : clean);
      producedContent = true;
    };

    Array.from(element.childNodes).forEach(child => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const childElement = child as HTMLElement;
        const childTag = childElement.tagName.toLowerCase();
        const childIsBlock = ['div', 'p', 'section', 'article', 'header', 'footer', 'main', 'aside', 'blockquote', 'pre'].includes(childTag) || /^h[1-6]$/.test(childTag);
        if (childTag === 'ul' || childTag === 'ol' || isPseudoListItem(childElement) || childIsBlock) {
          flushInline();
          walkBlock(child);
          producedContent = true;
          return;
        }
      }
      inlineBuffer += renderInline(child);
    });
    flushInline();

    if (!producedContent && (tag === 'p' || tag === 'div')) pushBlankLine();
    if (isHeading) pushBlankLine();
  };

  Array.from(doc.body.childNodes).forEach(walkBlock);

  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function clipboardHtmlToEditorHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');

  const escapeAttribute = (value: string): string =>
    escapeHtmlText(value).replace(/"/g, '&quot;');

  const safeTypographyStyles = (element: HTMLElement): string[] => {
    const styles: string[] = [];
    const familyId = ss4FontFamilyIdFromCss(
      `${element.style.fontFamily || ''} ${element.getAttribute('face') || ''}`,
    );
    if (familyId && familyId !== SS4_DEFAULT_FONT_FAMILY) {
      styles.push(`font-family:${ss4FontFamilyCss(familyId)}`);
    }

    const size = ss4FontSizeFromCss(element.style.fontSize)
      || ss4FontSizeFromLegacyAttribute(element.getAttribute('size'));
    if (size && size !== SS4_DEFAULT_FONT_SIZE) {
      styles.push(`font-size:${size}px`);
    }

    const color = getSupraSpaceClipboardTextColor(element, cssColorToHex);
    if (color) styles.push(`color:${color}`);

    return styles;
  };

  const wrapStyles = (
    element: HTMLElement,
    inner: string,
    extraStyles: string[] = [],
  ): string => {
    if (!inner) return inner;
    const styles = [...safeTypographyStyles(element), ...extraStyles];
    return styles.length
      ? `<span style="${escapeAttribute([...new Set(styles)].join(';'))}">${inner}</span>`
      : inner;
  };

  const cleanListItemClone = (element: HTMLElement): HTMLElement => {
    const clone = element.cloneNode(true) as HTMLElement;
    Array.from(clone.querySelectorAll<HTMLElement>('*')).forEach(child => {
      if (
        clipboardElementIsHidden(child)
        || clipboardElementIsDecorativeMarker(child)
        || clipboardElementIsMetadata(child)
      ) child.remove();
    });
    stripLeadingSemanticListMarker(clone, element.parentElement?.tagName.toLowerCase() === 'ol');
    return clone;
  };

  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtmlText(
        stripCopiedTextArtifacts(node.textContent || ''),
      );
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const element = node as HTMLElement;
    const tag = element.tagName.toLowerCase();
    if (
      ['script', 'style', 'meta', 'link', 'iframe', 'object'].includes(tag)
      || clipboardElementIsHidden(element)
      || clipboardElementIsDecorativeMarker(element)
      || clipboardElementIsMetadata(element)
    ) return '';

    if (tag === 'br') return '<br>';
    if (tag === 'img') {
      return escapeHtmlText(
        stripCopiedTextArtifacts(
          element.getAttribute('alt')
          || element.getAttribute('aria-label')
          || element.getAttribute('title')
          || '',
        ),
      );
    }
    if (['input', 'textarea', 'select'].includes(tag)) {
      return escapeHtmlText(stripCopiedTextArtifacts(clipboardControlValue(element)));
    }

    if (tag === 'ul' || tag === 'ol') {
      const listItems = Array.from(element.children)
        .filter((child): child is HTMLElement =>
          child instanceof HTMLElement
          && child.tagName.toLowerCase() === 'li'
        );
      const startValue = tag === 'ol'
        ? Number.parseInt(element.getAttribute('start') || '1', 10)
        : 1;
      const startAttribute = tag === 'ol' && Number.isFinite(startValue) && startValue > 1
        ? ` start="${startValue}"`
        : '';
      return `<${tag}${startAttribute}>${listItems.map(walk).join('')}</${tag}>`;
    }

    if (tag === 'li') {
      const cleanClone = cleanListItemClone(element);
      const nestedLists = Array.from(cleanClone.children)
        .filter((child): child is HTMLElement =>
          child instanceof HTMLElement
          && ['ul', 'ol'].includes(child.tagName.toLowerCase())
        );
      nestedLists.forEach(list => list.remove());

      const own = Array.from(cleanClone.childNodes).map(walk).join('').trim() || '<br>';
      const nested = Array.from(element.children)
        .filter((child): child is HTMLElement =>
          child instanceof HTMLElement
          && ['ul', 'ol'].includes(child.tagName.toLowerCase())
        )
        .map(walk)
        .join('');
      return `<li>${wrapStyles(element, own)}${nested}</li>`;
    }

    if (tag === 'table') {
      const rows = Array.from((element as HTMLTableElement).rows).map(row => {
        const cells = Array.from(row.cells).map(cell => walk(cell));
        const isHeader = Array.from(row.cells).every(cell => cell.tagName.toLowerCase() === 'th');
        return `<tr>${cells.map(cell => `<${isHeader ? 'th' : 'td'}>${cell || '<br>'}</${isHeader ? 'th' : 'td'}>`).join('')}</tr>`;
      }).filter(row => row !== '<tr></tr>');
      return rows.length ? `<table><tbody>${rows.join('')}</tbody></table>` : '';
    }

    const inner = Array.from(element.childNodes).map(walk).join('');
    const fontWeight = element.style.fontWeight;
    const decoration = `${element.style.textDecoration} ${element.style.textDecorationLine}`.toLowerCase();
    const semanticClassFormatting = getSupraSpaceClipboardSemanticClassFormatting(element.getAttribute('class'));
    let formatted = inner;
    const explicitNormalWeight = fontWeight === 'normal'
      || fontWeight === 'lighter'
      || (/^\d+$/.test(fontWeight) && Number.parseInt(fontWeight, 10) < 600);

    if (
      !explicitNormalWeight
      && (
        tag === 'strong'
        || tag === 'b'
        || fontWeight === 'bold'
        || fontWeight === 'bolder'
        || Number.parseInt(fontWeight || '0', 10) >= 600
        || semanticClassFormatting.bold
      )
    ) formatted = `<strong>${formatted}</strong>`;
    if (tag === 'em' || tag === 'i' || /^(?:italic|oblique)$/i.test(element.style.fontStyle) || semanticClassFormatting.italic) {
      formatted = `<em>${formatted}</em>`;
    }
    if (tag === 'u' || decoration.includes('underline') || semanticClassFormatting.underline) formatted = `<u>${formatted}</u>`;
    if (
      tag === 's'
      || tag === 'strike'
      || tag === 'del'
      || decoration.includes('line-through')
      || semanticClassFormatting.strike
    ) formatted = `<s>${formatted}</s>`;

    if (tag === 'code') return `<code>${wrapStyles(element, formatted)}</code>`;
    if (tag === 'pre') return `<pre>${wrapStyles(element, formatted)}</pre>`;
    if (tag === 'blockquote') return `<blockquote>${wrapStyles(element, formatted || '<br>')}</blockquote>`;
    if (tag === 'a') {
      const href = element.getAttribute('href') || '';
      if (!/^(?:https?:|mailto:)/i.test(href)) return wrapStyles(element, formatted);
      return `<a href="${escapeAttribute(href)}" target="_blank" rel="noopener noreferrer">${wrapStyles(element, formatted || escapeHtmlText(href))}</a>`;
    }
    if (/^h[1-6]$/.test(tag)) {
      return `<div>${wrapStyles(element, supraSpaceClipboardHeadingLooksBold(element) ? `<strong>${formatted}</strong>` : formatted)}</div>`;
    }
    if (['div', 'p', 'section', 'article', 'header', 'footer', 'main', 'aside'].includes(tag)) {
      return `<div data-ss4-paste-paragraph="true">${wrapStyles(element, formatted || '<br>')}</div>`;
    }
    return wrapStyles(element, formatted);
  };

  return Array.from(doc.body.childNodes)
    .map(walk)
    .join('')
    .replace(/^(?:<div><br><\/div>)+/gi, '')
    .replace(/(?:<div><br><\/div>)+$/gi, '')
    .trim();
}

function stripRichTextMarkupForPlainPaste(value: string): string {
  return stripSupraSpaceMarkdownLinksToLabels(stripSupraSpaceControlMarkup(value))
    .replace(/(?<!_)___([^_\n]+)___(?!_)/g, '$1')
    .replace(/\*\*\*([^*\n]+)\*\*\*/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/~~([^~\n]+)~~/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/(^|[^\w*])\*([^*\n]+)\*(?!\w)/g, '$1$2')
    .replace(/(^|[^\w*])_([^_\n]+)_(?!\w)/g, '$1$2');
}

function hasRichMarkdownClipboardSyntax(value: string): boolean {
  return hasMarkdownSyntax(value)
    || /^\s{0,3}#{1,6}\s+\S/m.test(value)
    || /^```[^\n]*$/m.test(value)
    || /(?<!\\)\\\r?\n/.test(value)
    || /^\s*(?:---+|\*\*\*+|___+)\s*$/m.test(value);
}

function richPasteComparablePlainText(value: string): string {
  return supraSpaceMarkupToComparableText(value, markup => {
    const withoutInlineSyntax = stripRichTextMarkupForPlainPaste(markup)
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*(?:[-+*\u2022\u00b7\u2023\u2043\u25e6\u25aa\u25ab\u25cf\u25cb\u2013\u2014]|\d+[.)])\s+/gm, '')
      .replace(/^```[^\n]*$/gm, '')
      .replace(/^\s*(?:---+|\*\*\*+|___+)\s*$/gm, '')
      .replace(/^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$/gm, '')
      .replace(/(?<!\\)\\(?=\r?\n)/g, '')
      .replace(/\\([\\`*_[\]{}()#+\-.!~|>])/g, '$1');

    return withoutInlineSyntax
      .split('\n')
      .map(line => /^\s*\|.*\|\s*$/.test(line)
        ? line.replace(/(?<!\\)\|/g, ' ')
        : line)
      .join('\n');
  });
}

function richTextSerializationDropsVisibleText(visibleText: string, serializedText: string): boolean {
  const serializedPlainText = supraSpaceMarkupToComparableText(serializedText, value => stripRichTextMarkupForPlainPaste(supraSpaceTablesToComparableText(value))
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*(?:[-*+\u2022\u00b7\u2023\u2043\u25e6\u25aa\u25ab\u25cf\u25cb\u2013\u2014]|\d+[.)])\s+/gm, '')
    .replace(/^\s*```[^\n]*$/gm, ''));
  return supraSpaceClipboardTextLosesPlainText(visibleText, serializedPlainText);
}

function clipboardPayloadToPlainText(text: string, html: string): string {
  // text/plain is the browser's complete visible payload. Reinterpreting it
  // as Markdown or replacing it with list-only HTML can erase literal text,
  // code, table cells, or VINs omitted by a clipboard producer's HTML.
  return stripCopiedTextArtifacts(text || (html ? clipboardHtmlToPlainText(html) : ''))
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ');
}


function normalizeRichClipboardBoldArtifacts(editorHtml: string): string {
  if (!editorHtml.trim() || typeof DOMParser === 'undefined') return editorHtml;

  const doc = new DOMParser().parseFromString(
    `<div data-ss4-rich-paste-root="true">${editorHtml}</div>`,
    'text/html',
  );
  const root = doc.querySelector<HTMLElement>('[data-ss4-rich-paste-root="true"]');
  if (!root) return editorHtml;

  const collectTextNodes = (): Text[] => {
    const nodes: Text[] = [];
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let current = walker.nextNode();
    while (current) {
      const textNode = current as Text;
      if (!textNode.parentElement?.closest('code, pre')) nodes.push(textNode);
      current = walker.nextNode();
    }
    return nodes;
  };

  collectTextNodes().forEach(textNode => {
    const value = textNode.data;
    if (!value.includes('**')) return;

    const pairPattern = /\*\*([^*\n]+?)\*\*/g;
    let cursor = 0;
    let matched = false;
    const fragment = doc.createDocumentFragment();
    let match: RegExpExecArray | null;

    while ((match = pairPattern.exec(value)) !== null) {
      matched = true;
      if (match.index > cursor) {
        fragment.appendChild(doc.createTextNode(value.slice(cursor, match.index)));
      }
      const strong = doc.createElement('strong');
      strong.textContent = match[1];
      fragment.appendChild(strong);
      cursor = match.index + match[0].length;
    }

    if (matched) {
      if (cursor < value.length) {
        fragment.appendChild(doc.createTextNode(value.slice(cursor)));
      }
      textNode.replaceWith(fragment);
    }
  });

  return root.innerHTML;
}

function clipboardPayloadToRichEditorHtml(text: string, html: string): string {
  const normalizedText = normalizeSupraSpaceLegacyMarkup(text || '');
  if (!html.trim() && containsSupraSpaceControlMarkup(text) && normalizedText.trim()) {
    return sanitizePastedEditorHtmlForTheme(markdownTextToEditorHtml(normalizedText));
  }

  if (html.trim()) {
    const hasSemanticList = /<(?:ul|ol|li)\b/i.test(html);
    const hasOfficePseudoList = /mso-list\s*:|MsoListParagraph/i.test(html);
    if (!hasSemanticList && hasOfficePseudoList) {
      const officeListText = clipboardHtmlToListAwareText(html);
      if (officeListText.trim()) {
        return sanitizePastedEditorHtmlForTheme(
          markdownTextToEditorHtml(officeListText),
        );
      }
    }

    const clipboardText = text || clipboardHtmlToPlainText(html);
    if (!hasRichFormatting(html) && hasMarkdownSyntax(clipboardText)) {
      return sanitizePastedEditorHtmlForTheme(
        markdownTextToEditorHtml(clipboardText),
      );
    }

    const editorHtml = clipboardHtmlToEditorHtml(html);
    if (editorHtml.trim()) {
      return sanitizePastedEditorHtmlForTheme(normalizeRichClipboardBoldArtifacts(editorHtml));
    }
  }

  const normalizedMessageText = normalizeMessageMarkdownText(normalizedText);
  const editorHtml = hasMarkdownSyntax(normalizedMessageText)
    ? markdownTextToEditorHtml(normalizedMessageText)
    : escapeHtmlText(normalizedMessageText).replace(/\n/g, '<br>');
  return sanitizePastedEditorHtmlForTheme(normalizeRichClipboardBoldArtifacts(editorHtml));
}

function hasMarkdownSyntax(text: string): boolean {
  const compatibleText = normalizeSupraSpaceLegacyMarkup(text);
  return Boolean(findSupraSpaceMarkdownLink(compatibleText))
    || /\*\*[\s\S]+?\*\*|__[^_\n]+__|~~[^~\n]+~~|(^|[^\w*])\*[^*\n]+\*(?!\*)|(^|[^\w_])_[^_\n]+_(?!\w)|^\s{0,3}#{1,6}\s+\S|^```[^\n]*$|(?<!\\)\\\r?\n|^\s*[-*+\u2022\u00b7\u2023\u2043\u25e6\u25aa\u25ab\u25cf\u25cb\u2013\u2014]\s+\S|^\s*\d+\.\s+\S|^\s*>\s?\S|\{(?:color|highlight):#[0-9a-fA-F]{6}\}|\{font:[a-z-]+\}|\{size:\d{1,3}\}/m.test(compatibleText);
}

function markdownTextToEditorHtml(text: string): string {
  const source = canonicalizeColorMarkup(
    normalizeMessageMarkdownText(normalizeSupraSpaceLegacyMarkup(text)).replace(/\r\n?/g, '\n'),
  );
  const lines = source.split('\n');
  let activeColor: string | null = null;
  let activeHighlight: string | null = null;
  let activeFontFamily: SS4FontFamilyId = SS4_DEFAULT_FONT_FAMILY;
  let activeFontSize: SS4FontSize = SS4_DEFAULT_FONT_SIZE;

  const depthFromIndent = (indent: string, marker?: string): number => {
    const expanded = indent.replace(/\t/g, '    ').length;
    const indentDepth = expanded === 0 ? 0 : expanded <= 4 ? 1 : Math.ceil(expanded / 4);
    const markerDepth = marker ? Math.max(0, SS4_BULLET_GLYPHS.indexOf(marker)) : 0;
    return Math.max(indentDepth, markerDepth);
  };

  const applyInlineMarkdown = supraSpaceMarkdownToEditorInlineHtml;

  const renderStyledInline = (value: string): string => {
    const styleTag = /\{color:(#[0-9a-fA-F]{3,8})\}|\{\/color\}|\{highlight:(#[0-9a-fA-F]{3,8})\}|\{\/highlight\}|\{font:([a-z-]+)\}|\{\/font\}|\{size:(\d{1,3})\}|\{\/size\}/g;
    const styleMarker = /\u3000\uE000(\d+)\uE000\u3000/g;
    const tags: RegExpExecArray[] = [];
    let protectedValue = '';
    let cursor = 0;
    let match: RegExpExecArray | null;

    while ((match = styleTag.exec(value)) !== null) {
      protectedValue += `${value.slice(cursor, match.index)}\u3000\uE000${tags.length}\uE000\u3000`;
      tags.push(match);
      cursor = match.index + match[0].length;
    }
    protectedValue += value.slice(cursor);

    const openStyleSpan = (): string => {
      const styles: string[] = [];
      if (activeColor) styles.push(`color:${activeColor}`);
      if (activeHighlight) styles.push(`background-color:${activeHighlight}`);
      if (activeFontFamily !== SS4_DEFAULT_FONT_FAMILY) {
        styles.push(`font-family:${ss4FontFamilyCss(activeFontFamily)}`);
      }
      if (activeFontSize !== SS4_DEFAULT_FONT_SIZE) {
        styles.push(`font-size:${activeFontSize}px`);
      }
      return styles.length ? `<span style="${styles.join(';')}">` : '';
    };

    const applyStyleTag = (tag: RegExpExecArray) => {
      if (tag[1]) activeColor = tag[1].toLowerCase();
      else if (tag[0].toLowerCase() === '{/color}') activeColor = null;
      else if (tag[2]) activeHighlight = tag[2].toLowerCase();
      else if (tag[0].toLowerCase() === '{/highlight}') activeHighlight = null;
      else if (tag[3]) {
        const family = tag[3].toLowerCase() as SS4FontFamilyId;
        activeFontFamily = SS4_FONT_FAMILIES.some(option => option.id === family)
          ? family
          : SS4_DEFAULT_FONT_FAMILY;
      } else if (tag[0].toLowerCase() === '{/font}') {
        activeFontFamily = SS4_DEFAULT_FONT_FAMILY;
      } else if (tag[4]) {
        const size = Number.parseInt(tag[4], 10) as SS4FontSize;
        activeFontSize = SS4_FONT_SIZES.includes(size)
          ? size
          : SS4_DEFAULT_FONT_SIZE;
      } else if (tag[0].toLowerCase() === '{/size}') {
        activeFontSize = SS4_DEFAULT_FONT_SIZE;
      }
    };

    const html = applyInlineMarkdown(protectedValue);
    if (!html.replace(styleMarker, '')) {
      tags.forEach(applyStyleTag);
      return '';
    }

    const firstSpan = openStyleSpan();
    let openSpan = firstSpan;
    const body = html.replace(styleMarker, (_marker, index: string) => {
      applyStyleTag(tags[Number(index)]);
      const nextSpan = openStyleSpan();
      const closing = openSpan ? '</span>' : '';
      openSpan = nextSpan;
      return `${closing}${nextSpan}`;
    });

    return `${firstSpan}${body}${openSpan ? '</span>' : ''}`.replace(/<span style="[^"]*"><\/span>/g, '');
  };

  const stack: Array<{ tag: 'ul' | 'ol'; depth: number; start?: number; items: string[] }> = [];
  const output: string[] = [];
  const flushListsToDepth = (targetDepth: number) => {
    while (stack.length > targetDepth) {
      const list = stack.pop()!;
      const html = `<${list.tag}${list.tag === 'ol' && list.start && list.start > 1 ? ` start="${list.start}"` : ''}>${list.items.join('')}</${list.tag}>`;
      if (stack.length) {
        const parent = stack[stack.length - 1];
        const lastIndex = Math.max(0, parent.items.length - 1);
        const parentItem = parent.items[lastIndex] || '<li>';
        parent.items[lastIndex] = `${parentItem.replace(/<\/li>$/, '')}${html}</li>`;
      } else output.push(html);
    }
  };

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const table = parseSupraSpaceMarkdownTable(lines, lineIndex);
    if (table) {
      flushListsToDepth(0);
      const renderCells = (cells: string[], tag: 'th' | 'td') => `<tr>${cells.map(cell => `<${tag}>${renderStyledInline(cell.replace(/<br>/g, '\n')) || '<br>'}</${tag}>`).join('')}</tr>`;
      output.push(`<table><thead>${renderCells(table.header, 'th')}</thead><tbody>${table.rows.map(row => renderCells(row, 'td')).join('')}</tbody></table>`);
      lineIndex = table.endIndex - 1;
      continue;
    }
    const line = lines[lineIndex];
    const codeFence = line.match(/^```[^\n]*$/);
    if (codeFence) {
      flushListsToDepth(0);
      const codeLines: string[] = [];
      lineIndex += 1;
      while (lineIndex < lines.length && !/^```\s*$/.test(lines[lineIndex])) {
        codeLines.push(lines[lineIndex]);
        lineIndex += 1;
      }
      output.push(`<pre><code>${escapeHtmlText(codeLines.join('\n'))}</code></pre>`);
      continue;
    }
    const headingMatch = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/);
    if (headingMatch) {
      flushListsToDepth(0);
      output.push(`<div data-ss4-paste-paragraph="true"><strong>${renderStyledInline(headingMatch[1]) || '<br>'}</strong></div>`);
      continue;
    }
    const bulletMatch = line.match(SS4_SOURCE_BULLET_RE);
    const numberedMatch = bulletMatch
      ? null
      : line.match(/^([ \t]*)(\d+)\.\s+(.+)$/);
    const quoteMatch = bulletMatch || numberedMatch
      ? null
      : line.match(/^\s*>\s?(.*)$/);

    if (bulletMatch || numberedMatch) {
      const indent = bulletMatch?.[1] ?? numberedMatch?.[1] ?? '';
      const marker = bulletMatch?.[2];
      const rest = bulletMatch?.[3] ?? numberedMatch?.[3] ?? '';
      const depth = depthFromIndent(indent, marker);
      const tag: 'ul' | 'ol' = bulletMatch ? 'ul' : 'ol';
      flushListsToDepth(depth + 1);
      while (stack.length <= depth) {
        stack.push({ tag, depth: stack.length, start: numberedMatch ? Number(numberedMatch[2]) : undefined, items: [] });
      }
      if (stack[depth].tag !== tag) {
        flushListsToDepth(depth);
        stack.push({ tag, depth, start: numberedMatch ? Number(numberedMatch[2]) : undefined, items: [] });
      }
      stack[depth].items.push(`<li>${renderStyledInline(rest) || '<br>'}</li>`);
      continue;
    }

    flushListsToDepth(0);
    const rendered = renderStyledInline(quoteMatch ? quoteMatch[1] : line) || '<br>';
    if (quoteMatch) output.push(`<blockquote>${rendered}</blockquote>`);
    else output.push(`<div>${rendered}</div>`);
  }

  flushListsToDepth(0);
  return output.join('');
}

function normalizeMultilineMarkdownBlocks(text: string): string {
  return mapSupraSpaceMarkupOutsideCode(text, markup => {
    const perLine = (inner: string, marker: string) =>
      inner.split('\n').map(line => line ? `${marker}${line}${marker}` : '').join('\n');
    const canLocalize = (inner: string, marker: string) => inner.includes('\n')
      && !inner.includes(marker) && !inner.includes('\uE000') && !inner.includes('\n\n');
    return markup
      .replace(/\*\*(?![\s*])([\s\S]*?)(?<!\*)\*\*/g, (match, inner: string) => canLocalize(inner, '**') ? perLine(inner, '**') : match)
      .replace(/(?<!_)__(?![\s_])([\s\S]*?)(?<!_)__(?!_)/g, (match, inner: string) => canLocalize(inner, '__') ? perLine(inner, '__') : match)
      .replace(/~~(?![\s~])([\s\S]*?)(?<!~)~~/g, (match, inner: string) => canLocalize(inner, '~~') ? perLine(inner, '~~') : match)
      .replace(/(?<![\w_])_(?![_\s])([\s\S]*?)(?<![\s_])_(?![\w_])/g, (match, inner: string) => canLocalize(inner, '_') ? perLine(inner, '_') : match);
  });
}

const STRUCTURED_LEAD_LABEL_PATTERN = '(?:Age|Lead|Original Cost|Retail Price|Maxoffer|Profit)';

function normalizeCopiedMarkdownArtifacts(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const cleaned: string[] = [];
  let pendingColor: string | null = null;
  let pendingBold = false;

  for (const line of lines) {
    const trimmed = line.trim();
    const colorStart = trimmed.match(/^\{color:(#[0-9a-fA-F]{6})\}\s*(?:\*\*)?$/);
    if (colorStart) {
      pendingColor = colorStart[1];
      pendingBold = /\*\*$/.test(trimmed);
      continue;
    }

    if (pendingColor) {
      const colorEnd = line.match(/^(.*?)\s*(?:\*\*)?\s*\{\/color\}\s*$/);
      const content = (colorEnd?.[1] ?? line).replace(/\*\*/g, '').trimEnd();
      if (content) {
        const colored = `{color:${pendingColor}}${content}{/color}`;
        cleaned.push(pendingBold ? `**${colored}**` : colored);
      }
      if (colorEnd) pendingColor = null;
      if (colorEnd) pendingBold = false;
      continue;
    }

    if (/^(?:\*\*|__|~~)$/.test(trimmed)) {
      pendingBold = trimmed === '**';
      continue;
    }

    if (pendingBold) {
      if (!trimmed) continue;
      const content = line.replace(/\*\*/g, '').trimEnd();
      if (content) cleaned.push(`**${content}**`);
      pendingBold = false;
      continue;
    }

    if (/\*\*\s*$/.test(line) && !/^\s*\*\*/.test(line)) {
      const content = line.replace(/\*\*\s*$/, '').trimEnd();
      cleaned.push(new RegExp(`^\\s*${STRUCTURED_LEAD_LABEL_PATTERN}:`).test(content) ? `**${content}**` : content);
      continue;
    }

    cleaned.push(line);
  }

  return cleaned
    .join('\n')
    .split('\n')
    .map(line => {
      if (!line.trim()) return line;
      const hasValidBold = /\*\*[^*\n]+\*\*/.test(line);
      if (hasValidBold) return line.replace(/\*{4,}/g, '**');
      return line.replace(/\*\*/g, '');
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

function normalizeStructuredLeadLayout(text: string): string {
  const labelMatches = text.match(new RegExp(`\\b${STRUCTURED_LEAD_LABEL_PATTERN}:`, 'g')) || [];
  if (labelMatches.length < 3) return text;
  const decoratedLabel = `(?:\\*\\*)?(?:\\{color:#[0-9a-fA-F]{6}\\})?${STRUCTURED_LEAD_LABEL_PATTERN}:`;

  return text
    .replace(/\r\n/g, '\n')
    .replace(new RegExp(`([^\\n])((?:\\*\\*|__|~~|\`|\\{/color\\})+)(?=${STRUCTURED_LEAD_LABEL_PATTERN}:)`, 'g'), '$1$2\n')
    .replace(new RegExp(`(?<!\\n\\*)([^\\n}])(?=${STRUCTURED_LEAD_LABEL_PATTERN}:)`, 'g'), '$1\n')
    .replace(new RegExp(`\\n\\s*\\n+(?=${decoratedLabel})`, 'g'), '\n')
    .replace(/\n\s*\n+/g, '\n')
    .replace(new RegExp(`\\n(?=(?:\\*\\*)?(?:\\{color:#[0-9a-fA-F]{6}\\})?(?:Maxoffer|Profit):)`, 'g'), '\n\n')
    .replace(/\n{3,}/g, '\n\n');
}

function normalizeFinalMessageMarkup(text: string): string {
  return mapSupraSpaceMarkupOutsideCode(text, markup => markup
    .replace(/\{color:(#[0-9a-fA-F]{6})\}\s*(?:\*\*)?\s*\n+\s*([^\n{}]+?)\s*(?:\*\*)?\s*\{\/color\}/g, '{color:$1}$2{/color}')
    .replace(/\{color:(#[0-9a-fA-F]{6})\}\s*\*\*([^{}\n]+?)\*\*\s*\{\/color\}/g, '**{color:$1}$2{/color}**')
    .split('\n')
    .map(line => {
      if (/^\s*(?:\*\*|__|~~)\s*$/.test(line)) return '';
      if (/\*\*\s*$/.test(line) && !/^\s*\*\*/.test(line)) {
        return `**${line.replace(/\*\*\s*$/, '').trimEnd()}**`;
      }
      return line;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n'));
}

function normalizePastedListArtifacts(text: string): string {
  const normalizedText = stripListMarkerNoise(text.replace(/•/g, '\u2022'));
  const marker = String.raw`(?:[-*+\u2022\u00b7\u2023\u25e6\u25cf\u25cb\u25aa\u25ab\u2013\u2014])`;
  const markerOnlyRe = new RegExp(String.raw`^\s*${marker}\s*$`);
  const realListItemRe = new RegExp(String.raw`^\s*${marker}\s+\S`);
  const cleanLine = (line: string) => stripListMarkerNoise(line);
  const trimLineStart = (line: string) => stripListMarkerNoise(line).replace(/^[\s\u200b\ufeff]+/, '');
  const isMarkerOnly = (line: string) => {
    const clean = cleanLine(line).trim();
    return markerOnlyRe.test(clean) || ['\u2022', '\u00b7', '\u2023', '\u2043', '\u25aa', '\u25ab', '\u25cf', '\u25cb', '-', '*', '+', '\u2013', '\u2014'].includes(clean);
  };
  const isRealListItem = (line: string) => realListItemRe.test(cleanLine(line)) || /^[\s]*[\u2022\u00b7\u2023\u2043\u25aa\u25ab\u25cf\u25cb\-*+\u2013\u2014]\s+\S/.test(cleanLine(line));
  const lines = normalizedText.replace(/\r\n?/g, '\n').split('\n');
  const hasRealListItem = lines.some(line => isRealListItem(line));
  const hasMarkerOnly = lines.some(line => isMarkerOnly(line));
  if (!hasRealListItem && !hasMarkerOnly) return text;

  const cleaned: string[] = [];
  let pendingBullet: string | null = null;

  for (const line of lines) {
    if (isMarkerOnly(line)) {
      pendingBullet = cleanLine(line).trim();
      continue;
    }

    if (pendingBullet) {
      if (!line.trim()) {
        continue;
      }

      cleaned.push(isRealListItem(line) ? trimLineStart(line) : `${pendingBullet} ${trimLineStart(line)}`);
      pendingBullet = null;
      continue;
    }

    cleaned.push(cleanLine(line));
  }

  return cleaned
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

function stripOrphanedBoldMarker(text: string): string {
  return text
    .split('\n')
    .map(line => {
      const count = (line.match(/\*\*/g) || []).length;
      if (count % 2 === 0) return line;
      const lastIndex = line.lastIndexOf('**');
      if (lastIndex === -1) return line;
      return line.slice(0, lastIndex) + line.slice(lastIndex + 2);
    })
    .join('\n');
}

function normalizeMessageMarkdownText(text: string): string {
  return mapSupraSpaceMarkupOutsideCode(text, normalizeMessageMarkdownProse);
}

function normalizeMessageMarkdownProse(text: string): string {
  const normalized = normalizeListExitLineSpacing(
    normalizeSupraSpaceBoldMarkerRuns(normalizeSupraSpaceExternalQuoteArtifacts(normalizeSupraSpaceSplitUrlFormatting(stripCopiedTextArtifacts(text))))
      .replace(/\r\n?/g, '\n')
      .replace(/\u00a0/g, ' '),
  );
  return stripCopiedTextArtifacts(normalized).trim();
}

function hasSplitListMarkerLines(text: string): boolean {
  const markerOnlyRe = /^[\s\u200b\ufeff]*[\u2022\u00b7\u2023\u2043\u25aa\u25ab\u25cf\u25cb\-*+\u2013\u2014][\s\u200b\ufeff]*$/;
  const lines = stripListMarkerNoise(text).replace(/\r\n?/g, '\n').split('\n');

  for (let index = 0; index < lines.length; index += 1) {
    if (!markerOnlyRe.test(lines[index])) continue;
    const nextTextLine = lines.slice(index + 1).find(line => line.trim());
    if (nextTextLine) return true;
  }

  return false;
}

function moveContentEditableCaretToEnd(el: HTMLElement): void {
  const selection = window.getSelection?.();
  if (!selection) return;

  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

function normalizeContentEditableListArtifacts(el: HTMLElement | null): boolean {
  if (!el) return false;
  const currentText = el.innerText.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  if (!hasSplitListMarkerLines(currentText)) return false;

  const normalizedText = normalizeMessageMarkdownText(currentText);
  if (!normalizedText || normalizedText === currentText.trim()) return false;

  el.innerHTML = markdownTextToEditorHtml(normalizedText);
  moveContentEditableCaretToEnd(el);
  return true;
}

function normalizeMessageMarkdownForDisplay(text: string): string {
  const compatibleText = prepareSupraSpaceMarkupForDisplay(text);
  return normalizeMultilineMarkdownBlocks(normalizeMessageMarkdownText(compatibleText))
    .replace(/\{color:(#[0-9a-fA-F]{6})\}\s*\*\*([\s\S]*?)\*\*\s*\{\/color\}/g, '**{color:$1}$2{/color}**')
    .replace(/\n{4,}/g, '\n\n\n');
}

function renderSearchExcerpt(content: string, query: string): React.ReactNode {
  return supraSpaceSearchExcerpt(messagePreviewText(content), query).map((part, index) => part.match
    ? <mark key={index} style={{ background: '#fbbf24', color: '#1c1917', borderRadius: 2 }}>{part.text}</mark>
    : <React.Fragment key={index}>{part.text}</React.Fragment>);
}

function messagePreviewText(content?: string | null): string {
  return getSupraSpaceMessagePreviewText(content);
}

function renderMessageContent(content: string, isOwn: boolean, mentionAliases: readonly string[] = [], groupMentions: readonly SupraSpaceGroupMentionRender[] = []): React.ReactNode[] {
  const result: React.ReactNode[] = [];
  const renderInline = (text: string, keyPrefix: string, insideLink: boolean = false) => renderSupraSpaceRichTextInline(text, isOwn, keyPrefix, insideLink, mentionAliases, groupMentions);

  const normalized = normalizeMessageMarkdownForDisplay(unwrapSupraSpaceMentionTokens(content));
  const rawLines = normalized.split('\n');

  const BULLET_RE = /^([ \t]*)([\-*+•·‣⁃◦▪▫●○■□◆◇–—✓✔☑→➤»›]{1,4})\s+(.+)$/u;
  const NUMBERED_RE = /^(\s*)(\d+)\.\s+(.+)$/;
  const QUOTE_RE = /^>\s?(.*)$/;
  const FENCE_RE = /^```/;

  let blockIdx = 0;
  let lineIndex = 0;
  let hasRenderedContent = false;
  let pendingBlankLineCount = 0;

  const addSeparation = (kind: 'line' | 'block') => {
    if (!hasRenderedContent) {
      pendingBlankLineCount = 0;
      return;
    }

    if (pendingBlankLineCount > 0) {
      result.push(
        <span
          key={`gap-${blockIdx++}`}
          aria-hidden="true"
          style={{ display: 'block', height: `${pendingBlankLineCount * 1.66}em` }}
        />
      );
    } else if (kind === 'line') {
      result.push(<br key={`br-${blockIdx++}`} />);
    } else {
      result.push(
        <span
          key={`block-gap-${blockIdx++}`}
          aria-hidden="true"
          style={{ display: 'block', height: '0.24em' }}
        />
      );
    }

    pendingBlankLineCount = 0;
  };

  while (lineIndex < rawLines.length) {
    const raw = rawLines[lineIndex];

    if (!raw.trim()) {
      if (hasRenderedContent) pendingBlankLineCount += 1;
      lineIndex++;
      continue;
    }
    if (FENCE_RE.test(raw)) {
      const codeLines: string[] = [];
      lineIndex++;
      while (lineIndex < rawLines.length && !FENCE_RE.test(rawLines[lineIndex])) {
        codeLines.push(rawLines[lineIndex]);
        lineIndex++;
      }
      if (lineIndex < rawLines.length) lineIndex++;
      addSeparation('block');
      result.push(<pre key={`code-${blockIdx++}`} className="ss4-codeblock"><code>{codeLines.join('\n')}</code></pre>);
      hasRenderedContent = true;
      continue;
    }

    const table = parseSupraSpaceMarkdownTable(rawLines, lineIndex);
    if (table) {
      addSeparation('block');
      const renderCells = (cells: string[], tag: 'th' | 'td', rowIndex: number) => cells.map((cell, cellIndex) => React.createElement(
        tag,
        { key: `${tag}-${rowIndex}-${cellIndex}` },
        renderInline(cell.replace(/<br>/g, '\n'), `table-${blockIdx}-${rowIndex}-${cellIndex}`),
      ));
      result.push(
        <div key={`table-wrap-${blockIdx++}`} className="ss4-message-table-wrap">
          <table className="ss4-message-table">
            <thead><tr>{renderCells(table.header, 'th', 0)}</tr></thead>
            {table.rows.length > 0 && <tbody>{table.rows.map((row, index) => <tr key={index}>{renderCells(row, 'td', index + 1)}</tr>)}</tbody>}
          </table>
        </div>,
      );
      hasRenderedContent = true;
      lineIndex = table.endIndex;
      continue;
    }

    const bulletMatch = raw.match(BULLET_RE);
    if (bulletMatch) {
      const items: Array<{ depth: number; marker: string; text: string }> = [];
      while (lineIndex < rawLines.length) {
        const match = rawLines[lineIndex].match(BULLET_RE);
        if (!match) break;
        const indentDepth = Math.round(match[1].replace(/\t/g, '    ').length / 2);
        const markerDepth = Math.max(0, SS4_BULLET_GLYPHS.indexOf(match[2]));
        items.push({
          depth: Math.max(indentDepth, markerDepth),
          marker: match[2],
          text: match[3],
        });
        lineIndex++;
      }

      addSeparation('block');
      result.push(
        <ul key={`ul-${blockIdx++}`} className="ss4-list">
          {items.map((item, index) => (
            <li key={index} style={{ marginLeft: `${item.depth * 1.1}em` }} className="ss4-list-item">
              <span className="ss4-list-marker">{item.marker}</span>
              <span>{renderInline(item.text, `bullet-${blockIdx}-${index}`)}</span>
            </li>
          ))}
        </ul>
      );
      hasRenderedContent = true;
      continue;
    }

    const numberedMatch = raw.match(NUMBERED_RE);
    if (numberedMatch) {
      const items: Array<{ depth: number; number: string; text: string }> = [];
      while (lineIndex < rawLines.length) {
        const match = rawLines[lineIndex].match(NUMBERED_RE);
        if (!match) break;
        items.push({
          depth: Math.round(match[1].replace(/\t/g, '    ').length / 2),
          number: match[2],
          text: match[3],
        });
        lineIndex++;
      }

      addSeparation('block');
      result.push(
        <ol key={`ol-${blockIdx++}`} className="ss4-list">
          {items.map((item, index) => (
            <li key={index} style={{ marginLeft: `${item.depth * 1.1}em` }} className="ss4-list-item">
              <span className="ss4-list-marker ss4-list-marker-num">{item.number}.</span>
              <span>{renderInline(item.text, `number-${blockIdx}-${index}`)}</span>
            </li>
          ))}
        </ol>
      );
      hasRenderedContent = true;
      continue;
    }

    const quoteMatch = raw.match(QUOTE_RE);
    if (quoteMatch) {
      const quoteLines: string[] = [];
      while (lineIndex < rawLines.length) {
        const match = rawLines[lineIndex].match(QUOTE_RE);
        if (!match) break;
        quoteLines.push(match[1]);
        lineIndex++;
      }

      addSeparation('block');
      result.push(
        <blockquote key={`quote-${blockIdx++}`} className="ss4-blockquote">
          {quoteLines.map((line, index) => (
            <React.Fragment key={index}>
              {index > 0 && <br />}
              {renderInline(line, `quote-${blockIdx}-${index}`)}
            </React.Fragment>
          ))}
        </blockquote>
      );
      hasRenderedContent = true;
      continue;
    }

    addSeparation('line');
    result.push(...renderInline(raw, `line-${blockIdx++}`));
    hasRenderedContent = true;
    lineIndex++;
  }

  return result;
}
const SS4_AI_CREDIT_MESSAGE = 'Low Suprah Autrix credits \u2014 contact admin to upgrade.';

function sanitizeUserFacingErrorMessage(message: unknown, fallback: string) {
  const value = typeof message === 'string'
    ? message
    : message && typeof message === 'object'
      ? JSON.stringify(message)
      : '';

  if (!value.trim()) return fallback;

  if (/credit balance|plans? & billing|billing|upgrade|purchase credits|anthropic api/i.test(value)) {
    return SS4_AI_CREDIT_MESSAGE;
  }

  if (/content length \d+ is longer than the maximum allowed length \(10000\)|maximum allowed length \(10000\)|maxlength.*10000/i.test(value)) {
    return SS4_MESSAGE_LIMIT_ERROR;
  }

  if (/invalid_request_error|request_id|status code|no body/i.test(value)) {
    return fallback;
  }

  return value;
}

function getErrorMessage(error: unknown, fallback: string) {
  if (typeof error === 'object' && error !== null && 'response' in error &&
    typeof (error as { response?: unknown }).response === 'object' &&
    (error as { response?: { data?: unknown } }).response !== null) {
    const response = (error as { response?: { data?: { message?: unknown } | unknown } }).response;
    const data = response?.data;
    const message = data && typeof data === 'object' && 'message' in data
      ? (data as { message?: unknown }).message
      : data;
    const sanitized = sanitizeUserFacingErrorMessage(message, fallback);
    if (sanitized) return sanitized;
  }
  if (error instanceof Error && error.message.trim()) {
    return sanitizeUserFacingErrorMessage(error.message, fallback);
  }
  return fallback;
}
const isVideoFileLike = (file: Pick<File, 'name' | 'type'>) => {
  const extension = getMediaExtension(file.name);
  return file.type.startsWith('video/') || SS4_VIDEO_EXTENSIONS.has(extension);
};
const isImageFileLike = (file: Pick<File, 'name' | 'type'>) => {
  const extension = getMediaExtension(file.name);
  return file.type.startsWith('image/') || SS4_IMAGE_EXTENSIONS.has(extension);
};
const isVideoAttachment = (attachment: SSMessage['attachments'][number]) => {
  const extension = getMediaExtension(attachment.originalName);
  return getAttachmentMimeType(attachment).startsWith('video/') || SS4_VIDEO_EXTENSIONS.has(extension);
};
const isImageAttachment = (attachment: SSMessage['attachments'][number]) => {
  const extension = getMediaExtension(attachment.originalName);
  return getAttachmentMimeType(attachment).startsWith('image/') || SS4_IMAGE_EXTENSIONS.has(extension);
};
function getMediaExtension(name: string | undefined | null): string {
  if (!name || !name.includes('.')) return '';
  return name.slice(name.lastIndexOf('.')).toLowerCase();
}
function getMediaMimeType(file: Pick<File, 'name' | 'type'>): string {
  const extension = getMediaExtension(file.name);
  const inferred = SS4_MEDIA_EXTENSION_MIME[extension];
  if (inferred && (!file.type || file.type === 'application/octet-stream' || file.type === 'audio/mp4')) return inferred;
  return file.type || inferred || 'application/octet-stream';
}
function normalizeSS4ClipboardMimeType(type?: string | null): string {
  const value = String(type || '').split(';')[0].trim().toLowerCase();
  if (!value) return '';
  const mapped = SS4_CLIPBOARD_TYPE_MIME[value] || value;
  if (mapped === 'image/jpg') return 'image/jpeg';
  if (mapped === 'video/x-quicktime') return 'video/quicktime';
  return mapped;
}
function getSS4PreferredExtensionForMime(mimeType: string): string {
  const normalized = normalizeSS4ClipboardMimeType(mimeType);
  if (SS4_MIME_EXTENSION_PREFERENCE[normalized]) return SS4_MIME_EXTENSION_PREFERENCE[normalized];
  return Object.entries(SS4_MEDIA_EXTENSION_MIME).find(([, value]) => value === normalized)?.[0] || '';
}
function sanitizeSS4PastedFileBaseName(name: string, fallback: string): string {
  const extension = getMediaExtension(name);
  const withoutExtension = extension ? name.slice(0, -extension.length) : name;
  return (withoutExtension || fallback)
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\.+$/g, '')
    .trim() || fallback;
}
function normalizeSS4ClipboardFile(file: File, sourceType?: string | null, index = 0): File {
  const fileMime = normalizeSS4ClipboardMimeType(file.type);
  const sourceMime = normalizeSS4ClipboardMimeType(sourceType);
  const extension = getMediaExtension(file.name);
  const inferred = SS4_MEDIA_EXTENSION_MIME[extension];
  let mimeType = fileMime || sourceMime || inferred || 'application/octet-stream';
  if (inferred && (!fileMime || fileMime === 'application/octet-stream' || fileMime === 'audio/mp4')) mimeType = inferred;
  if (
    sourceMime
    && (sourceMime.startsWith('video/') || sourceMime.startsWith('image/'))
    && (!fileMime || fileMime === 'application/octet-stream' || fileMime === 'audio/mp4')
  ) {
    mimeType = sourceMime;
  }
  const preferredExtension = getSS4PreferredExtensionForMime(mimeType);
  const hasKnownMediaExtension = Boolean(inferred);
  const rawName = file.name?.trim() || '';
  const shouldRename = !rawName || (preferredExtension && !hasKnownMediaExtension);
  const name = shouldRename
    ? `${sanitizeSS4PastedFileBaseName(rawName, mimeType.startsWith('video/') ? `pasted-video-${index + 1}` : `pasted-file-${index + 1}`)}${preferredExtension}`
    : rawName;
  if (name === file.name && mimeType === file.type) return file;
  try {
    return new File([file], name, { type: mimeType, lastModified: file.lastModified || Date.now() });
  } catch {
    return file;
  }
}
function getAttachmentMimeType(attachment: Pick<SSAttachment, 'originalName' | 'mimeType'>): string {
  const extension = getMediaExtension(attachment.originalName);
  const inferred = SS4_MEDIA_EXTENSION_MIME[extension];
  const current = attachment.mimeType || '';
  if (inferred && (!current || current === 'application/octet-stream' || current === 'audio/mp4')) return inferred;
  return current || inferred || 'application/octet-stream';
}
const safeMembers = (c: SSConversation) => (c.members || []).filter(Boolean);
const getConvName = (c: SSConversation, uid: string) => {
  if (c.type === 'group') return c.name || 'Group';
  const other = safeMembers(c).find(m => m._id !== uid);
  return other?.fullName || other?.username || 'Unknown';
};
const getConvAvatar = (c: SSConversation, uid: string) =>
  c.type === 'group' ? c.avatar : safeMembers(c).find(m => m._id !== uid)?.avatar;
const getConvEmoji = (c: SSConversation) => c.type === 'group' ? (c.emoji || null) : null;
const SS4_THREAD_REPORT_CONTROL_TAG = /\{\s*(?:color|font|size)\s*:\s*[^{}\n]+\s*\}|\{\s*\/\s*(?:color|font|size)\s*\}/gi;

function cleanSS4ThreadReportContent(content?: string | null): string {
  if (!content) return '';
  return normalizeSupraSpaceLegacyMarkup(content)
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(SS4_THREAD_REPORT_CONTROL_TAG, '')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/\*\*([\s\S]*?)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/~~([^~\n]+)~~/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/(^|[^\w*])_([^_\n]+)_(?!\w)/g, '$1$2')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1$2')
    .replace(/\*{2,}/g, '')
    .replace(/_{2,}/g, '')
    .replace(/~{2,}/g, '')
    .split('\n')
    .map(line => stripResidualSupraSpaceInlineControlMarkers(line).replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatSS4ThreadReportDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0));
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: MDT_TZ });
}

function formatSS4ThreadAttachmentDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds)) return '';
  const rounded = Math.max(0, Math.round(seconds));
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return mins > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : `0:${String(secs).padStart(2, '0')}`;
}

function getSS4ThreadAttachmentLabel(attachment: SSAttachment): string {
  const mimeType = getAttachmentMimeType(attachment);
  const name = attachment.originalName || 'Attachment';
  if (mimeType.startsWith('image/')) return `Image: ${name}`;
  if (mimeType.startsWith('video/')) return `Video: ${name}`;
  if (mimeType.startsWith('audio/')) {
    const duration = formatSS4ThreadAttachmentDuration(attachment.duration);
    return duration ? `Voice message: ${name} (${duration})` : `Voice message: ${name}`;
  }
  return `Attachment: ${name}`;
}

function getSS4ThreadReportMessageLines(message: SSMessage): string[] {
  const lines: string[] = [];
  const content = cleanSS4ThreadReportContent(message.content);
  if (content) lines.push(content);
  if (message.gif?.url) lines.push(message.gif.title ? `GIF: ${message.gif.title}` : 'GIF');
  if (message.poll) {
    lines.push(`Poll: ${message.poll.question}`);
    message.poll.options.forEach((option, index) => lines.push(`${index + 1}. ${option.text} (${option.votes.length})`));
  }
  if (message.event) {
    lines.push(`Event: ${message.event.title}`);
    if (message.event.startTime) lines.push(`Starts: ${new Date(message.event.startTime).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: MDT_TZ })}`);
    if (message.event.location) lines.push(`Location: ${message.event.location}`);
  }
  (message.attachments || []).forEach(attachment => lines.push(getSS4ThreadAttachmentLabel(attachment)));
  return lines;
}

type SS4ThreadReportEntry = {
  time: string;
  sender: string;
  lines: string[];
};

type SS4ThreadReportDocument = {
  title: string;
  conversationName: string;
  dateLabel: string;
  dateValue: string;
  timezoneLabel: string;
  generatedAt: string;
  messageCount: number;
  truncated: boolean;
  entries: SS4ThreadReportEntry[];
};

function formatSS4ThreadReportGeneratedAt(): string {
  return new Date().toLocaleString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: MDT_TZ,
    timeZoneName: 'short',
  });
}

function buildSS4ThreadReportDocument(conversation: SSConversation, uid: string, dateStr: string, messages: SSMessage[], truncated?: boolean): SS4ThreadReportDocument {
  const conversationName = getConvName(conversation, uid);
  return {
    title: `${conversationName} Thread Report`,
    conversationName,
    dateLabel: formatSS4ThreadReportDate(dateStr),
    dateValue: dateStr,
    timezoneLabel: 'Mountain Time',
    generatedAt: formatSS4ThreadReportGeneratedAt(),
    messageCount: messages.length,
    truncated: Boolean(truncated),
    entries: messages.map(message => ({
      time: fmtTimeMDT(message.createdAt),
      sender: message.sender?.fullName || message.sender?.username || 'Deleted User',
      lines: getSS4ThreadReportMessageLines(message),
    })),
  };
}

function buildSS4ThreadReportText(report: SS4ThreadReportDocument): string {
  const lines = [
    report.title,
    'SupraSpace Conversation Export',
    `Conversation: ${report.conversationName}`,
    `Date: ${report.dateLabel} (${report.timezoneLabel})`,
    `Generated: ${report.generatedAt}`,
    `Messages: ${report.messageCount}${report.truncated ? ' (first 1000 shown)' : ''}`,
    '',
  ];

  if (report.entries.length === 0) {
    lines.push('No messages found for this date.');
    return lines.join('\n');
  }

  report.entries.forEach(entry => {
    lines.push(`[${entry.time}] ${entry.sender}:`);
    lines.push(...(entry.lines.length ? entry.lines : ['No text content']));
    lines.push('');
  });

  return lines.join('\n').trimEnd();
}

function getSS4ThreadReportBaseFilename(conversation: SSConversation, uid: string, dateStr: string): string {
  const convName = getConvName(conversation, uid)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'conversation';
  return `supraspace-thread-${convName}-${dateStr}`;
}

function escapeSS4DocxXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function downloadSS4ThreadReportPdf(report: SS4ThreadReportDocument, filename: string) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  const bodyX = margin + 86;
  const bodyWidth = pageWidth - bodyX - margin;
  let y = margin;

  const addPageIfNeeded = (needed = 36) => {
    if (y + needed <= pageHeight - margin) return;
    pdf.addPage();
    y = margin;
  };

  pdf.setFillColor(16, 185, 129);
  pdf.roundedRect(margin, margin, 7, 72, 3, 3, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.setTextColor(17, 24, 39);
  pdf.text(report.title, margin + 18, y + 18, { maxWidth: maxWidth - 18 });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(75, 85, 99);
  pdf.text('SupraSpace Conversation Export', margin + 18, y + 38);
  pdf.text(`Generated ${report.generatedAt}`, margin + 18, y + 54);
  y += 98;

  const metaY = y;
  const metaGap = 10;
  const metaWidth = (maxWidth - metaGap * 2) / 3;
  const addMeta = (x: number, label: string, value: string) => {
    pdf.setDrawColor(229, 231, 235);
    pdf.setFillColor(249, 250, 251);
    pdf.roundedRect(x, metaY, metaWidth, 52, 8, 8, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.setTextColor(107, 114, 128);
    pdf.text(label.toUpperCase(), x + 12, metaY + 17);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(17, 24, 39);
    const wrapped = pdf.splitTextToSize(value || '-', metaWidth - 24) as string[];
    pdf.text(wrapped.slice(0, 2), x + 12, metaY + 34);
  };
  addMeta(margin, 'Conversation', report.conversationName);
  addMeta(margin + metaWidth + metaGap, 'Date', report.dateLabel);
  addMeta(margin + (metaWidth + metaGap) * 2, 'Messages', `${report.messageCount}${report.truncated ? ' of first 1000' : ''}`);
  y += 86;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(17, 24, 39);
  pdf.text('Conversation Thread', margin, y);
  y += 24;

  if (report.entries.length === 0) {
    pdf.setDrawColor(229, 231, 235);
    pdf.setFillColor(249, 250, 251);
    pdf.roundedRect(margin, y, maxWidth, 48, 8, 8, 'FD');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.setTextColor(75, 85, 99);
    pdf.text('No messages found for this date.', margin + 14, y + 28);
  } else {
    report.entries.forEach((entry, index) => {
      const textLines = entry.lines.length ? entry.lines : ['No text content'];
      const wrappedBody = textLines.flatMap(line => pdf.splitTextToSize(line || ' ', bodyWidth) as string[]);
      const blockHeight = Math.max(48, 25 + wrappedBody.length * 13);
      addPageIfNeeded(blockHeight);
      if (index > 0) {
        pdf.setDrawColor(229, 231, 235);
        pdf.line(margin, y - 8, pageWidth - margin, y - 8);
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.setTextColor(16, 185, 129);
      pdf.text(entry.time, margin, y);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10.5);
      pdf.setTextColor(17, 24, 39);
      pdf.text(entry.sender, bodyX, y);
      y += 16;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      pdf.setTextColor(55, 65, 81);
      wrappedBody.forEach(line => {
        addPageIfNeeded(18);
        pdf.text(line, bodyX, y);
        y += 13;
      });
      y += 14;
    });
  }

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setDrawColor(229, 231, 235);
    pdf.line(margin, pageHeight - 34, pageWidth - margin, pageHeight - 34);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(107, 114, 128);
    pdf.text('SupraSpace', margin, pageHeight - 18);
    pdf.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 18, { align: 'right' });
  }

  downloadBlob(pdf.output('blob'), filename);
}

function ss4DocxRun(text: string, options: { bold?: boolean; color?: string; size?: number } = {}): string {
  const props = [
    options.bold ? '<w:b/>' : '',
    options.color ? `<w:color w:val="${options.color}"/>` : '',
    options.size ? `<w:sz w:val="${options.size}"/>` : '',
  ].join('');
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${escapeSS4DocxXml(text || ' ')}</w:t></w:r>`;
}

function ss4DocxParagraph(runs: string | string[], options: { spacingAfter?: number } = {}): string {
  const body = Array.isArray(runs) ? runs.join('') : ss4DocxRun(runs);
  const spacing = options.spacingAfter == null ? '' : `<w:spacing w:after="${options.spacingAfter}"/>`;
  return `<w:p>${spacing ? `<w:pPr>${spacing}</w:pPr>` : ''}${body}</w:p>`;
}

async function downloadSS4ThreadReportDocx(report: SS4ThreadReportDocument, filename: string) {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  const paragraphs = [
    ss4DocxParagraph([ss4DocxRun(report.title, { bold: true, size: 32, color: '111827' })], { spacingAfter: 120 }),
    ss4DocxParagraph([ss4DocxRun('SupraSpace Conversation Export', { bold: true, size: 20, color: '10B981' })], { spacingAfter: 160 }),
    ss4DocxParagraph([
      ss4DocxRun('Conversation: ', { bold: true }),
      ss4DocxRun(report.conversationName),
    ], { spacingAfter: 40 }),
    ss4DocxParagraph([
      ss4DocxRun('Date: ', { bold: true }),
      ss4DocxRun(`${report.dateLabel} (${report.timezoneLabel})`),
    ], { spacingAfter: 40 }),
    ss4DocxParagraph([
      ss4DocxRun('Generated: ', { bold: true }),
      ss4DocxRun(report.generatedAt),
    ], { spacingAfter: 40 }),
    ss4DocxParagraph([
      ss4DocxRun('Messages: ', { bold: true }),
      ss4DocxRun(`${report.messageCount}${report.truncated ? ' (first 1000 shown)' : ''}`),
    ], { spacingAfter: 240 }),
    ss4DocxParagraph([ss4DocxRun('Conversation Thread', { bold: true, size: 24, color: '111827' })], { spacingAfter: 120 }),
    ...(report.entries.length === 0
      ? [ss4DocxParagraph('No messages found for this date.', { spacingAfter: 120 })]
      : report.entries.flatMap(entry => [
        ss4DocxParagraph([
          ss4DocxRun(`[${entry.time}] `, { bold: true, color: '10B981' }),
          ss4DocxRun(entry.sender, { bold: true, color: '111827' }),
        ], { spacingAfter: 40 }),
        ...(entry.lines.length ? entry.lines : ['No text content']).map(line => ss4DocxParagraph(line, { spacingAfter: 40 })),
        ss4DocxParagraph(' ', { spacingAfter: 120 }),
      ])),
  ].join('');
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>');
  zip.folder('_rels')?.file('.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>');
  zip.folder('docProps')?.file('core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>SupraSpace Thread Report</dc:title><dc:creator>Suprah.AI</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString()}</dcterms:created></cp:coreProperties>`);
  zip.folder('docProps')?.file('app.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Suprah.AI</Application></Properties>');
  zip.folder('word')?.file('document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body></w:document>`);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  downloadBlob(blob, filename);
}

const avaColors = ['ss4-ava-accent', 'ss4-ava-purple', 'ss4-ava-teal'];
const getAvaColor = (name: string) => avaColors[(name || 'x').charCodeAt(0) % avaColors.length];

function GroupAvatarFace({ src, name, size = 13 }: { src?: string | null; name: string; size?: number }) {
  const resolved = resolveImageUrl(src);
  const [broken, setBroken] = React.useState(false);
  React.useEffect(() => { setBroken(false); }, [resolved]);
  if (resolved && !broken) {
    return <img src={resolved} alt="" className="w-full h-full object-cover" onError={() => setBroken(true)} />;
  }
  return <span className="text-white font-bold" style={{ fontSize: size }}>{(name || '?').trim().charAt(0).toUpperCase() || '#'}</span>;
}

function SS4AvatarImage({ src, name, className, size = 11 }: { src?: string | null; name: string; className?: string; size?: number }) {
  const resolved = resolveImageUrl(src);
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);

  if (!resolved || failedSrc === resolved) {
    return <span className="text-white font-semibold" style={{ fontSize: size }}>{ini(name)}</span>;
  }

  return <img src={resolved} alt="" className={className} onError={() => setFailedSrc(resolved)} />;
}

function ChannelFace({ conv, name, avatar, size = 13 }: { conv: SSConversation; name: string; avatar?: string | null; size?: number }) {
  const emoji = getConvEmoji(conv);
  const resolved = resolveImageUrl(avatar);
  if (!resolved && emoji) return <span style={{ fontSize: size + 4, lineHeight: 1 }}>{emoji}</span>;
  return <GroupAvatarFace src={avatar} name={name} size={size} />;
}

interface CrmUser { _id: string; fullName: string; username: string; email?: string; avatar?: string; role: string; department?: string | null }
type SSMessageSearchResult = Omit<SSMessage, 'conversationId' | 'sender'> & {
  conversationId?: string | (Partial<SSConversation> & { _id?: string });
  sender?: Partial<SSMessage['sender']>;
};
type ConversationFilter = 'all' | 'unread' | 'read' | 'mentions';
const CONVERSATION_FILTERS: Array<{ key: ConversationFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'read', label: 'Read' },
  { key: 'mentions', label: 'Mentions' },
];
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function mentionAliasesForUser(fullName?: string | null, username?: string | null): string[] {
  const aliases = new Set<string>();
  const name = (fullName || '').trim();
  const user = (username || '').trim().replace(/^@/, '');
  const parts = name.split(/\s+/).filter(Boolean);
  if (name) aliases.add(name);
  if (parts[0]) aliases.add(parts[0]);
  if (parts.length >= 2) aliases.add(`${parts[0]} ${parts[parts.length - 1]}`);
  if (user) aliases.add(user);
  return [...aliases].filter(Boolean);
}

function normalizeMentionSearchText(value: string): string {
  return (value || '')
    .normalize('NFKC')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/[*_~`]+/g, '')
    .replace(/\s+/g, ' ');
}

function renderMentionSuggestionLabel(label: string, query: string | null): React.ReactNode {
  const display = `@${label}`;
  const needle = normalizeMentionSearchText(query || '').trim();
  if (!needle) return display;
  const index = normalizeMentionSearchText(display).toLowerCase().indexOf(needle.toLowerCase());
  if (index < 0) return display;
  return (
    <>
      {display.slice(0, index)}
      <span className="rounded px-0.5 bg-white/15">{display.slice(index, index + needle.length)}</span>
      {display.slice(index + needle.length)}
    </>
  );
}

function contentMentionsUser(content: string | null | undefined, fullName?: string | null, username?: string | null, userId?: string | null, mentionGroups: SupraSpaceMentionGroup[] = []): boolean {
  if (!content) return false;
  const mentionText = normalizeMentionSearchText(content);
  if (/(^|[^\w@])@\s*all(?=$|[^\w])/i.test(mentionText)) return true;
  if (userBelongsToMentionedGroup(content, userId, mentionGroups)) return true;
  return mentionAliasesForUser(fullName, username).some((alias) => {
    const normalizedAlias = escapeRegExp(alias).replace(/\s+/g, '\\s+');
    return new RegExp(`(^|[^\\w@])@\\s*${normalizedAlias}(?=$|[^\\w])`, 'i').test(mentionText);
  });
}

function isConvUnreadForUser(conv: SSConversation, uid: string, manualUnread: Set<string>): boolean {
  if (manualUnread.has(conv._id)) return true;
  if ((conv.unreadCount || 0) > 0) return true;
  const msg = conv.lastMessage;
  return !!uid && !!msg && !msg.isDeleted && msg.sender?._id !== uid && !msg.readBy?.includes(uid);
}

function hasUnreadMentionForUser(
  conv: SSConversation,
  uid: string,
  fullName?: string | null,
  username?: string | null,
  cachedMessages?: SSMessage[],
  mentionGroups: SupraSpaceMentionGroup[] = [],
): boolean {
  if (!uid) return false;
  if ((conv.unreadMentionCount || 0) > 0) return true;
  const candidates = cachedMessages?.length ? cachedMessages : (conv.lastMessage ? [conv.lastMessage as unknown as SSMessage] : []);
  return candidates.some((msg) =>
    !!msg &&
    !msg.isDeleted &&
    msg.sender?._id !== uid &&
    !msg.readBy?.includes(uid) &&
    contentMentionsUser(msg.content, fullName, username, uid, mentionGroups)
  );
}

function themeVars(theme?: SSConversation['theme']): React.CSSProperties & Record<`--${string}`, string> {
  if (!theme?.accent) return {};
  const a = theme.accent;
  return {
    '--accent': a,
    '--accent-text': a,
    '--accent-muted': `${a}26`,
    '--bubble-own-bg': `linear-gradient(145deg, ${a}, ${a})`,
  };
}

const DateSep = React.memo(function DateSep({ date }: { date: string }) {
  return (
    <div className="flex items-center gap-2.5 sm:gap-3 my-2 sm:my-3 px-4 sm:px-5" style={{ userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div className="flex-1 ss4-date-line" />
      <span className="ss4-date-chip">{fmtDate(date)}</span>
      <div className="flex-1 ss4-date-line" />
    </div>
  );
});

function VoicePlayer({ convId, msgId, duration, own, sourceUrl }: { convId: string; msgId: string; duration?: number; own: boolean; sourceUrl?: string }) {
  const { crmToken } = useSupraSpaceMessenger();
  const audioRef = React.useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = React.useState(false);
  const [cur, setCur] = React.useState(0);
  const [audioErr, setAudioErr] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const total = duration || 0;
  const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
  const proxySrc = `${API_BASE}/api/supraspace/conversations/${convId}/messages/${msgId}/voice`;

  const handlePlay = React.useCallback(() => {
    const a = audioRef.current;
    if (!a || pending || (!sourceUrl && !crmToken)) return;
    if (playing) { a.pause(); return; }
    if (audioErr) a.load();
    setAudioErr(false);
    setPending(true);
    a.play()
      .then(() => setPending(false))
      .catch(() => { setPending(false); setAudioErr(true); });
  }, [playing, pending, crmToken, sourceUrl, audioErr]);

  return (
    <div className={cn('ss4-voice-bar', own ? 'ss4-file-own' : 'ss4-file-other')} style={{ minWidth: 200, maxWidth: 280 }}>
      <button
        type="button"
        onClick={handlePlay}
        className="h-8 w-8 rounded-full flex items-center justify-center shrink-0"
        title={audioErr ? 'Retry audio playback' : playing ? 'Pause voice message' : 'Play voice message'}
        aria-label={audioErr ? 'Retry audio playback' : playing ? 'Pause voice message' : 'Play voice message'}
        style={{ background: own ? 'rgba(255,255,255,0.18)' : 'var(--accent-muted)', color: own ? '#fff' : 'var(--accent)' }}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </button>
      <div className="flex-1 min-w-0">
        {audioErr ? (
          <p className="ss4-mono" style={{ fontSize: 10, color: 'var(--danger, #f87171)' }}>Unable to play audio</p>
        ) : (
          <>
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: own ? 'rgba(255,255,255,0.2)' : 'var(--border-2)' }}>
              <div style={{ width: total ? `${Math.min(100, (cur / total) * 100)}%` : '0%', height: '100%', background: own ? '#fff' : 'var(--accent)', transition: 'width .1s linear' }} />
            </div>
            <p className="ss4-mono mt-1" style={{ fontSize: 10, color: own ? 'rgba(255,255,255,0.8)' : 'var(--text-tertiary)' }}>
              {fmtDuration(cur)}{total ? ` / ${fmtDuration(total)}` : ''}
            </p>
          </>
        )}
      </div>
      <audio
        ref={audioRef}
        src={sourceUrl || (crmToken ? `${proxySrc}?t=${encodeURIComponent(crmToken)}` : undefined)}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setCur(0); }}
        onTimeUpdate={e => setCur((e.target as HTMLAudioElement).currentTime)}
        onError={() => setAudioErr(true)}
      />
    </div>
  );
}

function PollCard({ poll, uid, onVote }: { poll: NonNullable<SSMessage['poll']>; uid: string; onVote: (optionId: string) => void }) {
  const totalVotes = poll.options.reduce((n, o) => n + (o.votes?.length || 0), 0);
  return (
    <div className="ss4-card p-3.5" style={{ minWidth: 240, maxWidth: 320 }}>
      <div className="flex items-center gap-2 mb-2">
        <BarChart3 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
        <p className="font-bold" style={{ fontSize: 13, color: 'var(--text-primary)' }}>{poll.question}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        {poll.options.map(o => {
          const count = o.votes?.length || 0;
          const pct = totalVotes ? Math.round((count / totalVotes) * 100) : 0;
          const mine = (o.votes || []).includes(uid);
          return (
            <button key={o.id} onClick={() => !poll.closed && onVote(o.id)} className="ss4-poll-opt text-left px-3 py-2"
              style={{ borderColor: mine ? 'var(--accent)' : 'var(--border-2)' }}>
              <div className="ss4-poll-fill" style={{ width: `${pct}%` }} />
              <div className="relative flex items-center justify-between gap-2">
                <span style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: mine ? 700 : 500 }}>
                  {mine && <CheckIcon className="inline h-3 w-3 mr-1" style={{ color: 'var(--accent)' }} />}{o.text}
                </span>
                <span className="ss4-mono shrink-0" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{pct}%</span>
              </div>
            </button>
          );
        })}
      </div>
      <p className="mt-2" style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>
        {totalVotes} vote{totalVotes === 1 ? '' : 's'}{poll.allowMultiple ? ' · multiple choice' : ''}{poll.closed ? ' · closed' : ''}
      </p>
    </div>
  );
}

function EventCard({ event, uid, onRsvp }: { event: NonNullable<SSMessage['event']>; uid: string; onRsvp: (r: 'going' | 'maybe' | 'declined') => void }) {
  const mine: 'going' | 'maybe' | 'declined' | null =
    (event.going || []).includes(uid) ? 'going' : (event.maybe || []).includes(uid) ? 'maybe' : (event.declined || []).includes(uid) ? 'declined' : null;
  const start = new Date(event.startTime);
  return (
    <div className="ss4-card overflow-hidden" style={{ minWidth: 240, maxWidth: 320 }}>
      <div className="px-3.5 py-2.5" style={{ background: 'var(--accent-muted)', borderBottom: '1px solid var(--border-1)' }}>
        <div className="flex items-center gap-2">
          <CalendarPlus className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          <p className="font-bold" style={{ fontSize: 13, color: 'var(--text-primary)' }}>{event.title}</p>
        </div>
      </div>
      <div className="px-3.5 py-3 flex flex-col gap-1.5">
        <div className="flex items-center gap-2" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          <Clock className="h-3.5 w-3.5 shrink-0" />
          {start.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: MDT_TZ })}
        </div>
        {event.location ? (
          <div className="flex items-center gap-2" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            <MapPin className="h-3.5 w-3.5 shrink-0" />{event.location}
          </div>
        ) : null}
        {event.description ? <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{event.description}</p> : null}
        <div className="flex items-center gap-1.5 mt-1">
          {(['going', 'maybe', 'declined'] as const).map(r => (
            <button key={r} onClick={() => onRsvp(r)}
              className="flex-1 h-7 rounded-lg capitalize transition-all"
              style={{
                fontSize: 11, fontWeight: 600,
                background: mine === r ? 'var(--accent)' : 'var(--bg-hover)',
                color: mine === r ? '#fff' : 'var(--text-secondary)',
                border: '1px solid var(--border-2)'
              }}>
              {r} {event[r]?.length ? `· ${event[r].length}` : ''}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

async function imageUrlToPngBlob(url: string): Promise<Blob> {
  const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(url)}`;
  const res = await fetch(proxyUrl, { cache: 'no-store', credentials: 'include' });
  if (!res.ok) throw new Error('proxy failed');
  const blob = await res.blob();
  if (blob.type === 'image/png') return blob;

  const img = new Image();
  const blobUrl = URL.createObjectURL(blob);
  img.src = blobUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('image decode failed'));
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || 400;
  canvas.height = img.naturalHeight || 400;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  ctx.drawImage(img, 0, 0);
  URL.revokeObjectURL(blobUrl);
  const copyBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(result => result ? resolve(result) : reject(new Error('png encode failed')), 'image/png');
  });
  return copyBlob;
}

async function copyImageToClipboard(url: string): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    throw new Error('image clipboard unavailable');
  }
  const resolvedUrl = resolveImageUrl(url) || url;
  await navigator.clipboard.write([
    new ClipboardItem({ 'image/png': imageUrlToPngBlob(resolvedUrl) }),
  ]);
}

async function mediaUrlToBlob(url: string): Promise<Blob> {
  const resolvedUrl = resolveImageUrl(url) || url;
  const fetchUrl = resolvedUrl.includes('.r2.cloudflarestorage.com')
    ? `/api/proxy-image?url=${encodeURIComponent(resolvedUrl)}`
    : resolvedUrl;
  const res = await fetch(fetchUrl, { cache: 'no-store', credentials: 'include' });
  if (!res.ok) throw new Error('media fetch failed');
  return res.blob();
}

type SS4PastedMediaReference = { url: string; local: boolean };
type SS4ShareTargetManifest = {
  files?: Array<{ name?: string; type?: string; lastModified?: number; path?: string }>;
};
const SS4_SHARE_TARGET_PREFIX = '/__ss4-share-target';

function cleanSS4PastedUrlCandidate(value: string): string {
  return value
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^<+|>+$/g, '')
    .replace(/[)\].,;]+$/g, '');
}

function isSS4MediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:' && parsed.protocol !== 'file:') return false;
    const extension = getMediaExtension(parsed.pathname);
    return Boolean(extension && SS4_PASTED_ATTACHMENT_EXTENSIONS.has(extension));
  } catch {
    return false;
  }
}

function getSS4PastedMediaReference(text: string, html: string): SS4PastedMediaReference | null {
  const candidates: string[] = [];
  const add = (value?: string | null) => {
    if (!value) return;
    const cleaned = cleanSS4PastedUrlCandidate(value);
    if (cleaned) candidates.push(cleaned);
  };

  const rawText = text || '';
  if (!rawText.trim() && html) {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelectorAll('[src], [href]').forEach(node => {
        add(node.getAttribute('src'));
        add(node.getAttribute('href'));
      });
      add(doc.body?.textContent || '');
    } catch {
    }
  }

  const directMatches = rawText.match(/(?:https?:\/\/|file:\/\/)[^\s<>"']+/gi) || [];
  directMatches.forEach(add);
  const compactText = rawText.replace(/\s+/g, '');
  if (/^(?:https?:\/\/|file:\/\/)/i.test(compactText)) add(compactText);
  add(rawText);

  for (const candidate of candidates) {
    if (!isSS4MediaUrl(candidate)) continue;
    const reference = { url: candidate, local: candidate.toLowerCase().startsWith('file://') };
    if (!rawText.trim() || isOnlySS4PastedMediaReference(rawText, reference)) return reference;
  }
  return null;
}

function isOnlySS4PastedMediaReference(text: string, reference: SS4PastedMediaReference | null): boolean {
  if (!reference) return false;
  const compactText = (text || '').replace(/\s+/g, '');
  return compactText === reference.url.replace(/\s+/g, '');
}

async function ss4PastedMediaUrlToFile(url: string): Promise<File> {
  const blob = await mediaUrlToBlob(url);
  const parsed = new URL(url);
  const rawName = decodeURIComponent(parsed.pathname.split('/').filter(Boolean).pop() || '');
  const extension = getMediaExtension(rawName) || getSS4PreferredExtensionForMime(blob.type);
  const baseName = sanitizeSS4PastedFileBaseName(rawName, blob.type.startsWith('video/') ? 'pasted-video' : 'pasted-media');
  const mimeType = normalizeSS4ClipboardMimeType(blob.type) || SS4_MEDIA_EXTENSION_MIME[extension] || 'application/octet-stream';
  const fileName = getMediaExtension(baseName) ? baseName : `${baseName}${extension || ''}`;
  return normalizeSS4ClipboardFile(new File([blob], fileName, { type: mimeType, lastModified: Date.now() }), mimeType);
}

async function copyAttachmentToClipboard(attachment: SSAttachment): Promise<'file' | 'link'> {
  const mimeType = getAttachmentMimeType(attachment).split(';')[0].trim() || 'application/octet-stream';
  if (isImageAttachment(attachment)) {
    try {
      await copyImageToClipboard(attachment.url);
      return 'file';
    } catch {
    }
  }

  if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    const supports = (ClipboardItem as unknown as { supports?: (type: string) => boolean }).supports;
    if (supports?.(mimeType)) {
      const resolvedUrl = resolveImageUrl(attachment.url) || attachment.url;
      const blobPromise = mediaUrlToBlob(resolvedUrl).then(blob => blob.type === mimeType ? blob : blob.slice(0, blob.size, mimeType));
      await navigator.clipboard.write([
        new ClipboardItem({ [mimeType]: blobPromise }),
      ]);
      return 'file';
    }
  }

  if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
  await navigator.clipboard.writeText(resolveImageUrl(attachment.url) || attachment.url);
  return 'link';
}

function clipboardAttachmentFiles(data: DataTransfer | null | undefined): File[] {
  if (!data) return [];
  const byName = new Set<string>();
  const files: File[] = [];
  const add = (file: File | null, sourceType?: string | null) => {
    if (!file || file.size <= 0) return;
    const rawKey = `${file.name || ''}:${file.type || ''}:${sourceType || ''}:${file.size}:${file.lastModified || ''}`;
    if (byName.has(rawKey)) return;
    const normalized = normalizeSS4ClipboardFile(file, sourceType, files.length);
    const key = `${normalized.name}:${normalized.type}:${normalized.size}`;
    if (byName.has(key)) return;
    byName.add(rawKey);
    byName.add(key);
    files.push(normalized);
  };
  Array.from(data.files || []).forEach(file => add(file, file.type));
  Array.from(data.items || []).forEach(item => {
    if (item.kind === 'file') add(item.getAsFile(), item.type);
  });
  return files;
}
async function readSS4ClipboardMediaFiles(): Promise<File[]> {
  const clipboard = navigator.clipboard as Clipboard & { read?: () => Promise<ClipboardItem[]> };
  if (!clipboard?.read) throw new Error('clipboard media read unavailable');
  const items = await clipboard.read();
  const files: File[] = [];
  const keys = new Set<string>();
  for (const item of items) {
    for (const type of item.types || []) {
      const mimeType = normalizeSS4ClipboardMimeType(type);
      if (!mimeType.startsWith('image/') && !mimeType.startsWith('video/')) continue;
      const blob = await item.getType(type);
      if (!blob || blob.size <= 0) continue;
      const extension = getSS4PreferredExtensionForMime(mimeType);
      const base = mimeType.startsWith('video/') ? `pasted-video-${files.length + 1}` : `pasted-image-${files.length + 1}`;
      const file = normalizeSS4ClipboardFile(new File([blob], `${base}${extension || ''}`, { type: mimeType || blob.type, lastModified: Date.now() }), type, files.length);
      const key = attachmentFileKey(file);
      if (keys.has(key)) continue;
      keys.add(key);
      files.push(file);
    }
  }
  return files;
}

async function readSS4ShareTargetFiles(shareTargetId: string): Promise<File[]> {
  const id = encodeURIComponent(shareTargetId);
  const manifestRes = await fetch(`${SS4_SHARE_TARGET_PREFIX}/${id}/manifest`, { cache: 'no-store' });
  if (!manifestRes.ok) throw new Error('shared media manifest unavailable');
  const manifest = await manifestRes.json() as SS4ShareTargetManifest;
  const files = await Promise.all((manifest.files || []).map(async (entry, index) => {
    if (!entry.path) return null;
    const fileRes = await fetch(entry.path, { cache: 'no-store' });
    if (!fileRes.ok) return null;
    const blob = await fileRes.blob();
    if (!blob.size) return null;
    const normalizedType = normalizeSS4ClipboardMimeType(entry.type || blob.type) || blob.type || 'application/octet-stream';
    const extension = getSS4PreferredExtensionForMime(normalizedType);
    const fallbackName = `${normalizedType.startsWith('video/') ? 'shared-video' : 'shared-media'}-${index + 1}${extension || ''}`;
    const file = new File([blob], entry.name || fallbackName, {
      type: normalizedType,
      lastModified: entry.lastModified || Date.now(),
    });
    return normalizeSS4ClipboardFile(file, normalizedType, index);
  }));
  return files.filter((file): file is File => Boolean(file && (isImageFileLike(file) || isVideoFileLike(file))));
}

function attachmentFileKey(file: File): string {
  return `${file.name}:${file.type}:${file.size}`;
}

function downloadBlob(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename || 'download';
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

async function downloadMediaFile(url: string, filename: string): Promise<void> {
  const blob = await mediaUrlToBlob(url);
  downloadBlob(blob, filename);
}

const clampLightboxZoom = (value: number) => Math.min(4, Math.max(1, Number(value.toFixed(2))));
const touchDistance = (touches: React.TouchList | TouchList) => {
  const [first, second] = [touches[0], touches[1]];
  if (!first || !second) return 0;
  return Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
};

type SS4LocalPreviewAttachment = SSAttachment & { localPreviewUrl?: string };
type SS4MediaViewerItem = {
  id?: string;
  src: string;
  type: 'image' | 'video';
  name: string;
  mimeType?: string;
  poster?: string;
};

function getAttachmentLocalPreviewUrl(attachment: SSAttachment): string | undefined {
  const localPreviewUrl = (attachment as SS4LocalPreviewAttachment).localPreviewUrl;
  return typeof localPreviewUrl === 'string' && localPreviewUrl ? localPreviewUrl : undefined;
}

function getAttachmentImagePreviewUrl(attachment: SSAttachment): string {
  return getAttachmentLocalPreviewUrl(attachment) || attachment.thumbnailUrl || attachment.url;
}

function getAttachmentMediaUrl(attachment: SSAttachment): string {
  return getAttachmentLocalPreviewUrl(attachment) || attachment.url;
}

function mergeLocalAttachmentPreviews(message: SSMessage, localPreviewUrls: string[]): SSMessage {
  if (!localPreviewUrls.length) return message;
  return {
    ...message,
    attachments: (message.attachments || []).map((attachment, index) => {
      const localPreviewUrl = localPreviewUrls[index];
      return localPreviewUrl ? ({ ...attachment, localPreviewUrl } as SSAttachment) : attachment;
    }),
  };
}

const SS4_IMAGE_RECOVER_FALLBACK_MS = 8000;
const SS4_IMAGE_LOAD_TIMEOUT_MS = 20000;
const SS4_NO_PREVIEW_IMAGE_MIME_TYPES = new Set(['image/heic', 'image/heif', 'image/tiff']);

function isNoPreviewImageAttachment(attachment: SSAttachment): boolean {
  return SS4_NO_PREVIEW_IMAGE_MIME_TYPES.has(getAttachmentMimeType(attachment).split(';')[0].trim().toLowerCase());
}

function SS4ImageAction({ label, testId, role, primary = false, onActivate }: { label: string; testId: string; role: 'button' | 'link'; primary?: boolean; onActivate: () => void }) {
  return (
    <span
      role={role}
      tabIndex={0}
      data-testid={testId}
      onClick={event => {
        event.preventDefault();
        event.stopPropagation();
        onActivate();
      }}
      onKeyDown={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        onActivate();
      }}
      className="cursor-pointer rounded-lg px-2.5 py-1.5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
      style={primary ? { fontSize: 11, background: 'var(--accent-muted)', color: 'var(--accent-text)' } : { fontSize: 11, border: '1px solid var(--border-2)', color: 'var(--text-secondary)' }}
    >
      {label}
    </span>
  );
}

function openSS4ImageInNewTab(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function SS4RemoteImage({ src, alt, className, style, imageClassName, imageStyle, onRecover, onLoadDimensions, openUrl, previewUnavailable = false }: { src: string; alt: string; className?: string; style?: React.CSSProperties; imageClassName?: string; imageStyle?: React.CSSProperties; onRecover?: () => void; onLoadDimensions?: React.ReactEventHandler<HTMLImageElement>; openUrl?: string; previewUnavailable?: boolean }) {
  const previewUrl = src;
  const fileUrl = openUrl || previewUrl;
  const [loadedUrl, setLoadedUrl] = React.useState<string | null>(null);
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
  const [retryKey, setRetryKey] = React.useState(0);
  const recoveredUrlRef = React.useRef<string | null>(null);
  const recoverTimerRef = React.useRef<number | null>(null);
  const loading = !previewUnavailable && loadedUrl !== previewUrl && failedUrl !== previewUrl;
  const failed = !previewUnavailable && failedUrl === previewUrl;

  const clearRecoverTimer = React.useCallback(() => {
    if (recoverTimerRef.current !== null) {
      window.clearTimeout(recoverTimerRef.current);
      recoverTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => clearRecoverTimer, [clearRecoverTimer, previewUrl]);

  React.useEffect(() => {
    if (!loading) return;
    const timer = window.setTimeout(() => setFailedUrl(previewUrl), SS4_IMAGE_LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [loading, previewUrl, retryKey]);

  const retryImage = () => {
    clearRecoverTimer();
    recoveredUrlRef.current = previewUrl;
    setFailedUrl(null);
    setRetryKey(key => key + 1);
    onRecover?.();
  };

  return (
    <div className={cn('relative isolate overflow-hidden bg-black/10', className)} style={{ ...(loading || failed || previewUnavailable ? { minWidth: 120, minHeight: 120 } : {}), ...style }}>
      {loading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2" style={{ background: 'var(--bg-hover)', color: 'var(--text-tertiary)' }}>
          <Loader2 className="h-5 w-5 animate-spin" />
          <span style={{ fontSize: 11 }}>Loading image</span>
        </div>
      )}
      {previewUnavailable ? (
        <div data-testid="ss-image-no-preview" className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-2 text-center" style={{ background: 'var(--bg-hover)', color: 'var(--text-tertiary)' }}>
          <ImageIcon className="h-6 w-6" aria-hidden="true" />
          <span style={{ fontSize: 11 }}>Preview not available</span>
          <SS4ImageAction label="Open file" testId="ss-image-open" role="link" primary onActivate={() => openSS4ImageInNewTab(fileUrl)} />
        </div>
      ) : failed ? (
        <div data-testid="ss-image-unavailable" className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-2 text-center" style={{ background: 'var(--bg-hover)', color: 'var(--text-tertiary)' }}>
          <ImageIcon className="h-6 w-6" aria-hidden="true" />
          <span style={{ fontSize: 11 }}>Image unavailable</span>
          <span className="flex flex-wrap items-center justify-center gap-1.5">
            <SS4ImageAction label="Retry" testId="ss-image-retry" role="button" primary onActivate={retryImage} />
            <SS4ImageAction label="Open" testId="ss-image-open" role="link" onActivate={() => openSS4ImageInNewTab(fileUrl)} />
          </span>
        </div>
      ) : (
        <img
          key={`${previewUrl}:${retryKey}`}
          src={previewUrl}
          alt={alt}
          className={cn('h-full w-full object-contain', imageClassName)}
          style={{ display: 'block', ...imageStyle, ...(loading ? { opacity: 0 } : {}) }}
          decoding="async"
          onLoad={(event) => {
            clearRecoverTimer();
            setLoadedUrl(previewUrl);
            onLoadDimensions?.(event);
          }}
          onError={() => {
            if (onRecover && recoveredUrlRef.current !== previewUrl) {
              recoveredUrlRef.current = previewUrl;
              clearRecoverTimer();
              recoverTimerRef.current = window.setTimeout(() => {
                recoverTimerRef.current = null;
                setFailedUrl(previewUrl);
              }, SS4_IMAGE_RECOVER_FALLBACK_MS);
              onRecover();
              return;
            }
            clearRecoverTimer();
            setFailedUrl(previewUrl);
          }}
        />
      )}
    </div>
  );
}

function SS4AttachmentImage({ attachment, alt, className, style, imageClassName, imageStyle, onRecover, onLoadDimensions }: { attachment: SSAttachment; alt: string; className?: string; style?: React.CSSProperties; imageClassName?: string; imageStyle?: React.CSSProperties; onRecover?: () => void; onLoadDimensions?: React.ReactEventHandler<HTMLImageElement> }) {
  return <SS4RemoteImage src={getAttachmentImagePreviewUrl(attachment)} alt={alt} className={className} style={style} imageClassName={imageClassName} imageStyle={imageStyle} onRecover={onRecover} onLoadDimensions={onLoadDimensions} openUrl={attachment.url || getAttachmentLocalPreviewUrl(attachment)} previewUnavailable={isNoPreviewImageAttachment(attachment)} />;
}

function SS4AttachmentVideo({ attachment, className, style, onExpand, onPlaybackFailure }: { attachment: SSAttachment; className?: string; style?: React.CSSProperties; onExpand?: () => void; onPlaybackFailure?: () => void }) {
  const localPreviewUrl = getAttachmentLocalPreviewUrl(attachment);
  const mediaUrl = getAttachmentMediaUrl(attachment);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [reloadKey, setReloadKey] = React.useState(0);
  const recoveryTimerRef = React.useRef<number | null>(null);
  const recoveredUrlRef = React.useRef<string | null>(null);

  const clearRecoveryTimer = React.useCallback(() => {
    if (recoveryTimerRef.current !== null) {
      window.clearTimeout(recoveryTimerRef.current);
      recoveryTimerRef.current = null;
    }
  }, []);

  const recoverPlayback = React.useCallback(() => {
    clearRecoveryTimer();
    if (recoveredUrlRef.current === mediaUrl) return;
    recoveredUrlRef.current = mediaUrl;
    setLoadFailed(true);
    onPlaybackFailure?.();
  }, [clearRecoveryTimer, mediaUrl, onPlaybackFailure]);

  React.useEffect(() => {
    clearRecoveryTimer();
    recoveredUrlRef.current = null;
    setLoadFailed(false);
    setReloadKey(0);
    return clearRecoveryTimer;
  }, [clearRecoveryTimer, mediaUrl]);

  const retryPlayback = () => {
    recoveredUrlRef.current = null;
    setLoadFailed(false);
    setReloadKey(key => key + 1);
    onPlaybackFailure?.();
  };

  const watchPlaybackStart = () => {
    clearRecoveryTimer();
    recoveryTimerRef.current = window.setTimeout(recoverPlayback, 8000);
  };

  return (
    <div className="relative" style={loadFailed ? { aspectRatio: '16 / 9' } : undefined}>
      {!loadFailed && (
        <video
          key={`${mediaUrl}:${reloadKey}`}
          src={mediaUrl}
          controls
          preload={localPreviewUrl ? 'auto' : 'metadata'}
          poster={attachment.thumbnailUrl || undefined}
          playsInline
          className={className}
          style={{ aspectRatio: '16 / 9', background: 'rgba(0,0,0,0.18)', objectFit: 'contain', ...style }}
          onError={recoverPlayback}
          onPlay={watchPlaybackStart}
          onPause={clearRecoveryTimer}
          onEnded={clearRecoveryTimer}
          onTimeUpdate={event => {
            if (event.currentTarget.currentTime > 0.05) clearRecoveryTimer();
          }}
        />
      )}
      {loadFailed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl px-4 text-center" style={{ background: 'var(--bg-hover)', color: 'var(--text-tertiary)', border: '1px solid var(--border-2)' }}>
          <Film className="h-7 w-7" aria-hidden="true" />
          <span style={{ fontSize: 11 }}>Video unavailable</span>
          <button type="button" onClick={retryPlayback} className="rounded-lg px-3 py-1.5 font-semibold" style={{ fontSize: 11, background: 'var(--accent-muted)', color: 'var(--accent-text)' }}>Retry</button>
        </div>
      )}
      {onExpand && (
        <button
          type="button"
          onClick={event => { event.preventDefault(); event.stopPropagation(); onExpand(); }}
          className="absolute left-2 top-2 z-10 flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          style={{ background: 'rgba(0,0,0,0.62)', color: '#fff' }}
          title="Open video viewer"
          aria-label="Open video viewer"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

function createSS4VideoThumbnail(file: File): Promise<Blob | null> {
  return new Promise(resolve => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    let settled = false;
    const finish = (blob: Blob | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
      resolve(blob);
    };
    const draw = () => {
      const width = video.videoWidth || 720;
      const height = video.videoHeight || 1280;
      const scale = Math.min(1, 720 / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return finish(null);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(blob => finish(blob), 'image/jpeg', 0.78);
    };
    const timeout = window.setTimeout(() => finish(null), 7000);
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      video.currentTime = Math.min(0.2, duration / 3 || 0.1);
    };
    video.onseeked = draw;
    video.onloadeddata = () => {
      if (!Number.isFinite(video.duration) || video.duration === 0) draw();
    };
    video.onerror = () => finish(null);
    video.src = url;
    video.load();
  });
}

async function appendSS4VideoThumbnails(formData: FormData, files: File[]) {
  const thumbnails = await Promise.all(files.map(async (file, index) => {
    if (!isVideoFileLike(file)) return null;
    const thumbnail = await createSS4VideoThumbnail(file).catch(() => null);
    return thumbnail ? { index, thumbnail } : null;
  }));
  thumbnails.forEach(item => {
    if (!item) return;
    formData.append('thumbnails', item.thumbnail, `video-${item.index}-thumb.jpg`);
    formData.append('thumbnailIndexes', String(item.index));
  });
}

const Bubble = React.memo(function Bubble({
  message, isOwn, showAvatar, uid, onReply, onDelete, onPin, isPinned, onOpenMedia,
  onReact, onVotePoll, onRsvp, nameFor, mediaGallery, onRefreshMedia, onJumpToMessage, disableActions, suppressActionsDuringScroll, members = [], mentionAliases = [], groupMentions = [], hideTime = false, onEditSave, onForward, defaultReactionEmoji, operationalKind, messageTextSize, failedSend, onRetryFailed,
}: {
  message: SSMessage; isOwn: boolean; showAvatar: boolean; uid: string;
  onReply: (m: SSMessage) => void; onDelete: (id: string) => void;
  onPin?: (id: string) => void; isPinned?: boolean;
  onOpenMedia?: (v: SS4MediaViewerItem & { gallery?: SS4MediaViewerItem[]; index?: number }) => void;
  onReact: (id: string, emoji: string) => void;
  onVotePoll: (id: string, optionId: string) => void;
  onRsvp: (id: string, r: 'going' | 'maybe' | 'declined') => void;
  nameFor: (id: string) => string;
  mediaGallery?: SS4MediaViewerItem[];
  onRefreshMedia?: () => void;
  onJumpToMessage?: (messageId: string, createdAt?: string) => void;
  disableActions?: boolean;
  suppressActionsDuringScroll?: boolean;
  members?: Array<{ _id: string; fullName: string; avatar?: string; displayNickname?: string }>;
  mentionAliases?: string[];
  groupMentions?: SupraSpaceGroupMentionRender[];
  hideTime?: boolean;
  onEditSave?: (id: string, content: string, replacementFiles?: File[], replaceIndex?: number | null) => Promise<void>;
  onForward?: (m: SSMessage) => void;
  defaultReactionEmoji?: string;
  operationalKind?: OperationalMessageKind | null;
  messageTextSize: SupraSpaceMessageTextSize;
  failedSend?: FailedSend;
  onRetryFailed?: (failedSend: FailedSend) => void;
}) {
  const renderedContent = React.useMemo(
    () => renderMessageContent(message.content, isOwn, mentionAliases, groupMentions),
    [message.content, isOwn, mentionAliases, groupMentions]
  );
  const [hov, setHov] = React.useState(false);
  const [openReactPop, setOpenReactPop] = React.useState<string | null>(null);
  type PickerPosition = {
    top: number;
    left?: number;
    right?: number;
    boundary?: { top: number; right: number; bottom: number; left: number };
  };
  const [pickerPos, setPickerPos] = React.useState<PickerPosition | null>(null);
  const pickerPosRef = React.useRef<PickerPosition | null>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const barWidthRef = React.useRef(0);
  const barHeightRef = React.useRef(0);
  const nativeApp = useIsNativeApp();
  const { available: safetyAvailable } = useAppSafety();
  const [safetyRequest, setSafetyRequest] = React.useState<'report' | 'block' | null>(null);
  const [mobileMenu, setMobileMenu] = React.useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = React.useState(false);
  const [mobileEmojiSheetOpen, setMobileEmojiSheetOpen] = React.useState(false);
  const longPressTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionHoverLockRef = React.useRef(false);
  const [editMode, setEditMode] = React.useState(false);
  const [editDraft, setEditDraft] = React.useState('');
  const [editEmojiOpen, setEditEmojiOpen] = React.useState(false);
  const [editSaving, setEditSaving] = React.useState(false);
  const [editWidth, setEditWidth] = React.useState<number | null>(null);
  const editAreaRef = React.useRef<HTMLDivElement>(null);
  const editSelectionRangeRef = React.useRef<Range | null>(null);
  const editFileInputRef = React.useRef<HTMLInputElement>(null);
  const editSingleFileInputRef = React.useRef<HTMLInputElement>(null);
  const [editReplacementFiles, setEditReplacementFiles] = React.useState<File[]>([]);
  const [editReplaceIndex, setEditReplaceIndex] = React.useState<number | null>(null);
  const [editTextColor, setEditTextColor] = React.useState('#ffffff');
  const [editTextColorChosen, setEditTextColorChosen] = React.useState(false);
  const [editFontFamily, setEditFontFamily] = React.useState<SS4FontFamilyId>(SS4_DEFAULT_FONT_FAMILY);
  const [editFontFamilyChosen, setEditFontFamilyChosen] = React.useState(false);
  const [editFontSize, setEditFontSize] = React.useState<SS4FontSize>(SS4_DEFAULT_FONT_SIZE);
  const [editFontSizeChosen, setEditFontSizeChosen] = React.useState(false);
  const [editTextPalette, setEditTextPalette] = React.useState(SS4_TEXT_COLORS);
  const [editColorPickerOpen, setEditColorPickerOpen] = React.useState(false);
  const [editPasteMode, setEditPasteMode] = React.useState<PasteMode>('formatted');
  const editPastePlainTextShortcutRef = React.useRef(false);
  const editPasteUndoRef = React.useRef<{ beforeHtml: string; afterHtml: string } | null>(null);
  const [editActiveFormats, setEditActiveFormats] = React.useState<Record<RichTextFormat, boolean>>({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    list: false,
    numbered: false,
    quote: false,
    code: false,
  });
  const [editTypingFormats, setEditTypingFormats] =
    React.useState<SS4InlineTypingPreferences>(
      createSS4InlineTypingPreferences,
    );
  const [moreActionsOpen, setMoreActionsOpen_] = React.useState(false);
  const moreActionsOpenRef = React.useRef(false);
  const moreActionsRef = React.useRef<HTMLDivElement>(null);
  const setMoreActionsOpen = (value: boolean) => {
    moreActionsOpenRef.current = value;
    if (!value) actionHoverLockRef.current = false;
    setMoreActionsOpen_(value);
  };
  const [actionsBelow, setActionsBelow] = React.useState(false);
  const [dropdownFixedPos, setDropdownFixedPos] = React.useState<{ top?: number; bottom?: number; left?: number; right?: number; width?: number; maxHeight?: number } | null>(null);
  const dropdownPortalRef = React.useRef<HTMLDivElement>(null);
  const bubbleRowRef = React.useRef<HTMLDivElement>(null);
  const [mobileOverlayHost, setMobileOverlayHost] = React.useState<HTMLElement | null>(null);
  const [mobileReactionPos, setMobileReactionPos] = React.useState<{ top: number; left: number } | null>(null);
  const [mobileCopyAttachment, setMobileCopyAttachment] = React.useState<SSAttachment | null>(null);
  const columnRef = React.useRef<HTMLDivElement>(null);
  const bubbleRef = React.useRef<HTMLDivElement>(null);
  const [actionBarPos, setActionBarPos] = React.useState<{ top: number; left: number } | null>(null);
  const swipeStartRef = React.useRef<{ x: number; y: number; active: boolean; direction: 1 | -1 } | null>(null);
  const touchMovedRef = React.useRef(false);
  const longPressTriggeredRef = React.useRef(false);
  const swipeOffsetRef = React.useRef(0);
  const swipeRafRef = React.useRef<number | null>(null);
  const swipeCueRef = React.useRef<HTMLDivElement>(null);
  const [swipeCueVisible, setSwipeCueVisible] = React.useState(false);
  const [swipeReplyReady, setSwipeReplyReady] = React.useState(false);
  const openAttachmentMedia = React.useCallback((attachment: SSAttachment, attachmentIndex: number) => {
    const type = isVideoAttachment(attachment) ? 'video' as const : 'image' as const;
    const id = `${message._id}:${attachmentIndex}`;
    const galleryIndex = mediaGallery?.findIndex(item => item.id === id) ?? -1;
    onOpenMedia?.({
      id,
      src: getAttachmentMediaUrl(attachment),
      type,
      name: attachment.originalName,
      mimeType: getAttachmentMimeType(attachment),
      poster: attachment.thumbnailUrl,
      gallery: galleryIndex >= 0 ? mediaGallery : undefined,
      index: galleryIndex >= 0 ? galleryIndex : undefined,
    });
  }, [mediaGallery, message._id, onOpenMedia]);
  const editableAttachmentCount = (message.attachments || []).filter(a => !a.mimeType?.startsWith('audio/')).length;
  const canEditMessage = isOwn && !!onEditSave && !['voice', 'poll', 'event'].includes(message.type) && (Boolean(message.content?.trim()) || editableAttachmentCount > 0);
  const hasEditChanges = editDraft.trim() !== (message.content || '').trim() || editReplacementFiles.length > 0;
  const canSaveEdit = !editSaving && Boolean(onEditSave) && (Boolean(editDraft.trim()) || editableAttachmentCount > 0 || editReplacementFiles.length > 0) && hasEditChanges;
  const getMobileOverlayHost = React.useCallback(() => {
    if (typeof document === 'undefined') return null;
    return bubbleRowRef.current?.closest<HTMLElement>('[data-supraspace-chat-boundary="true"]') || null;
  }, []);

  const attachmentFromActionTarget = React.useCallback((target: EventTarget | null) => {
    const element = target instanceof Element ? target : null;
    const attachmentTarget = element?.closest<HTMLElement>('[data-ss4-attachment-url]');
    const attachmentUrl = attachmentTarget?.dataset.ss4AttachmentUrl;
    if (!attachmentUrl) return null;
    return message.attachments.find(attachment => attachment.url === attachmentUrl) || null;
  }, [message.attachments]);

  const openMobileActions = React.useCallback((target?: EventTarget | null) => {
    const host = getMobileOverlayHost();
    if (!host) return;
    const hostRect = host.getBoundingClientRect();
    const targetElement = target instanceof Element ? target.closest<HTMLElement>('[data-ss4-attachment-url]') : null;
    const targetRect = (targetElement || bubbleRef.current || bubbleRowRef.current)?.getBoundingClientRect();
    const copyAttachment = attachmentFromActionTarget(target || null);
    const stripWidth = 368;
    const stripHeight = 64;
    const left = targetRect
      ? Math.max(10, Math.min(hostRect.width - stripWidth - 10, targetRect.left - hostRect.left + targetRect.width / 2 - stripWidth / 2))
      : Math.max(10, (hostRect.width - stripWidth) / 2);
    const top = targetRect
      ? Math.max(10, Math.min(hostRect.height - stripHeight - 150, targetRect.top - hostRect.top - stripHeight - 8))
      : 88;
    window.getSelection?.()?.removeAllRanges();
    setMobileOverlayHost(host);
    setMobileReactionPos({ top, left });
    setMobileCopyAttachment(copyAttachment);
    setHov(false);
    setMoreActionsOpen(false);
    setDropdownFixedPos(null);
    setMobileMoreOpen(false);
    setMobileEmojiSheetOpen(false);
    closePicker();
    setMobileMenu(true);
  }, [attachmentFromActionTarget, getMobileOverlayHost]);

  React.useEffect(() => {
    if ((!mobileMenu && !mobileMoreOpen && !mobileEmojiSheetOpen) || !mobileOverlayHost) return;

    const scrollEl = mobileOverlayHost.querySelector<HTMLElement>('[data-supraspace-message-scroll="true"]');
    const previousHostTouchAction = mobileOverlayHost.style.touchAction;
    const previousHostOverscroll = mobileOverlayHost.style.overscrollBehavior;
    const previousScrollOverflow = scrollEl?.style.overflowY;

    mobileOverlayHost.style.touchAction = 'none';
    mobileOverlayHost.style.overscrollBehavior = 'contain';
    if (scrollEl) scrollEl.style.overflowY = 'hidden';

    return () => {
      mobileOverlayHost.style.touchAction = previousHostTouchAction;
      mobileOverlayHost.style.overscrollBehavior = previousHostOverscroll;
      if (scrollEl) scrollEl.style.overflowY = previousScrollOverflow || '';
    };
  }, [mobileMenu, mobileMoreOpen, mobileEmojiSheetOpen, mobileOverlayHost]);


  React.useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    if (swipeRafRef.current !== null) cancelAnimationFrame(swipeRafRef.current);
  }, []);

  React.useEffect(() => {
    if (!moreActionsOpen) return;
    const h = (e: MouseEvent) => {
      const insideBtn = moreActionsRef.current?.contains(e.target as Node);
      const insidePortal = dropdownPortalRef.current?.contains(e.target as Node);
      if (!insideBtn && !insidePortal) {
        setMoreActionsOpen(false); setDropdownFixedPos(null);
      }
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [moreActionsOpen]);

  const enterEdit = () => {
    const measuredWidth = bubbleRef.current?.getBoundingClientRect().width || 0;
    const rowWidth = bubbleRowRef.current?.getBoundingClientRect().width
      || (typeof window !== 'undefined' ? window.innerWidth : 672);
    const maxResponsiveWidth = Math.max(280, Math.min(672, rowWidth - 72));
    setEditWidth(Math.min(Math.max(measuredWidth, 360), maxResponsiveWidth));
    setEditDraft(message.content || '');
    setEditTextColor('#ffffff');
    setEditTextColorChosen(false);
    setEditFontFamily(SS4_DEFAULT_FONT_FAMILY);
    setEditFontFamilyChosen(false);
    setEditFontSize(SS4_DEFAULT_FONT_SIZE);
    setEditFontSizeChosen(false);
    setEditTypingFormats(createSS4InlineTypingPreferences());
    setEditReplacementFiles([]);
    setEditReplaceIndex(null);
    if (editFileInputRef.current) editFileInputRef.current.value = '';
    if (editSingleFileInputRef.current) editSingleFileInputRef.current.value = '';
    setEditMode(true);
    setHov(false);
    requestAnimationFrame(() => {
      if (!editAreaRef.current) return;
      editAreaRef.current.innerHTML = markdownTextToEditorHtml(message.content || '');
      editAreaRef.current.focus();
      const range = document.createRange();
      range.selectNodeContents(editAreaRef.current);
      range.collapse(false);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      editSelectionRangeRef.current = range.cloneRange();
    });
  };
  const copyMessageText = async () => {
    const text = supraSpaceMessageToPlainText(normalizeMessageMarkdownText(stripCopiedTextArtifacts(message.content || '')));
    if (!text) return;
    try {
      await writeSupraSpaceMessageToClipboard(markdownTextToEditorHtml(message.content || ''), text);
      toast.success('Message copied');
    } catch {
      toast.error('Could not copy message');
    }
  };
  const copyRichMessageToClipboard = React.useCallback((event: React.ClipboardEvent<HTMLDivElement>) => {
    const selectionClipboard = getSupraSpaceSelectionClipboardData(event.currentTarget, {
      normalizeColor: cssColorToHex,
      getTypographyStyles: getSupraSpaceClipboardTypographyStyles,
    });
    if (selectionClipboard && event.clipboardData) {
      event.preventDefault();
      event.clipboardData.setData('text/html', selectionClipboard.html);
      event.clipboardData.setData('text/plain', selectionClipboard.plainText);
      return;
    }
    if (hasSupraSpaceTextSelection()) return;
    if (!message.content || !event.clipboardData) return;
    event.preventDefault();
    event.clipboardData.setData('text/html', markdownTextToEditorHtml(message.content));
    event.clipboardData.setData('text/plain', supraSpaceMessageToPlainText(message.content));
  }, [message.content]);
  const syncEditDraft = React.useCallback(() => {
    const next = editAreaRef.current ? serializeVisibleRichText(editAreaRef.current) : '';
    setEditDraft(next);
    return next;
  }, []);

  const rememberEditSelection = React.useCallback(() => {
    const root = editAreaRef.current;
    const selection = window.getSelection();
    if (!root || !selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return;
    editSelectionRangeRef.current = range.cloneRange();
  }, []);

  const restoreEditSelection = React.useCallback(() => {
    const root = editAreaRef.current;
    if (!root) return;

    root.focus();
    const selection = window.getSelection();
    if (!selection) return;

    const savedRange = editSelectionRangeRef.current;
    if (
      savedRange
      && root.contains(savedRange.startContainer)
      && root.contains(savedRange.endContainer)
    ) {
      selection.removeAllRanges();
      selection.addRange(savedRange);
      return;
    }

    const fallbackRange = document.createRange();
    fallbackRange.selectNodeContents(root);
    fallbackRange.collapse(false);
    selection.removeAllRanges();
    selection.addRange(fallbackRange);
    editSelectionRangeRef.current = fallbackRange.cloneRange();
  }, []);

  const refreshEditActiveFormats = React.useCallback(() => {
    try {
      const root = editAreaRef.current;
      const selection = window.getSelection();
      if (
        !root
        || !selection?.anchorNode
        || !root.contains(selection.anchorNode)
      ) {
        return;
      }

      const caret = getRichEditorCaretFormattingSnapshot(root);
      if (!caret) return;

      const blockValue = String(document.queryCommandValue('formatBlock') || '')
        .toLowerCase()
        .replace(/[<>]/g, '');
      const fontValue = String(document.queryCommandValue('fontName') || '')
        .toLowerCase();

      setEditActiveFormats({
        bold: caret.bold,
        italic: caret.italic,
        underline: caret.underline,
        strike: caret.strike,
        list: document.queryCommandState('insertUnorderedList'),
        numbered: document.queryCommandState('insertOrderedList'),
        quote: blockValue.includes('blockquote'),
        code: /(monospace|courier|consolas|menlo|monaco)/i.test(fontValue),
      });

      setEditFontFamily(caret.fontFamily);
      setEditFontSize(caret.fontSize);
      setEditTextColor(caret.color);

      setEditFontFamilyChosen(caret.fontFamilyExplicit);
      setEditFontSizeChosen(caret.fontSizeExplicit);
      setEditTextColorChosen(caret.colorExplicit);

      setEditTypingFormats(
        ss4TypingPreferencesFromCaretSnapshot(caret),
      );
    } catch {
      // Browser formatting-state detection is best effort.
    }
  }, []);

  const focusEditComposer = React.useCallback(() => {
    editAreaRef.current?.focus();
  }, []);

  const insertEditEmoji = React.useCallback((emoji: string) => {
    const root = editAreaRef.current;
    if (!root) return;
    restoreEditSelection();
    editSelectionRangeRef.current = insertTextAtRichEditorSelection(
      root,
      emoji,
      editSelectionRangeRef.current,
    );
    syncEditDraft();
    rememberEditSelection();
    setEditEmojiOpen(false);
    requestAnimationFrame(refreshEditActiveFormats);
  }, [refreshEditActiveFormats, rememberEditSelection, restoreEditSelection, syncEditDraft]);

  React.useEffect(() => {
    if (!editMode) return;

    const handleEditSelectionChange = () => {
      const root = editAreaRef.current;
      const selection = window.getSelection();
      if (
        root
        && selection?.anchorNode
        && root.contains(selection.anchorNode)
      ) {
        refreshEditActiveFormats();
      }
    };

    document.addEventListener('selectionchange', handleEditSelectionChange);
    return () => {
      document.removeEventListener(
        'selectionchange',
        handleEditSelectionChange,
      );
    };
  }, [editMode, refreshEditActiveFormats]);

  const applyEditFormat = React.useCallback((format: RichTextFormat) => {
    const root = editAreaRef.current;
    if (!root) return;

    const inlineFormat = (
      ['bold', 'italic', 'underline', 'strike'] as RichTextFormat[]
    ).includes(format)
      ? format as SS4InlineTypingFormat
      : null;
    const range = getRichEditorSelectionRange(
      root,
      editSelectionRangeRef.current,
    );

    if (inlineFormat && range.collapsed) {
      root.focus();
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);

      const caretBefore = getRichEditorCaretFormattingSnapshot(root);
      const command = ss4InlineCommandForFormat(inlineFormat);
      const currentValue = caretBefore
        ? caretBefore[inlineFormat]
        : document.queryCommandState(command);
      const nextValue = !currentValue;
      const nextTypingFormats = {
        ...ss4TypingPreferencesFromCaretSnapshot(caretBefore),
        [inlineFormat]: nextValue,
      };

      document.execCommand('styleWithCSS', false, 'true');
      document.execCommand(command, false);

      insertTypingStyleCaretMarker(
        root,
        caretBefore?.fontFamilyExplicit ? caretBefore.fontFamily : null,
        caretBefore?.fontSizeExplicit ? caretBefore.fontSize : null,
        nextTypingFormats,
        caretBefore?.colorExplicit ? caretBefore.color : null,
      );

      const liveSelection = window.getSelection();
      const liveRange = liveSelection?.rangeCount
        ? liveSelection.getRangeAt(0).cloneRange()
        : range.cloneRange();
      editSelectionRangeRef.current = liveRange;

      setEditTypingFormats(nextTypingFormats);
      setEditActiveFormats(previous => ({
        ...previous,
        [inlineFormat]: nextValue,
      }));
      requestAnimationFrame(refreshEditActiveFormats);
      return;
    }

    root.focus();
    const nextRange = executeRichEditorCommandPreservingSelection(
      root,
      range,
      () => {
        const commandMap: Partial<Record<RichTextFormat, string>> = {
          bold: 'bold',
          italic: 'italic',
          underline: 'underline',
          strike: 'strikeThrough',
          list: 'insertUnorderedList',
          numbered: 'insertOrderedList',
        };

        const command = commandMap[format];
        if (command) {
          document.execCommand(command, false);
        } else if (format === 'quote') {
          const currentBlock = String(
            document.queryCommandValue('formatBlock') || '',
          )
            .toLowerCase()
            .replace(/[<>]/g, '');
          document.execCommand(
            'formatBlock',
            false,
            currentBlock.includes('blockquote') ? 'div' : 'blockquote',
          );
        } else if (format === 'code') {
          document.execCommand('styleWithCSS', false, 'true');
          const currentFont = String(
            document.queryCommandValue('fontName') || '',
          ).toLowerCase();
          const codeIsActive =
            /(monospace|courier|consolas|menlo|monaco)/i.test(
              currentFont,
            );
          document.execCommand(
            'fontName',
            false,
            codeIsActive ? 'Geist' : 'monospace',
          );
        }
      },
      { normalizeListExit: format === 'list' || format === 'numbered' },
    );

    if (nextRange) editSelectionRangeRef.current = nextRange;

    if (inlineFormat) {
      const nextValue = document.queryCommandState(
        ss4InlineCommandForFormat(inlineFormat),
      );
      setEditTypingFormats(previous => ({
        ...previous,
        [inlineFormat]: nextValue,
      }));
      setEditActiveFormats(previous => ({
        ...previous,
        [inlineFormat]: nextValue,
      }));
    }

    syncEditDraft();
    requestAnimationFrame(refreshEditActiveFormats);
  }, [
    editTypingFormats,
    refreshEditActiveFormats,
    syncEditDraft,
  ]);

  const applyEditTextColor = React.useCallback((color: string) => {
    const root = editAreaRef.current;
    if (!root) return;

    const range = getRichEditorSelectionRange(
      root,
      editSelectionRangeRef.current,
    );
    root.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);

    if (!range.collapsed) {
      const nextRange = executeRichEditorCommandPreservingSelection(
        root,
        range,
        () => applyTextColorToRichEditorSelection(root, color),
      );
      if (nextRange) editSelectionRangeRef.current = nextRange;
      syncEditDraft();
      setEditTextColor(color);
      setEditTextColorChosen(true);
      requestAnimationFrame(refreshEditActiveFormats);
      return;
    }

    const caretBefore = getRichEditorCaretFormattingSnapshot(root);
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand('foreColor', false, color);

    insertTypingStyleCaretMarker(
      root,
      caretBefore?.fontFamilyExplicit ? caretBefore.fontFamily : null,
      caretBefore?.fontSizeExplicit ? caretBefore.fontSize : null,
      ss4TypingPreferencesFromCaretSnapshot(caretBefore),
      color,
    );

    editSelectionRangeRef.current = window.getSelection()?.rangeCount
      ? window.getSelection()!.getRangeAt(0).cloneRange()
      : range.cloneRange();

    setEditTextColor(color);
    setEditTextColorChosen(true);
    requestAnimationFrame(refreshEditActiveFormats);
  }, [refreshEditActiveFormats, syncEditDraft]);

  const applyEditFontFamily = React.useCallback((fontFamily: SS4FontFamilyId) => {
    setEditFontFamilyChosen(true);
    setEditFontFamily(fontFamily);

    const root = editAreaRef.current;
    if (!root) return;
    const range = getRichEditorSelectionRange(
      root,
      editSelectionRangeRef.current,
    );

    if (!range.collapsed) {
      const nextRange = executeRichEditorCommandPreservingSelection(
        root,
        range,
        () => applyFontFamilyToRichEditorSelection(root, fontFamily),
      );
      if (nextRange) editSelectionRangeRef.current = nextRange;
      syncEditDraft();
      requestAnimationFrame(refreshEditActiveFormats);
      return;
    }

    root.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    const caretBefore = getRichEditorCaretFormattingSnapshot(root);

    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(
      'fontName',
      false,
      ss4FontFamilyCss(fontFamily),
    );

    insertTypingStyleCaretMarker(
      root,
      fontFamily,
      caretBefore?.fontSizeExplicit ? caretBefore.fontSize : null,
      ss4TypingPreferencesFromCaretSnapshot(caretBefore),
      caretBefore?.colorExplicit ? caretBefore.color : null,
    );

    editSelectionRangeRef.current = window.getSelection()?.rangeCount
      ? window.getSelection()!.getRangeAt(0).cloneRange()
      : range.cloneRange();

    // The selected name must update before the user types.
    setEditFontFamily(fontFamily);
    setEditFontFamilyChosen(true);
    requestAnimationFrame(refreshEditActiveFormats);
  }, [refreshEditActiveFormats, syncEditDraft]);

  const applyEditFontSize = React.useCallback((fontSize: SS4FontSize) => {
    setEditFontSizeChosen(true);
    setEditFontSize(fontSize);

    const root = editAreaRef.current;
    if (!root) return;
    const range = getRichEditorSelectionRange(
      root,
      editSelectionRangeRef.current,
    );

    if (!range.collapsed) {
      const nextRange = executeRichEditorCommandPreservingSelection(
        root,
        range,
        () => applyFontSizeToRichEditorSelection(root, fontSize),
      );
      if (nextRange) editSelectionRangeRef.current = nextRange;
      syncEditDraft();
      requestAnimationFrame(refreshEditActiveFormats);
      return;
    }

    root.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    const caretBefore = getRichEditorCaretFormattingSnapshot(root);

    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand('fontSize', false, '7');

    insertTypingStyleCaretMarker(
      root,
      caretBefore?.fontFamilyExplicit ? caretBefore.fontFamily : null,
      fontSize,
      ss4TypingPreferencesFromCaretSnapshot(caretBefore),
      caretBefore?.colorExplicit ? caretBefore.color : null,
    );

    editSelectionRangeRef.current = window.getSelection()?.rangeCount
      ? window.getSelection()!.getRangeAt(0).cloneRange()
      : range.cloneRange();

    setEditFontSize(fontSize);
    setEditFontSizeChosen(true);
    requestAnimationFrame(refreshEditActiveFormats);
  }, [refreshEditActiveFormats, syncEditDraft]);

  const handleEditTypographyBeforeInput = React.useCallback((event: React.FormEvent<HTMLDivElement>) => {
    const inserted = insertPreselectedTypographyText(
      event,
      editFontFamilyChosen ? editFontFamily : null,
      editFontSizeChosen ? editFontSize : null,
      editTypingFormats,
      editTextColorChosen ? editTextColor : null,
    );
    if (!inserted) return;
    requestAnimationFrame(() => {
      syncEditDraft();
      rememberEditSelection();
      refreshEditActiveFormats();
    });
  }, [
    editFontFamily,
    editFontFamilyChosen,
    editFontSize,
    editFontSizeChosen,
    editTextColor,
    editTextColorChosen,
    editTypingFormats,
    refreshEditActiveFormats,
    rememberEditSelection,
    syncEditDraft,
  ]);

  const chooseExpandedEditTextColor = React.useCallback((color: string) => {
    setEditTextPalette(prev => {
      if (prev.includes(color)) return prev;
      const replaceIndex = prev.includes(editTextColor) ? prev.indexOf(editTextColor) : prev.length - 1;
      const next = [...prev];
      next[replaceIndex] = color;
      return next;
    });
    applyEditTextColor(color);
    setEditColorPickerOpen(false);
  }, [applyEditTextColor, editTextColor]);

  const handleEditColorBeforeInput = handleEditTypographyBeforeInput;

  const cancelEdit = () => {
    editSelectionRangeRef.current = null;
    setEditMode(false);
    setEditDraft('');
    setEditEmojiOpen(false);
    setEditWidth(null);
    setEditColorPickerOpen(false);
    setEditReplacementFiles([]);
    setEditReplaceIndex(null);
    if (editFileInputRef.current) editFileInputRef.current.value = '';
    if (editSingleFileInputRef.current) editSingleFileInputRef.current.value = '';
  };
  const saveEdit = async () => {
    const trimmed = syncEditDraft();
    if (!onEditSave) return;
    if (!trimmed && editableAttachmentCount === 0 && editReplacementFiles.length === 0) return;
    if (trimmed === (message.content || '').trim() && editReplacementFiles.length === 0) {
      cancelEdit();
      return;
    }
    setEditSaving(true);
    try {
      await onEditSave(message._id, trimmed, editReplacementFiles.length > 0 ? editReplacementFiles : undefined, editReplaceIndex);
      cancelEdit();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Could not update message. Please try again.'));
    } finally {
      setEditSaving(false);
    }
  };

  const editFormatButtonClass = (format: RichTextFormat) => cn(
    'h-9 w-9 flex items-center justify-center rounded-lg transition-colors',
    editActiveFormats[format] ? 'bg-white/15' : 'hover:bg-white/10'
  );
  const editFormatIconStyle = (format: RichTextFormat) => ({ color: editActiveFormats[format] ? 'var(--accent-text)' : 'currentColor' });

  const openPicker = (pos: PickerPosition) => {
    pickerPosRef.current = pos;
    setPickerPos(pos);
  };
  const closePicker = () => {
    pickerPosRef.current = null;
    setPickerPos(null);
  };
  const cancelHide = () => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };
  const scheduleHide = (delay = 360) => {
    cancelHide();
    hideTimer.current = setTimeout(() => {
      if (
        !actionHoverLockRef.current
        && !pickerPosRef.current
        && !moreActionsOpenRef.current
      ) {
        setHov(false);
      }
    }, delay);
  };
  const holdActionHover = () => {
    actionHoverLockRef.current = true;
    cancelHide();
    setHov(true);
  };
  const releaseActionHover = () => {
    actionHoverLockRef.current = false;
    scheduleHide(280);
  };

  const positionActionBar = React.useCallback((mode: 'desktop' | 'mobile' = 'desktop') => {
    if (!bubbleRef.current) return;
    const rect = bubbleRef.current.getBoundingClientRect();
    const isMobileMode = mode === 'mobile';
    const BAR_W = barWidthRef.current || (isMobileMode ? 262 : 175);
    const PAD = 8;
    const chatBoundary = bubbleRowRef.current
      ?.closest<HTMLElement>('[data-supraspace-chat-boundary="true"]')
      ?.getBoundingClientRect();
    const minLeft = Math.max(PAD, (chatBoundary?.left ?? 0) + PAD);
    const maxLeft = Math.min(window.innerWidth - BAR_W - PAD, (chatBoundary?.right ?? window.innerWidth) - BAR_W - PAD);
    const barLeft = isOwn
      ? Math.min(maxLeft, rect.left, rect.right - BAR_W)
      : Math.max(minLeft, rect.left, rect.right - BAR_W);
    const messageArea = bubbleRowRef.current
      ?.closest<HTMLElement>('.ss4-chat-messages')
      ?.getBoundingClientRect();
    const BAR_H = barHeightRef.current || (isMobileMode ? 48 : 30);
    const aboveTop = rect.top - (isMobileMode ? 48 : 36);
    const below = messageArea
      ? aboveTop < messageArea.top + 4
      : isMobileMode ? rect.top < 62 : rect.top < 120;
    const top = below ? rect.bottom + (isMobileMode ? 8 : 4) : aboveTop;
    setActionsBelow(below);
    setActionBarPos({
      top: messageArea ? Math.max(messageArea.top + 4, Math.min(top, messageArea.bottom - BAR_H - 4)) : top,
      left: Math.max(minLeft, Math.min(maxLeft, barLeft)),
    });
  }, [isOwn]);

  React.useLayoutEffect(() => {
    const bar = hov && actionBarPos ? menuRef.current : null;
    const width = bar?.offsetWidth ?? 0;
    const height = bar?.offsetHeight ?? 0;
    if (!width || (width === barWidthRef.current && height === barHeightRef.current)) return;
    barWidthRef.current = width;
    barHeightRef.current = height;
    positionActionBar('desktop');
  }, [hov, actionBarPos, positionActionBar]);

  const showDesktopActions = React.useCallback(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(hover: none), (pointer: coarse)').matches) return;
    if (suppressActionsDuringScroll) return;
    cancelHide();
    positionActionBar('desktop');
    setHov(true);
  }, [positionActionBar, suppressActionsDuringScroll]);

  const resetSwipeReply = React.useCallback(() => {
    swipeStartRef.current = null;
    touchMovedRef.current = false;
    swipeOffsetRef.current = 0;
    if (swipeRafRef.current !== null) {
      cancelAnimationFrame(swipeRafRef.current);
      swipeRafRef.current = null;
    }
    if (columnRef.current) {
      columnRef.current.style.transform = '';
      columnRef.current.style.transition = 'transform 180ms cubic-bezier(.2,.8,.2,1)';
      columnRef.current.style.willChange = 'auto';
    }
    if (swipeCueRef.current) {
      swipeCueRef.current.style.opacity = '0';
      swipeCueRef.current.style.transform = 'translateY(-50%) scale(0.92)';
    }
    setSwipeCueVisible(false);
    setSwipeReplyReady(false);
  }, []);

  const renderSwipeOffset = React.useCallback((offset: number, ready: boolean) => {
    swipeOffsetRef.current = offset;
    if (swipeRafRef.current !== null) return;
    swipeRafRef.current = requestAnimationFrame(() => {
      swipeRafRef.current = null;
      const currentOffset = swipeOffsetRef.current;
      if (columnRef.current) {
        columnRef.current.style.transition = 'none';
        columnRef.current.style.transform = currentOffset ? `translate3d(${currentOffset}px,0,0)` : '';
      }
      if (swipeCueRef.current) {
        const progress = Math.min(1, Math.abs(currentOffset) / 44);
        swipeCueRef.current.style.opacity = String(progress);
        swipeCueRef.current.style.transform = `translateY(-50%) scale(${ready ? 1.06 : 0.94 + progress * 0.08})`;
      }
    });
  }, []);

  const jumpToRepliedMessage = React.useCallback((replyTo: SSMessage['replyTo'] | string | { _id?: string; id?: string; createdAt?: string }) => {
    const targetId =
      typeof replyTo === 'string'
        ? replyTo
        : replyTo?._id || (replyTo && 'id' in replyTo ? replyTo.id : undefined);

    if (!targetId) return;
    onJumpToMessage?.(targetId, typeof replyTo === 'string' ? undefined : replyTo?.createdAt);
  }, [onJumpToMessage]);

  const handleTouchStart = (event: React.TouchEvent) => {
    if (editMode || event.touches.length !== 1) return;
    const target = event.target as HTMLElement | null;
    const attachmentTarget = target?.closest('[data-ss4-attachment-url]');
    if (target?.closest('a, textarea, input, [contenteditable="true"], .ss4-reaction-chip')) return;
    if (target?.closest('button') && !attachmentTarget) return;
    const actionTarget = event.target;
    touchMovedRef.current = false;
    longPressTriggeredRef.current = false;
    swipeStartRef.current = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY,
      active: true,
      direction: isOwn ? -1 : 1,
    };
    if (columnRef.current) {
      columnRef.current.style.transition = 'none';
      columnRef.current.style.willChange = 'transform';
    }
    longPressTimer.current = setTimeout(() => {
      if (touchMovedRef.current || !swipeStartRef.current?.active) return;
      longPressTriggeredRef.current = true;
      openMobileActions(actionTarget);
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(50);
    }, 500);
  };

  const handleMobileContextMenu = (event: React.MouseEvent) => {
    if (editMode) return;
    if (typeof window === 'undefined' || !window.matchMedia('(hover: none), (pointer: coarse)').matches) return;
    event.preventDefault();
    longPressTriggeredRef.current = true;
    openMobileActions(event.target);
  };

  const handleTouchMove = (event: React.TouchEvent) => {
    const start = swipeStartRef.current;
    if (!start || !start.active || event.touches.length !== 1) {
      handleTouchEnd();
      return;
    }

    const dx = event.touches[0].clientX - start.x;
    const dy = event.touches[0].clientY - start.y;
    const directionalDx = dx * start.direction;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (absDx > 8 || absDy > 8) {
      touchMovedRef.current = true;
      if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null; }
    }

    if (absDy > 10 && absDy > absDx) {
      resetSwipeReply();
      return;
    }

    if (directionalDx <= 10 || absDx <= absDy) {
      renderSwipeOffset(0, false);
      if (swipeCueVisible) setSwipeCueVisible(false);
      if (swipeReplyReady) setSwipeReplyReady(false);
      return;
    }

    event.preventDefault();
    const nextOffset = Math.min(78, Math.sqrt(directionalDx) * 8.8);
    const signedOffset = nextOffset * start.direction;
    const ready = directionalDx >= 58;
    if (!swipeCueVisible) setSwipeCueVisible(true);
    if (ready !== swipeReplyReady) setSwipeReplyReady(ready);
    renderSwipeOffset(signedOffset, ready);
  };

  const handleTouchEnd = () => {
    if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null; }
    const start = swipeStartRef.current;
    if (start && Math.abs(swipeOffsetRef.current) >= 58) {
      onReply(message);
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(25);
    }
    resetSwipeReply();
  };

  const preventClickAfterLongPress = (event: React.MouseEvent) => {
    if (!longPressTriggeredRef.current) return false;
    event.preventDefault();
    event.stopPropagation();
    longPressTriggeredRef.current = false;
    return true;
  };

  const _nameParts = nameFor(uid).trim().split(/\s+/);
  const currentUserMention = (_nameParts.length >= 2
    ? `@${_nameParts[0]} ${_nameParts[_nameParts.length - 1]}`
    : `@${_nameParts[0]}`).toLowerCase();
  const currentUserFirstName = _nameParts[0].toLowerCase();
  const imageAttachmentForCopy = message.attachments.find(isImageAttachment);
  const firstAttachmentForCopy = message.attachments.find(a => !a.mimeType.startsWith('audio/'));
  const copyAttachmentFromMessage = async (attachment: SSAttachment) => {
    try {
      const result = await copyAttachmentToClipboard(attachment);
      if (result === 'link') {
        toast.success(isImageAttachment(attachment) ? 'Image link copied' : 'Attachment link copied');
      } else {
        toast.success(isImageAttachment(attachment) ? 'Image copied' : 'Attachment copied');
      }
    } catch {
      toast.error(isImageAttachment(attachment) ? 'Could not copy image' : 'Could not copy attachment');
    }
  };
  const isMentioned = !isOwn && !!message.content && !message.readBy?.includes(uid) && (
    message.content.includes('@all') ||
    message.content.toLowerCase().includes(currentUserMention) ||
    message.content.toLowerCase().includes(`@${currentUserFirstName}`)
  );

  React.useEffect(() => {
    if (!hov) return;
    const h = (e: MouseEvent) => {
      if (pickerPosRef.current) return;
      if (moreActionsOpenRef.current) return;
      if (dropdownPortalRef.current?.contains(e.target as Node)) return;
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setHov(false);
      }
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [hov]);

  React.useEffect(() => {
    if (!suppressActionsDuringScroll) return;
    if (actionHoverLockRef.current || moreActionsOpenRef.current || pickerPosRef.current) return;
    setHov(false);
    setOpenReactPop(null);
    if (pickerPosRef.current) closePicker();
    if (moreActionsOpenRef.current) {
      setMoreActionsOpen(false);
      setDropdownFixedPos(null);
    }
  }, [suppressActionsDuringScroll]);

  if (message.isDeleted) {
    return (
      <div className={cn('flex gap-2 px-4 sm:gap-2.5 sm:px-5', isOwn && 'flex-row-reverse')}>
        <div className="w-7 sm:w-8 shrink-0" />
        <p className="text-xs italic py-1" style={{ color: 'var(--text-disabled)' }}>This message was deleted</p>
      </div>
    );
  }

  if (operationalKind) {
    return (
      <div id={`ss4-msg-${message._id}`} className="px-4 py-2 sm:px-5">
        <div className="mx-auto w-full" style={{ maxWidth: 760 }}>
          <OperationalMessageCard kind={operationalKind} content={message.content} createdAt={message.createdAt} attachments={message.attachments} />
        </div>
      </div>
    );
  }

  if (message.type === 'system') {
    const isPinActivity = message.metadata?.activityType === 'message_pinned' || message.metadata?.activityType === 'message_unpinned';
    return (
      <div className="flex items-center gap-2 px-4 py-2 sm:px-5" role="status">
        <span className="h-px flex-1" style={{ background: 'var(--border-1)' }} />
        <span
          className="inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-center"
          style={{
            fontSize: 11,
            color: isPinActivity ? 'var(--accent-text)' : 'var(--text-tertiary)',
            background: isPinActivity ? 'var(--accent-muted)' : 'var(--surface-2)',
            border: `1px solid ${isPinActivity ? 'var(--border-2)' : 'transparent'}`,
          }}
        >
          {isPinActivity && <Pin className="h-3 w-3 shrink-0" aria-hidden="true" />}
          <span className="min-w-0">{message.content}</span>
        </span>
        <span className="h-px flex-1" style={{ background: 'var(--border-1)' }} />
      </div>
    );
  }

  const senderDisplayName = members.find(m => m._id === message.sender?._id)?.displayNickname || message.sender?.fullName;
  const aColor = getAvaColor(message.sender?.fullName || '');
  const voiceAtt = message.type === 'voice' ? message.attachments.find(a => a.mimeType.startsWith('audio/')) : null;
  const isLightTheme =
    typeof document !== 'undefined' &&
    bubbleRowRef.current?.closest<HTMLElement>('.ss4')?.dataset.theme === 'light';
  const actionSurface = isLightTheme ? '#ffffff' : '#1f232a';
  const actionSurfaceHover = isLightTheme ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.10)';
  const actionText = isLightTheme ? '#111827' : '#f8fafc';
  const actionBorder = isLightTheme ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.14)';

  return (
    <div id={`ss4-msg-${message._id}`} ref={bubbleRowRef} className={cn('flex gap-2 px-4 sm:gap-2.5 sm:px-5 relative ss4-msg-enter ss4-mobile-no-select', isOwn && 'flex-row-reverse', isMentioned && 'ss4-mention-highlight', members.length > 0 && 'pb-5')}
      onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd} onTouchCancel={handleTouchEnd} onTouchMove={handleTouchMove} onContextMenu={handleMobileContextMenu}>
      {showAvatar ? (
        <div className={cn('h-7 w-7 sm:h-8 sm:w-8 rounded-full shrink-0 mt-0.5 flex items-center justify-center overflow-hidden', aColor)}>
          {message.sender?.avatar
            ? <SS4AvatarImage src={message.sender.avatar} name={senderDisplayName || ''} className="w-full h-full object-cover" />
            : <span className="text-white font-semibold" style={{ fontSize: 11 }}>{ini(senderDisplayName || '')}</span>}
        </div>
      ) : <div className="w-7 sm:w-8 shrink-0" />}

      <div
        ref={columnRef}
        className={cn('ss4-msg-column flex flex-col gap-1', isOwn && 'items-end')}
        style={{
          transition: 'transform 180ms cubic-bezier(.2,.8,.2,1)',
        }}
        onMouseEnter={showDesktopActions}
        onMouseLeave={() => scheduleHide()}
      >
        {swipeCueVisible && (
          <div
            ref={swipeCueRef}
            className={cn(
              'absolute top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full md:hidden',
              isOwn ? 'right-10' : 'left-10',
            )}
            style={{
              background: swipeReplyReady ? 'var(--accent)' : 'var(--surface-3)',
              color: swipeReplyReady ? '#fff' : 'var(--text-secondary)',
              opacity: 0,
              transform: 'translateY(-50%) scale(0.92)',
              transition: 'background-color 120ms ease, color 120ms ease',
              boxShadow: 'var(--shadow-md)',
            }}
            aria-hidden="true"
          >
            <Reply className="h-4 w-4" />
          </div>
        )}
        {showAvatar && !isOwn && (
          <div className="flex items-center gap-1.5 px-1">
            <span className="ss4-msg-sender font-semibold" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{senderDisplayName || 'Deleted User'}</span>
            {isBotMessageAuthor(message.sender) && <BotAuthorTag />}
            {isPinned && <span className="px-1.5 py-0.5 rounded-full font-semibold" style={{ fontSize: 9, background: 'var(--accent-muted)', color: 'var(--accent-text)' }}>Pinned</span>}
          </div>
        )}

        {message.replyTo && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              jumpToRepliedMessage(message.replyTo);
            }}
            className="rounded-xl px-3 py-2 max-w-full ss4-reply-bar text-left transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-(--accent)/50"
            title="Jump to original message"
          >
            <p className="font-semibold truncate" style={{ fontSize: 10, letterSpacing: '0.05em', color: 'var(--accent-text)' }}>{message.replyTo.sender?.fullName}</p>
            <p className="truncate mt-0.5" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{messagePreviewText(message.replyTo.content) || '\u{1f4ce} Attachment'}</p>
          </button>
        )}

        <div ref={bubbleRef} className="relative w-fit">
          {editMode ? (
            <>
            <div
              className={cn('ss4-msg-bubble px-3 py-2.5 text-[13px] leading-relaxed sm:px-4 sm:py-3 sm:text-sm', isOwn ? 'ss4-bubble-own' : 'ss4-bubble-other')}
              style={{
                width: editWidth ? `${editWidth}px` : 'min(34rem, calc(100vw - 3rem))',
                minWidth: 0,
                maxWidth: 'min(100%, calc(100vw - 3rem))',
                overflow: 'visible',
              }}
            >
              <div className="flex items-center gap-1 pb-2 mb-2 flex-wrap" style={{ borderBottom: '1px solid rgba(255,255,255,0.16)' }}>
                <button type="button" onMouseDown={e => { e.preventDefault(); applyEditFormat('bold'); }} className={editFormatButtonClass('bold')} title="Bold" aria-pressed={editActiveFormats.bold}>
                  <Bold className="h-3.5 w-3.5" style={editFormatIconStyle('bold')} />
                </button>
                <button type="button" onMouseDown={e => { e.preventDefault(); applyEditFormat('italic'); }} className={editFormatButtonClass('italic')} title="Italic" aria-pressed={editActiveFormats.italic}>
                  <Italic className="h-3.5 w-3.5" style={editFormatIconStyle('italic')} />
                </button>
                <button type="button" onMouseDown={e => { e.preventDefault(); applyEditFormat('underline'); }} className={editFormatButtonClass('underline')} title="Underline" aria-pressed={editActiveFormats.underline}>
                  <Underline className="h-3.5 w-3.5" style={editFormatIconStyle('underline')} />
                </button>
                <button type="button" onMouseDown={e => { e.preventDefault(); applyEditFormat('strike'); }} className={editFormatButtonClass('strike')} title="Strikethrough" aria-pressed={editActiveFormats.strike}>
                  <Strikethrough className="h-3.5 w-3.5" style={editFormatIconStyle('strike')} />
                </button>
                <select
                  value={editFontFamily}
                  onPointerDown={() => rememberEditSelection()}
                  onChange={event => applyEditFontFamily(event.target.value as SS4FontFamilyId)}
                  className="h-8 max-w-36 rounded-lg px-2 outline-none"
                  style={{ background: 'rgba(255,255,255,0.12)', color: 'inherit', border: '1px solid rgba(255,255,255,0.18)', fontSize: 11 }}
                  aria-label="Font family"
                  title="Choose a font before typing or apply it to selected text"
                >
                  <option value="" disabled>Font</option>
                  {SS4_FONT_FAMILIES.map(option => (
                    <option key={option.id} value={option.id} style={{ color: '#111827' }}>{option.label}</option>
                  ))}
                </select>
                <select
                  value={editFontSize}
                  onPointerDown={() => rememberEditSelection()}
                  onChange={event => applyEditFontSize(Number.parseInt(event.target.value, 10) as SS4FontSize)}
                  className="h-8 w-18 rounded-lg px-2 outline-none"
                  style={{ background: 'rgba(255,255,255,0.12)', color: 'inherit', border: '1px solid rgba(255,255,255,0.18)', fontSize: 11 }}
                  aria-label="Font size"
                  title="Choose a size before typing or apply it to selected text"
                >
                  <option value="" disabled>Size</option>
                  {SS4_FONT_SIZES.map(size => <option key={size} value={size} style={{ color: '#111827' }}>{size}</option>)}
                </select>
                <div className="w-px h-4 mx-0.5 shrink-0" style={{ background: 'rgba(255,255,255,0.16)' }} />
                <button type="button" onMouseDown={e => { e.preventDefault(); applyEditFormat('list'); }} className={editFormatButtonClass('list')} title="Bullet list" aria-pressed={editActiveFormats.list}>
                  <List className="h-3.5 w-3.5" style={editFormatIconStyle('list')} />
                </button>
                <button type="button" onMouseDown={e => { e.preventDefault(); applyEditFormat('numbered'); }} className={editFormatButtonClass('numbered')} title="Numbered list" aria-pressed={editActiveFormats.numbered}>
                  <ListOrdered className="h-3.5 w-3.5" style={editFormatIconStyle('numbered')} />
                </button>
                <button type="button" onMouseDown={e => { e.preventDefault(); applyEditFormat('quote'); }} className={editFormatButtonClass('quote')} title="Quote" aria-pressed={editActiveFormats.quote}>
                  <TextQuote className="h-3.5 w-3.5" style={editFormatIconStyle('quote')} />
                </button>
                <button type="button" onMouseDown={e => { e.preventDefault(); applyEditFormat('code'); }} className={editFormatButtonClass('code')} title="Inline code" aria-pressed={editActiveFormats.code}>
                  <Code2 className="h-3.5 w-3.5" style={editFormatIconStyle('code')} />
                </button>
                <button
                  type="button"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => setEditPasteMode(mode => mode === 'formatted' ? 'plain' : 'formatted')}
                  className={cn('h-9 px-2 flex items-center gap-1.5 rounded-lg transition-colors hover:bg-white/10', editPasteMode === 'formatted' && 'bg-white/10')}
                  title={editPasteMode === 'formatted' ? 'Paste mode: Keep formatting. Ctrl/⌘+Shift+V pastes text only once.' : 'Paste mode: Text only. Click to keep formatting by default.'}
                  aria-pressed={editPasteMode === 'formatted'}
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span style={{ fontSize: 10 }}>{editPasteMode === 'formatted' ? 'Format' : 'Text'}</span>
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onMouseDown={e => { e.preventDefault(); rememberEditSelection(); }}
                    onClick={() => setEditEmojiOpen(open => !open)}
                    className="h-9 w-9 flex items-center justify-center rounded-lg transition-colors hover:bg-white/10"
                    title="Emoji"
                    aria-expanded={editEmojiOpen}
                  >
                    <Smile className="h-3.5 w-3.5" />
                  </button>
                  {editEmojiOpen && (
                    <div className="absolute bottom-full left-0 z-50 mb-2">
                      <EmojiPicker
                        onEmojiClick={(data: EmojiClickData) => insertEditEmoji(data.emoji)}
                        width={300}
                        height={360}
                        searchDisabled={false}
                        skinTonesDisabled
                        lazyLoadEmojis
                      />
                    </div>
                  )}
                </div>
                <div className="w-px h-4 mx-0.5 shrink-0" style={{ background: 'rgba(255,255,255,0.16)' }} />
                <div className="relative flex items-center gap-2">
                  <button
                    type="button"
                    onMouseDown={e => {
                      e.preventDefault();
                      rememberEditSelection();
                      setEditColorPickerOpen(v => !v);
                    }}
                    className="h-9 w-9 flex items-center justify-center rounded-lg transition-colors hover:bg-white/10"
                    title="More text colors"
                    aria-expanded={editColorPickerOpen}
                  >
                    <Palette className="h-3.5 w-3.5" style={{ color: editColorPickerOpen ? 'var(--accent-text)' : 'currentColor' }} />
                  </button>
                  {editTextPalette.map(color => (
                    <button
                      key={color}
                      onMouseDown={e => {
                        e.preventDefault();
                        rememberEditSelection();
                        applyEditTextColor(color);
                      }}
                      className="relative h-6 w-6 rounded-full border transition-transform hover:scale-110"
                      style={{
                        background: color,
                        borderColor: editTextColor === color ? 'var(--accent)' : color === '#ffffff' ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.22)',
                        boxShadow: editTextColor === color ? '0 0 0 2px rgba(0,0,0,0.35), 0 0 0 4px var(--accent)' : undefined,
                      }}
                      aria-pressed={editTextColor === color}
                      title={`Text color ${color}`}
                    >
                      {editTextColor === color && (
                        <CheckIcon
                          className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2"
                          style={{ color: color === '#ffffff' || color === '#facc15' ? '#111827' : '#ffffff' }}
                        />
                      )}
                    </button>
                  ))}
                  {editColorPickerOpen && (
                    <div
                      className="absolute bottom-full left-0 z-50 mb-2 grid grid-cols-6 gap-2 overflow-y-auto rounded-xl p-3 shadow-2xl"
                      style={{ background: 'var(--surface-3,#18181c)', border: '1px solid var(--border-2)', width: 260, maxHeight: 210 }}
                    >
                      {SS4_MORE_TEXT_COLORS.map(color => (
                        <button
                          key={color}
                          type="button"
                          onMouseDown={e => { e.preventDefault(); chooseExpandedEditTextColor(color); }}
                          className="relative h-8 w-8 rounded-full border transition-transform hover:scale-110"
                          style={{
                            background: color,
                            borderColor: editTextColor === color ? 'var(--accent)' : color === '#ffffff' ? 'var(--border-3)' : 'rgba(255,255,255,0.22)',
                            boxShadow: editTextColor === color ? '0 0 0 2px var(--surface-3,#18181c), 0 0 0 4px var(--accent)' : undefined,
                          }}
                          aria-pressed={editTextColor === color}
                          title={`Use ${color}`}
                        >
                          {editTextColor === color && (
                            <CheckIcon
                              className="absolute left-1/2 top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2"
                              style={{ color: color === '#ffffff' || color === '#facc15' ? '#111827' : '#ffffff' }}
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div
                ref={editAreaRef}
                contentEditable
                suppressContentEditableWarning
                onBeforeInput={handleEditTypographyBeforeInput}
                onInput={() => {
                  normalizeRichEditorFontSizeElements(
                    editAreaRef.current,
                    editFontSize,
                  );
                  syncEditDraft();
                  rememberEditSelection();
                  refreshEditActiveFormats();
                }}
                onFocus={() => { rememberEditSelection(); refreshEditActiveFormats(); }}
                onSelect={() => { rememberEditSelection(); refreshEditActiveFormats(); }}
                onMouseUp={() => { rememberEditSelection(); refreshEditActiveFormats(); }}
                onKeyUp={() => { rememberEditSelection(); refreshEditActiveFormats(); }}
                onKeyDown={e => {
                                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                                if ((e.key === 'Backspace' || e.key === 'Delete' || e.key.length === 1) && !e.ctrlKey && !e.metaKey && !e.altKey) keepSupraSpaceListMarkerOnSelectionEdit(e.currentTarget);
                                if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey && removeSupraSpaceInvisibleMarkersBeforeCaret(e.currentTarget)) {
                                  e.preventDefault();
                                  document.execCommand('delete');
                                  return;
                                }
                  if (isSupraSpacePlainTextPasteShortcut(e)) {
                    editPastePlainTextShortcutRef.current = true;
                    window.setTimeout(() => { editPastePlainTextShortcutRef.current = false; }, 750);
                  }
                  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
                    const snapshot = editPasteUndoRef.current;
                    const editor = editAreaRef.current;
                    if (snapshot && editor?.innerHTML === snapshot.afterHtml) {
                      e.preventDefault();
                      restoreRichEditorHtmlSnapshot(editor, snapshot.beforeHtml);
                      editPasteUndoRef.current = null;
                      syncEditDraft();
                      rememberEditSelection();
                      refreshEditActiveFormats();
                      return;
                    }
                  }

                  const selection = window.getSelection();
                  const anchorNode = selection?.anchorNode;
                  const anchorElement = anchorNode instanceof HTMLElement ? anchorNode : anchorNode?.parentElement;
                  const isInsideStructuredBlock = Boolean(
                    anchorElement
                    && editAreaRef.current?.contains(anchorElement)
                    && anchorElement.closest('li, blockquote')
                  );

                  if (
                    e.key === 'Enter'
                    && e.altKey
                    && !e.ctrlKey
                    && !e.metaKey
                  ) {
                    e.preventDefault();
                    e.stopPropagation();

                    const caret = getRichEditorCaretFormattingSnapshot(
                      editAreaRef.current,
                    );
                    insertSoftLineBreakWithCaretFormatting(
                      editAreaRef.current!,
                      editFontFamilyChosen
                        ? editFontFamily
                        : caret?.fontFamilyExplicit
                          ? caret.fontFamily
                          : null,
                      editFontSizeChosen
                        ? editFontSize
                        : caret?.fontSizeExplicit
                          ? caret.fontSize
                          : null,
                      ss4TypingPreferencesFromCaretSnapshot(caret),
                      editTextColorChosen
                        ? editTextColor
                        : caret?.colorExplicit
                          ? caret.color
                          : null,
                    );

                    syncEditDraft();
                    rememberEditSelection();
                    requestAnimationFrame(refreshEditActiveFormats);
                    return;
                  }

                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    saveEdit();
                    return;
                  }

                  if (e.key === 'Enter' && !e.shiftKey) {
                    if (isInsideStructuredBlock) {
                      requestAnimationFrame(() => {
                        syncEditDraft();
                        rememberEditSelection();
                        refreshEditActiveFormats();
                      });
                      return;
                    }
                    e.preventDefault();
                    saveEdit();
                    return;
                  }

                  if (e.key === 'Enter' && e.shiftKey) {
                    e.preventDefault();
                    const caret = getRichEditorCaretFormattingSnapshot(
                      editAreaRef.current,
                    );
                    insertSoftLineBreakWithCaretFormatting(
                      editAreaRef.current!,
                      editFontFamilyChosen
                        ? editFontFamily
                        : caret?.fontFamilyExplicit
                          ? caret.fontFamily
                          : null,
                      editFontSizeChosen
                        ? editFontSize
                        : caret?.fontSizeExplicit
                          ? caret.fontSize
                          : null,
                      ss4TypingPreferencesFromCaretSnapshot(caret),
                      editTextColorChosen
                        ? editTextColor
                        : caret?.colorExplicit
                          ? caret.color
                          : null,
                    );
                    syncEditDraft();
                    rememberEditSelection();
                    requestAnimationFrame(refreshEditActiveFormats);
                    return;
                  }

                  if (e.key === 'Escape') {
                    cancelEdit();
                    return;
                  }

                  if (e.ctrlKey || e.metaKey) {
                    const k = e.key.toLowerCase();
                    const cmd = k === 'b'
                      ? 'bold'
                      : k === 'i'
                        ? 'italic'
                        : k === 'u'
                          ? 'underline'
                          : (e.shiftKey && k === 'x')
                            ? 'strikethrough'
                            : null;
                    if (cmd) {
                      e.preventDefault();
                      document.execCommand(cmd, false);
                      syncEditDraft();
                      rememberEditSelection();
                      refreshEditActiveFormats();
                    }
                    if (k === 'e') {
                      e.preventDefault();
                      applyEditFormat('code');
                    }
                  }
                }}
                onPaste={e => {
                  const text = e.clipboardData?.getData('text/plain') || '';
                  const html = e.clipboardData?.getData('text/html') || '';
                  const shortcutPlainText = editPastePlainTextShortcutRef.current;
                  editPastePlainTextShortcutRef.current = false;
                  const plainText = clipboardPayloadToPlainText(text, html);
                  if (!plainText && !html) return;

                  e.preventDefault();
                  const beforePasteHtml = editAreaRef.current?.innerHTML || '';
                  const preferFormattedPaste = editPasteMode === 'formatted' && !shortcutPlainText;
                  const richEditorHtml = preferFormattedPaste
                    ? clipboardPayloadToRichEditorHtml(text, html)
                    : '';
                  const usePlainText = !preferFormattedPaste
                    || !richEditorHtml.trim()
                    || richPasteDropsVisibleText(text, html)
                    || (!hasRichFormatting(html) && shouldPreferPlainTextLayout(plainText, richEditorHtml));
                  if (usePlainText) insertPlainTextWithSoftBreaksAtRichEditorSelection(editAreaRef.current!, plainText);
                  else insertRichHtmlAtRichEditorSelection(editAreaRef.current!, richEditorHtml);
                  requestAnimationFrame(() => {
                    normalizeContentEditableListArtifacts(editAreaRef.current);
                    normalizeRichEditorListExitArtifacts(editAreaRef.current);
                    if (editAreaRef.current) {
                      editPasteUndoRef.current = {
                        beforeHtml: beforePasteHtml,
                        afterHtml: editAreaRef.current.innerHTML,
                      };
                    }
                    syncEditDraft();
                    rememberEditSelection();
                    refreshEditActiveFormats();
                  });
                }}
                className="ss4-copyable-text ss4-rich-edit min-h-7 max-h-56 overflow-y-auto outline-none"
                style={{ color: 'inherit', minWidth: 0, display: 'block', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'anywhere', caretColor: '#fff' }}
              />
              {(editableAttachmentCount > 0 || editReplacementFiles.length > 0) && (
                <div className="mt-2 space-y-2 rounded-xl p-2" style={{ background: 'rgba(0,0,0,0.14)', border: '1px solid rgba(255,255,255,0.14)' }}>
                  {editableAttachmentCount > 0 && editReplacementFiles.length === 0 && (
                    <div className="space-y-1">
                      <p className="font-semibold" style={{ fontSize: 10, opacity: 0.65 }}>Current attachment{editableAttachmentCount === 1 ? '' : 's'}</p>
                      {(message.attachments || []).filter(a => !a.mimeType?.startsWith('audio/')).map((att, index) => (
                        <div key={`${att.url}-${index}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5" style={{ background: 'rgba(255,255,255,0.08)' }}>
                          {isImageAttachment(att) ? <ImageIcon className="h-3.5 w-3.5 shrink-0" /> : <Paperclip className="h-3.5 w-3.5 shrink-0" />}
                          <span className="min-w-0 flex-1 truncate" style={{ fontSize: 11 }}>{att.originalName || `Attachment ${index + 1}`}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditReplaceIndex(index);
                              editSingleFileInputRef.current?.click();
                            }}
                            className="shrink-0 rounded-md px-2 py-1 font-semibold"
                            style={{ background: 'rgba(255,255,255,0.12)', fontSize: 10 }}
                          >
                            Replace
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {editReplacementFiles.length > 0 && (
                    <div className="space-y-1">
                      <p className="font-semibold" style={{ fontSize: 10, opacity: 0.65 }}>
                        {editReplaceIndex !== null
                          ? `Replacement for attachment ${editReplaceIndex + 1}`
                          : `Replacement attachment${editReplacementFiles.length === 1 ? '' : 's'}`}
                      </p>
                      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
                        {editReplacementFiles.map((file, index) => (
                          <FilePreviewItem
                            key={`${file.name}-${file.lastModified}-${index}`}
                            file={file}
                            onRemove={() => {
                              setEditReplacementFiles(prev => prev.filter((_, i) => i !== index));
                              if (editReplacementFiles.length === 1) setEditReplaceIndex(null);
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div
              className="flex flex-col gap-2 rounded-xl p-2 sm:flex-row sm:items-center"
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-2)',
                width: editWidth ? `${editWidth}px` : 'min(34rem, calc(100vw - 3rem))',
                maxWidth: 'min(100%, calc(100vw - 3rem))',
              }}
            >
              <span className="min-w-0 truncate" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                Alt+Enter or Shift+Enter adds a line break · Ctrl/Cmd+Enter saves · Esc cancels
              </span>

              <input
                ref={editFileInputRef}
                type="file"
                multiple
                hidden
                onChange={e => {
                  setEditReplacementFiles(Array.from(e.target.files || []));
                  setEditReplaceIndex(null);
                  syncEditDraft();
                }}
              />

              <input
                ref={editSingleFileInputRef}
                type="file"
                hidden
                onChange={e => {
                  const selected = Array.from(e.target.files || []);
                  if (selected[0]) setEditReplacementFiles([selected[0]]);
                  e.target.value = '';
                  syncEditDraft();
                }}
              />

              <div className="grid w-full grid-cols-3 gap-2 sm:ml-auto sm:flex sm:w-auto sm:items-center">
                <button
                  type="button"
                  onClick={() => editFileInputRef.current?.click()}
                  className="inline-flex h-8 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium"
                  style={{ background: 'var(--bg-hover)', color: 'var(--text-primary)' }}
                  title={editableAttachmentCount > 0 ? 'Replace attachments' : 'Add attachments'}
                >
                  <Paperclip className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{editableAttachmentCount > 0 ? 'Replace all' : 'Attach'}</span>
                </button>

                <button
                  onClick={cancelEdit}
                  className="h-8 min-w-0 rounded-lg px-2 text-xs font-medium"
                  style={{ background: 'var(--bg-hover)', color: 'var(--text-primary)' }}
                >
                  Cancel
                </button>

                <button
                  onClick={saveEdit}
                  disabled={!canSaveEdit}
                  className="h-8 min-w-0 rounded-lg px-2 text-xs font-semibold text-white disabled:opacity-40"
                  style={{ background: 'var(--positive,#34c97d)' }}
                >
                  {editSaving ? '...' : 'Update'}
                </button>
              </div>
            </div>
            </>
          ) : message.content ? (
            <div
              onDoubleClick={() => !disableActions && onReact(message._id, defaultReactionEmoji || SS4_REACTIONS[0])}
              className={cn('ss4-msg-bubble px-3 py-2.5 text-[13px] leading-relaxed sm:px-4 sm:py-3 sm:text-sm', isOwn ? 'ss4-bubble-own' : 'ss4-bubble-other')}
              style={getSupraSpaceMessageTextStyle(messageTextSize)}>
              <div className="ss4-copyable-text" onCopy={copyRichMessageToClipboard} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{renderedContent}</div>
              {message.isEdited && <span style={{ fontSize: 9, opacity: 0.45, marginLeft: 4 }}>(edited)</span>}
            </div>
          ) : null}
          {isOwn && failedSend && (
            <button
              type="button"
              onClick={() => onRetryFailed?.(failedSend)}
              className="absolute -right-9 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-sm transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-red-500/50"
              style={{ color: 'var(--danger, #ef4444)', border: '1.5px solid currentColor' }}
              title={failedSend.deliveryStatus === 'checking' ? 'Checking whether this message was sent' : failedSend.failureMessage || 'Message not sent. Tap to retry.'}
              aria-label={failedSend.deliveryStatus === 'checking' ? 'Checking delivery' : 'Message not sent. Retry message'}
              disabled={failedSend.deliveryStatus === 'checking'}
            >
              {failedSend.deliveryStatus === 'checking'
                ? <Loader2 className="h-4 w-4 animate-spin" />
                : <AlertCircle className="h-4 w-4" />}
            </button>
          )}
          {hov && !disableActions && !editMode && actionBarPos && createPortal(
            <div
              ref={menuRef}
              data-supraspace-action-ui="true"
              className="ss4-msg-actions ss4-msg-actions-pop"
              style={{
                position: 'fixed',
                zIndex: 9999,
                top: actionBarPos.top,
                left: actionBarPos.left,
                display: 'flex',
                alignItems: 'center',
                borderRadius: 12,
                background: actionSurface,
                color: actionText,
                border: `1px solid ${actionBorder}`,
                boxShadow: '0 8px 28px rgba(0,0,0,0.38)',
                minWidth: 'max-content',
              }}
              onPointerEnter={holdActionHover}
              onPointerLeave={releaseActionHover}
              onPointerDown={event => {
                event.stopPropagation();
                holdActionHover();
              }}
              onMouseDown={event => event.stopPropagation()}
              onClick={event => event.stopPropagation()}
            >
              {SS4_REACTIONS.slice(0, 6).map(emoji => (
                <button key={emoji} onClick={() => onReact(message._id, emoji)}
                  className="ss4-action-emoji h-7 w-7 flex items-center justify-center text-base rounded-lg transition-all hover:scale-125 active:scale-95"
                  style={{ '--ss4-action-hover': actionSurfaceHover } as React.CSSProperties}
                  onMouseEnter={(event) => { event.currentTarget.style.background = actionSurfaceHover; }}
                  onMouseLeave={(event) => { event.currentTarget.style.background = 'transparent'; }}
                >
                  {emoji}
                </button>
              ))}
              <div className="ss4-action-divider w-px h-4 mx-0.5 shrink-0" style={{ background: actionBorder }} />
              <button
                onClick={() => onReply(message)}
                className="ss4-action-btn h-7 w-7 rounded-lg flex items-center justify-center transition-colors"
                title="Reply"
                style={{ color: actionText }}
                onMouseEnter={(event) => { event.currentTarget.style.background = actionSurfaceHover; }}
                onMouseLeave={(event) => { event.currentTarget.style.background = 'transparent'; }}
              >
                <Reply className="h-3.5 w-3.5" />
              </button>
              <div className="relative">
                <button
                  onClick={(e) => {
                    const btn = (e.currentTarget as HTMLElement).getBoundingClientRect();
                    const bar = menuRef.current?.getBoundingClientRect() ?? btn;
                    const chatBoundary = bubbleRowRef.current
                      ?.closest<HTMLElement>('[data-supraspace-chat-boundary="true"]')
                      ?.getBoundingClientRect();
                    const messageArea = bubbleRowRef.current
                      ?.closest<HTMLElement>('.ss4-chat-messages')
                      ?.getBoundingClientRect() ?? chatBoundary;
                    const areaTop = messageArea?.top ?? 0;
                    const areaBottom = messageArea?.bottom ?? window.innerHeight;
                    const openAbove = bar.top - areaTop >= 348 || bar.top - areaTop >= areaBottom - bar.bottom;
                    const pos = {
                      top: openAbove ? bar.top - 348 : bar.bottom + 8,
                      boundary: {
                        top: openAbove ? areaTop : bar.bottom,
                        right: chatBoundary?.right ?? window.innerWidth,
                        bottom: openAbove ? bar.top : areaBottom,
                        left: chatBoundary?.left ?? 0,
                      },
                      ...(isOwn ? { right: Math.max(8, window.innerWidth - bar.right) } : { left: bar.left }),
                    };
                    pickerPosRef.current ? closePicker() : openPicker(pos);
                  }}
                  className="ss4-action-btn h-7 w-7 rounded-lg flex items-center justify-center transition-colors"
                  title="More reactions"
                  style={{ color: pickerPos ? '#22c55e' : actionText }}
                  onMouseEnter={(event) => { event.currentTarget.style.background = actionSurfaceHover; }}
                  onMouseLeave={(event) => { event.currentTarget.style.background = 'transparent'; }}
                >
                  <SmilePlus className="h-3.5 w-3.5" />
                </button>
              </div>
              { }
              <div className="relative" ref={moreActionsRef}>
                <button
                  type="button"
                  onPointerDown={event => {
                    event.stopPropagation();
                    holdActionHover();
                  }}
                  onMouseDown={event => event.stopPropagation()}
                  onClick={event => {
                    event.stopPropagation();
                    holdActionHover();

                    const willOpen = !moreActionsOpenRef.current;
                    if (willOpen && moreActionsRef.current) {
                      const rect = moreActionsRef.current.getBoundingClientRect();
                      const bar = menuRef.current?.getBoundingClientRect() ?? rect;
                      const PAD = 10;
                      const chatBoundary = bubbleRowRef.current
                        ?.closest<HTMLElement>('[data-supraspace-chat-boundary="true"]')
                        ?.getBoundingClientRect();
                      const messageArea = bubbleRowRef.current
                        ?.closest<HTMLElement>('.ss4-chat-messages')
                        ?.getBoundingClientRect() ?? chatBoundary;
                      const areaLeft = Math.max(0, chatBoundary?.left ?? 0);
                      const areaRight = Math.min(window.innerWidth, chatBoundary?.right ?? window.innerWidth);
                      const areaTop = Math.max(0, messageArea?.top ?? 0);
                      const areaBottom = Math.min(window.innerHeight, messageArea?.bottom ?? window.innerHeight);
                      const preferredWidth = 228;
                      const width = Math.min(preferredWidth, areaRight - areaLeft - PAD * 2);
                      const roomBelow = areaBottom - bar.bottom - 6 - PAD;
                      const roomAbove = bar.top - 6 - areaTop - PAD;
                      const openDown = roomBelow >= 380 || roomBelow >= roomAbove;
                      const left = Math.max(
                        areaLeft + PAD,
                        Math.min(
                          areaRight - width - PAD,
                          rect.left + rect.width / 2 - width / 2,
                        ),
                      );
                      const availableHeight = openDown ? roomBelow : roomAbove;

                      setDropdownFixedPos({
                        ...(openDown
                          ? { top: bar.bottom + 6 }
                          : { bottom: window.innerHeight - bar.top + 6 }),
                        left,
                        width,
                        maxHeight: Math.max(180, Math.min(380, availableHeight)),
                      });
                    } else {
                      setDropdownFixedPos(null);
                    }

                    setMoreActionsOpen(willOpen);
                  }}
                  className="ss4-action-btn h-7 w-7 rounded-lg flex items-center justify-center transition-colors"
                  title="More actions"
                  style={{ color: moreActionsOpen ? '#16a34a' : actionText }}
                  onMouseEnter={(event) => { event.currentTarget.style.background = actionSurfaceHover; }}
                  onMouseLeave={(event) => { event.currentTarget.style.background = 'transparent'; }}
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>
                {moreActionsOpen && dropdownFixedPos && createPortal(
                  <div
                    ref={dropdownPortalRef}
                    data-supraspace-action-ui="true"
                    className="rounded-xl overflow-hidden"
                    onPointerEnter={holdActionHover}
                    onPointerLeave={() => {
                      if (!moreActionsOpenRef.current) releaseActionHover();
                    }}
                    onPointerDown={event => {
                      event.stopPropagation();
                      holdActionHover();
                    }}
                    onMouseDown={event => event.stopPropagation()}
                    onClick={event => event.stopPropagation()}
                    style={{
                      position: 'fixed',
                      zIndex: 9999,
                      ...dropdownFixedPos,
                      minWidth: dropdownFixedPos.width,
                      maxWidth: 'calc(100vw - 20px)',
                      maxHeight: dropdownFixedPos.maxHeight,
                      overflowY: 'auto',
                      background: 'var(--surface-3, #1a1b1e)',
                      border: '1px solid var(--border-2, rgba(255,255,255,0.10))',
                      boxShadow: '0 8px 32px rgba(0,0,0,0.55)',
                    }}
                  >
                    <div className="py-1">
                      { }
                      <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/5"
                        onClick={() => { onForward?.(message); setMoreActionsOpen(false); setDropdownFixedPos(null); }}>
                        <Share2 className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary, rgba(255,255,255,0.52))' }} />
                        <span style={{ fontSize: 13, color: 'var(--text-primary, rgba(255,255,255,0.92))' }}>Forward message</span>
                      </button>
                      { }
                      {!nativeApp && (
                      <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/5"
                        onClick={() => { toast.info('Mark as unread coming soon'); setMoreActionsOpen(false); setDropdownFixedPos(null); }}>
                        <MailOpen className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary, rgba(255,255,255,0.52))' }} />
                        <span style={{ fontSize: 13, color: 'var(--text-primary, rgba(255,255,255,0.92))' }}>Mark as unread</span>
                      </button>
                      )}
                      { }
                      {!nativeApp && (
                      <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/5"
                        onClick={() => { toast.info('Star coming soon'); setMoreActionsOpen(false); setDropdownFixedPos(null); }}>
                        <Star className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary, rgba(255,255,255,0.52))' }} />
                        <span style={{ fontSize: 13, color: 'var(--text-primary, rgba(255,255,255,0.92))' }}>Star</span>
                      </button>
                      )}
                      <div style={{ height: 1, background: 'var(--border-2, rgba(255,255,255,0.10))', margin: '3px 0' }} />
                      { }
                      {onPin && (
                        <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/5"
                          onClick={() => { onPin(message._id); setMoreActionsOpen(false); setDropdownFixedPos(null); }}>
                          <Pin className="h-4 w-4 shrink-0" style={{ color: isPinned ? 'var(--accent, #16a34a)' : 'var(--text-secondary, rgba(255,255,255,0.52))' }} />
                          <span style={{ fontSize: 13, color: 'var(--text-primary, rgba(255,255,255,0.92))' }}>{isPinned ? 'Unpin message' : 'Pin message'}</span>
                        </button>
                      )}
                      { }
                      {message.content && (
                        <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/5"
                          onClick={() => { copyMessageText(); setMoreActionsOpen(false); setDropdownFixedPos(null); }}>
                          <Copy className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary, rgba(255,255,255,0.52))' }} />
                          <span style={{ fontSize: 13, color: 'var(--text-primary, rgba(255,255,255,0.92))' }}>Copy message</span>
                        </button>
                      )}
                      { }
                      <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/5"
                        onClick={() => {
                          const url = `${window.location.href.split('#')[0]}#ss4-msg-${message._id}`;
                          navigator.clipboard.writeText(url)
                            .then(() => toast.success('Message link copied'))
                            .catch(() => toast.error('Could not copy link'));
                          setMoreActionsOpen(false); setDropdownFixedPos(null);
                        }}>
                        <Link2 className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary, rgba(255,255,255,0.52))' }} />
                        <span style={{ fontSize: 13, color: 'var(--text-primary, rgba(255,255,255,0.92))' }}>Copy message link</span>
                      </button>
                      { }
                      {imageAttachmentForCopy && (
                        <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/5"
                          onClick={async () => {
                            await copyAttachmentFromMessage(imageAttachmentForCopy);
                            setMoreActionsOpen(false); setDropdownFixedPos(null);
                          }}>
                          <ImageIcon className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary, rgba(255,255,255,0.52))' }} />
                          <span style={{ fontSize: 13, color: 'var(--text-primary, rgba(255,255,255,0.92))' }}>Copy image</span>
                        </button>
                      )}
                      { }
                      {isOwn && (
                        <div style={{ height: 1, background: 'var(--border-2, rgba(255,255,255,0.10))', margin: '3px 0' }} />
                      )}
                      {canEditMessage && (
                        <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/5"
                          onClick={() => { enterEdit(); setMoreActionsOpen(false); setDropdownFixedPos(null); }}>
                          <Pencil className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary, rgba(255,255,255,0.52))' }} />
                          <span style={{ fontSize: 13, color: 'var(--text-primary, rgba(255,255,255,0.92))' }}>Edit message</span>
                        </button>
                      )}
                      {isOwn && (
                        <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/5"
                          onClick={() => { onDelete(message._id); setMoreActionsOpen(false); setDropdownFixedPos(null); }}>
                          <Trash2 className="h-4 w-4 shrink-0" style={{ color: '#f87171' }} />
                          <span style={{ fontSize: 13, color: '#f87171' }}>Delete message</span>
                        </button>
                      )}
                      {safetyAvailable && (!isOwn || isBotMessageAuthor(message.sender)) && (
                        <>
                          <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/5"
                            onClick={() => { setSafetyRequest('report'); setMoreActionsOpen(false); setDropdownFixedPos(null); }}>
                            <Flag className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary, rgba(255,255,255,0.52))' }} />
                            <span style={{ fontSize: 13, color: 'var(--text-primary, rgba(255,255,255,0.92))' }}>Report</span>
                          </button>
                          {!isBotMessageAuthor(message.sender) && message.sender?._id && (
                            <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/5"
                              onClick={() => { setSafetyRequest('block'); setMoreActionsOpen(false); setDropdownFixedPos(null); }}>
                              <Ban className="h-4 w-4 shrink-0" style={{ color: '#f87171' }} />
                              <span style={{ fontSize: 13, color: '#f87171' }}>Block</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>,
                  document.body
                )}
              </div>
              {pickerPos && (
                <EmojiReactionPicker
                  position={pickerPos}
                  onSelect={(emoji) => { onReact(message._id, emoji); closePicker(); }}
                  onClose={closePicker}
                />
              )}
            </div>,
            document.body
          )}
        </div>

        {message.type === 'gif' && message.gif?.url && (
          <img src={message.gif.url} alt={message.gif.title || 'GIF'} className="rounded-xl" style={{ maxWidth: 240, maxHeight: 240, display: 'block' }} />
        )}

        {voiceAtt && <VoicePlayer convId={message.conversationId} msgId={message._id} duration={voiceAtt.duration} own={isOwn} />}

        {message.type === 'poll' && message.poll && (
          <PollCard poll={message.poll} uid={uid} onVote={(optId) => onVotePoll(message._id, optId)} />
        )}


        {message.type === 'event' && message.event && (
          <EventCard event={message.event} uid={uid} onRsvp={(r) => onRsvp(message._id, r)} />
        )}

        {message.type !== 'voice' && message.attachments.length > 0 && (
          <div className={cn('flex flex-col gap-1.5', message.content ? 'mt-1' : '')}>
            {(() => {
              const images = message.attachments
                .map((attachment, attachmentIndex) => ({ attachment, attachmentIndex }))
                .filter(({ attachment }) => isImageAttachment(attachment));
              if (images.length === 0) return null;
              if (images.length === 1) return (
                <AdaptiveAttachmentImage attachment={images[0].attachment} maxWidth="min(420px, 72vw)" maxHeight={420}>
                  {({ style, onImageLoad }) => (
                    <button data-ss4-attachment-url={images[0].attachment.url} onClick={event => { if (preventClickAfterLongPress(event)) return; openAttachmentMedia(images[0].attachment, images[0].attachmentIndex); }}
                      className="inline-block text-left rounded-xl overflow-hidden cursor-zoom-in hover:opacity-90 transition-opacity" style={{ ...style, background: 'rgba(0,0,0,0.18)', border: '1px solid var(--border-2)' }}>
                      <SS4AttachmentImage attachment={images[0].attachment} alt={images[0].attachment.originalName} className="rounded-xl" style={{ width: '100%', height: '100%' }} imageStyle={{ width: '100%', height: '100%', objectFit: 'contain' }} onRecover={onRefreshMedia} onLoadDimensions={onImageLoad} />
                    </button>
                  )}
                </AdaptiveAttachmentImage>
              );
              const galleryImages = images.slice(0, 4);
              return (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6, width: 'min(420px, 72vw)', maxWidth: '100%' }}>
                  {galleryImages.map(({ attachment, attachmentIndex }, i) => (
                    <button key={`img-${i}`} data-ss4-attachment-url={attachment.url} onClick={event => { if (preventClickAfterLongPress(event)) return; openAttachmentMedia(attachment, attachmentIndex); }}
                      className="relative block text-left rounded-xl overflow-hidden cursor-zoom-in hover:opacity-90 transition-opacity" style={{ height: images.length === 2 ? 180 : 140, gridColumn: images.length === 3 && i === 2 ? 'span 2' : undefined, background: 'rgba(0,0,0,0.18)', border: '1px solid var(--border-2)' }}>
                      <SS4AttachmentImage attachment={attachment} alt={attachment.originalName} className="w-full h-full rounded-xl" imageClassName="object-cover" style={{ display: 'block' }} onRecover={onRefreshMedia} />
                      {i === 3 && images.length > galleryImages.length && <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-2xl font-semibold text-white">+{images.length - galleryImages.length}</span>}
                    </button>
                  ))}
                </div>
              );
            })()}
            {message.attachments.map((attachment, attachmentIndex) => ({ attachment, attachmentIndex })).filter(({ attachment }) => isVideoAttachment(attachment)).map(({ attachment, attachmentIndex }, i) => (
              <div key={`video-${i}`} data-ss4-attachment-url={attachment.url} className="rounded-xl overflow-hidden" style={{ maxWidth: 280 }}>
                <SS4AttachmentVideo attachment={attachment} className="block w-full rounded-xl" style={{ maxHeight: 220 }} onExpand={() => openAttachmentMedia(attachment, attachmentIndex)} onPlaybackFailure={onRefreshMedia} />
              </div>
            ))}
            {message.attachments.filter(a => !isImageAttachment(a) && !a.mimeType.startsWith('audio/') && !isVideoAttachment(a)).map((att, i) => (
              <button
                key={`file-${i}`}
                type="button"
                data-ss4-attachment-url={att.url}
                onClick={async (event) => {
                  if (preventClickAfterLongPress(event)) return;
                  try {
                    await downloadMediaFile(att.url, att.originalName || 'attachment');
                  } catch {
                    toast.error('Unable to download this file.');
                  }
                }}
                className={cn('flex items-center gap-3 rounded-xl px-3 py-2.5 transition-opacity hover:opacity-80 no-underline', isOwn ? 'ss4-file-own' : 'ss4-file-other')} style={{ maxWidth: 280 }}>
                <div className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: isOwn ? 'rgba(255,255,255,0.12)' : 'var(--accent-muted)' }}>
                  <FileText className="h-4 w-4" style={{ color: isOwn ? 'rgba(255,255,255,0.8)' : 'var(--accent)' }} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate" style={{ color: isOwn ? 'rgba(255,255,255,0.92)' : 'var(--text-primary)' }}>{att.originalName}</p>
                  <p className="mt-0.5 ss4-mono" style={{ fontSize: 10, color: isOwn ? 'rgba(255,255,255,0.65)' : 'var(--text-secondary)' }}>{fmtSize(att.size)}</p>
                </div>
                <Download className="h-3.5 w-3.5 shrink-0" style={{ color: isOwn ? 'rgba(255,255,255,0.65)' : 'var(--text-secondary)' }} />
              </button>
            ))}
          </div>
        )}

        {message.reactions && message.reactions.length > 0 && (
          <div className={cn('flex flex-wrap gap-1 mt-0.5', isOwn && 'justify-end')}>
            {message.reactions.map(r => {
              const mine = (r.users || []).includes(uid);
              const whoArr = (r.users || []).map(nameFor).filter(Boolean);
              const popId = message._id + ':' + r.emoji;
              const isPopOpen = openReactPop === popId;
              return (
                <div key={r.emoji} className="relative"
                  onMouseEnter={() => setOpenReactPop(popId)}
                  onMouseLeave={() => setOpenReactPop(null)}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches) {
                        if (mine) onReact(message._id, r.emoji);
                        else setOpenReactPop(isPopOpen ? null : popId);
                      } else {
                        onReact(message._id, r.emoji);
                      }
                    }}
                    className={cn('ss4-reaction-chip', mine && 'ss4-reaction-mine')}
                    title={mine ? `Remove ${r.emoji} reaction` : `React with ${r.emoji}`}
                    aria-label={mine ? `Remove ${r.emoji} reaction` : `React with ${r.emoji}`}
                  >
                    <span>{r.emoji}</span>
                    <span className="ss4-mono" style={{ fontSize: 10 }}>{r.users.length}</span>
                  </button>
                  {isPopOpen && whoArr.length > 0 && (
                    <div
                      className={cn('absolute z-50 bottom-full mb-1.5 px-3 py-2 rounded-xl text-[11px] min-w-27.5 max-w-47.5', isOwn ? 'right-0' : 'left-0')}
                      style={{ background: 'var(--bg-elevated,#1a1b1e)', border: '1px solid var(--border-2,rgba(255,255,255,0.1))', boxShadow: '0 4px 16px rgba(0,0,0,0.35)', pointerEvents: 'none' }}
                    >
                      <div className="text-sm text-center mb-1">{r.emoji}</div>
                      <div>
                        {whoArr.map((name, i) => (<div key={i} className="text-foreground/80 leading-tight truncate">{name}</div>))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {(() => {
          // Each reader is anchored to their latest visible read position,
          // regardless of who sent that message.
          const seenByOthers = members as Array<{ _id: string; fullName: string; avatar?: string }>;
          const hasSeen = seenByOthers.length > 0;
          if (hideTime && !failedSend) return null;
          return (
            <div className={cn('flex items-center gap-1.5 px-1', isOwn && 'flex-row-reverse')}>
              {!hideTime && <span className="ss4-mono tabular-nums" style={{ fontSize: 10, color: 'var(--text-tertiary)', userSelect: 'none', WebkitUserSelect: 'none' }}>{fmtTime(message.createdAt)}</span>}
              {isOwn && !hasSeen && !hideTime ? (
                <CheckIcon className="h-3 w-3" style={{ color: 'var(--text-tertiary)' }} />
              ) : null}
              {isOwn && failedSend && failedSend.deliveryStatus !== 'checking' && (
                <button
                  type="button"
                  onClick={() => onRetryFailed?.(failedSend)}
                  className="inline-flex h-6 items-center rounded-full px-1 font-medium transition-colors hover:bg-red-500/10 focus:outline-none focus:ring-2 focus:ring-red-500/50"
                  style={{ color: 'var(--danger, #ef4444)' }}
                  title={failedSend.failureMessage || 'Message not sent. Tap to retry.'}
                  aria-label="Message not sent. Retry message"
                >
                  <span style={{ fontSize: 10 }}>Not delivered</span>
                </button>
              )}
              {isOwn && failedSend?.deliveryStatus === 'checking' && (
                <Loader2 className="h-3 w-3 animate-spin" style={{ color: 'var(--text-tertiary)' }} aria-label="Checking delivery" />
              )}
            </div>
          );
        })()}
      </div>

      <SeenBySummary members={members} className="absolute bottom-0 right-4 sm:right-5" />

      {mobileMenu && !disableActions && mobileOverlayHost && createPortal(
        <div
          className="absolute inset-0 z-50 md:hidden"
          onTouchMove={(e) => e.preventDefault()}
          onWheel={(e) => e.preventDefault()}
        >
          <div
            className="absolute inset-0 bg-transparent"
            onClick={() => { setMobileMenu(false); setMobileMoreOpen(false); setMobileEmojiSheetOpen(false); setMobileReactionPos(null); setMobileCopyAttachment(null); closePicker(); }}
          />
          {mobileReactionPos && <div
            className="absolute z-20 flex max-w-[calc(100%-20px)] items-center gap-1 rounded-full px-2 py-2"
            style={{
              top: mobileReactionPos.top,
              left: mobileReactionPos.left,
              background: 'var(--surface-3)',
              border: '1px solid var(--border-2)',
              boxShadow: 'var(--shadow-lg)',
              animation: 'ss4-mobile-pop-in .16s cubic-bezier(.2,.8,.2,1) both',
            }}
            onClick={e => e.stopPropagation()}
          >
            {SS4_REACTIONS.slice(0, 6).map(e => (
              <button
                key={e}
                onClick={() => { onReact(message._id, e); setMobileMenu(false); setMobileReactionPos(null); setMobileCopyAttachment(null); }}
                className="flex h-11 w-11 items-center justify-center rounded-full text-3xl transition-transform active:scale-90"
                aria-label={`React with ${e}`}
              >
                {e}
              </button>
            ))}
            <button
              onClick={() => {
                closePicker();
                setMobileMenu(false);
                setMobileReactionPos(null);
                setMobileCopyAttachment(null);
                setMobileEmojiSheetOpen(true);
              }}
              className="flex h-12 w-12 items-center justify-center rounded-full text-4xl"
              style={{ background: 'var(--bg-hover)', color: 'var(--text-primary)' }}
              aria-label="More reactions"
            >
              +
            </button>
          </div>}
          {pickerPos && (
            <EmojiReactionPicker
              position={pickerPos}
              onSelect={(emoji) => { onReact(message._id, emoji); closePicker(); setMobileMenu(false); setMobileReactionPos(null); setMobileCopyAttachment(null); }}
              onClose={closePicker}
            />
          )}
          <div
            className="absolute bottom-0 left-0 right-0 z-10 rounded-t-[28px] px-5 pb-5 pt-4"
            style={{
              background: 'var(--surface-3)',
              color: 'var(--text-primary)',
              borderTop: '1px solid var(--border-2)',
              boxShadow: '0 -18px 48px rgba(0,0,0,0.28)',
              paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + var(--mobile-bottom-nav-offset, 6.25rem) + 12px)',
              animation: 'ss4-mobile-sheet-in .18s cubic-bezier(.2,.8,.2,1) both',
            }}
            onClick={e => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full" style={{ background: 'var(--border-3)' }} />
            <div className="grid grid-cols-3 gap-2">
              <button onClick={() => { onReply(message); setMobileMenu(false); setMobileReactionPos(null); setMobileCopyAttachment(null); }}
                className="flex flex-col items-center gap-2 rounded-2xl px-1 py-3" style={{ color: 'var(--text-primary)' }}>
                <Reply className="h-8 w-8" style={{ color: '#4f7cff' }} />
                <span className="text-center text-sm">Reply</span>
              </button>
              <button
                onClick={async () => {
                  setMobileMenu(false);
                  setMobileReactionPos(null);
                  const attachmentToCopy = mobileCopyAttachment || imageAttachmentForCopy || firstAttachmentForCopy;
                  if (attachmentToCopy) {
                    await copyAttachmentFromMessage(attachmentToCopy);
                    setMobileCopyAttachment(null);
                    return;
                  }
                  message.content ? copyMessageText() : toast.info('No content to copy');
                }}
                className="flex flex-col items-center gap-2 rounded-2xl px-1 py-3" style={{ color: 'var(--text-primary)' }}>
                <Copy className="h-8 w-8" style={{ color: '#4f7cff' }} />
                <span className="text-center text-sm">Copy</span>
              </button>
              {!nativeApp && (
              <button
                onClick={() => toast.info('Reminder feature coming soon')}
                className="flex flex-col items-center gap-2 rounded-2xl px-1 py-3" style={{ color: 'var(--text-primary)' }}>
                <Clock className="h-8 w-8" style={{ color: '#4f7cff' }} />
                <span className="text-center text-sm">Set reminder</span>
              </button>
              )}
              {safetyAvailable && (!isOwn || isBotMessageAuthor(message.sender)) && (
                <button
                  onClick={() => {
                    setSafetyRequest('report');
                    setMobileMenu(false);
                    setMobileMoreOpen(false);
                    setMobileReactionPos(null);
                    setMobileCopyAttachment(null);
                  }}
                  className="flex flex-col items-center gap-2 rounded-2xl px-1 py-3" style={{ color: 'var(--text-primary)' }}>
                  <Flag className="h-8 w-8" style={{ color: '#4f7cff' }} />
                  <span className="text-center text-sm">Report</span>
                </button>
              )}
              {safetyAvailable && !isOwn && !isBotMessageAuthor(message.sender) && message.sender?._id && (
                <button
                  onClick={() => {
                    setSafetyRequest('block');
                    setMobileMenu(false);
                    setMobileMoreOpen(false);
                    setMobileReactionPos(null);
                    setMobileCopyAttachment(null);
                  }}
                  className="flex flex-col items-center gap-2 rounded-2xl px-1 py-3" style={{ color: 'var(--text-primary)' }}>
                  <Ban className="h-8 w-8" style={{ color: '#f87171' }} />
                  <span className="text-center text-sm">Block</span>
                </button>
              )}
              <button
                onClick={() => {
                  closePicker();
                  setMobileMenu(false);
                  setMobileReactionPos(null);
                  setMobileCopyAttachment(null);
                  setMobileMoreOpen(true);
                }}
                className="flex flex-col items-center gap-2 rounded-2xl px-1 py-3" style={{ color: 'var(--text-primary)' }}>
                <List className="h-8 w-8" style={{ color: '#4f7cff' }} />
                <span className="text-center text-sm">More</span>
              </button>
            </div>
          </div>
        </div>,
        mobileOverlayHost,
      )}
      {mobileEmojiSheetOpen && !disableActions && mobileOverlayHost && (
        <MobileEmojiReactionSheet
          host={mobileOverlayHost}
          quickReactions={SS4_REACTIONS.slice(0, 6)}
          onSelect={(emoji) => {
            onReact(message._id, emoji);
            setMobileEmojiSheetOpen(false);
          }}
          onClose={() => setMobileEmojiSheetOpen(false)}
        />
      )}
      {mobileMoreOpen && !disableActions && mobileOverlayHost && createPortal(
        <div
          className="absolute inset-0 z-70 flex items-center justify-center px-8 md:hidden"
          style={{ background: 'rgba(0,0,0,0.58)', backdropFilter: 'blur(2px)' }}
          onTouchMove={(e) => e.preventDefault()}
          onWheel={(e) => e.preventDefault()}
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="relative z-71 w-full max-w-sm rounded-[28px] px-7 py-6"
            style={{ background: 'var(--surface-3)', color: 'var(--text-primary)', border: '1px solid var(--border-2)', boxShadow: 'var(--shadow-lg)', animation: 'ss4-mobile-pop-in .16s cubic-bezier(.2,.8,.2,1) both' }}
            onClick={e => e.stopPropagation()}
          >
            <h3 className="mb-5 text-3xl font-medium">More</h3>
            <div className="space-y-1">
              {!nativeApp && <button className="w-full rounded-2xl py-3 text-left text-xl active:bg-white/5" onClick={() => toast.info('Translate feature coming soon')}>Translate</button>}
              {isOwn && <button className="w-full rounded-2xl py-3 text-left text-xl active:bg-white/5" onClick={() => { onDelete(message._id); setMobileMoreOpen(false); }}>Delete</button>}
              {onPin && <button className="w-full rounded-2xl py-3 text-left text-xl active:bg-white/5" onClick={() => { onPin(message._id); setMobileMoreOpen(false); }}>{isPinned ? 'Unpin' : 'Pin'}</button>}
              <button className="w-full rounded-2xl py-3 text-left text-xl active:bg-white/5" onClick={() => { onForward?.(message); setMobileMoreOpen(false); }}>Forward</button>
              {canEditMessage && <button className="w-full rounded-2xl py-3 text-left text-xl active:bg-white/5" onClick={() => { enterEdit(); setMobileMoreOpen(false); }}>Edit</button>}
              {!nativeApp && <button className="w-full rounded-2xl py-3 text-left text-xl active:bg-white/5" onClick={() => toast.info('Make AI image coming soon')}>Make AI image</button>}
              {safetyAvailable && (!isOwn || isBotMessageAuthor(message.sender)) && (
                <button className="w-full rounded-2xl py-3 text-left text-xl active:bg-white/5" onClick={() => { setSafetyRequest('report'); setMobileMoreOpen(false); setMobileMenu(false); }}>Report</button>
              )}
              {safetyAvailable && !isOwn && !isBotMessageAuthor(message.sender) && message.sender?._id && (
                <button className="w-full rounded-2xl py-3 text-left text-xl active:bg-white/5" style={{ color: '#f87171' }} onClick={() => { setSafetyRequest('block'); setMobileMoreOpen(false); setMobileMenu(false); }}>Block</button>
              )}
            </div>
          </div>
        </div>,
        mobileOverlayHost,
      )}
      {safetyAvailable && (!isOwn || isBotMessageAuthor(message.sender)) && (
        <MessageSafetyActions
          presentation="host"
          request={safetyRequest}
          onRequestHandled={() => setSafetyRequest(null)}
          surface="supraspace"
          conversationId={message.conversationId}
          messageId={message._id}
          senderId={message.sender?._id}
          senderName={message.sender?.fullName}
          isOwn={isOwn}
          isAi={isBotMessageAuthor(message.sender)}
          canBlock={!isBotMessageAuthor(message.sender)}
          content={message.content}
        />
      )}
    </div>
  );
});

function LightboxModal({ src, type, name, poster, onClose, onPrev, onNext, galleryPosition }: {
  src: string; type: 'image' | 'video'; name: string; mimeType?: string; poster?: string; onClose: () => void;
  onPrev?: () => void; onNext?: () => void;
  galleryPosition?: { index: number; total: number };
}) {
  const [downloading, setDownloading] = React.useState(false);
  const [zoom, setZoom] = React.useState(1);
  const [offset, setOffset] = React.useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = React.useState(false);
  const [videoLoadFailed, setVideoLoadFailed] = React.useState(false);
  const [loadedImageSrc, setLoadedImageSrc] = React.useState<string | null>(null);
  const [failedImageSrc, setFailedImageSrc] = React.useState<string | null>(null);
  const dragRef = React.useRef<{ startX: number; startY: number; ox: number; oy: number } | null>(null);
  const pinchRef = React.useRef<{ distance: number; zoom: number } | null>(null);
  const touchPanRef = React.useRef<{ startX: number; startY: number; ox: number; oy: number; moved: boolean } | null>(null);
  const offsetRef = React.useRef({ x: 0, y: 0 });
  const hasDraggedRef = React.useRef(false);
  const isIOSLightbox = isIOSLikeDevice();

  const updateOffset = React.useCallback((next: { x: number; y: number }) => {
    offsetRef.current = next;
    setOffset(next);
  }, []);

  React.useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && onPrev) onPrev();
      else if (e.key === 'ArrowRight' && onNext) onNext();
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose, onPrev, onNext]);

  React.useEffect(() => {
    setZoom(1);
    updateOffset({ x: 0, y: 0 });
    setVideoLoadFailed(false);
    setIsDragging(false);
    hasDraggedRef.current = false;
    dragRef.current = null;
    pinchRef.current = null;
    touchPanRef.current = null;
  }, [src, updateOffset]);

  const applyZoom = React.useCallback((next: number) => {
    const clamped = clampLightboxZoom(next);
    if (clamped <= 1) updateOffset({ x: 0, y: 0 });
    setZoom(clamped);
  }, [updateOffset]);
  const zoomBy = (delta: number) => applyZoom(zoom + delta);
  const imageLoading = type === 'image' && loadedImageSrc !== src && failedImageSrc !== src;
  const imageLoadFailed = type === 'image' && failedImageSrc === src;

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadMediaFile(src, name);
      toast.success('Download started');
    } catch {
      toast.error('Unable to download this file.');
    } finally {
      setDownloading(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (type !== 'image') return;
    e.preventDefault();
    applyZoom(zoom + (e.deltaY < 0 ? 0.2 : -0.2));
  };

  const handleMouseDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (type !== 'image' || zoom <= 1 || e.pointerType === 'touch' || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
    hasDraggedRef.current = false;
    dragRef.current = { startX: e.clientX, startY: e.clientY, ox: offsetRef.current.x, oy: offsetRef.current.y };
    setIsDragging(true);
  };
  const handleMouseMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (!dragRef.current) return;
    hasDraggedRef.current = true;
    updateOffset({
      x: dragRef.current.ox + (e.clientX - dragRef.current.startX),
      y: dragRef.current.oy + (e.clientY - dragRef.current.startY),
    });
  };
  const handleMouseUp = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (type !== 'image') return;
    if (e.touches.length === 2) {
      const distance = touchDistance(e.touches);
      if (distance) pinchRef.current = { distance, zoom };
      touchPanRef.current = null;
    } else if (e.touches.length === 1 && zoom > 1) {
      const touch = e.touches[0];
      touchPanRef.current = { startX: touch.clientX, startY: touch.clientY, ox: offsetRef.current.x, oy: offsetRef.current.y, moved: false };
    }
  };
  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (type !== 'image') return;
    e.preventDefault();
    if (e.touches.length === 2 && pinchRef.current) {
      const d = touchDistance(e.touches);
      if (!d || !pinchRef.current.distance) return;
      applyZoom(pinchRef.current.zoom * (d / pinchRef.current.distance));
    } else if (e.touches.length === 1 && touchPanRef.current) {
      const touch = e.touches[0];
      const pan = touchPanRef.current;
      const dx = touch.clientX - pan.startX;
      const dy = touch.clientY - pan.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) pan.moved = true;
      updateOffset({
        x: pan.ox + dx,
        y: pan.oy + dy,
      });
    }
  };
  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    pinchRef.current = null;
    if (e.touches.length === 1 && zoom > 1) {
      const touch = e.touches[0];
      touchPanRef.current = { startX: touch.clientX, startY: touch.clientY, ox: offsetRef.current.x, oy: offsetRef.current.y, moved: false };
    } else {
      hasDraggedRef.current = touchPanRef.current?.moved ?? false;
      touchPanRef.current = null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-200 flex flex-col"
      style={{
        background: 'rgba(0,0,0,0.92)',
        backdropFilter: 'blur(10px)',
        paddingTop: isIOSLightbox ? 'max(env(safe-area-inset-top, 0px), 54px)' : 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
      onClick={onClose}
    >
      { }
      <div
        className="flex items-center justify-between px-4 shrink-0"
        style={{ minHeight: 52, borderBottom: '1px solid rgba(255,255,255,0.06)' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 min-w-0" style={{ maxWidth: '55%' }}>
          <p className="font-medium truncate" style={{ fontSize: 13, color: 'rgba(255,255,255,0.85)' }}>{name}</p>
          {galleryPosition && (
            <span className="shrink-0" style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>{galleryPosition.index + 1} / {galleryPosition.total}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {type === 'image' && (
            <div className="hidden sm:flex items-center gap-1">
              <button type="button" onClick={() => zoomBy(-0.25)} disabled={zoom <= 1}
                className="ss4-pill-btn h-7 w-7 flex items-center justify-center disabled:opacity-40" title="Zoom out">
                <ZoomOut className="h-3 w-3" />
              </button>
              <span className="ss4-pill-btn h-7 px-2 flex items-center justify-center tabular-nums" style={{ fontSize: 10, minWidth: 46 }}>
                {Math.round(zoom * 100)}%
              </span>
              <button type="button" onClick={() => zoomBy(0.25)} disabled={zoom >= 4}
                className="ss4-pill-btn h-7 w-7 flex items-center justify-center disabled:opacity-40" title="Zoom in">
                <ZoomIn className="h-3 w-3" />
              </button>
            </div>
          )}
          <button type="button" onClick={handleDownload} disabled={downloading}
            className="ss4-pill-btn flex items-center gap-1.5 px-3 h-7 disabled:opacity-60" style={{ fontSize: 11 }}>
            {downloading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
            Download
          </button>
          <button onClick={onClose} className="ss4-icon-btn h-8 w-8" style={{ background: 'rgba(255,255,255,0.1)' }}>
            <X className="h-4 w-4" style={{ color: '#fff' }} />
          </button>
        </div>
      </div>

      {onPrev && (
        <button
          type="button"
          onClick={e => { e.stopPropagation(); onPrev(); }}
          className="ss4-icon-btn h-10 w-10 flex items-center justify-center"
          style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.12)', zIndex: 1 }}
          title="Previous"
        >
          <ChevronLeft className="h-5 w-5" style={{ color: '#fff' }} />
        </button>
      )}
      {onNext && (
        <button
          type="button"
          onClick={e => { e.stopPropagation(); onNext(); }}
          className="ss4-icon-btn h-10 w-10 flex items-center justify-center"
          style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.12)', zIndex: 1 }}
          title="Next"
        >
          <ChevronLeft className="h-5 w-5 rotate-180" style={{ color: '#fff' }} />
        </button>
      )}

      { }
      <div
        className="min-h-0 flex-1 flex items-center justify-center overflow-hidden"
        style={{
          cursor: type !== 'image' ? 'default' : zoom > 1 ? 'move' : 'zoom-in',
          touchAction: type === 'image' ? 'none' : 'auto',
          userSelect: 'none',
        }}
        onWheel={handleWheel}
        onPointerDown={handleMouseDown}
        onPointerMove={handleMouseMove}
        onPointerUp={e => {
          if (e.pointerType === 'touch') return;
          handleMouseUp();
          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onPointerCancel={handleMouseUp}
        onLostPointerCapture={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClick={(e) => {
          if (hasDraggedRef.current) {
            hasDraggedRef.current = false;
            e.stopPropagation();
          }
        }}
      >
        {type === 'image' ? (
          <div className="relative flex h-full w-full items-center justify-center" onClick={e => e.stopPropagation()}>
            {imageLoading && <Loader2 className="h-6 w-6 animate-spin" style={{ color: 'rgba(255,255,255,0.72)' }} />}
            {imageLoadFailed ? (
              <div className="flex flex-col items-center gap-2 text-center" style={{ color: 'rgba(255,255,255,0.72)' }}>
                <ImageIcon className="h-8 w-8" aria-hidden="true" />
                <p style={{ fontSize: 13 }}>This image could not be loaded.</p>
              </div>
            ) : (
              <img
                src={src}
                alt={name}
                draggable={false}
                onLoad={() => setLoadedImageSrc(src)}
                onError={() => setFailedImageSrc(src)}
                style={{
                  maxWidth: '100%',
                  maxHeight: '100%',
                  objectFit: 'contain',
                  borderRadius: 12,
                  boxShadow: '0 20px 60px rgba(0,0,0,0.8)',
                  pointerEvents: 'auto',
                  transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                  transition: isDragging ? 'none' : 'transform 0.12s ease-out',
                  willChange: 'transform',
                }}
              />
            )}
          </div>
        ) : (
          <div className="relative h-full w-full min-h-0 min-w-0" onClick={e => e.stopPropagation()}>
            <video
              key={src}
              src={src}
              controls
              autoPlay
              playsInline
              preload="metadata"
              poster={poster}
              className="block h-full w-full rounded-xl object-contain"
              style={{ boxShadow: '0 20px 60px rgba(0,0,0,0.8)' }}
              onError={() => setVideoLoadFailed(true)}
            />
            {videoLoadFailed && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-black/75 px-6 text-center">
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.82)' }}>This video could not be loaded.</p>
                <button type="button" onClick={handleDownload} disabled={downloading} className="ss4-pill-btn flex h-8 items-center gap-1.5 px-3 disabled:opacity-60" style={{ fontSize: 11 }}>
                  {downloading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
                  Download
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {type === 'image' && (
        <div
          className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-black/60 p-1 shadow-lg backdrop-blur sm:hidden"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 14px)' }}
          onClick={e => e.stopPropagation()}
        >
          <button type="button" onClick={() => zoomBy(-0.25)} disabled={zoom <= 1} className="ss4-pill-btn h-9 w-9 flex items-center justify-center disabled:opacity-40" aria-label="Zoom out">
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-11 text-center tabular-nums" style={{ fontSize: 11, color: 'rgba(255,255,255,0.82)' }}>{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => zoomBy(0.25)} disabled={zoom >= 4} className="ss4-pill-btn h-9 w-9 flex items-center justify-center disabled:opacity-40" aria-label="Zoom in">
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
      )}

      { }
      {type === 'image' && zoom > 1 && (
        <div className="hidden sm:block" style={{ position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', pointerEvents: 'none' }}>
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', background: 'rgba(0,0,0,0.5)', borderRadius: 20, padding: '3px 12px' }}>
            Drag to pan · Scroll to zoom · Esc to close
          </span>
        </div>
      )}
    </div>
  );
}

function FilePreviewItem({ file, onRemove, onPreview }: { file: File; onRemove: () => void; onPreview?: () => void }) {
  const isImg = isImageFileLike(file);
  const isVid = isVideoFileLike(file);
  const [preview, setPreview] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (isImg || isVid) { const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url); }
  }, [file, isImg, isVid]);
  return (
    <div className="relative flex flex-col rounded-xl overflow-hidden shrink-0" style={{ width: 180, background: 'var(--surface-2)', border: '1px solid var(--border-2)' }}>
      {preview && isImg ? <button type="button" onClick={onPreview} disabled={!onPreview} className="block w-full disabled:cursor-default"><img src={preview} alt={file.name} className="w-full object-cover" style={{ height: 128, background: 'rgba(0,0,0,0.16)' }} /></button>
        : preview && isVid ? <button type="button" onClick={onPreview} disabled={!onPreview} className="block w-full disabled:cursor-default"><video src={preview} className="w-full object-contain" style={{ height: 128, background: 'rgba(0,0,0,0.16)' }} muted playsInline preload="metadata" /></button>
          : <div className="flex items-center justify-center" style={{ height: 128, background: 'var(--accent-muted)' }}><FileText className="h-8 w-8" style={{ color: 'var(--accent)' }} /></div>}
      <div className="px-2 py-1.5">
        <p className="truncate" style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 700 }}>{file.name}</p>
        <p className="ss4-mono" style={{ fontSize: 9, color: 'var(--text-secondary)' }}>{fmtSize(file.size)}</p>
      </div>
      <button onClick={onRemove} className="absolute top-0.5 right-0.5 h-4 w-4 rounded-full flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.6)' }}><X className="h-2.5 w-2.5" style={{ color: '#fff' }} /></button>
    </div>
  );
}

function MobileFilePicker({ files, maxFiles, onBrowse, onRemove, onClear, onClose }: { files: File[]; maxFiles: number; onBrowse: () => void; onRemove: (index: number) => void; onClear: () => void; onClose: () => void }) {
  const canAddMore = files.length < maxFiles;

  return (
    <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
      <p className="pb-2 text-center font-semibold" style={{ color: 'var(--text-primary)', fontSize: 13 }}>Select up to {maxFiles} files.</p>
      <div className="grid grid-cols-[48px_minmax(0,1fr)_48px] items-center pb-4">
        <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--text-primary)' }}>
          <X className="h-6 w-6" />
        </button>
        <div className="justify-self-center rounded-full p-1" style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-2)' }}>
          <span className="block rounded-full px-5 py-2 font-bold" style={{ background: 'rgba(255,255,255,0.12)', color: 'var(--text-primary)', fontSize: 14 }}>Files</span>
        </div>
        <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center justify-self-end rounded-full" style={{ background: 'rgba(255,255,255,0.12)', color: 'var(--text-primary)' }}>
          <CheckIcon className="h-6 w-6" />
        </button>
      </div>
      <div
        className="flex-1 min-h-0 space-y-3 overflow-y-auto ss4-scroll pb-2"
        onTouchMove={e => e.stopPropagation()}
        style={{ WebkitOverflowScrolling: 'touch', overscrollBehaviorY: 'contain', touchAction: 'pan-y' }}
      >
        <button
          type="button"
          onClick={onBrowse}
          disabled={!canAddMore}
          className="flex w-full items-center gap-3 rounded-2xl px-4 py-4 text-left disabled:opacity-50"
          style={{ background: 'var(--surface-2)', border: '1px solid var(--border-2)', color: 'var(--text-primary)' }}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}>
            <Folder className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-bold" style={{ fontSize: 14 }}>{canAddMore ? 'Browse files' : 'File limit reached'}</p>
            <p className="mt-0.5 truncate" style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>{canAddMore ? 'Documents, PDFs, images, videos, and more' : `${maxFiles} files already selected`}</p>
          </div>
          {canAddMore && <Plus className="h-5 w-5 shrink-0" style={{ color: 'var(--text-secondary)' }} />}
        </button>

        {files.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="font-semibold" style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{files.length} selected</p>
              <button type="button" onClick={onClear} className="rounded-full px-3 py-1.5 font-semibold" style={{ background: 'var(--bg-hover)', color: 'var(--text-tertiary)', fontSize: 11 }}>Clear all</button>
            </div>
            <div className="space-y-2">
              {files.map((file, index) => (
                <div key={`${file.name}-${file.lastModified}-${index}`} className="flex items-center gap-3 rounded-2xl px-3 py-3" style={{ background: 'var(--surface-2)', border: '1px solid var(--border-2)' }}>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: isImageFileLike(file) ? 'rgba(46,127,255,0.16)' : 'var(--accent-muted)', color: 'var(--accent)' }}>
                    {isImageFileLike(file) ? <ImageIcon className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold" style={{ color: 'var(--text-primary)', fontSize: 13 }}>{file.name}</p>
                    <p className="ss4-mono mt-0.5" style={{ color: 'var(--text-tertiary)', fontSize: 10.5 }}>{fmtSize(file.size)}</p>
                  </div>
                  <button type="button" onClick={() => onRemove(index)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--text-secondary)' }}>
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-3xl px-6 text-center" style={{ background: 'rgba(255,255,255,0.03)', border: '1px dashed var(--border-3)' }}>
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}>
              <FileText className="h-7 w-7" />
            </div>
            <div>
              <p className="font-bold" style={{ color: 'var(--text-primary)', fontSize: 14 }}>No files selected</p>
              <p className="mt-1" style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>Choose files from your device to attach them here.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function GifPicker({ onPick, onClose, mobile = false, inline = false }: { onPick: (g: { url: string; width?: number; height?: number; title?: string }) => void; onClose: () => void; mobile?: boolean; inline?: boolean }) {
  const [q, setQ] = React.useState('');
  const [gifs, setGifs] = React.useState<Array<{ url: string; width?: number; height?: number; title?: string }>>([]);
  const [loading, setLoading] = React.useState(false);
  const [unavailable, setUnavailable] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const gifGridRef = React.useRef<HTMLDivElement | null>(null);
  const [gifTileSize, setGifTileSize] = React.useState(0);
  const initialGifQueryRef = React.useRef(true);
  const mobileInline = inline && mobile;
  const gifTopics = React.useMemo(() => ['Whatever', 'Hungry', 'Dance', 'Annoyed', 'Omg'], []);
  const run = React.useCallback(async (query: string) => {
    setLoading(true);
    setUnavailable(false);
    try {
      const limit = mobileInline ? 45 : 24;
      try {
        const r = await apiClient.get('/api/supraspace/gifs', { params: { q: query.trim(), limit } });
        setGifs(Array.isArray(r.data?.data) ? r.data.data : []);
      } catch (error) {
        const status = typeof error === 'object' && error !== null && 'response' in error
          ? Number((error as { response?: { status?: unknown } }).response?.status)
          : 0;
        if (status !== 503 || !GIPHY_FALLBACK_KEY) throw error;
        const endpoint = query.trim()
          ? `https://api.giphy.com/v1/gifs/search?api_key=${GIPHY_FALLBACK_KEY}&q=${encodeURIComponent(query)}&limit=${limit}&rating=pg-13`
          : `https://api.giphy.com/v1/gifs/trending?api_key=${GIPHY_FALLBACK_KEY}&limit=${limit}&rating=pg-13`;
        const response = await fetch(endpoint);
        if (!response.ok) throw new Error('GIF search is unavailable');
        const payload = await response.json() as {
          data?: Array<{ title?: unknown; images?: Record<string, { url?: unknown; width?: unknown; height?: unknown }> }>;
        };
        setGifs((Array.isArray(payload.data) ? payload.data : []).flatMap(item => {
          const preview = item?.images?.fixed_width_small || item?.images?.fixed_height_small || item?.images?.fixed_width || item?.images?.fixed_height;
          const url = item?.images?.original?.url || preview?.url;
          return typeof url === 'string' && /^https:\/\//i.test(url)
            ? [{ url, width: Number(preview?.width) || undefined, height: Number(preview?.height) || undefined, title: typeof item?.title === 'string' ? item.title : undefined }]
            : [];
        }));
      }
    } catch {
      setGifs([]);
      setUnavailable(true);
      showShortStatusNotice('GIF search is temporarily unavailable. Please try again later.');
    } finally { setLoading(false); }
  }, [mobileInline]);
  React.useEffect(() => {
    const delay = initialGifQueryRef.current ? 0 : 350;
    initialGifQueryRef.current = false;
    const t = setTimeout(() => run(q), delay);
    return () => clearTimeout(t);
  }, [q, run]);
  React.useEffect(() => {
    if (!mobileInline) return;
    const node = gifGridRef.current;
    if (!node) return;
    const measure = () => {
      const next = Math.max(72, Math.floor((node.clientWidth - 12) / 3));
      setGifTileSize(current => current === next ? current : next);
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(node);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [mobileInline]);

  if (mobileInline) {
    return (
      <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="grid grid-cols-[48px_minmax(0,1fr)_48px] items-center pb-3">
          <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--text-primary)' }}>
            <X className="h-6 w-6" />
          </button>
          <h3 className="text-center font-bold" style={{ color: 'var(--text-primary)', fontSize: 18 }}>Add GIF</h3>
          <button type="button" onClick={() => setSearchOpen(open => !open)} className="flex h-11 w-11 items-center justify-center justify-self-end rounded-full" style={{ color: 'var(--text-primary)' }}>
            <Search className="h-5 w-5" />
          </button>
        </div>
        {searchOpen && (
          <div className="pb-3">
            <div className="relative h-10">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--text-tertiary)' }} />
              <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search GIFs..." className="w-full h-10 rounded-full pl-11 pr-12 text-sm ss4-search-input" />
              {q && (
                <button type="button" onClick={() => setQ('')} className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full" style={{ color: 'var(--text-primary)' }}>
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>
        )}
        <div className="flex gap-2 overflow-x-auto pb-4 [scrollbar-width:none]">
          {gifTopics.map(topic => {
            const active = q.trim().toLowerCase() === topic.toLowerCase();
            return (
              <button
                key={topic}
                type="button"
                onClick={() => { setQ(topic); setSearchOpen(false); }}
                className="shrink-0 rounded-full px-4 py-2 font-semibold"
                style={{
                  border: active ? '1px solid var(--accent)' : '1px solid var(--border-3)',
                  background: active ? 'var(--accent-muted)' : 'transparent',
                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                  fontSize: 12,
                }}
              >
                # {topic}
              </button>
            );
          })}
        </div>
        <div
          ref={gifGridRef}
          className="grid flex-1 min-h-0 grid-cols-3 content-start items-stretch gap-1.5 overflow-y-auto ss4-scroll pb-2"
          onTouchMove={e => e.stopPropagation()}
          style={{ WebkitOverflowScrolling: 'touch', overscrollBehaviorY: 'contain', touchAction: 'pan-y', gridAutoFlow: 'row', gridAutoRows: gifTileSize ? `${gifTileSize}px` : 'auto' }}
        >
          {loading && <div className="col-span-3 flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--accent)' }} /></div>}
          {!loading && gifs.length === 0 && <p className="col-span-3 text-center py-10" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{unavailable ? 'GIF search is temporarily unavailable. Please try again later.' : 'No GIFs found.'}</p>}
          {!loading && gifs.map(g => {
            return (
              <button key={g.url} type="button" onClick={() => { onPick(g); onClose(); }} className="relative block w-full overflow-hidden rounded-md" style={{ background: 'var(--bg-hover)', contain: 'layout paint', height: gifTileSize ? `${gifTileSize}px` : undefined, minHeight: gifTileSize ? `${gifTileSize}px` : undefined, maxHeight: gifTileSize ? `${gifTileSize}px` : undefined, aspectRatio: '1 / 1', transform: 'translateZ(0)' }}>
                <img src={g.url} alt={g.title || 'GIF'} draggable={false} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(inline ? 'relative z-10 rounded-xl overflow-hidden' : mobile ? 'absolute bottom-full right-0 mb-2 z-90 rounded-xl overflow-hidden' : 'absolute bottom-full left-0 mb-2 z-50 rounded-xl overflow-hidden')}
      style={{
        ...(inline
          ? { width: '100%', maxHeight: 'min(420px, calc(100dvh - 210px))' }
          : mobile
          ? { width: 'min(300px, calc(100vw - 24px))', maxHeight: 'min(420px, calc(100dvh - 160px))' }
          : { width: 300 }),
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-2)',
        boxShadow: 'var(--shadow-lg)',
      }}
    >
      <div className="p-2" style={{ borderBottom: '1px solid var(--border-1)' }}>
        <div className="relative">
          <Search className="ss4-search-icon absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5" />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search GIFs..." className="w-full h-8 rounded-lg pl-8 pr-3 text-xs ss4-search-input" />
        </div>
      </div>
      <div className="p-2 grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto ss4-scroll">
        {loading && <div className="col-span-2 flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} /></div>}
        {!loading && gifs.length === 0 && <p className="col-span-2 text-center py-6" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{unavailable ? 'GIF search is temporarily unavailable. Please try again later.' : 'No GIFs found.'}</p>}
        {gifs.map(g => {
          return (
            <button key={g.url} onClick={() => { onPick(g); onClose(); }} className="rounded-lg overflow-hidden" style={{ aspectRatio: '1', background: 'var(--bg-hover)' }}>
              <img src={g.url} alt={g.title || 'GIF'} className="w-full h-full object-cover" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

type ForwardMessageTarget = {
  id: string;
  kind: 'user' | 'conversation';
  label: string;
  subtitle: string;
  avatar?: string;
  userId?: string;
  conversationId?: string;
  conversation?: SSConversation;
};

function ForwardMessageModal({ users, conversations, message, token, onClose }: {
  users: CrmUser[]; conversations: SSConversation[]; message: SSMessage; token: string; onClose: () => void;
}) {
  const [q, setQ] = React.useState('');
  const [selected, setSelected] = React.useState<ForwardMessageTarget[]>([]);
  const [sending, setSending] = React.useState(false);

  const targets = React.useMemo<ForwardMessageTarget[]>(() => {
    const userTargets = users.map(user => ({
      id: `user:${user._id}`,
      kind: 'user' as const,
      label: user.fullName,
      subtitle: `@${user.username}`,
      avatar: user.avatar,
      userId: user._id,
    }));
    const groupTargets = conversations
      .filter(conversation => conversation.type === 'group')
      .map(conversation => {
        const label = getConvName(conversation, '');
        return {
          id: `conversation:${conversation._id}`,
          kind: 'conversation' as const,
          label,
          subtitle: `${safeMembers(conversation).length} members`,
          avatar: getConvAvatar(conversation, '') || undefined,
          conversationId: conversation._id,
          conversation,
        };
      });
    return [...groupTargets, ...userTargets];
  }, [conversations, users]);

  const filtered = targets.filter(target => {
    if (selected.some(s => s.id === target.id)) return false;
    const lq = q.toLowerCase();
    return target.label.toLowerCase().includes(lq) || target.subtitle.toLowerCase().includes(lq);
  });

  const addTarget = (target: ForwardMessageTarget) => { setSelected(p => p.some(s => s.id === target.id) ? p : [...p, target]); setQ(''); };
  const removeTarget = (id: string) => setSelected(p => p.filter(s => s.id !== id));

  const handleForward = async () => {
    if (!selected.length || sending) return;
    const attachments = (message.attachments || [])
      .filter(attachment => !attachment.mimeType?.startsWith('audio/'))
      .map(attachment => ({
        url: attachment.fileKey || attachment.url,
        fileKey: attachment.fileKey || attachment.url,
        originalName: attachment.originalName,
        mimeType: attachment.mimeType,
        size: attachment.size,
        thumbnailUrl: attachment.thumbnailUrl,
        duration: attachment.duration,
      }));
    const payload: { content: string; attachments?: SSAttachment[]; gif?: SSMessage['gif'] } = {
      content: message.content || '',
    };
    if (attachments.length > 0) payload.attachments = attachments;
    if (message.type === 'gif' && message.gif?.url) payload.gif = message.gif;
    if (!payload.content.trim() && !payload.attachments?.length && !payload.gif?.url) {
      toast.error('This message cannot be forwarded.');
      return;
    }
    setSending(true);
    let ok = 0;
    for (const target of selected) {
      try {
        let convId = target.conversationId;
        if (target.kind === 'user' && target.userId) {
          const r = await apiClient.post('/api/supraspace/conversations/direct', { targetUserId: target.userId }, { headers: { Authorization: `Bearer ${token}` } });
          convId = r.data?.data?._id;
        }
        if (!convId) continue;
        await apiClient.post(`/api/supraspace/conversations/${convId}/messages`, payload, { headers: { Authorization: `Bearer ${token}` } });
        ok++;
      } catch { }
    }
    setSending(false);
    if (ok > 0) toast.success(ok === 1 ? 'Message forwarded.' : `Message forwarded to ${ok} chats.`);
    else toast.error('Could not forward the message.');
    onClose();
  };

  return (
    <div className="ss4-overlay fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="ss4-modal w-full max-w-sm overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid var(--border-1)' }}>
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h2 className="ss4-display font-bold" style={{ fontSize: 16, color: 'var(--text-primary)' }}>Forward message</h2>
          </div>
          <button onClick={onClose} className="ss4-icon-btn h-7 w-7"><X className="h-4 w-4" /></button>
        </div>
        <div className="px-4 py-4 space-y-3">
          {selected.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pb-1">
              {selected.map(target => (
                <span key={target.id} className="flex items-center gap-1.5 rounded-full px-2.5 py-1" style={{ background: 'var(--accent-muted)', border: '1px solid rgba(22,163,74,0.2)' }}>
                  <span className={cn('h-5 w-5 rounded-full shrink-0 flex items-center justify-center overflow-hidden text-white', getAvaColor(target.label))} style={{ fontSize: 8, fontWeight: 700 }}>
                    {target.kind === 'conversation'
                      ? target.avatar
                        ? <SS4AvatarImage src={target.avatar} name={target.label} className="w-full h-full object-cover" size={10} />
                        : <Users className="h-3 w-3" />
                      : target.avatar
                        ? <SS4AvatarImage src={target.avatar} name={target.label} className="w-full h-full object-cover" size={10} />
                        : ini(target.label)}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: 500 }}>{target.label.split(' ')[0]}</span>
                  <button onClick={() => removeTarget(target.id)} style={{ display: 'flex', alignItems: 'center', color: 'var(--text-tertiary)' }}>
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="relative">
            <Search className="ss4-search-icon absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5" />
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search people or groups..." className="w-full h-9 rounded-lg pl-9 pr-3 text-sm ss4-search-input" />
          </div>
          <div className="space-y-0.5 max-h-52 overflow-y-auto ss4-scroll -mx-1 px-1">
            {filtered.length === 0 && <p className="text-center py-6" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{q ? 'No people or groups found' : 'All targets selected'}</p>}
            {filtered.map(target => (
              <button key={target.id} onClick={() => addTarget(target)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all text-left hover:bg-(--bg-hover)">
                <div className={cn('h-8 w-8 rounded-full shrink-0 flex items-center justify-center overflow-hidden text-white', getAvaColor(target.label))}>
                  {target.kind === 'conversation'
                    ? target.avatar
                      ? <SS4AvatarImage src={target.avatar} name={target.label} className="w-full h-full object-cover" size={11} />
                      : <Users className="h-4 w-4" />
                    : target.avatar
                      ? <SS4AvatarImage src={target.avatar} name={target.label} className="w-full h-full object-cover" size={11} />
                      : <span style={{ fontSize: 11, fontWeight: 700 }}>{ini(target.label)}</span>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate" style={{ fontSize: 13, color: 'var(--text-primary)' }}>{target.label}</p>
                  <p className="truncate mt-0.5" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{target.subtitle}</p>
                </div>
              </button>
            ))}
          </div>
          {selected.length > 0 && (
            <button onClick={handleForward} disabled={sending} className="w-full h-9 rounded-lg ss4-send-btn font-semibold flex items-center justify-center gap-2" style={{ fontSize: 13, opacity: sending ? 0.6 : 1 }}>
              <Share2 className="h-3.5 w-3.5" />
              {sending ? 'Forwarding...' : `Forward to ${selected.length} ${selected.length === 1 ? 'chat' : 'chats'}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const SS4_PEOPLE_FILTERS: { key: 'all' | 'active' | 'offline'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'offline', label: 'Offline' },
];

function PeoplePanel({ users, presence, uid, onSelect, showFilters }: {
  users: CrmUser[]; presence: PresenceMap; uid: string; onSelect: (userId: string) => void;
  // The standalone People tab wants an All/Active/Offline filter strip; the
  // original desktop People sidebar (still reachable pre-redesign) doesn't
  // need it, so it stays off by default.
  showFilters?: boolean;
}) {
  const [query, setQuery] = React.useState('');
  const [filter, setFilter] = React.useState<'all' | 'active' | 'offline'>('all');
  const q = query.trim().toLowerCase();
  const matches = (u: CrmUser) => !q || u.fullName?.toLowerCase().includes(q) || u.role?.toLowerCase().includes(q);
  const online = users.filter(u => u._id !== uid && matches(u) && presence[u._id]?.onlineStatus && presence[u._id]?.onlineStatus !== 'offline');
  const offline = users.filter(u => u._id !== uid && matches(u) && (!presence[u._id]?.onlineStatus || presence[u._id]?.onlineStatus === 'offline'));
  const showOnline = !showFilters || filter !== 'offline';
  const showOffline = !showFilters || filter !== 'active';
  const Row = (u: CrmUser, isOn: boolean) => {
    const status = presence[u._id]?.onlineStatus ?? 'offline';
    return (
      <button key={u._id} onClick={() => onSelect(u._id)} className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-(--bg-hover) transition-colors">
        <div className="relative shrink-0">
          <div className={cn('h-9 w-9 rounded-full flex items-center justify-center text-white font-semibold overflow-hidden', getAvaColor(u.fullName))} style={{ fontSize: 12 }}>
            {u.avatar ? <img src={resolveImageUrl(u.avatar)} alt="" className="w-full h-full object-cover" /> : ini(u.fullName)}
          </div>
          {isOn && <PresenceAvatarDot status={status} deviceType={presence[u._id]?.lastDeviceType ?? undefined} />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold truncate" style={{ fontSize: 13, color: 'var(--text-primary)' }}>{u.fullName}</p>
          <p style={{ fontSize: 10, color: isOn ? 'var(--positive)' : 'var(--text-tertiary)' }}>{isOn ? S.label[status] : u.role || 'Offline'}</p>
        </div>
        <span className={cn('shrink-0 h-2.5 w-2.5 rounded-full', S.dot[status])} />
      </button>
    );
  };
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="px-4 pt-3 pb-2 shrink-0 space-y-2.5">
        <div className="relative">
          <Search className="ss4-search-icon absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search people…"
            className="w-full h-9 rounded-lg pl-9 pr-3 text-xs ss4-search-input"
            style={{ fontFamily: 'var(--font-geist-sans), sans-serif' }}
          />
        </div>
        {showFilters && (
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {SS4_PEOPLE_FILTERS.map(f => {
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  onClick={() => setFilter(f.key)}
                  className="shrink-0 rounded-full transition-colors"
                  style={{
                    background: active ? 'var(--accent)' : 'var(--bg-hover)',
                    color: active ? '#fff' : 'var(--text-secondary)',
                    border: `1px solid ${active ? 'var(--accent)' : 'var(--border-2)'}`,
                    padding: '6px 14px',
                    fontSize: 11.5,
                    fontWeight: 600,
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto ss4-scroll">
        {showOnline && online.length > 0 && <div className="px-4 pt-3 pb-1"><span className="ss4-section-label" style={{ color: 'var(--positive)' }}>{'\u{1f7e2}'} Online · {online.length}</span></div>}
        {showOnline && online.map(u => Row(u, true))}
        {showOffline && offline.length > 0 && <div className="px-4 pt-3 pb-1"><span className="ss4-section-label">Offline</span></div>}
        {showOffline && offline.map(u => Row(u, false))}
        {users.length <= 1 && (
          <div className="flex flex-col items-center justify-center h-40 gap-3 px-3">
            <p className="text-center" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No teammates yet</p>
          </div>
        )}
        {users.length > 1 && online.length === 0 && offline.length === 0 && (
          <div className="flex flex-col items-center justify-center h-40 gap-3 px-3">
            <p className="text-center" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No one matches &quot;{query}&quot;</p>
          </div>
        )}
      </div>
    </div>
  );
}

function PrioritySendersModal({ users, selfId, onClose }: {
  users: CrmUser[]; selfId: string; onClose: () => void;
}) {
  const { setPrioritySenders: setCtxPrioritySenders } = useSupraSpaceMessenger();
  const [q, setQ] = React.useState('');
  const [selected, setSelected] = React.useState<string[]>([]);
  const [loaded, setLoaded] = React.useState(false);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [view, setView] = React.useState<'all' | 'selected'>('all');

  React.useEffect(() => {
    const token = localStorage.getItem('crm_token');
    if (!token) { setLoaded(true); return; }
    apiClient.get('/api/crm/notifications/preferences', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => setSelected(r.data?.data?.preferences?.prioritySenders || []))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const list = users.filter(u =>
    u._id !== selfId &&
    (view === 'all' || selected.includes(u._id)) &&
    (u.fullName.toLowerCase().includes(q.toLowerCase()) || u.username.toLowerCase().includes(q.toLowerCase()))
  );

  const toggle = async (id: string) => {
    const prev = selected;
    const next = selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id];
    setSelected(next);
    setSavingId(id);
    try {
      const token = localStorage.getItem('crm_token');
      await apiClient.patch('/api/crm/notifications/preferences', { prioritySenders: next }, { headers: { Authorization: `Bearer ${token}` } });
      setCtxPrioritySenders(next);
    } catch {
      setSelected(prev);
      toast.error('Could not update priority senders.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="ss4-overlay fixed inset-0 z-200 flex items-center justify-center p-4" onClick={onClose}>
      <div className="ss4-modal flex max-h-[calc(var(--ss4-vvh,100dvh)-2rem)] w-full max-w-sm flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex shrink-0 items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid var(--border-1)' }}>
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h2 className="ss4-display font-bold" style={{ fontSize: 16, color: 'var(--text-primary)' }}>Always notify me</h2>
          </div>
          <button onClick={onClose} className="ss4-icon-btn h-7 w-7"><X className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 space-y-3 ss4-scroll">
          <p style={{ fontSize: 12, color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
            Messages from people you pick here always notify you — even in a group or DM you&apos;ve muted, set to &quot;for you,&quot; or turned off.
          </p>
          <div className="flex gap-1.5">
            {([
              { key: 'all', label: 'All' },
              { key: 'selected', label: `Selected${selected.length ? ` · ${selected.length}` : ''}` },
            ] as const).map(t => {
              const active = view === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => setView(t.key)}
                  className="rounded-full transition-colors"
                  style={{
                    background: active ? 'var(--accent)' : 'var(--bg-hover)',
                    color: active ? '#fff' : 'var(--text-secondary)',
                    border: `1px solid ${active ? 'var(--accent)' : 'var(--border-2)'}`,
                    padding: '6px 14px',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          <div className="relative">
            <Search className="ss4-search-icon absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search people..." className="w-full h-9 rounded-lg pl-9 pr-3 text-sm ss4-search-input" />
          </div>
          <div className="space-y-0.5 max-h-72 overflow-y-auto ss4-scroll -mx-1 px-1">
            {!loaded && <p className="text-center py-6" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Loading…</p>}
            {loaded && list.length === 0 && (
              <p className="text-center py-6" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                {view === 'selected' ? "You haven't picked anyone yet" : 'No one found'}
              </p>
            )}
            {loaded && list.map(u => {
              const active = selected.includes(u._id);
              return (
                <button
                  key={u._id}
                  disabled={savingId === u._id}
                  onClick={() => toggle(u._id)}
                  className={cn('w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all text-left', active ? 'bg-(--accent-muted)' : 'hover:bg-(--bg-hover)')}
                  style={active ? { border: '1px solid rgba(22,163,74,0.2)' } : undefined}
                >
                  <div className={cn('h-8 w-8 rounded-full shrink-0 flex items-center justify-center overflow-hidden', getAvaColor(u.fullName))}>
                    {u.avatar ? <img src={resolveImageUrl(u.avatar)} alt="" className="w-full h-full object-cover" /> : <span className="text-white font-semibold" style={{ fontSize: 11 }}>{ini(u.fullName)}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate" style={{ fontSize: 13, color: 'var(--text-primary)' }}>{u.fullName}</p>
                    <p className="truncate mt-0.5" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>@{u.username} · {u.role}</p>
                  </div>
                  {savingId === u._id
                    ? <Loader2 className="h-4 w-4 animate-spin shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                    : active ? <div className="h-6 w-6 rounded-full flex items-center justify-center shrink-0" style={{ background: 'var(--accent)' }}><CheckIcon className="h-3 w-3" style={{ color: '#fff' }} /></div> : null}
                </button>
              );
            })}
          </div>
          <button onClick={onClose} className="w-full h-9 rounded-lg ss4-send-btn font-semibold flex items-center justify-center gap-2" style={{ fontSize: 13 }}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function SpacesGridPanel({ spaces, unreadCounts, onSelectSpace, onCreateSpace }: {
  spaces: SSSpace[];
  unreadCounts?: Record<string, number>;
  onSelectSpace: () => void;
  onCreateSpace: () => void;
}) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto ss4-scroll px-4 pt-4 pb-6">
      <div className="flex items-center justify-between mb-3">
        <p className="ss4-display font-bold" style={{ fontSize: 20, color: 'var(--text-primary)' }}>Spaces</p>
        <button onClick={onCreateSpace} className="ss4-send-btn h-8 px-3 flex items-center gap-1.5 font-semibold" style={{ fontSize: 12 }}>
          <Plus className="h-3.5 w-3.5" /> Create
        </button>
      </div>
      {spaces.length === 0 ? (
        <p className="text-center py-10" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No spaces yet</p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {spaces.map(sp => {
            const unread = unreadCounts?.[sp._id] || 0;
            return (
              <button
                key={sp._id}
                onClick={onSelectSpace}
                className="relative flex flex-col items-start gap-2.5 rounded-2xl p-3.5 text-left transition-colors hover:bg-(--bg-hover)"
                style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-1)' }}
              >
                {unread > 0 && (
                  <span
                    className="absolute top-2.5 right-2.5 rounded-full flex items-center justify-center font-bold"
                    style={{ minWidth: 20, height: 20, padding: '0 6px', fontSize: 10, background: 'var(--accent)', color: '#fff' }}
                  >
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
                <div className={cn('h-11 w-11 rounded-xl flex items-center justify-center shrink-0', getAvaColor(sp.name))}>
                  {sp.emoji ? <span style={{ fontSize: 20 }}>{sp.emoji}</span> : <span className="text-white font-bold" style={{ fontSize: 16 }}>{ini(sp.name)}</span>}
                </div>
                <div className="min-w-0 w-full">
                  <p className="font-semibold truncate" style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>{sp.name}</p>
                  <p style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{sp.members.length} member{sp.members.length === 1 ? '' : 's'}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const SS4_UNREAD_NOTIFICATION_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'foryou', label: 'For You' },
  { key: 'muted', label: 'Muted' },
  { key: 'none', label: 'None' },
] as const;

type SS4UnreadNotificationFilter = typeof SS4_UNREAD_NOTIFICATION_FILTERS[number]['key'];

function NotificationsPanel({ unreadConversations, uid, manualUnread, notifPrefs, onOpenNotification }: {
  unreadConversations: SSConversation[];
  uid: string;
  manualUnread: Set<string>;
  notifPrefs: Record<string, { type: 'all' | 'main' | 'foryou' | 'none'; muted: boolean }>;
  onOpenNotification: (conversationId: string, messageId?: string) => void;
}) {
  const [filter, setFilter] = React.useState<SS4UnreadNotificationFilter>('all');
  const orderedConversations = React.useMemo(() => (
    [...unreadConversations].sort((a, b) => (
      new Date(b.lastMessageAt || b.lastMessage?.createdAt || 0).getTime()
      - new Date(a.lastMessageAt || a.lastMessage?.createdAt || 0).getTime()
    ))
  ), [unreadConversations]);
  const filteredConversations = React.useMemo(() => {
    if (filter === 'all') return orderedConversations;
    return orderedConversations.filter(conv => {
      const pref = notifPrefs[conv._id];
      if (filter === 'foryou') return (conv.unreadMentionCount || 0) > 0;
      if (filter === 'muted') return Boolean(pref?.muted);
      return pref?.type === 'none';
    });
  }, [filter, notifPrefs, orderedConversations]);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto ss4-scroll px-4 pt-4 pb-6">
      <p className="ss4-display font-bold mb-1" style={{ fontSize: 20, color: 'var(--text-primary)' }}>Notifications</p>
      <p className="mb-4" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Unread chats</p>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar mb-4">
        {SS4_UNREAD_NOTIFICATION_FILTERS.map(({ key, label }) => {
          const active = filter === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className="shrink-0 rounded-full transition-colors"
              style={{
                background: active ? 'var(--accent)' : 'var(--bg-hover)',
                color: active ? '#fff' : 'var(--text-secondary)',
                border: `1px solid ${active ? 'var(--accent)' : 'var(--border-2)'}`,
                padding: '6px 14px',
                fontSize: 11.5,
                fontWeight: 600,
                whiteSpace: 'nowrap',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
      {filteredConversations.length === 0 ? (
        <p className="text-center py-10" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
          {filter === 'all' ? 'No unread notifications' : 'No unread notifications in this filter'}
        </p>
      ) : (
        <div className="space-y-1">
          {filteredConversations.map(conv => {
            const name = getConvName(conv, uid);
            const avatar = getConvAvatar(conv, uid);
            const unreadCount = manualUnread.has(conv._id) ? Math.max(1, conv.unreadCount || 0) : (conv.unreadCount || 0);
            const preview = getSupraSpaceConversationPreview({ lastMessage: conv.lastMessage, lastReaction: conv.lastReaction, unreadCount, conversationType: conv.type, viewerId: uid });

            return (
              <button
                key={conv._id}
                type="button"
                onClick={() => onOpenNotification(conv._id, conv.lastMessage?._id)}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-(--bg-hover)"
                style={{ background: 'var(--bg-subtle)' }}
              >
                <span className={cn('h-9 w-9 shrink-0 rounded-full flex items-center justify-center overflow-hidden', conv.type === 'group' ? 'ss4-ava-purple' : getAvaColor(name))}>
                  {conv.type === 'group'
                    ? <ChannelFace conv={conv} avatar={avatar} name={name} size={11} />
                    : <SS4AvatarImage src={avatar} name={name} className="w-full h-full object-cover" size={10} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-bold" style={{ fontSize: 13, color: 'var(--text-primary)' }}>{name}</span>
                    <span className="ml-auto shrink-0" style={{ fontSize: 10, color: 'var(--text-disabled)' }}>{fmtRelative(conv.lastMessageAt || conv.lastMessage?.createdAt)}</span>
                  </span>
                  <span className="mt-0.5 block truncate" style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>{preview.senderPrefix}{preview.text}</span>
                </span>
                <span className="shrink-0 rounded-full font-bold flex items-center justify-center" style={{ minWidth: 22, height: 22, padding: '0 6px', fontSize: 11, background: 'var(--accent)', color: '#fff' }}>
                  {unreadCount > 99 ? '99+' : Math.max(1, unreadCount)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const SS4_STATUS_OPTIONS: { key: SSOnlineStatus; label: string; color: string }[] = [
  { key: 'online', label: 'Active', color: '#22c55e' },
  { key: 'busy', label: 'Busy', color: '#ef4444' },
  { key: 'do_not_disturb', label: 'Do Not Disturb', color: '#a855f7' },
  { key: 'away', label: 'Away', color: '#f59e0b' },
  { key: 'offline', label: 'Offline', color: '#6b7280' },
];

function MenuProfilePanel({ me, presence, uid, token }: {
  me?: CrmUser; presence: PresenceMap; uid: string; token: string;
}) {
  const [saving, setSaving] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const currentStatus: SSOnlineStatus = presence[uid]?.onlineStatus ?? 'offline';

  const setStatus = async (status: SSOnlineStatus) => {
    if (status === currentStatus || saving) return;
    setSaving(true);
    try {
      await apiClient.patch('/api/supraspace/me/status', { status }, { headers: { Authorization: `Bearer ${token}` } });
    } catch {
      toast.error('Could not update your status. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try { await unregisterStoredNativePush({ mainSignedIn: true }); } catch { }
    try { await apiClient.post('/api/auth/logout'); } catch { }
    try { localStorage.removeItem('crm_token'); } catch { }
    const isSupraSpaceSubdomain = typeof window !== 'undefined' && window.location.hostname === SUPRASPACE_SUBDOMAIN;
    const returnTo = isSupraSpaceSubdomain ? `${window.location.origin}/` : '/crm/supra-space';
    window.location.href = `/sign-in?redirect_url=${encodeURIComponent(returnTo)}`;
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto ss4-scroll px-4 sm:px-5 pt-4 pb-6">
      {me && (
        <div className="flex items-center gap-3 pb-4 mb-4" style={{ borderBottom: '1px solid var(--border-1)' }}>
          <div className={cn('h-12 w-12 rounded-full flex items-center justify-center text-white font-semibold overflow-hidden shrink-0', getAvaColor(me.fullName))} style={{ fontSize: 15 }}>
            {me.avatar ? <img src={resolveImageUrl(me.avatar)} alt="" className="w-full h-full object-cover" /> : ini(me.fullName)}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold" style={{ fontSize: 15, color: 'var(--text-primary)' }}>{me.fullName}</p>
            <p className="truncate flex items-center gap-1.5" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              <span className="capitalize">{me.role || 'Team member'}</span>
              {me.department && (<><span style={{ color: 'var(--text-disabled)' }}>·</span><span>{me.department}</span></>)}
            </p>
          </div>
        </div>
      )}

      <span className="ss4-section-label">Status</span>
      <div className="mt-2 mb-5 space-y-1">
        {SS4_STATUS_OPTIONS.map(opt => {
          const active = currentStatus === opt.key;
          return (
            <button
              key={opt.key}
              onClick={() => setStatus(opt.key)}
              disabled={saving}
              className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors"
              style={{ background: active ? 'var(--bg-subtle)' : 'transparent', opacity: saving ? 0.6 : 1 }}
            >
              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: opt.color }} />
              <span className="flex-1 text-left" style={{ fontSize: 14, fontWeight: active ? 700 : 500, color: 'var(--text-primary)' }}>{opt.label}</span>
              {active && <CheckIcon className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />}
            </button>
          );
        })}
      </div>

      <button
        onClick={handleSignOut}
        disabled={signingOut}
        className="w-full flex items-center justify-center gap-2 rounded-xl py-3"
        style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', fontSize: 14, fontWeight: 600, opacity: signingOut ? 0.6 : 1 }}
      >
        {signingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
        Sign Out
      </button>
    </div>
  );
}

function ArchiveConversationRow({ conv, uid, onOpen, onUnarchive, selectionMode = false, selected = false, onToggleSelection }: {
  conv: SSConversation;
  uid: string;
  onOpen: (conversationId: string) => void;
  onUnarchive: (conversation: SSConversation) => void;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelection?: (conversationId: string) => void;
}) {
  const name = getConvName(conv, uid);
  const avatar = getConvAvatar(conv, uid);
  const leftChannel = conv.type === 'group' && (conv.leftBy || []).map(String).includes(uid);
  const preview = getSupraSpaceConversationPreview({
    lastMessage: conv.lastMessage,
    lastReaction: conv.lastReaction,
    unreadCount: 0,
    conversationType: conv.type,
    viewerId: uid,
  });

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => selectionMode ? (!leftChannel && onToggleSelection?.(conv._id)) : onOpen(conv._id)}
      onKeyDown={event => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectionMode ? (!leftChannel && onToggleSelection?.(conv._id)) : onOpen(conv._id); }
      }}
      className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-(--bg-hover)"
    >
      {selectionMode && !leftChannel && <span className="h-5 w-5 shrink-0 rounded-md border flex items-center justify-center" style={{ borderColor: selected ? 'var(--accent)' : 'var(--border-2)', background: selected ? 'var(--accent)' : 'transparent', color: '#fff' }}>{selected && <CheckIcon className="h-3.5 w-3.5" />}</span>}
      <div className={cn('h-8 w-8 shrink-0 rounded-full flex items-center justify-center overflow-hidden', conv.type === 'group' ? 'ss4-ava-purple' : getAvaColor(name))}>
        {conv.type === 'group' ? <ChannelFace conv={conv} avatar={avatar} name={name} size={11} /> : avatar ? <SS4AvatarImage src={avatar} name={name} className="w-full h-full object-cover" size={10} /> : <span className="text-white font-semibold" style={{ fontSize: 10 }}>{ini(name)}</span>}
      </div>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate flex-1 font-semibold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>{name}</span>
          <span className="shrink-0" style={{ fontSize: 10, color: 'var(--text-disabled)' }}>{fmtRelative(conv.lastMessageAt || conv.lastMessage?.createdAt)}</span>
        </span>
        <span className="mt-0.5 block truncate" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{preview.senderPrefix}{preview.text}</span>
        <span className="mt-1 inline-flex rounded-full px-1.5 py-0.5" style={{ fontSize: 9, color: leftChannel ? '#f59e0b' : 'var(--text-tertiary)', background: leftChannel ? 'rgba(245,158,11,0.12)' : 'var(--bg-hover)' }}>
          {leftChannel ? 'Left channel · read-only' : 'Archived'}
        </span>
      </span>
      {!leftChannel && !selectionMode && (
        <button
          type="button"
          onClick={event => { event.stopPropagation(); onUnarchive(conv); }}
          className="shrink-0 rounded-md px-2 py-1 font-semibold hover:bg-(--bg-hover)"
          style={{ fontSize: 10, color: 'var(--accent)' }}
        >
          Unarchive
        </button>
      )}
    </div>
  );
}

type ArchiveConversationActions = Pick<ConvRowProps, 'uid' | 'openConversation' | 'toggleArchiveConv'> & {
  openArchivedConversation?: (conversationId: string) => void;
  runBulkConversationAction?: (action: 'unarchive', conversationIds: string[]) => Promise<{ succeeded: SSConversation[]; failed: SSConversation[] } | null>;
};

function MenuArchivePanel({ archivedList, sharedConvRowProps }: {
  archivedList: SSConversation[]; sharedConvRowProps: ArchiveConversationActions;
}) {
  const [query, setQuery] = React.useState('');
  const [selectionMode, setSelectionMode] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [working, setWorking] = React.useState(false);
  const uid = sharedConvRowProps.uid;
  const filtered = React.useMemo(() => {
    if (!query.trim()) return archivedList;
    const q = query.toLowerCase();
    return archivedList.filter(c => [
      getConvName(c, uid),
      ...safeMembers(c).flatMap(member => [member.fullName, member.username]),
    ].filter(Boolean).join(' ').toLowerCase().includes(q));
  }, [archivedList, query, uid]);
  const selectableIds = filtered.filter(c => !(c.type === 'group' && (c.leftBy || []).map(String).includes(uid))).map(c => c._id);
  const toggleSelection = (conversationId: string) => setSelectedIds(previous => {
    const next = new Set(previous);
    if (next.has(conversationId)) next.delete(conversationId);
    else next.add(conversationId);
    return next;
  });
  const exitSelection = () => { setSelectionMode(false); setSelectedIds(new Set()); };
  const bulkUnarchive = async () => {
    if (!selectedIds.size || working) return;
    setWorking(true);
    const result = await sharedConvRowProps.runBulkConversationAction?.('unarchive', [...selectedIds]);
    setWorking(false);
    if (result?.succeeded) setSelectedIds(previous => {
      const next = new Set(previous);
      result.succeeded.forEach((conversation: SSConversation) => next.delete(conversation._id));
      return next;
    });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="px-4 pt-4 pb-3 shrink-0">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>{selectionMode ? `${selectedIds.size} selected` : 'Archived chats'}</span>
          <button type="button" onClick={() => selectionMode ? exitSelection() : setSelectionMode(true)} className="ss4-pill-btn h-7 px-2.5 text-xs">{selectionMode ? 'Cancel' : 'Select chats'}</button>
        </div>
        {selectionMode && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setSelectedIds(new Set(selectableIds))} disabled={working} className="ss4-pill-btn h-7 px-2.5 text-xs disabled:opacity-50">Select all visible</button>
            <button type="button" onClick={() => { void bulkUnarchive(); }} disabled={!selectedIds.size || working} className="ss4-pill-btn h-7 px-2.5 text-xs disabled:opacity-50">{working ? 'Unarchiving…' : 'Unarchive'}</button>
          </div>
        )}
        <div className="relative">
          <Search className="ss4-search-icon absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search archived chats…"
            className="w-full h-9 rounded-lg pl-9 pr-8 text-xs ss4-search-input"
            style={{ fontFamily: 'var(--font-geist-sans), sans-serif' }}
          />
          {query.length > 0 && (
            <button onClick={() => setQuery('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 rounded-full flex items-center justify-center" style={{ background: 'var(--bg-hover)', color: 'var(--text-tertiary)' }}>
              <X className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto ss4-scroll px-2 pb-4">
        {filtered.length === 0 ? (
          <p className="text-center py-10" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
            {archivedList.length === 0 ? 'No archived chats' : 'No matches'}
          </p>
        ) : (
          <div className="space-y-0.5">{filtered.map(c => (
            <ArchiveConversationRow
              key={c._id}
              conv={c}
              uid={uid}
              onOpen={sharedConvRowProps.openArchivedConversation || sharedConvRowProps.openConversation}
              onUnarchive={sharedConvRowProps.toggleArchiveConv}
              selectionMode={selectionMode}
              selected={selectedIds.has(c._id)}
              onToggleSelection={toggleSelection}
            />
          ))}</div>
        )}
      </div>
    </div>
  );
}

function MenuListRow({ icon, iconBg, iconColor, label, subtitle, badge, onClick, last }: {
  icon: React.ReactNode; iconBg: string; iconColor: string; label: string; subtitle?: string;
  badge?: number; onClick: () => void; last?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-3.5 py-3.5 text-left"
      style={{ borderBottom: last ? 'none' : '1px solid var(--border-1)' }}
    >
      <span className="h-9 w-9 rounded-full flex items-center justify-center shrink-0" style={{ background: iconBg, color: iconColor }}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <p className="truncate" style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>{label}</p>
        {subtitle && <p className="truncate mt-0.5" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{subtitle}</p>}
      </span>
      {!!badge && badge > 0 && (
        <span className="rounded-full font-bold flex items-center justify-center shrink-0" style={{ minWidth: 22, height: 22, padding: '0 6px', fontSize: 11, background: 'var(--accent)', color: '#fff' }}>
          {badge}
        </span>
      )}
      <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-tertiary)' }} />
    </button>
  );
}

function MenuSubView({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="flex items-center gap-2 px-3 pt-4 pb-3 shrink-0">
        <button onClick={onBack} className="ss4-icon-btn h-8 w-8" aria-label="Back to Menu"><ArrowLeft className="h-4 w-4" /></button>
        <p className="ss4-display font-bold" style={{ fontSize: 17, color: 'var(--text-primary)' }}>{title}</p>
      </div>
      {children}
    </div>
  );
}

function MenuTab({ me, allUsers, presence, uid, token, archivedList, sharedConvRowProps, archiveRequest, onArchiveRequestHandled }: {
  me?: CrmUser; allUsers: CrmUser[]; presence: PresenceMap; uid: string; token: string;
  archivedList: SSConversation[]; sharedConvRowProps: ArchiveConversationActions; archiveRequest: number; onArchiveRequestHandled: () => void;
}) {
  const [view, setView] = React.useState<'root' | 'profile' | 'settings' | 'archive'>('root');

  React.useEffect(() => {
    if (archiveRequest === 0) return;
    setView('archive');
    onArchiveRequestHandled();
  }, [archiveRequest, onArchiveRequestHandled]);

  if (view === 'profile') {
    return <MenuSubView title="Profile" onBack={() => setView('root')}><MenuProfilePanel me={me} presence={presence} uid={uid} token={token} /></MenuSubView>;
  }
  if (view === 'settings') {
    return <MenuSubView title="Settings" onBack={() => setView('root')}><SupraSpaceSettingsPanel me={me} allUsers={allUsers} presence={presence} uid={uid} isStandaloneApp /></MenuSubView>;
  }
  if (view === 'archive') {
    return <MenuSubView title="Archive" onBack={() => setView('root')}><MenuArchivePanel archivedList={archivedList} sharedConvRowProps={sharedConvRowProps} /></MenuSubView>;
  }

  const status = presence[uid]?.onlineStatus ?? 'offline';
  const statusLabel = SS4_STATUS_OPTIONS.find(s => s.key === status)?.label ?? 'Offline';

  return (
    <div className="flex-1 min-h-0 overflow-y-auto ss4-scroll px-4 pt-4 pb-6">
      <p className="ss4-display font-bold mb-4" style={{ fontSize: 20, color: 'var(--text-primary)' }}>Menu</p>

      <button
        onClick={() => setView('profile')}
        className="w-full flex items-center gap-3 rounded-2xl p-3.5 mb-4 text-left"
        style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-1)' }}
      >
        <div className={cn('h-12 w-12 rounded-full flex items-center justify-center text-white font-semibold overflow-hidden shrink-0', getAvaColor(me?.fullName || 'Me'))} style={{ fontSize: 15 }}>
          {me?.avatar ? <img src={resolveImageUrl(me.avatar)} alt="" className="w-full h-full object-cover" /> : ini(me?.fullName || 'Me')}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold" style={{ fontSize: 15, color: 'var(--text-primary)' }}>{me?.fullName || 'You'}</p>
          <p className="truncate" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{statusLabel} · Tap to edit profile</p>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-tertiary)' }} />
      </button>

      <div className="rounded-2xl overflow-hidden mb-4" style={{ border: '1px solid var(--border-1)' }}>
        <MenuListRow
          icon={<SettingsIcon className="h-4 w-4" />}
          iconBg="rgba(22,163,74,0.18)" iconColor="var(--accent)"
          label="Settings"
          subtitle="Notification preferences"
          onClick={() => setView('settings')}
        />
        <MenuListRow
          icon={<Archive className="h-4 w-4" />}
          iconBg="rgba(148,163,184,0.18)" iconColor="#94a3b8"
          label="Archive"
          subtitle="Archived chats"
          badge={archivedList.length}
          onClick={() => setView('archive')}
          last
        />
      </div>
    </div>
  );
}

function SupraSpaceSettingsPanel({ me, allUsers, presence, uid, isStandaloneApp }: {
  me?: CrmUser; allUsers: CrmUser[];
  presence?: PresenceMap;
  uid?: string;
  isStandaloneApp?: boolean;
}) {
  const [showPrioritySenders, setShowPrioritySenders] = React.useState(false);
  const [isSupraSpaceStandaloneUrl, setIsSupraSpaceStandaloneUrl] = React.useState(false);
  React.useEffect(() => {
    setIsSupraSpaceStandaloneUrl(window.location.hostname === SUPRASPACE_SUBDOMAIN);
  }, []);
  const [isSupraSpaceAlreadyInstalled, setIsSupraSpaceAlreadyInstalled] = React.useState(false);
  React.useEffect(() => {
    setIsSupraSpaceAlreadyInstalled(isSupraSpaceInstalled());
  }, []);
  const { isSupported, isSubscribed, isLoading, subscribe, unsubscribe } = useCrmWebPush();
  const { theme, setTheme } = useTheme();
  const { messageTextSize, updateMessageTextSize } = useSupraSpaceMessenger();
  const [soundOn, setSoundOnState] = React.useState(true);
  const [permission, setPermission] = React.useState<NotificationPermission | 'unsupported'>('default');
  const [unreadColor, setUnreadColorState] = React.useState(SS4_UNREAD_DOT_COLOR);
  const [savingMessageTextSize, setSavingMessageTextSize] = React.useState(false);

  React.useEffect(() => {
    setSoundOnState(isSoundEnabled());
    const onChange = (e: Event) => { if (e instanceof CustomEvent && typeof e.detail === 'boolean') setSoundOnState(e.detail); };
    window.addEventListener('ss_sound_changed', onChange);
    return () => window.removeEventListener('ss_sound_changed', onChange);
  }, []);

  React.useEffect(() => {
    setUnreadColorState(getUnreadDotColor());
  }, []);

  React.useEffect(() => {
    setPermission(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  }, [isSubscribed]);

  const permissionLabel = permission === 'granted' ? 'Allowed' : permission === 'denied' ? 'Blocked' : permission === 'unsupported' ? 'Unsupported' : 'Not requested yet';
  const permissionColor = permission === 'granted' ? 'var(--positive)' : permission === 'denied' ? 'var(--negative, #ef4444)' : 'var(--text-tertiary)';
  const changeMessageTextSize = async (size: SupraSpaceMessageTextSize) => {
    if (savingMessageTextSize || size === messageTextSize) return;
    setSavingMessageTextSize(true);
    try {
      await updateMessageTextSize(size);
    } catch {
      toast.error('Could not save message text size.');
    } finally {
      setSavingMessageTextSize(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto ss4-scroll px-4 sm:px-5 pt-4 pb-6">
      {me && (
        <div className="flex items-center gap-3 pb-4 mb-2" style={{ borderBottom: '1px solid var(--border-1)' }}>
          <div className="relative shrink-0">
            <div className={cn('h-11 w-11 rounded-full flex items-center justify-center text-white font-semibold overflow-hidden', getAvaColor(me.fullName))} style={{ fontSize: 14 }}>
              {me.avatar ? <img src={resolveImageUrl(me.avatar)} alt="" className="w-full h-full object-cover" /> : ini(me.fullName)}
            </div>
            {presence && uid && <PresenceAvatarDot status={presence[uid]?.onlineStatus ?? 'offline'} deviceType={presence[uid]?.lastDeviceType ?? undefined} />}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>{me.fullName}</p>
            <p className="truncate" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {me.role || 'Team member'}
              {presence && uid && <span style={{ color: 'var(--text-tertiary)' }}> · {presence[uid]?.onlineStatus && presence[uid]?.onlineStatus !== 'offline' ? 'Online' : 'Offline'}</span>}
            </p>
          </div>
        </div>
      )}

      <span className="ss4-section-label">Notifications</span>
      <div className="mt-2">
        <div className="ss4-settings-row flex items-center justify-between gap-3 py-3.5" style={{ borderBottom: '1px solid var(--border-1)' }}>
          <div className="flex items-center gap-3 min-w-0">
            <Bell className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />
            <div className="min-w-0">
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>Push notifications</p>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {!isSupported ? 'Not supported on this browser' : isSubscribed ? 'Enabled on this device' : 'Off on this device'}
              </p>
            </div>
          </div>
          {isSupported && (
            <button
              disabled={isLoading}
              onClick={() => (isSubscribed ? unsubscribe() : subscribe())}
              className="ss4-settings-action h-8 px-3.5 shrink-0"
              style={{ fontSize: 12, opacity: isLoading ? 0.6 : 1 }}
            >
              {isSubscribed ? 'Disable' : 'Enable'}
            </button>
          )}
        </div>
        <div className="ss4-settings-row flex items-center justify-between gap-3 py-3.5" style={{ borderBottom: '1px solid var(--border-1)' }}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: permissionColor }} />
            <div className="min-w-0">
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>Notification permission</p>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {permissionLabel}{permission === 'denied' && ' — re-enable in site settings'}
              </p>
            </div>
          </div>
        </div>
        <SupraSpacePushStatus />
        <div className="ss4-settings-row flex items-center justify-between gap-3 py-3.5" style={{ borderBottom: '1px solid var(--border-1)' }}>
          <div className="flex items-center gap-3 min-w-0">
            {soundOn ? <Volume2 className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary)' }} /> : <VolumeX className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />}
            <div className="min-w-0">
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>Message sound</p>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Play a sound for new messages</p>
            </div>
          </div>
          <button onClick={() => setSoundEnabled(!soundOn)} className="ss4-settings-action h-8 px-3.5 shrink-0" style={{ fontSize: 12 }}>
            {soundOn ? 'On' : 'Off'}
          </button>
        </div>
        <div className="py-3">
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>Per-conversation alerts (mute, mentions-only, etc.) are set from a chat&apos;s <strong>⋮ → Notification settings</strong>.</p>
        </div>
        <button
          onClick={() => setShowPrioritySenders(true)}
          className="ss4-settings-row w-full flex items-center justify-between gap-3 py-3.5 text-left"
          style={{ borderTop: '1px solid var(--border-1)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Bell className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />
            <div className="min-w-0">
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>Always notify me from</p>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Bypass mute for specific people, everywhere</p>
            </div>
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 -rotate-90" style={{ color: 'var(--text-tertiary)' }} />
        </button>
        {showPrioritySenders && (
          <PrioritySendersModal users={allUsers} selfId={me?._id || ''} onClose={() => setShowPrioritySenders(false)} />
        )}
      </div>

      <span className="ss4-section-label mt-6 inline-flex">Appearance</span>
      <div className="mt-2">
        <div className="ss4-settings-row flex items-center justify-between gap-3 py-3.5" style={{ borderBottom: '1px solid var(--border-1)' }}>
          <div className="flex items-center gap-3 min-w-0">
            {theme === 'dark' ? <Moon className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary)' }} /> : <Sun className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />}
            <div className="min-w-0">
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>Theme</p>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{theme === 'dark' ? 'Dark mode' : 'Light mode'}</p>
            </div>
          </div>
          <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="ss4-settings-action h-8 px-3.5 shrink-0" style={{ fontSize: 12 }}>
            Switch
          </button>
        </div>

        <div className="ss4-settings-row py-3.5" style={{ borderBottom: '1px solid var(--border-1)' }}>
          <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>Message Text Size</p>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2, marginBottom: 10 }}>Choose how large message text appears across SupraSpace.</p>
          <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Message text size">
            {getSupraSpaceMessageTextSizeOptions().map(option => {
              const selected = option.value === messageTextSize;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={savingMessageTextSize}
                  onClick={() => { void changeMessageTextSize(option.value); }}
                  className="min-w-0 rounded-lg px-1.5 py-2 font-semibold transition disabled:opacity-60"
                  style={{
                    fontSize: 10,
                    color: selected ? '#fff' : 'var(--text-secondary)',
                    background: selected ? 'var(--accent)' : 'var(--bg-hover)',
                    border: `1px solid ${selected ? 'var(--accent)' : 'var(--border-2)'}`,
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <p className="mt-3 rounded-lg px-3 py-2" style={{ ...getSupraSpaceMessageTextStyle(messageTextSize), lineHeight: 1.5, color: 'var(--text-primary)', background: 'var(--bg-hover)' }}>
            Preview message text
          </p>
        </div>

        <div className="ss4-settings-row py-3.5" style={{ borderBottom: '1px solid var(--border-1)' }}>
          <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>Unread chat color</p>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2, marginBottom: 10 }}>The dot that marks unread chats in your conversation list.</p>
          <div className="flex items-center gap-2.5">
            {SS4_UNREAD_COLOR_PRESETS.map(c => (
              <button
                key={c}
                type="button"
                onClick={() => { setUnreadDotColor(c); setUnreadColorState(c); }}
                title={c}
                aria-label={`Set unread color ${c}`}
                className="ss4-settings-swatch h-8 w-8 rounded-full shrink-0"
                style={{
                  background: c,
                  border: c === '#ffffff' ? '1px solid var(--border-2)' : 'none',
                  outline: unreadColor === c ? '2px solid var(--text-primary)' : 'none',
                  outlineOffset: 2,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <MentionGroupsSettings role={me?.role} users={allUsers} />

      {!isStandaloneApp && (
        <>
          <span className="ss4-section-label mt-6 inline-flex">App</span>
          <div className="mt-2 py-1">
            {isSupraSpaceStandaloneUrl ? (
              <InstallSupraSpaceButton variant="row" />
            ) : (
              <a
                href={SUPRASPACE_SUBDOMAIN_URL}
                target="_blank"
                rel="noopener"
                className="ss4-settings-row flex items-center gap-3 py-2.5"
                style={{ color: 'var(--text-primary)' }}
              >
                {isSupraSpaceAlreadyInstalled
                  ? <ExternalLink className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                  : <Download className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />}
                <div className="min-w-0">
                  <p style={{ fontSize: 14, fontWeight: 600 }}>
                    {isSupraSpaceAlreadyInstalled ? 'Open SupraSpace' : 'Get SupraSpace as its own app'}
                  </p>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {isSupraSpaceAlreadyInstalled ? 'Already installed on this device' : 'Install a lighter, dedicated SupraSpace on your phone'}
                  </p>
                </div>
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function SummarizeModal({ token, conversationId, onClose }: { token: string; conversationId: string; onClose: () => void }) {
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [summary, setSummary] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const run = async () => {
    setLoading(true); setSummary(null);
    try {
      const body: { conversationId: string; from?: string; to?: string } = { conversationId };
      if (from) body.from = new Date(from).toISOString();
      if (to) { const d = new Date(to); d.setHours(23, 59, 59, 999); body.to = d.toISOString(); }
      const r = await apiClient.post('/api/supraleo/summarize', body, { headers: { Authorization: `Bearer ${token}` } });
      setSummary(r.data?.data?.summary || 'No summary returned.');
    } catch (e) {
      const msg = getErrorMessage(e, 'Failed to summarize conversation.');
      if (!/ai sharing was not allowed/i.test(msg)) setSummary(msg);
    }
    finally { setLoading(false); }
  };

  return (
    <div className="ss4-overlay fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="ss4-modal w-full max-w-md overflow-hidden flex flex-col" style={{ maxHeight: '85vh' }}>
        <div className="flex items-center justify-between px-5 py-4 shrink-0" style={{ borderBottom: '1px solid var(--border-1)' }}>
          <div className="flex items-center gap-2"><Sparkles className="h-4 w-4" style={{ color: '#b49dff' }} /><h2 className="ss4-display font-bold" style={{ fontSize: 16, color: 'var(--text-primary)' }}>Summarize with Suprah Autrix</h2></div>
          <button onClick={onClose} className="ss4-icon-btn h-7 w-7"><X className="h-4 w-4" /></button>
        </div>
        <div className="px-4 py-4 space-y-3 overflow-y-auto ss4-scroll">
          <div className="flex gap-2">
            <div className="flex-1"><label style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>From</label><input type="date" value={from} onChange={e => setFrom(e.target.value)} className="w-full h-9 rounded-lg px-3 text-sm ss4-search-input mt-1" /></div>
            <div className="flex-1"><label style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>To</label><input type="date" value={to} onChange={e => setTo(e.target.value)} className="w-full h-9 rounded-lg px-3 text-sm ss4-search-input mt-1" /></div>
          </div>
          <p style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Leave dates empty to summarize the entire conversation.</p>
          <button disabled={loading} onClick={run} className="w-full h-9 rounded-lg ss4-ai-btn font-semibold flex items-center justify-center gap-2" style={{ fontSize: 13 }}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span className="ss4-ai-text">{loading ? 'Summarizing…' : 'Generate Summary'}</span>
          </button>
          {summary && (
            <div className="rounded-xl p-3" style={{ background: 'var(--surface-2)', border: '1px solid var(--border-2)' }}>
              <p style={{ fontSize: 13, color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{summary}</p>
              <button onClick={() => { navigator.clipboard?.writeText(summary); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="ss4-pill-btn h-7 px-3 mt-3 flex items-center gap-1.5" style={{ fontSize: 11 }}>
                <CheckIcon className="h-3 w-3" /> {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface ConvRowProps {
  conv: SSConversation;
  theme: string | undefined;
  compact?: boolean;
  draggable?: boolean;
  activeId: string | null;
  activeConvId: string | null;
  relativeTimeNow: number;
  uid: string;
  token: string;
  presence: PresenceMap;
  notifPrefs: Record<string, { type: 'all' | 'main' | 'foryou' | 'none'; muted: boolean }>;
  manualUnread: Set<string>;
  msgs: Record<string, SSMessage[]>;
  composerDraftPreviews: Record<string, string>;
  ctxSpaces: { _id: string; name: string; emoji?: string | null }[];
  dragConvId: string | null;
  openConvMenuId: string | null;
  setOpenConvMenuId: (id: string | null) => void;
  isPinnedConv: (c: SSConversation) => boolean;
  isArchivedConv: (c: SSConversation) => boolean;
  ptrStartRef: React.MutableRefObject<{ x: number; y: number; type: 'conv' | 'space'; id: string; label: string; spaceId?: string | null } | null>;
  convLongPressTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  openConversation: (conversationId: string | null) => void;
  setConvMobileSheet: (id: string | null) => void;
  markAsRead: (conversationId: string) => void;
  markConversationActivity: (conversationId: string) => void;
  setManualUnreadState: (conversationId: string, unread: boolean) => void;
  setManualUnread: React.Dispatch<React.SetStateAction<Set<string>>>;
  setConvos: React.Dispatch<React.SetStateAction<SSConversation[]>>;
  togglePinConv: (c: SSConversation) => void;
  saveNotificationPref: (conversationId: string, pref: { type: 'all' | 'main' | 'foryou' | 'none'; muted: boolean; muteUntil?: string | null }) => void;
  setNotifModalConv: (c: SSConversation | null) => void;
  handleMoveToSpace: (convId: string, spaceId: string | null) => void;
  toggleArchiveConv: (c: SSConversation) => void;
  setDeleteConfirmConv: (c: SSConversation | null) => void;
  setActiveId: (id: string | null) => void;
  setShowInfo: (show: boolean) => void;
  onConversationSafety?: (conv: SSConversation, action: 'report' | 'block') => void;
  selectionMode?: boolean;
  isSelected?: boolean;
  selectedConversationIds?: Set<string>;
  selectionEligible?: boolean;
  toggleSelection?: (conversationId: string) => void;
  // Standalone-app-only visual treatment (rounded card + numbered unread
  // badge, matching the mobile reference mock) — desktop/embedded keep the
  // plain list row untouched when this is omitted/false.
  isStandaloneApp?: boolean;
}

// Hoisted to module scope on purpose: this used to be defined inside SupraSpacePage's
// render body, which meant every parent re-render created a brand-new component
// identity for it. React can't diff two different component types even with a stable
// `key`, so it unmounted+remounted every row on every re-render, wiping ConvRow's own
// local state (dropdown open/close, hover) — this page re-renders constantly from
// socket traffic (typing, presence, message:new), so the 3-dot menu would open then
// immediately get wiped by the next remount. Keeping this at module scope means the
// component reference never changes, so re-renders just update props in place.
const ConvRow = React.memo(function ConvRow({
  conv, theme, compact, draggable: isDraggable,
  activeId, activeConvId, relativeTimeNow, uid, token, presence, notifPrefs, manualUnread, msgs, composerDraftPreviews, ctxSpaces, dragConvId,
  openConvMenuId, setOpenConvMenuId, isPinnedConv, isArchivedConv, ptrStartRef, convLongPressTimerRef,
  openConversation, setConvMobileSheet, markAsRead, markConversationActivity, setManualUnreadState, setManualUnread, setConvos, togglePinConv, saveNotificationPref,
  setNotifModalConv, handleMoveToSpace, toggleArchiveConv, setDeleteConfirmConv, setActiveId, setShowInfo,
  onConversationSafety,
  isStandaloneApp, selectionMode = false, isSelected = false, selectedConversationIds, selectionEligible = true, toggleSelection,
}: ConvRowProps) {
  const nativeApp = useIsNativeApp();
  const { available: safetyAvailable } = useAppSafety();
  const [unreadDotColor, setUnreadDotColorState] = React.useState(SS4_UNREAD_DOT_COLOR);
  React.useEffect(() => {
    setUnreadDotColorState(getUnreadDotColor());
    const onChange = (e: Event) => { if (e instanceof CustomEvent && typeof e.detail === 'string') setUnreadDotColorState(e.detail); };
    window.addEventListener(SS4_UNREAD_COLOR_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(SS4_UNREAD_COLOR_CHANGED_EVENT, onChange);
  }, []);
  const isAct = conv._id === activeId;
  const other = safeMembers(conv).find(m => m._id !== uid);
  const otherPresence = other ? presence[other._id] : undefined;
  const online = !!otherPresence?.onlineStatus && otherPresence.onlineStatus !== 'offline';
  const cName = getConvName(conv, uid);
  const cAvatar = getConvAvatar(conv, uid);
  const pinned = isPinnedConv(conv);
  const archived = isArchivedConv(conv);
  const leftChannel = conv.type === 'group' && (conv.leftBy || []).map(String).includes(uid);
  const canSelect = selectionEligible && !archived && !leftChannel;
  const selected = selectedConversationIds?.has(conv._id) ?? isSelected;
  const isMuted = notifPrefs[conv._id]?.muted ?? false;
  const unreadCount = manualUnread.has(conv._id) ? Math.max(1, conv.unreadCount || 0) : (conv.unreadCount || 0);
  const isUnread = isConvUnreadForUser(conv, uid, manualUnread);
  const cachedConvMsgs = msgs[conv._id];
  const effectiveLastMsg = (conv.lastMessage && !conv.lastMessage.isDeleted)
    ? conv.lastMessage
    : (cachedConvMsgs?.length ? [...cachedConvMsgs].filter(m => !m.isDeleted).slice(-1)[0] || conv.lastMessage : conv.lastMessage);
  const conversationPreview = getSupraSpaceConversationPreview({
    lastMessage: effectiveLastMsg,
    lastReaction: conv.lastReaction,
    unreadCount,
    conversationType: conv.type,
    viewerId: uid,
  });
  const lastPreview = conversationPreview.text;
  const draftPreview = messagePreviewText(composerDraftPreviews[conv._id]);
  const hasDraftPreview = Boolean(draftPreview);
  const senderPrefix = conversationPreview.senderPrefix;
  const [actionKeyboardFocus, setActionKeyboardFocus] = React.useState(false);
  const ddOpen = openConvMenuId === conv._id;
  const setDdOpen = (v: boolean) => setOpenConvMenuId(v ? conv._id : null);
  const ddTriggerRef = React.useRef<HTMLButtonElement>(null);
  const startLongPress = () => {
    if (selectionMode) return;
    convLongPressTimerRef.current = setTimeout(() => { if (navigator.vibrate) navigator.vibrate(40); setConvMobileSheet(conv._id); }, 500);
  };
  const cancelLongPress = () => { if (convLongPressTimerRef.current) { clearTimeout(convLongPressTimerRef.current); convLongPressTimerRef.current = null; } };
  return (
    <div className={cn('ss4-conv flex items-center gap-2.5 px-3 py-2 group', isStandaloneApp && 'ss4-conv--card', isStandaloneApp && isUnread && 'ss4-conv--unread', isAct && 'ss4-conv-active', isUnread && 'bg-blue-500/5', dragConvId === conv._id && 'opacity-40')}
      style={{ cursor: 'pointer', WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
      role={selectionMode ? 'checkbox' : undefined}
      tabIndex={selectionMode && canSelect ? 0 : undefined}
      aria-checked={selectionMode && canSelect ? selected : undefined}
      data-conv-before={isDraggable ? conv._id : undefined}
      data-conv-section={isDraggable ? (conv.spaceId ?? '__channels__') : undefined}
      onClick={() => selectionMode ? (canSelect ? toggleSelection?.(conv._id) : undefined) : openConversation(conv._id)}
      onKeyDown={event => {
        if (!selectionMode || !canSelect || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        toggleSelection?.(conv._id);
      }}
      onContextMenu={e => e.preventDefault()}
      onMouseLeave={() => {
        if (!ddTriggerRef.current?.matches(':focus-visible')) {
          ddTriggerRef.current?.blur();
          setActionKeyboardFocus(false);
        }
      }}
      onTouchStart={startLongPress}
      onTouchEnd={cancelLongPress}
      onTouchCancel={cancelLongPress}
      onTouchMove={cancelLongPress}>
      { }
      {selectionMode && canSelect && (
        <span className="h-5 w-5 shrink-0 rounded-md border flex items-center justify-center" style={{ borderColor: selected ? 'var(--accent)' : 'var(--border-2)', background: selected ? 'var(--accent)' : 'transparent', color: '#fff' }} aria-hidden="true">
          {selected && <CheckIcon className="h-3.5 w-3.5" />}
        </span>
      )}
      {isDraggable && !selectionMode && (
        <div
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            ptrStartRef.current = { x: e.clientX, y: e.clientY, type: 'conv', id: conv._id, label: cName, spaceId: conv.spaceId ?? null };
          }}
          className="cursor-grab shrink-0 flex items-center opacity-0 group-hover:opacity-40 hover:opacity-80! transition-opacity"
          style={{ marginLeft: -6, padding: '0 1px' }}>
          <GripVertical className="h-3 w-3" style={{ color: 'var(--text-tertiary)' }} />
        </div>
      )}
      <div className="relative shrink-0">
        <div className={cn('h-8 w-8 rounded-full flex items-center justify-center overflow-hidden', conv.type === 'group' ? 'ss4-ava-purple' : getAvaColor(cName))}>
          {conv.type === 'group' ? <ChannelFace conv={conv} avatar={cAvatar} name={cName} size={11} /> : cAvatar ? <SS4AvatarImage src={cAvatar} name={cName} className="w-full h-full object-cover" size={10} /> : <span className="text-white font-semibold" style={{ fontSize: 10 }}>{ini(cName)}</span>}
        </div>
        {conv.type === 'direct' && online ? <PresenceAvatarDot status={otherPresence!.onlineStatus} deviceType={otherPresence?.lastDeviceType ?? undefined} />
          : isUnread ? <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full" style={{ background: unreadDotColor, boxShadow: '0 0 0 2px var(--sidebar-bg)' }} /> : null}
        {(pinned || isMuted) && (
          <span
            className="absolute -bottom-0.5 -left-0.5 h-3.5 w-3.5 rounded-full flex items-center justify-center"
            style={{ background: 'var(--sidebar-bg)', boxShadow: '0 0 0 2px var(--sidebar-bg)' }}
          >
            {pinned
              ? <Pin className="h-2.5 w-2.5" style={{ color: 'var(--accent)' }} />
              : <VolumeX className="h-2.5 w-2.5" style={{ color: 'var(--text-tertiary)' }} />}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <p className={cn('ss4-conv-name font-semibold truncate flex-1', isUnread && 'font-bold', isMuted && 'italic')} style={{ fontSize: 17 }}>{cName}</p>
          {isGrokEnabled(conv) && <GrokChannelBadge />}
          <span
            className={cn(
              'ss4-conv-time shrink-0 group-hover:hidden',
              actionKeyboardFocus && 'hidden',
            )}
            style={{ fontSize: 11, color: 'var(--text-disabled)' }}
          >
            {fmtRelative(conv.lastMessageAt || conv.lastMessage?.createdAt, relativeTimeNow)}
          </span>
          {isUnread && (
            isStandaloneApp && unreadCount > 1 ? (
              <span
                className="shrink-0 rounded-full flex items-center justify-center font-bold"
                style={{ minWidth: 18, height: 18, padding: '0 5px', background: unreadDotColor, color: '#fff', fontSize: 10 }}
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : (
              <span
                className="shrink-0 h-2 w-2 rounded-full"
                style={{ background: unreadDotColor }}
                aria-hidden="true"
              />
            )
          )}
        </div>
        <p className="ss4-conv-preview truncate mt-0.5" style={{ fontSize: 15, fontWeight: isUnread ? 600 : 400, color: isUnread ? 'var(--text-primary)' : undefined }}>
          {hasDraftPreview ? (
            <>
              <span style={{ color: '#ef4444', fontWeight: 800 }}>Draft:</span>
              {' '}
              <span>{draftPreview}</span>
            </>
          ) : (
            <>{senderPrefix}{lastPreview}</>
          )}
        </p>
      </div>
      {!compact && !selectionMode && (
        <div
          className={cn(
            'hidden md:flex items-center shrink-0 transition-opacity duration-150',
            'opacity-0 pointer-events-none',
            'group-hover:opacity-100 group-hover:pointer-events-auto',
            actionKeyboardFocus && 'opacity-100 pointer-events-auto',
          )}
        >
          <DropdownMenu open={ddOpen} onOpenChange={setDdOpen} modal={false}>
            <DropdownMenuTrigger asChild>
              <button
                ref={ddTriggerRef}
                type="button"
                aria-label={`More actions for ${cName}`}
                onFocus={event => {
                  setActionKeyboardFocus(
                    event.currentTarget.matches(':focus-visible'),
                  );
                }}
                onBlur={() => setActionKeyboardFocus(false)}
                onPointerDown={event => {
                  event.stopPropagation();
                  setActionKeyboardFocus(false);
                }}
                onMouseDown={e => e.stopPropagation()}
                onClick={e => e.stopPropagation()}
                className="h-6 w-6 rounded-lg flex items-center justify-center transition-colors hover:bg-(--bg-hover)"
                style={{ color: 'var(--text-secondary)' }}
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="bottom"
              align="end"
              className="ss4 ss4-context-menu min-w-52 rounded-xl p-1"
              data-theme={theme}
              onClick={e => e.stopPropagation()}
              onPointerDown={e => e.stopPropagation()}
              onMouseDown={e => e.stopPropagation()}
              onCloseAutoFocus={e => e.preventDefault()}
              onPointerDownOutside={e => {
                if (ddTriggerRef.current?.contains(e.target as Node)) e.preventDefault();
              }}
              style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-2)', boxShadow: 'var(--shadow-md)' }}>
              <DropdownMenuItem className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--text-primary)' }}
                onClick={() => {
                  if (isUnread) {
                    markAsRead(conv._id);
                    markConversationActivity(conv._id);
                    setManualUnread(p => { const n = new Set(p); n.delete(conv._id); return n; });
                    setConvos(prev => prev.map(c => c._id === conv._id ? { ...c, unreadCount: 0, unreadMentionCount: 0 } : c));
                  } else {
                    setManualUnreadState(conv._id, true);
                  }
                }}>
                <MailOpen className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                {isUnread ? 'Mark as read' : 'Mark as unread'}
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--text-primary)' }} onClick={() => togglePinConv(conv)}>
                {pinned ? <PinOff className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} /> : <Pin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} />}
                {pinned ? 'Unpin' : 'Pin'}
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--text-primary)' }}
                onClick={() => saveNotificationPref(conv._id, { type: notifPrefs[conv._id]?.type ?? 'all', muted: !isMuted })}>
                <VolumeX className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                {isMuted ? 'Unmute' : 'Mute'}
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--text-primary)' }} onClick={() => setNotifModalConv(conv)}>
                <Bell className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                <span className="flex flex-col">
                  <span style={{ fontSize: 13, lineHeight: 1.3 }}>Notifications</span>
                  <span style={{ fontSize: 11, color: 'var(--text-tertiary)', lineHeight: 1.3 }}>{(() => { const t = notifPrefs[conv._id]?.type; return t === 'foryou' ? 'For you' : t === 'none' ? 'None' : t === 'main' ? 'Main conversations' : 'All'; })()}</span>
                </span>
              </DropdownMenuItem>
              {conv.type === 'group' && ctxSpaces.length > 0 && (
                <>
                  {conv.spaceId && (
                    <DropdownMenuItem className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--text-primary)' }} onClick={() => handleMoveToSpace(conv._id, null)}>
                      <ArrowLeft className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} /> Remove from Space
                    </DropdownMenuItem>
                  )}
                  {ctxSpaces.map(sp => (sp._id !== conv.spaceId) && (
                    <DropdownMenuItem key={sp._id} className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--text-primary)' }} onClick={() => handleMoveToSpace(conv._id, sp._id)}>
                      <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} /> Move to {sp.emoji ? `${sp.emoji} ` : ''}{sp.name}
                    </DropdownMenuItem>
                  ))}
                </>
              )}
              <div style={{ height: 1, background: 'var(--border-1)', margin: '3px 4px' }} />
              {conv.type === 'direct' && (
                <>
                  {safetyAvailable && (
                    <DropdownMenuItem className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--text-primary)' }} onClick={() => onConversationSafety?.(conv, 'report')}>
                      <Flag className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} /> Report
                    </DropdownMenuItem>
                  )}
                  {safetyAvailable && other?._id && (
                    <DropdownMenuItem className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--text-primary)' }} onClick={() => onConversationSafety?.(conv, 'block')}>
                      <UserMinus className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} /> Block
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--text-primary)' }} onClick={() => toggleArchiveConv(conv)}>
                    {archived ? <ArchiveRestore className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} /> : <EyeOff className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} />}
                    {archived ? 'Unhide conversation' : 'Hide conversation'}
                  </DropdownMenuItem>
                  <DropdownMenuItem className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--danger)' }} onClick={() => setDeleteConfirmConv(conv)}>
                    <Trash2 className="h-3.5 w-3.5 shrink-0" /> Delete conversation
                  </DropdownMenuItem>
                </>
              )}
              {conv.type === 'group' && (
                <>
                  <DropdownMenuItem className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--warning-text)' }}
                    onClick={async () => {
                      try {
                        await apiClient.patch(`/api/supraspace/conversations/${conv._id}`, { removeMembers: [uid] }, { headers: { Authorization: `Bearer ${token}` } });
                        setConvos(p => p.filter(c => c._id !== conv._id));
                        if (activeConvId === conv._id) { setActiveId(null); setShowInfo(false); }
                        toast.success('You left the conversation.');
                      } catch { toast.error('Could not leave the conversation.'); }
                    }}>
                    <LogOut className="h-3.5 w-3.5 shrink-0" /> Leave
                  </DropdownMenuItem>
                  {!nativeApp && (
                  <DropdownMenuItem className="gap-2.5 rounded-lg cursor-pointer" style={{ fontSize: 13, color: 'var(--text-primary)' }} onClick={() => toast.info('Block feature coming soon')}>
                    <UserMinus className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} /> Block
                  </DropdownMenuItem>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      {compact && !leftChannel && !selectionMode && (
        <button onClick={e => { e.stopPropagation(); toggleArchiveConv(conv); }} className="h-6 w-6 rounded-lg flex items-center justify-center shrink-0" style={{ color: 'var(--text-tertiary)' }} title="Unarchive"><ArchiveRestore className="h-3 w-3" /></button>
      )}
    </div>
  );
});

export default function SupraSpacePage() {
  const { blockedIds } = useAppSafety();
  // Relative timestamps depend on the clock, not only conversation updates.
  // Keep one minute-aligned clock for this surface and pass it into memoized rows.
  const [relativeTimeNow, setRelativeTimeNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const timeout = setTimeout(() => {
      setRelativeTimeNow(Date.now());
      interval = setInterval(() => setRelativeTimeNow(Date.now()), 60_000);
    }, 60_000 - (Date.now() % 60_000) + 25);
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, []);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const embedded = pathname !== '/crm/supra-space';
  const [isSupraSpaceStandaloneUrl, setIsSupraSpaceStandaloneUrl] = React.useState(false);
  React.useEffect(() => {
    setIsSupraSpaceStandaloneUrl(window.location.hostname === SUPRASPACE_SUBDOMAIN);
  }, [pathname]);
  const [isSupraSpaceAlreadyInstalled, setIsSupraSpaceAlreadyInstalled] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    setIsSupraSpaceAlreadyInstalled(isSupraSpaceInstalled());
  }, []);
  const isMobileViewport = useIsMobile();
  const { isDismissed: mobileInstallPromptDismissed, dismiss: dismissMobileInstallPromptPermanently } = usePersistentPromptDismissal(SUPRASPACE_MOBILE_INSTALL_GATE_DISMISSED_KEY);
  const [mobileInstallPromptClosed, setMobileInstallPromptClosed] = React.useState(false);
  const { theme, setTheme } = useTheme();
  const {
    isLoaded: authLoaded,
    isSignedIn: authSignedIn,
    authIndeterminate,
  } = useAuth();
  const uploadNoticeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const localAttachmentPreviewUrlsRef = React.useRef<Set<string>>(new Set());
  const [token, setToken] = React.useState('');
  const { groups: mentionGroups } = useSupraSpaceMentionGroups(token);
  const [uid, setUid] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [initSlow, setInitSlow] = React.useState(false);
  const [initFailed, setInitFailed] = React.useState(false);
  const [initialConversationsLoading, setInitialConversationsLoading] = React.useState(true);
  const [initialConversationsReady, setInitialConversationsReady] = React.useState(false);
  React.useEffect(() => {
    if (!loading) { setInitSlow(false); return; }
    const t = setTimeout(() => setInitSlow(true), 10000);
    return () => clearTimeout(t);
  }, [loading]);

  const [convos, setConvos] = React.useState<SSConversation[]>([]);
  // Each refresh is a point-in-time snapshot. Track activity that arrives
  // after a request begins so its response cannot move that row backwards.
  const conversationActivityRevisionRef = React.useRef(0);
  const conversationActivityRevisionByIdRef = React.useRef(new Map<string, number>());
  const markConversationActivity = React.useCallback((conversationId: string) => {
    const revision = ++conversationActivityRevisionRef.current;
    conversationActivityRevisionByIdRef.current.set(conversationId, revision);
  }, []);
  const [hasMoreConversations, setHasMoreConversations] = React.useState(false);
  const [conversationsOffset, setConversationsOffset] = React.useState(0);
  const [loadingMoreConversations, setLoadingMoreConversations] = React.useState(false);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [threadReportOpen, setThreadReportOpen] = React.useState(false);
  const [threadReportDate, setThreadReportDate] = React.useState(() => todayStrMDT());
  const [threadReportWorking, setThreadReportWorking] = React.useState<ThreadReportAction | null>(null);
  const activeIdRef = React.useRef<string | null>(null);
  const handledRouteConversationIdRef = React.useRef<string | null>(null);
  const handledRouteUserIdRef = React.useRef<string | null>(null);
  React.useEffect(() => { activeIdRef.current = activeId; }, [activeId]);
  React.useEffect(() => {
    if (!activeId) setThreadReportOpen(false);
  }, [activeId]);
  React.useEffect(() => {
    if (loading || !activeId) return;
    setStoredSupraSpaceConversationId(activeId, uid);
  }, [activeId, uid, loading]);

  const inConvHistoryRef = React.useRef(false);
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (activeId && !inConvHistoryRef.current) {
      inConvHistoryRef.current = true;
      history.pushState({ supraspace: 'conv' }, '');
    } else if (!activeId) {
      inConvHistoryRef.current = false;
    }
  }, [activeId]);
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPop = () => { if (activeIdRef.current) setActiveId(null); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  React.useEffect(() => {
    window.dispatchEvent(new CustomEvent('supraspace:conv-state', { detail: { active: !!activeId } }));
    return () => {
      window.dispatchEvent(new CustomEvent('supraspace:conv-state', { detail: { active: false } }));
    };
  }, [activeId]);

  const [msgs, setMsgs] = React.useState<Record<string, SSMessage[]>>({});
  const [unreadBoundaryMessageIds, setUnreadBoundaryMessageIds] = React.useState<Record<string, string>>({});
  const [loadingMsgs, setLoadingMsgs] = React.useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = React.useState(false);
  const [hasMore, setHasMore] = React.useState<Record<string, boolean>>({});
  const [msgFetchState, setMsgFetchState] = React.useState<Record<string, 'idle' | 'loading' | 'loaded' | 'error' | 'stale'>>({});

  const [input, setInput] = React.useState('');
  const inputTextRef = React.useRef('');
  const pastedPlainTextRef = React.useRef('');
  const [composerHasText, setComposerHasText] = React.useState(false);
  const [composerMetrics] = React.useState(createComposerMetrics);
  const [replyTo, setReplyTo] = React.useState<SSMessage | null>(null);
  const [sending, setSending] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [pendingFiles, setPendingFiles] = React.useState<File[]>([]);
  const [pendingMediaPreviewIndex, setPendingMediaPreviewIndex] = React.useState<number | null>(null);
  const [sharedTargetFiles, setSharedTargetFiles] = React.useState<File[]>([]);
  const [pwaUpdateAvailable, setPwaUpdateAvailable] = React.useState(false);
  const handledShareTargetIdRef = React.useRef<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = React.useState(false);
  const dragCounterRef = React.useRef(0);
  const [pendingGif, setPendingGif] = React.useState<{ url: string; width?: number; height?: number; title?: string } | null>(null);
  const [scheduleOpen, setScheduleOpen] = React.useState(false);
  const [customScheduleAt, setCustomScheduleAt] = React.useState('');
  const sendInFlightRef = React.useRef(false);
  const [failedSends, setFailedSends] = React.useState<FailedSend[]>([]);
  const restoredFailedSendRef = React.useRef<FailedSend | null>(null);
  const composerExtrasRef = React.useRef<Record<string, Omit<ComposerDraft, "content">>>({});
  const [uploadNotice, setUploadNotice] = React.useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = React.useState(false);
  const [messageScrollActive, setMessageScrollActive] = React.useState(false);
  const messageScrollIdleTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const userScrollGestureRef = React.useRef(false);
  const userScrollGestureTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const markUserScrollGesture = React.useCallback((event?: React.SyntheticEvent) => {
    const target = event?.target as HTMLElement | null;
    if (target?.closest('[data-supraspace-action-ui="true"]')) return;

    userScrollGestureRef.current = true;
    if (userScrollGestureTimerRef.current) clearTimeout(userScrollGestureTimerRef.current);
    userScrollGestureTimerRef.current = setTimeout(() => { userScrollGestureRef.current = false; }, 400);
  }, []);

  const [showModal, setShowModal] = React.useState<{ open: boolean; tab: 'dm' | 'group' | 'space' }>({ open: false, tab: 'dm' });
  const [collapsedSections, setCollapsedSections] = React.useState<Set<string>>(new Set());
  const [collapsedSpaces, setCollapsedSpaces] = React.useState<Set<string>>(new Set());
  const [dragConvId, setDragConvId] = React.useState<string | null>(null);
  const [dropSpaceId, setDropSpaceId] = React.useState<string | null>(null);
  const [dragSpaceId, setDragSpaceId] = React.useState<string | null>(null);
  const [dropBeforeSpaceId, setDropBeforeSpaceId] = React.useState<string | null>(null);
  const [localConvOrder, setLocalConvOrder] = React.useState<string[]>([]);
  const [dropConvBeforeId, setDropConvBeforeId] = React.useState<string | null>(null);
  const dragGhostRef = React.useRef<HTMLDivElement | null>(null);
  const ptrStartRef = React.useRef<{ x: number; y: number; type: 'conv' | 'space'; id: string; label: string; spaceId?: string | null } | null>(null);
  const ptrActiveRef = React.useRef(false);
  const ptrDropZoneRef = React.useRef<string | null>(null);
  const ptrDropConvBeforeRef = React.useRef<string | null>(null);
  const handleMoveToSpaceRef = React.useRef<(convId: string, spaceId: string | null) => void>(() => { });
  const handleSpaceDropRef = React.useRef<(fromId: string, beforeId: string) => void>(() => { });
  const handleReorderConvRef = React.useRef<(fromId: string, beforeId: string) => void>(() => { });
  const [localSpaceOrder, setLocalSpaceOrder] = React.useState<string[]>([]);
  const [deleteSpaceConfirm, setDeleteSpaceConfirm] = React.useState<string | null>(null);
  const [allUsers, setAllUsers] = React.useState<CrmUser[]>([]);
  const [myProfile, setMyProfile] = React.useState<CrmUser | undefined>(undefined);
  const [forwardMsg, setForwardMsg] = React.useState<SSMessage | null>(null);
  const [notifModalConv, setNotifModalConv] = React.useState<SSConversation | null>(null);
  const [manualUnread, setManualUnread] = React.useState<Set<string>>(new Set());
  const [conversationSelectionMode, setConversationSelectionMode] = React.useState(false);
  const [selectedConversationIds, setSelectedConversationIds] = React.useState<Set<string>>(new Set());
  const [bulkConversationAction, setBulkConversationAction] = React.useState<'read' | 'unread' | 'archive' | 'unarchive' | null>(null);
  const [openConvMenuId, setOpenConvMenuId] = React.useState<string | null>(null);
  const [q, setQ] = React.useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = React.useState(false);
  const [mobileSearchFilter, setMobileSearchFilter] = React.useState<'messages' | 'spaces' | 'from' | 'saidIn' | 'attachments'>('messages');
  const mobileSearchInputRef = React.useRef<HTMLInputElement>(null);
  const [conversationFilter, setConversationFilter] = React.useState<ConversationFilter>('all');
  const [sidebarTab, setSidebarTab] = React.useState<'chats' | 'spaces' | 'notifications' | 'profile'>('chats');
  const [isStandaloneApp, setIsStandaloneApp] = React.useState(false);
  const [isIOSStandaloneApp, setIsIOSStandaloneApp] = React.useState(false);
  // Broader than isIOSStandaloneApp on purpose: iOS Safari's `dvh` unit does
  // NOT shrink when the on-screen keyboard opens whether the page is an
  // installed standalone app or a plain browser tab — the same WebKit quirk
  // either way. The viewport-tracking effect below (--ss4-vvh /
  // ss4-ios-keyboard-open) uses this so the message composer still gets
  // pinned above the keyboard in a regular Safari tab, not just when
  // installed. Kept separate from isStandaloneApp/isIOSStandaloneApp, which
  // still correctly gate the standalone-only body-scroll-lock/app-shell
  // sizing below — that native-app-feel lock should NOT apply to a normal
  // browser tab.
  const [isIOSDevice, setIsIOSDevice] = React.useState(false);
  const [keyboardViewportOpen, setKeyboardViewportOpen] = React.useState(false);
  const conversationPageSize = React.useMemo(() => (isMobileViewport ? 50 : SS4_CONVERSATION_PAGE_SIZE), [isMobileViewport]);
  React.useEffect(() => {
    const standalone = isRunningAsSupraSpaceStandalone();
    setIsStandaloneApp(standalone);
    const iosLike = isIOSLikeDevice();
    setIsIOSStandaloneApp(standalone && iosLike);
    setIsIOSDevice(iosLike);
  }, []);
  React.useEffect(() => {
    const onUpdateAvailable = () => setPwaUpdateAvailable(true);
    window.addEventListener('supraspace:pwa-update-available', onUpdateAvailable);
    return () => window.removeEventListener('supraspace:pwa-update-available', onUpdateAvailable);
  }, []);
  React.useEffect(() => {
    if (!pwaUpdateAvailable) return;
    // Installed PWAs can otherwise keep an old worker indefinitely. Apply a
    // waiting update without asking the user only when no composer work can
    // be interrupted; the existing notice remains as the fallback for drafts.
    const hasUnsentComposerWork = composerHasText || pendingFiles.length > 0 || Boolean(pendingGif) || sharedTargetFiles.length > 0 || sending || uploading;
    if (hasUnsentComposerWork) return;
    const timer = window.setTimeout(() => {
      window.dispatchEvent(new Event('supraspace:pwa-apply-update'));
    }, 750);
    return () => window.clearTimeout(timer);
  }, [composerHasText, pendingFiles.length, pendingGif, pwaUpdateAvailable, sending, sharedTargetFiles.length, uploading]);
  React.useEffect(() => {
    const restored = new Map<HTMLStyleElement, string | null>();
    const syncStyles = () => {
      const legacy = document.getElementById('ss4-styles') as HTMLStyleElement | null;
      if (legacy) {
        if (!restored.has(legacy)) restored.set(legacy, legacy.getAttribute('media'));
        legacy.setAttribute('media', 'not all');
      }
      const style = document.getElementById('supraspace-page-styles');
      if (style?.nextSibling) document.head.appendChild(style);
    };
    syncStyles();
    const observer = new MutationObserver(syncStyles);
    observer.observe(document.head, { childList: true });
    return () => {
      observer.disconnect();
      restored.forEach((media, node) => {
        if (!node.isConnected) return;
        if (media === null) node.removeAttribute('media');
        else node.setAttribute('media', media);
      });
    };
  }, []);
  const openMobileSearch = React.useCallback(() => {
    if (!isStandaloneApp && !isMobileViewport) return;
    setSidebarTab('chats');
    setMobileSearchOpen(true);
  }, [isMobileViewport, isStandaloneApp]);
  const closeMobileSearch = React.useCallback(() => {
    setMobileSearchOpen(false);
    setQ('');
  }, []);
  React.useEffect(() => {
    if (!mobileSearchOpen) return;
    const timer = window.setTimeout(() => {
      mobileSearchInputRef.current?.focus();
    }, 35);
    return () => window.clearTimeout(timer);
  }, [mobileSearchOpen]);
  React.useEffect(() => {
    if (!isStandaloneApp && !isMobileViewport) setMobileSearchOpen(false);
  }, [isMobileViewport, isStandaloneApp]);
  React.useEffect(() => {
    if ((!isIOSDevice && !isMobileViewport) || typeof window === 'undefined' || !window.visualViewport) {
      setKeyboardViewportOpen(false);
      return;
    }
    const viewport = window.visualViewport;
    let raf = 0;
    let lastViewportCss: { height: number; top: number; safeBottom: number; keyboardOpen: boolean } | null = null;
    let baselineVisualHeight = Math.round(viewport.height || window.innerHeight);
    let baselineWidth = window.innerWidth;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const update = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const visualHeight = Math.max(320, Math.round(viewport.height || window.innerHeight));
        const top = Math.max(0, Math.round(viewport.offsetTop || 0));
        // window.screen.height is the raw physical display resolution, not the
        // usable web-content viewport — it can read larger than the real
        // layout height (notably right after a cold standalone launch or on
        // rotation), which used to always win the Math.max below and get
        // baked into the app shell's fixed pixel height, pushing the bottom
        // nav/compose FAB below the real visible screen (looked like a blank
        // void under the conversation list). Only fall back to it if the real
        // measurements are unavailable (all read 0), never to override them.
        const focusedTextEntry = isTextEntryElement(document.activeElement);
        if (Math.abs(window.innerWidth - baselineWidth) > 80) {
          baselineWidth = window.innerWidth;
          baselineVisualHeight = visualHeight;
        }
        if (!focusedTextEntry) baselineVisualHeight = visualHeight;
        // `innerHeight` and document height can both shrink after the outer
        // page lock, so compare against the last unfocused visual viewport.
        const visualKeyboardGap = Math.max(0, baselineVisualHeight - visualHeight);
        const keyboardOpen = focusedTextEntry && (viewport.scale || 1) === 1 && visualKeyboardGap > 100;
        setKeyboardViewportOpen(previous => previous === keyboardOpen ? previous : keyboardOpen);
        // visualViewport is the usable display area in both states. This avoids
        // expanding the fixed app shell to window.screen.height on cold launches.
        const height = visualHeight;
        const safeBottom = keyboardOpen ? 0 : readSafeAreaInsetBottom();
        const shellTop = keyboardOpen ? top : 0;
        if (
          !lastViewportCss
          || lastViewportCss.keyboardOpen !== keyboardOpen
          || Math.abs(lastViewportCss.height - height) >= 3
          || lastViewportCss.top !== shellTop
          || lastViewportCss.safeBottom !== safeBottom
        ) {
          document.documentElement.style.setProperty('--ss4-vv-top', `${shellTop}px`);
          if (keyboardOpen) {
            document.documentElement.style.setProperty('--ss4-vvh', `${height}px`);
          } else {
            document.documentElement.style.removeProperty('--ss4-vvh');
          }
          document.documentElement.style.setProperty('--ss4-safe-bottom', `${safeBottom}px`);
          lastViewportCss = { height, top: shellTop, safeBottom, keyboardOpen };
        }
      });
    };
    const scheduleUpdate = (delay = 0) => {
      if (delay <= 0) {
        update();
        return;
      }
      const timer = setTimeout(() => {
        timers.delete(timer);
        update();
      }, delay);
      timers.add(timer);
    };
    update();
    const settleAfterResize = () => {
      scheduleUpdate();
      scheduleUpdate(80);
      scheduleUpdate(250);
      scheduleUpdate(600);
    };
    viewport.addEventListener('resize', update);
    window.addEventListener('resize', settleAfterResize);
    window.addEventListener('orientationchange', settleAfterResize);
    window.addEventListener('pageshow', settleAfterResize);
    document.addEventListener('visibilitychange', settleAfterResize);
    document.addEventListener('focusin', settleAfterResize);
    document.addEventListener('focusout', settleAfterResize);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      timers.forEach(timer => clearTimeout(timer));
      viewport.removeEventListener('resize', update);
      window.removeEventListener('resize', settleAfterResize);
      window.removeEventListener('orientationchange', settleAfterResize);
      window.removeEventListener('pageshow', settleAfterResize);
      document.removeEventListener('visibilitychange', settleAfterResize);
      document.removeEventListener('focusin', settleAfterResize);
      document.removeEventListener('focusout', settleAfterResize);
      document.documentElement.style.removeProperty('--ss4-vvh');
      document.documentElement.style.removeProperty('--ss4-vv-top');
      document.documentElement.style.removeProperty('--ss4-safe-bottom');
      setKeyboardViewportOpen(false);
    };
  }, [isIOSDevice, isMobileViewport]);
  React.useEffect(() => {
    if (!activeId || (!isMobileViewport && !isStandaloneApp)) return;
    let touchY: number | null = null;
    const findScroller = (target: EventTarget | null) => {
      const element = target instanceof Element ? target : null;
      return element?.closest<HTMLElement>('[data-supraspace-message-scroll="true"], .ss4-scroll') || null;
    };
    const onTouchStart = (event: TouchEvent) => {
      touchY = event.touches.length === 1 ? event.touches[0].clientY : null;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1 || touchY === null) return;
      const nextY = event.touches[0].clientY;
      const deltaY = nextY - touchY;
      touchY = nextY;
      const scroller = findScroller(event.target);
      if (!scroller) {
        event.preventDefault();
        return;
      }
      const atTop = scroller.scrollTop <= 0;
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      if (scroller.scrollHeight <= scroller.clientHeight || (atTop && deltaY > 0) || (atBottom && deltaY < 0)) {
        event.preventDefault();
      }
    };
    document.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    document.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    return () => {
      document.removeEventListener('touchstart', onTouchStart, true);
      document.removeEventListener('touchmove', onTouchMove, true);
    };
  }, [activeId, isMobileViewport, isStandaloneApp]);
  React.useEffect(() => {
    // Safari can still pan the document when SupraSpace was opened from the
    // main app rather than its own standalone start URL. Lock the outer page
    // for every mobile chat session so only the message timeline can scroll.
    if ((!isStandaloneApp && !isIOSDevice && !isMobileViewport) || typeof document === 'undefined') return;
    const bg = theme === 'dark' ? '#0e0f11' : '#f4f5f7';
    const prevBody = document.body.style.backgroundColor;
    const prevHtml = document.documentElement.style.backgroundColor;
    const prevBodyHeight = document.body.style.height;
    const prevHtmlHeight = document.documentElement.style.height;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.backgroundColor = bg;
    document.documentElement.style.backgroundColor = bg;
    const restHeight = '100dvh';
    document.body.style.height = `var(--ss4-vvh, ${restHeight})`;
    document.documentElement.style.height = `var(--ss4-vvh, ${restHeight})`;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    document.documentElement.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.backgroundColor = prevBody;
      document.documentElement.style.backgroundColor = prevHtml;
      document.body.style.height = prevBodyHeight;
      document.documentElement.style.height = prevHtmlHeight;
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
    };
  }, [isIOSDevice, isMobileViewport, isStandaloneApp, theme]);
  const showMobileInstallGate = !embedded && !isStandaloneApp && isMobileViewport && isSupraSpaceAlreadyInstalled === false && !mobileInstallPromptClosed && mobileInstallPromptDismissed === false;

  const [autrixOpen, setAutrixOpen] = React.useState(false);
  const [autrixLoading, setAutrixLoading] = React.useState(false);
  const [showFormatBar, setShowFormatBar] = React.useState(false);
  const [pasteMode, setPasteMode] = React.useState<PasteMode>('formatted');
  const pastePlainTextShortcutRef = React.useRef(false);
  const pasteUndoRef = React.useRef<{ beforeHtml: string; afterHtml: string } | null>(null);
  const [activeFormats, setActiveFormats] = React.useState<Record<RichTextFormat, boolean>>({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    list: false,
    numbered: false,
    quote: false,
    code: false,
  });
  const [activeTypingFormats, setActiveTypingFormats] =
    React.useState<SS4InlineTypingPreferences>(
      createSS4InlineTypingPreferences,
    );
  const [activeTextColor, setActiveTextColor] = React.useState('#ffffff');
  const [activeTextColorChosen, setActiveTextColorChosen] = React.useState(false);
  const [activeFontFamily, setActiveFontFamily] = React.useState<SS4FontFamilyId>(SS4_DEFAULT_FONT_FAMILY);
  const [activeFontFamilyChosen, setActiveFontFamilyChosen] = React.useState(false);
  const [activeFontSize, setActiveFontSize] = React.useState<SS4FontSize>(SS4_DEFAULT_FONT_SIZE);
  const [activeFontSizeChosen, setActiveFontSizeChosen] = React.useState(false);
  const activeFormatsRef = React.useRef(activeFormats);
  const activeTypingFormatsRef = React.useRef(activeTypingFormats);
  const activeTextColorRef = React.useRef(activeTextColor);
  const activeTextColorChosenRef = React.useRef(activeTextColorChosen);
  const activeFontFamilyRef = React.useRef(activeFontFamily);
  const activeFontFamilyChosenRef = React.useRef(activeFontFamilyChosen);
  const activeFontSizeRef = React.useRef(activeFontSize);
  const activeFontSizeChosenRef = React.useRef(activeFontSizeChosen);
  const [textPalette, setTextPalette] = React.useState(SS4_TEXT_COLORS);
  const [textColorPickerOpen, setTextColorPickerOpen] = React.useState(false);
  const autrixRef = React.useRef<HTMLDivElement>(null);

  const [showInfo, setShowInfo] = React.useState(false);
  const [grokSaving, setGrokSaving] = React.useState(false);
  const [infoTab, setInfoTab] = React.useState<'members' | 'media' | 'files' | 'pinned' | 'search'>('members');
  const [convSearchQuery, setConvSearchQuery] = React.useState('');
  const { results: convSearchResults, searching: convSearching, hasMore: convSearchHasMore, error: convSearchError, loadMore: loadMoreConvSearch } = useMessageSearch<SSMessageSearchResult>(token, convSearchQuery, activeId, showInfo && infoTab === 'search');
  const [ssMediaItems, setSsMediaItems] = React.useState<Array<{ messageId: string; createdAt: string; attachment: SSAttachment }>>([]);
  const [ssFileItems, setSsFileItems] = React.useState<Array<{ messageId: string; createdAt: string; attachment: SSAttachment }>>([]);
  const [ssAttachmentsLoading, setSsAttachmentsLoading] = React.useState(false);
  const [ssAttachmentsRevision, setSsAttachmentsRevision] = React.useState(0);

  React.useEffect(() => {
    if (!showInfo || !activeId || !token) return;
    if (infoTab !== 'media' && infoTab !== 'files') return;
    let cancelled = false;
    setSsAttachmentsLoading(true);
    apiClient
      .get(`/api/supraspace/conversations/${activeId}/attachments`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { type: infoTab, limit: 60 },
      })
      .then((r) => {
        if (cancelled) return;
        const items = r.data?.data?.items || [];
        if (infoTab === 'media') setSsMediaItems(items); else setSsFileItems(items);
      })
      .catch(() => { if (!cancelled) { if (infoTab === 'media') setSsMediaItems([]); else setSsFileItems([]); } })
      .finally(() => { if (!cancelled) setSsAttachmentsLoading(false); });
    return () => { cancelled = true; };
  }, [showInfo, activeId, infoTab, token, ssAttachmentsRevision]);
  const [pinnedMsgIds, setPinnedMsgIds] = React.useState<Set<string>>(new Set());
  const [pinnedMessages, setPinnedMessages] = React.useState<SSMessage[]>([]);
  const [pinnedMessagesLoading, setPinnedMessagesLoading] = React.useState(false);
  const pinRequestIdsRef = React.useRef(new Set<string>());
  const [pinnedModalOpen, setPinnedModalOpen] = React.useState(false);
  const [unpinConfirmId, setUnpinConfirmId] = React.useState<string | null>(null);
  const [pinnedBannerOverrides, setPinnedBannerOverrides] = React.useState<Record<string, string[]>>({});
  const syncPinnedMessageIds = React.useCallback((messages: SSMessage[]) => {
    setPinnedMsgIds(prev => {
      const next = new Set(prev);
      messages.forEach(message => {
        if ((message.pinnedBy || []).length > 0) next.add(message._id);
        else next.delete(message._id);
      });
      return next;
    });
  }, []);
  const pinnedMessagesRequestRef = React.useRef(0);
  const fetchPinnedMessages = React.useCallback(async (conversationId: string) => {
    if (!token) return;
    const requestId = ++pinnedMessagesRequestRef.current;
    setPinnedMessagesLoading(true);
    try {
      const response = await apiClient.get(`/api/supraspace/conversations/${conversationId}/pinned-messages`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { limit: 250 },
      });
      if (requestId !== pinnedMessagesRequestRef.current) return;
      const items: SSMessage[] = response.data?.data?.items || [];
      setPinnedMessages(items);
      setPinnedMsgIds(new Set(items.map(message => message._id)));
    } catch {
      // Keep the last confirmed collection visible during a transient refresh failure.
    } finally {
      if (requestId === pinnedMessagesRequestRef.current) setPinnedMessagesLoading(false);
    }
  }, [token]);
  React.useEffect(() => {
    setPinnedMessages([]);
    setPinnedMsgIds(new Set());
    if (activeId) void fetchPinnedMessages(activeId);
  }, [activeId, fetchPinnedMessages]);
  const [editingGcName, setEditingGcName] = React.useState(false);
  const [gcNameInput, setGcNameInput] = React.useState('');
  const [gcEmojiInput, setGcEmojiInput] = React.useState('');
  const [emojiOpen, setEmojiOpen] = React.useState(false);
  const [mobileEmojiSearchOpen, setMobileEmojiSearchOpen] = React.useState(false);
  const emojiRef = React.useRef<HTMLDivElement>(null);
  const mobileEmojiRef = React.useRef<HTMLDivElement>(null);
  const mobileEmojiSheetRef = React.useRef<HTMLDivElement>(null);
  const [lightbox, setLightbox] = React.useState<(SS4MediaViewerItem & { gallery?: SS4MediaViewerItem[]; index?: number }) | null>(null);
  const [memberCard, setMemberCard] = React.useState<{ member: SSConversation['members'][number]; pos: { x: number; y: number } } | null>(null);
  const avatarFileRef = React.useRef<HTMLInputElement>(null);

  const [showArchived, setShowArchived] = React.useState(false);
  const [archiveRequest, setArchiveRequest] = React.useState(0);
  const [manageOpen, setManageOpen] = React.useState(false);
  const [themeOpen, setThemeOpen] = React.useState(false);
  const [appSettingsOpen, setAppSettingsOpen] = React.useState(false);
  const [pollOpen, setPollOpen] = React.useState(false);
  const [eventOpen, setEventOpen] = React.useState(false);
  const [gifOpen, setGifOpen] = React.useState(false);
  const [mobileAttachSheetOpen, setMobileAttachSheetOpen] = React.useState(false);
  const [mobileFilePickerOpen, setMobileFilePickerOpen] = React.useState(false);
  const [activeUsersOpen, setActiveUsersOpen] = React.useState(false);
  const [summarizeOpen, setSummarizeOpen] = React.useState(false);
  const [createMenuOpen, setCreateMenuOpen] = React.useState(false);
  const createMenuRef = React.useRef<HTMLDivElement>(null);
  const gifRef = React.useRef<HTMLDivElement>(null);
  const mobileAttachSheetRef = React.useRef<HTMLDivElement>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const { available: safetyAvailable } = useAppSafety();
  const [conversationSafety, setConversationSafety] = React.useState<{ conv: SSConversation; action: 'report' | 'block' } | null>(null);
  const [convMobileSheet, setConvMobileSheet] = React.useState<string | null>(null);
  const openConversationSafety = React.useCallback((conv: SSConversation, action: 'report' | 'block') => {
    setOpenConvMenuId(null);
    setConvMobileSheet(null);
    if (action === 'report') {
      const cached = msgs[conv._id] || [];
      const incoming = [...cached].reverse().find(message => message.sender?._id && message.sender._id !== uid && !message.isDeleted)
        || (conv.lastMessage && conv.lastMessage.sender?._id && conv.lastMessage.sender._id !== uid ? conv.lastMessage : null);
      if (!incoming?._id) {
        toast.error('Open this chat and report a message from this person.');
        return;
      }
    }
    setConversationSafety({ conv, action });
  }, [msgs, uid]);
  const [moveSpaceSheetConv, setMoveSpaceSheetConv] = React.useState<string | null>(null);
  const [deleteConfirmConv, setDeleteConfirmConv] = React.useState<SSConversation | null>(null);
  const convLongPressTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const [recording, setRecording] = React.useState(false);
  const [recSeconds, setRecSeconds] = React.useState(0);
  const recSecondsRef = React.useRef(0);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const recChunksRef = React.useRef<Blob[]>([]);
  const recTimerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const recStreamRef = React.useRef<MediaStream | null>(null);
  const recSendIntentRef = React.useRef<SupraSpaceVoiceRecordingIntent | null>(null);
  const recRequestRef = React.useRef(0);
  const recStartingRef = React.useRef(false);

  React.useEffect(() => {
    setRecording(false);
    return () => {
      recRequestRef.current += 1;
      recStartingRef.current = false;
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        setSupraSpaceVoiceRecordingSendIntent(recSendIntentRef.current, false);
        mediaRecorderRef.current.stop();
      }
      recStreamRef.current?.getTracks().forEach(track => track.stop());
    };
  }, [activeId]);

  const { results: msgResults, searching, hasMore: msgSearchHasMore, error: msgSearchError, loadMore: loadMoreMsgSearch } = useMessageSearch<SSMessageSearchResult>(token, q);
  // A search result can already be mounted in the current timeline. Keep a
  // render signal alongside the target ref so selecting it still runs the
  // reveal effect instead of only updating the ref.
  const [messageTargetRequest, setMessageTargetRequest] = React.useState(0);

  const endRef = React.useRef<HTMLDivElement>(null);
  const messageScrollRef = React.useRef<HTMLDivElement>(null);
  const pendingScrollRestoreRef = React.useRef<{ convId: string; scrollHeight: number; scrollTop: number } | null>(null);
  const forceScrollToBottomRef = React.useRef<string | null>(null);
  const openBottomLockUntilRef = React.useRef(0);
  const openBottomReleaseTimerRef = React.useRef<number | null>(null);
  const suppressAutoScrollOnceRef = React.useRef(false);
  const emptyHistoryRetryRef = React.useRef<Record<string, number>>({});
  const fileRef = React.useRef<HTMLInputElement>(null);
  const imageFileRef = React.useRef<HTMLInputElement>(null);
  const videoFileRef = React.useRef<HTMLInputElement>(null);
  const cameraFileRef = React.useRef<HTMLInputElement>(null);
  const fileInputId = React.useId();
  const imageInputId = React.useId();
  const videoInputId = React.useId();
  const cameraInputId = React.useId();
  const textareaRef = React.useRef<HTMLDivElement>(null);
  const composerDockRef = React.useRef<HTMLDivElement>(null);
  const composerCaretOffsetRef = React.useRef<number | null>(null);
  const composerSelectionRangeRef = React.useRef<Range | null>(null);
  const handleUploadFilesRef = React.useRef<((selected: File[]) => Promise<void>) | null>(null);
  const typingRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const composerMetricsTimerRef = React.useRef<number | null>(null);
  const msgsRef = React.useRef<Record<string, SSMessage[]>>({});
  const unreadBoundaryPendingCountsRef = React.useRef<Record<string, number>>({});
  const fetchSeqRef = React.useRef<Record<string, number>>({});
  const refreshFormatsRafRef = React.useRef<number | null>(null);
  const pendingNotificationTargetRef = React.useRef<{ conversationId: string; messageId?: string; query?: string } | null>(null);
  const notificationTargetFetchesRef = React.useRef(new Set<string>());
  const messageRevealCleanupRef = React.useRef<(() => void) | null>(null);
  const [messageTargetLoading, setMessageTargetLoading] = React.useState<string | null>(null);
  const composerDraftsRef = React.useRef<Record<string, string>>({});
  const previousComposerConversationRef = React.useRef<string | null>(null);
  const [composerDraftPreviews, setComposerDraftPreviews] = React.useState<Record<string, string>>({});
  React.useEffect(() => { msgsRef.current = msgs; }, [msgs]);

  const syncComposerText = React.useCallback((value: string, commitToState = false) => {
    inputTextRef.current = value;
    const hasText = Boolean(value.trim());
    setComposerHasText(prev => prev === hasText ? prev : hasText);
    if (commitToState) {
      if (composerMetricsTimerRef.current !== null) {
        window.clearTimeout(composerMetricsTimerRef.current);
        composerMetricsTimerRef.current = null;
      }
      composerMetrics.update(value);
      setInput(value);
      return;
    }
    if (composerMetricsTimerRef.current !== null) {
      window.clearTimeout(composerMetricsTimerRef.current);
    }
    composerMetricsTimerRef.current = window.setTimeout(() => {
      composerMetricsTimerRef.current = null;
      const latest = inputTextRef.current;
      composerMetrics.update(latest);
      const latestHasText = Boolean(latest.trim());
      setComposerHasText(prev => prev === latestHasText ? prev : latestHasText);
    }, 300);
  }, []);

  React.useEffect(() => () => {
    if (composerMetricsTimerRef.current !== null) {
      window.clearTimeout(composerMetricsTimerRef.current);
      composerMetricsTimerRef.current = null;
    }
  }, []);

  React.useLayoutEffect(() => {
    // Update before paint when the mobile toolbar or conversation changes so
    // the timeline never retains a former composer's height above the keyboard.
    if (!isIOSDevice || typeof document === 'undefined') return;
    const dock = composerDockRef.current;
    if (!dock) {
      document.documentElement.style.removeProperty('--ss4-composer-height');
      return;
    }
    const height = Math.ceil(dock.getBoundingClientRect().height || 76);
    document.documentElement.style.setProperty('--ss4-composer-height', `${height}px`);
  }, [isIOSDevice, activeId, showFormatBar]);

  React.useEffect(() => {
    // Companion to the --ss4-vvh/ss4-ios-keyboard-open effect above — same
    // isIOSDevice gating (not just standalone) so a plain iOS Safari tab's
    // message list gets the composer's REAL height instead of always
    // falling back to the CSS default (76px), which under-pads whenever the
    // composer is taller (reply preview, format bar, attached files).
    if (!isIOSDevice || typeof document === 'undefined') return;
    let raf = 0;
    let lastHeight = 0;
    const update = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const height = Math.ceil(composerDockRef.current?.getBoundingClientRect().height || 76);
        if (Math.abs(height - lastHeight) < 2) return;
        lastHeight = height;
        document.documentElement.style.setProperty('--ss4-composer-height', `${height}px`);
      });
    };
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (composerDockRef.current) observer?.observe(composerDockRef.current);
    window.addEventListener('resize', update);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener('resize', update);
      document.documentElement.style.removeProperty('--ss4-composer-height');
    };
  }, [isIOSDevice, activeId, replyTo, pendingFiles.length, pendingGif, recording]);

  React.useEffect(() => {
    inputTextRef.current = input;
    setComposerHasText(Boolean(input.trim()));
    composerMetrics.update(input);
  }, [input]);

  const setConversationDraft = React.useCallback((conversationId: string, value: string) => {
    const nextValue = clampSupraSpaceMessageText(value);
    if (nextValue.trim()) {
      composerDraftsRef.current[conversationId] = nextValue;
      setComposerDraftPreviews(prev => prev[conversationId] === nextValue ? prev : { ...prev, [conversationId]: nextValue });
    } else {
      delete composerDraftsRef.current[conversationId];
      setComposerDraftPreviews(prev => {
        if (!(conversationId in prev)) return prev;
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
    }
  }, []);

  React.useEffect(() => {
    const conversationId = activeIdRef.current;
    if (!conversationId) return;
    setConversationDraft(conversationId, inputTextRef.current);
  }, [input, setConversationDraft]);

  const pinMessageViewportToBottom = React.useCallback((conversationId = activeIdRef.current) => {
    if (conversationId && activeIdRef.current !== conversationId) return;
    const el = messageScrollRef.current;
    if (!el) return;
    // Every open-time correction must agree on one position. Switching between
    // the top of a tall media message and the timeline end as images/videos
    // load is what made attachment-heavy channels visibly jump up and down.
    el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
    setShowJumpToLatest(false);
  }, []);

  const scrollToLatest = React.useCallback((behavior: ScrollBehavior = 'smooth', conversationId = activeIdRef.current) => {
    messageRevealCleanupRef.current?.();
    pendingNotificationTargetRef.current = null;
    setMessageTargetLoading(null);
    suppressAutoScrollOnceRef.current = false;
    if (conversationId) forceScrollToBottomRef.current = conversationId;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (conversationId && activeIdRef.current !== conversationId) return;
        const el = messageScrollRef.current;
        if (!el) return;
        el.scrollTo({ top: el.scrollHeight, behavior });
        setShowJumpToLatest(false);
        if (Date.now() > openBottomLockUntilRef.current) {
          forceScrollToBottomRef.current = null;
        }
      });
    });
  }, []);

  const lockConversationOpenToBottom = React.useCallback((conversationId: string) => {
    if (openBottomReleaseTimerRef.current) window.clearTimeout(openBottomReleaseTimerRef.current);
    openBottomReleaseTimerRef.current = null;
    pendingScrollRestoreRef.current = null;
    suppressAutoScrollOnceRef.current = false;
    forceScrollToBottomRef.current = conversationId;
    openBottomLockUntilRef.current = Date.now() + SS4_OPEN_BOTTOM_STABILIZATION_MS;

    // Let React commit the selected timeline, then align it once. Subsequent
    // real geometry changes are batched by the ResizeObserver below.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (activeIdRef.current === conversationId) pinMessageViewportToBottom(conversationId);
      });
    });

    openBottomReleaseTimerRef.current = window.setTimeout(() => {
      if (activeIdRef.current === conversationId) {
        pinMessageViewportToBottom(conversationId);
      }
      if (forceScrollToBottomRef.current === conversationId) {
        forceScrollToBottomRef.current = null;
      }
      openBottomReleaseTimerRef.current = null;
    }, SS4_OPEN_BOTTOM_STABILIZATION_MS + 100);
  }, [pinMessageViewportToBottom]);

  const cancelOpenBottomLock = React.useCallback(() => {
    if (openBottomReleaseTimerRef.current) { window.clearTimeout(openBottomReleaseTimerRef.current); openBottomReleaseTimerRef.current = null; }
    forceScrollToBottomRef.current = null;
    openBottomLockUntilRef.current = 0;
  }, []);

  React.useEffect(() => {
    return () => {
      if (openBottomReleaseTimerRef.current) window.clearTimeout(openBottomReleaseTimerRef.current);
      openBottomReleaseTimerRef.current = null;
    };
  }, []);

  // @mention state
  const [mentionQuery, setMentionQuery] = React.useState<string | null>(null);
  const [mentionAnchor, setMentionAnchor] = React.useState<number>(-1);
  const [mentionIdx, setMentionIdx] = React.useState(0);

  const { socket, isConnected, presence, typing, joinConversation, leaveConversation, sendTypingStart, sendTypingStop, markRead, markAllRead } = useSupraSpaceRealtime();
  const { markAsRead: ctxMarkAsRead, markConversationRead: ctxMarkConversationRead, markConversationUnread: ctxMarkConversationUnread, archiveConversation: ctxArchiveConversation, spaces: ctxSpaces, refreshSpaces, conversations: ctxConversations, refreshConversations: ctxRefreshConvos, patchConversation: ctxPatchConversation, crmToken: sharedCrmToken, notifPrefs, setNotifPrefs, myFullName, myAvatar, messageTextSize } = useSupraSpaceMessenger();
  const saveNotificationPref = React.useCallback((conversationId: string, pref: { type: 'all' | 'main' | 'foryou' | 'none'; muted: boolean; muteUntil?: string | null }) => {
    const previousPref =
      notifPrefs[conversationId] ||
      convos.find(conv => conv._id === conversationId)?.notificationPreference ||
      { type: 'all' as const, muted: false };
    setNotifPrefs(prev => ({ ...prev, [conversationId]: pref }));
    setConvos(prev => prev.map(conv => conv._id === conversationId ? { ...conv, notificationPreference: pref } : conv));
    if (!token) return;
    apiClient.patch(`/api/supraspace/conversations/${conversationId}/notifications`, pref, {
      headers: { Authorization: `Bearer ${token}` },
      _skipAuthRefresh: true,
    } as AxiosRequestConfig & { _skipAuthRefresh?: boolean }).then((res) => {
      const saved = res.data?.data || pref;
      setNotifPrefs(prev => ({ ...prev, [conversationId]: saved }));
      setConvos(prev => prev.map(conv => conv._id === conversationId ? { ...conv, notificationPreference: saved } : conv));
    }).catch(() => {
      setNotifPrefs(prev => ({ ...prev, [conversationId]: previousPref }));
      setConvos(prev => prev.map(conv => conv._id === conversationId ? { ...conv, notificationPreference: previousPref } : conv));
      toast.error('Could not save notification settings');
    });
  }, [convos, notifPrefs, setNotifPrefs, token]);

  const activeConv = convos.find(c => c._id === activeId);
  const activeSourceMsgs = activeId ? msgs[activeId] : undefined;
  const activeMsgs = React.useMemo(
    () => visibleSupraSpaceMessages(activeSourceMsgs, blockedIds),
    [activeSourceMsgs, blockedIds],
  );
  const activeMediaGallery = React.useMemo<SS4MediaViewerItem[]>(() => activeMsgs.flatMap(message =>
    (message.attachments || []).flatMap((attachment, attachmentIndex) => {
      if (!isImageAttachment(attachment) && !isVideoAttachment(attachment)) return [];
      return [{
        id: `${message._id}:${attachmentIndex}`,
        src: getAttachmentMediaUrl(attachment),
        type: isVideoAttachment(attachment) ? 'video' as const : 'image' as const,
        name: attachment.originalName,
        mimeType: getAttachmentMimeType(attachment),
        poster: attachment.thumbnailUrl,
      }];
    }),
  ), [activeMsgs]);
  const activePinnedMsgs = React.useMemo(
    () => pinnedMessages.filter(message => !message.isDeleted),
    [pinnedMessages],
  );
  const pinnedBannerKey = activeId && uid ? `ss4-hidden-pinned-banner:${uid}:${activeId}` : '';
  const pinnedBannerOverride = pinnedBannerKey ? pinnedBannerOverrides[pinnedBannerKey] : undefined;
  const hiddenPinnedIds = React.useMemo(() => {
    if (pinnedBannerOverride) return pinnedBannerOverride;
    if (!pinnedBannerKey || typeof window === 'undefined') return [];
    try {
      const stored = JSON.parse(window.localStorage.getItem(pinnedBannerKey) || '[]');
      return Array.isArray(stored) ? stored.map(String) : [];
    } catch {
      return [];
    }
  }, [pinnedBannerKey, pinnedBannerOverride]);
  const pinnedBannerHidden = activePinnedMsgs.length > 0 && activePinnedMsgs.every(message => hiddenPinnedIds.includes(message._id));
  const setPinnedBannerHidden = React.useCallback((hidden: boolean) => {
    if (!pinnedBannerKey) return;
    const ids = hidden ? activePinnedMsgs.map(message => message._id) : [];
    setPinnedBannerOverrides(prev => ({ ...prev, [pinnedBannerKey]: ids }));
    try {
      if (hidden) window.localStorage.setItem(pinnedBannerKey, JSON.stringify(ids));
      else window.localStorage.removeItem(pinnedBannerKey);
    } catch {
      return;
    }
  }, [pinnedBannerKey, activePinnedMsgs]);
  const activeMsgStatus = activeId ? (msgFetchState[activeId] || 'idle') : 'idle';
  const activeConvHasHistorySignal = Boolean(activeConv?.lastMessage || activeConv?.lastMessageAt);
  const msgSeenByMembers = React.useMemo(() => {
    const freshAvatar: Record<string, string | undefined> = {};
    const freshName: Record<string, string | undefined> = {};
    activeMsgs.forEach(m => {
      if (m.sender?._id && !freshAvatar[m.sender._id]) {
        freshAvatar[m.sender._id] = m.sender.avatar || undefined;
        freshName[m.sender._id] = m.sender.fullName;
      }
    });
    const lastSeen = getSupraSpaceLatestReadReceiptMessageIds(activeMsgs, uid);
    const result: Record<string, { _id: string; fullName: string; avatar?: string }[]> = {};
    (activeConv ? safeMembers(activeConv) : []).forEach(member => {
      if (member._id === uid) return;
      const lastMsgId = lastSeen[String(member._id)];
      if (lastMsgId) {
        if (!result[lastMsgId]) result[lastMsgId] = [];
        result[lastMsgId].push({
          ...member,
          avatar: freshAvatar[member._id] ?? member.avatar,
          fullName: freshName[member._id] ?? member.fullName,
        });
      }
    });
    return result;
  }, [activeMsgs, activeConv, uid]);
  const isAdmin = !!(activeConv && (
    activeConv.members.some(member => member._id === uid && member.role === 'admin') ||
    (activeConv.admins || []).map(String).includes(uid) ||
    String(activeConv.createdBy) === uid
  ));
  const hasLeftChannel = !!(activeConv?.type === 'group' && (activeConv.leftBy || []).map(String).includes(uid));
  const isArchivedActiveConv = !!activeConv && (activeConv.archivedBy || []).map(String).includes(uid);
  const isReportGroup = /^DayPulse Reports$/i.test(activeConv?.name || '');
  const isShiftAlertsGroup = /^Shift Alerts$/i.test(activeConv?.name || '');

  const isPinnedConv = React.useCallback((c: SSConversation) => (c.pinnedBy || []).map(String).includes(uid), [uid]);
  const isArchivedConv = React.useCallback((c: SSConversation) => (c.archivedBy || []).map(String).includes(uid), [uid]);

  const nameMap = React.useMemo(() => {
    const m: Record<string, string> = { [uid]: 'You' };
    allUsers.forEach(u => { m[u._id] = u.fullName; });
    convos.forEach(c => c.members.forEach(mem => { if (!m[mem._id]) m[mem._id] = mem.fullName; }));
    return m;
  }, [allUsers, convos, uid]);
  const nameFor = React.useCallback((id: string) => nameMap[id] || 'Someone', [nameMap]);

  const patchConv = React.useCallback((id: string, patch: Partial<SSConversation> | ((c: SSConversation) => SSConversation)) => {
    setConvos(p => p.map(c => c._id === id ? (typeof patch === 'function' ? patch(c) : { ...c, ...patch }) : c));
  }, []);
  const patchMsg = React.useCallback((convId: string, msgId: string, patch: Partial<SSMessage>) => {
    setMsgs(p => ({ ...p, [convId]: (p[convId] || []).map(m => m._id === msgId ? { ...m, ...patch } : m) }));
  }, []);

  const showUploadNotice = React.useCallback((kind: 'success' | 'error' | 'info', text: string) => {
    if (uploadNoticeTimerRef.current) clearTimeout(uploadNoticeTimerRef.current);
    setUploadNotice({ kind, text });
    uploadNoticeTimerRef.current = setTimeout(() => setUploadNotice(null), 3500);
  }, []);
  const showMessageLimitNotice = React.useCallback(() => {
    showUploadNotice('error', SS4_MESSAGE_LIMIT_ERROR);
  }, [showUploadNotice]);
  const handleThreadReportAction = React.useCallback(async (format: ThreadReportAction) => {
    if (!activeConv || !token) return;
    setThreadReportWorking(format);
    try {
      const res = await apiClient.get(`/api/supraspace/conversations/${activeConv._id}/thread-report`, {
        params: { date: threadReportDate },
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = res.data?.data || {};
      const messages = Array.isArray(data.messages) ? data.messages as SSMessage[] : [];
      const report = buildSS4ThreadReportDocument(activeConv, uid, data.date || threadReportDate, messages, Boolean(data.truncated));
      const baseFilename = getSS4ThreadReportBaseFilename(activeConv, uid, data.date || threadReportDate);
      if (format === 'pdf') await downloadSS4ThreadReportPdf(report, `${baseFilename}.pdf`);
      else if (format === 'docx') await downloadSS4ThreadReportDocx(report, `${baseFilename}.docx`);
      else {
        if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
        await navigator.clipboard.writeText(buildSS4ThreadReportText(report));
      }
      setThreadReportOpen(false);
      const action = format === 'copy' ? 'copied' : 'downloaded';
      toast.success(messages.length === 1 ? `Thread report ${action} with 1 message.` : `Thread report ${action} with ${messages.length} messages.`);
    } catch (error) {
      showUploadNotice('error', getErrorMessage(error, format === 'copy' ? 'Could not copy thread report.' : 'Could not download thread report.'));
    } finally {
      setThreadReportWorking(null);
    }
  }, [activeConv, threadReportDate, token, uid, showUploadNotice]);
  const me = myProfile;

  React.useEffect(() => {
    if (!uid || convos.length === 0) return;
    if (cacheWriteTimerRef.current) clearTimeout(cacheWriteTimerRef.current);
    cacheWriteTimerRef.current = setTimeout(() => {
      cacheWriteTimerRef.current = null;
      void writeSupraSpaceCache({
        userId: uid,
        activeConversationId: activeId,
        conversations: convos,
        messages: msgs,
        hasMore,
        myProfile: myProfile
          ? {
            _id: myProfile._id,
            fullName: myProfile.fullName,
            username: myProfile.username,
            avatar: myProfile.avatar,
            role: myProfile.role,
          }
          : undefined,
        allUsers: allUsers.map(user => ({
          _id: user._id,
          fullName: user.fullName,
          username: user.username,
          avatar: user.avatar,
          role: user.role,
        })),
        updatedAt: Date.now(),
      });
    }, 700);
    return () => {
      if (cacheWriteTimerRef.current) clearTimeout(cacheWriteTimerRef.current);
    };
  }, [activeId, allUsers, convos, hasMore, msgs, myProfile, uid]);

  const appendMessageLocal = React.useCallback((conversationId: string, message: SSMessage) => {
    markConversationActivity(conversationId);
    if (conversationId === activeIdRef.current && message.attachments?.length) {
      setSsAttachmentsRevision(revision => revision + 1);
    }
    const alreadyLoaded = conversationId in msgsRef.current;
    if (alreadyLoaded) {
      setMsgs(p => {
        const ex = p[conversationId] || [];
        const next = reconcileMessage(ex, message);
        return next === ex ? p : { ...p, [conversationId]: next };
      });
      setMsgFetchState(p => ({ ...p, [conversationId]: 'loaded' }));
    }
    setConvos(p => sortSupraSpaceConversations(p.map(c => {
      if (c._id !== conversationId) return c;
      const isIncomingUnread = message.sender?._id !== uid && !message.readBy?.includes(uid) && conversationId !== activeIdRef.current;
      const isIncomingMention = message.sender?._id !== uid && contentMentionsUser(message.content, me?.fullName, me?.username, uid, mentionGroups);
      const isIncomingUnreadMention = isIncomingUnread && isIncomingMention;
      return {
        ...c,
        lastMessage: message,
        lastMessageAt: message.createdAt,
        unreadCount: isIncomingUnread ? (c.unreadCount || 0) + 1 : 0,
        mentionCount: isIncomingMention ? (c.mentionCount || 0) + 1 : c.mentionCount || 0,
        unreadMentionCount: isIncomingUnreadMention ? (c.unreadMentionCount || 0) + 1 : (conversationId === activeIdRef.current ? 0 : c.unreadMentionCount || 0),
      };
    }), uid));
  }, [uid, me?.fullName, me?.username, markConversationActivity, mentionGroups]);

  const replaceMessageLocal = React.useCallback((conversationId: string, tempId: string, message: SSMessage) => {
    if (conversationId === activeIdRef.current && message.attachments?.length) {
      setSsAttachmentsRevision(revision => revision + 1);
    }
    setMsgs(p => {
      const ex = p[conversationId] || [];
      if (tempId === message._id) {
        return { ...p, [conversationId]: ex.map(item => item._id === tempId ? message : item) };
      }
      if (ex.find(m => m._id === message._id)) return { ...p, [conversationId]: ex.filter(m => m._id !== tempId) };
      return { ...p, [conversationId]: ex.map(m => m._id === tempId ? message : m) };
    });
    setConvos(p => sortSupraSpaceConversations(p.map(c => c._id === conversationId && c.lastMessage?._id === tempId
      ? { ...c, lastMessage: message, lastMessageAt: message.createdAt }
      : c
    ), uid));
  }, [uid]);

  const removeMessageLocal = React.useCallback((conversationId: string, messageId: string) => {
    setMsgs(p => ({ ...p, [conversationId]: (p[conversationId] || []).filter(m => m._id !== messageId) }));
    setConvos(p => p.map(c => c._id === conversationId && c.lastMessage?._id === messageId
      ? { ...c, lastMessage: undefined, lastMessageAt: undefined }
      : c
    ));
  }, []);

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  const tokenRef = React.useRef(token);
  React.useEffect(() => { tokenRef.current = token; }, [token]);
  const convosRef = React.useRef<SSConversation[]>([]);
  React.useEffect(() => { convosRef.current = convos; }, [convos]);
  const conversationsOffsetRef = React.useRef(0);
  React.useEffect(() => { conversationsOffsetRef.current = conversationsOffset; }, [conversationsOffset]);
  const hasMoreConversationsRef = React.useRef(false);
  React.useEffect(() => { hasMoreConversationsRef.current = hasMoreConversations; }, [hasMoreConversations]);
  const msgFetchStateRef = React.useRef(msgFetchState);
  React.useEffect(() => { msgFetchStateRef.current = msgFetchState; }, [msgFetchState]);

  const initDoneRef = React.useRef(false);
  const resumeRefreshTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const joinedConversationIdsRef = React.useRef<Set<string>>(new Set());
  const convosFetchInFlightRef = React.useRef(false);
  const convosLoadMoreInFlightRef = React.useRef(false);
  const cacheHydratedRef = React.useRef(false);
  const cacheWriteTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const ctxRefreshConvosRef = React.useRef(ctxRefreshConvos);
  React.useEffect(() => { ctxRefreshConvosRef.current = ctxRefreshConvos; }, [ctxRefreshConvos]);

  const fetchConversationMessages = React.useCallback(async (
    conversationId: string,
    options: { force?: boolean; silent?: boolean; scrollToBottom?: boolean; revalidate?: boolean; markReadAfterSnapshot?: boolean } = {},
  ) => {
    const t = tokenRef.current;
    if (!conversationId || !t) return false;

    if (!options.force && !options.revalidate && conversationId in msgsRef.current) return true;

    const prevStatus = msgFetchStateRef.current[conversationId];
    if (prevStatus === 'loading' && options.silent) return false;

    if (!options.silent) setLoadingMsgs(true);
    setMsgFetchState(p => ({ ...p, [conversationId]: 'loading' }));

    const mySeq = (fetchSeqRef.current[conversationId] = (fetchSeqRef.current[conversationId] || 0) + 1);
    if (options.markReadAfterSnapshot && unreadBoundaryPendingCountsRef.current[conversationId] === undefined) {
      unreadBoundaryPendingCountsRef.current[conversationId] = convosRef.current.find(conversation => conversation._id === conversationId)?.unreadCount || 0;
      setUnreadBoundaryMessageIds(previous => {
        if (!previous[conversationId]) return previous;
        const next = { ...previous };
        delete next[conversationId];
        return next;
      });
    }

    try {
      const r = await apiClient.get(`/api/supraspace/conversations/${conversationId}/messages`, {
        headers: { Authorization: `Bearer ${t}` },
        params: { limit: SS4_MESSAGE_PAGE_SIZE },
      });
      if (fetchSeqRef.current[conversationId] !== mySeq) return false;
      const d: SSMessage[] = r.data?.data || [];
      syncPinnedMessageIds(d);
      const conv = convosRef.current.find(c => c._id === conversationId);
      const hasHistorySignal = Boolean(conv?.lastMessage || conv?.lastMessageAt);
      const rejectSuspiciousEmpty = d.length === 0 && hasHistorySignal;

      setMsgs(p => {
        if (rejectSuspiciousEmpty) return p;
        const nextMessages = mergeMessages(p[conversationId] || [], d);
        const expectedUnreadCount = unreadBoundaryPendingCountsRef.current[conversationId];
        const unreadBoundaryMessageId = findSupraSpaceUnreadBoundary(nextMessages, uid, expectedUnreadCount);
        if (unreadBoundaryMessageId) {
          delete unreadBoundaryPendingCountsRef.current[conversationId];
          setUnreadBoundaryMessageIds(previous => previous[conversationId] === unreadBoundaryMessageId
            ? previous
            : { ...previous, [conversationId]: unreadBoundaryMessageId });
        }
        return { ...p, [conversationId]: nextMessages };
      });
      setHasMore(p => ({ ...p, [conversationId]: d.length === SS4_MESSAGE_PAGE_SIZE }));
      setMsgFetchState(p => ({
        ...p,
        [conversationId]: rejectSuspiciousEmpty ? 'stale' : 'loaded',
      }));
      if (!rejectSuspiciousEmpty) {
        emptyHistoryRetryRef.current[conversationId] = 0;
        if (options.scrollToBottom) forceScrollToBottomRef.current = conversationId;
        if (options.markReadAfterSnapshot && activeIdRef.current === conversationId) {
          markRead(conversationId);
          markConversationActivity(conversationId);
          ctxMarkAsRead(conversationId);
          setConvos(previous => previous.map(conversation => {
            if (conversation._id !== conversationId || !conversation.lastMessage) return conversation;
            const readBy = conversation.lastMessage.readBy || [];
            if (readBy.includes(uid)) return { ...conversation, unreadCount: 0, unreadMentionCount: 0 };
            return { ...conversation, unreadCount: 0, unreadMentionCount: 0, lastMessage: { ...conversation.lastMessage, readBy: [...readBy, uid] } };
          }));
        }
      } else {
        const retries = emptyHistoryRetryRef.current[conversationId] || 0;
        if (retries < 2) {
          emptyHistoryRetryRef.current[conversationId] = retries + 1;
          window.setTimeout(() => {
            fetchConversationMessages(conversationId, {
              force: true,
              silent: true,
              scrollToBottom: options.scrollToBottom,
            });
          }, 450 * (retries + 1));
        }
      }
      return !rejectSuspiciousEmpty;
    } catch {
      setMsgFetchState(p => ({ ...p, [conversationId]: 'error' }));
      return false;
    } finally {
      if (!options.silent) setLoadingMsgs(false);
    }
  }, [ctxMarkAsRead, markRead, syncPinnedMessageIds, uid]);

  const openConversation = React.useCallback((conversationId: string | null) => {
    if (!conversationId) return;
    pendingScrollRestoreRef.current = null;
    forceScrollToBottomRef.current = conversationId;
    suppressAutoScrollOnceRef.current = false;
    setShowJumpToLatest(false);
    setShowInfo(false);
    setQ('');
    setMobileSearchOpen(false);
    activeIdRef.current = conversationId;
    setStoredSupraSpaceConversationId(conversationId, uid);
    setActiveId(conversationId);
    setManualUnread(p => { if (!p.has(conversationId)) return p; const n = new Set(p); n.delete(conversationId); return n; });
    unreadBoundaryPendingCountsRef.current[conversationId] = convosRef.current.find(conversation => conversation._id === conversationId)?.unreadCount || 0;
    setUnreadBoundaryMessageIds(previous => {
      if (!previous[conversationId]) return previous;
      const next = { ...previous };
      delete next[conversationId];
      return next;
    });

    lockConversationOpenToBottom(conversationId);
  }, [lockConversationOpenToBottom, uid]);

  const refreshConvos = React.useCallback(() => {
    const t = tokenRef.current;
    if (!t || !initDoneRef.current || convosFetchInFlightRef.current) return;
    convosFetchInFlightRef.current = true;
    const activityRevisionAtRequestStart = conversationActivityRevisionRef.current;
    ctxRefreshConvosRef.current();
    apiClient
      .get('/api/supraspace/conversations', {
        headers: { Authorization: `Bearer ${t}` },
        params: { limit: conversationPageSize, offset: 0 },
      })
      .then(r => {
        const parsed = readSupraSpaceConversationPayload(r.data?.data);
        const fresh = parsed.conversations;
        setHasMoreConversations(parsed.hasMore);
        setConversationsOffset(parsed.nextOffset);
        hasMoreConversationsRef.current = parsed.hasMore;
        conversationsOffsetRef.current = parsed.nextOffset;
        setConvos(prev => {
          const currentById = new Map(prev.map(conversation => [conversation._id, conversation]));
          const freshWithPostRequestActivity = fresh.map(snapshot => {
            const current = currentById.get(snapshot._id);
            const currentActivityRevision = conversationActivityRevisionByIdRef.current.get(snapshot._id) || 0;
            if (!current || currentActivityRevision <= activityRevisionAtRequestStart) return snapshot;

            // Keep socket/local activity that arrived after this request
            // started, while accepting the response's authoritative metadata.
            return {
              ...snapshot,
              lastMessage: current.lastMessage,
              lastMessageAt: current.lastMessageAt,
              lastReaction: current.lastReaction,
              unreadCount: current.unreadCount,
              mentionCount: current.mentionCount,
              unreadMentionCount: current.unreadMentionCount,
            };
          });
          const freshIds = new Set(fresh.map(c => c._id));
          const localOnly = prev.filter(c => !freshIds.has(c._id));
          return mergeSupraSpaceConversations(freshWithPostRequestActivity, localOnly, uid);
        });
      })
      .catch(() => { })
      .finally(() => { convosFetchInFlightRef.current = false; });
  }, [conversationPageSize, uid]);

  const loadMoreConversations = React.useCallback(async () => {
    const t = tokenRef.current;
    if (!t || convosLoadMoreInFlightRef.current || !hasMoreConversationsRef.current) return;
    const offset = conversationsOffsetRef.current;
    convosLoadMoreInFlightRef.current = true;
    setLoadingMoreConversations(true);
    try {
      const r = await apiClient.get('/api/supraspace/conversations', {
        headers: { Authorization: `Bearer ${t}` },
        params: { limit: conversationPageSize, offset },
      });
      const parsed = readSupraSpaceConversationPayload(r.data?.data);
      setHasMoreConversations(parsed.hasMore);
      setConversationsOffset(parsed.nextOffset);
      hasMoreConversationsRef.current = parsed.hasMore;
      conversationsOffsetRef.current = parsed.nextOffset;
      setConvos(prev => mergeSupraSpaceConversations(prev, parsed.conversations, uid));
    } catch {
    } finally {
      convosLoadMoreInFlightRef.current = false;
      setLoadingMoreConversations(false);
    }
  }, [conversationPageSize, uid]);

  const handleConversationListScroll = React.useCallback((event: React.UIEvent<HTMLDivElement>) => {
    if (q.trim().length >= 2 || loadingMoreConversations || !hasMoreConversationsRef.current) return;
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 260) loadMoreConversations();
  }, [loadMoreConversations, loadingMoreConversations, q]);

  const refreshAfterResume = React.useCallback((delay = 350) => {
    if (resumeRefreshTimerRef.current) clearTimeout(resumeRefreshTimerRef.current);
    resumeRefreshTimerRef.current = setTimeout(() => {
      resumeRefreshTimerRef.current = null;
      refreshConvos();
      if (activeIdRef.current) {
        fetchConversationMessages(activeIdRef.current, { force: true, silent: true });
      }
    }, delay);
  }, [refreshConvos, fetchConversationMessages]);

  React.useEffect(() => {
    if (!ctxConversations.length) return;
    setConvos(prev => {
      const sharedById = new Map(ctxConversations.map(conversation => [conversation._id, conversation]));
      const synced = prev.map(conversation => {
        const shared = sharedById.get(conversation._id);
        if (!shared) return conversation;

        // Keep page-only detail (wallpaper, loaded history, local ordering),
        // but take list/realtime state from the one Messenger store used by
        // Mini Space. This stops the two chat lists from independently
        // deciding unread, archive, preview, membership, and ordering state.
        return {
          ...conversation,
          members: shared.members || conversation.members,
          archivedBy: shared.archivedBy || [],
          leftBy: shared.leftBy || [],
          pinnedBy: shared.pinnedBy || [],
          spaceId: shared.spaceId ?? null,
          manualUnread: shared.manualUnread,
          unreadCount: shared.unreadCount,
          unreadMentionCount: shared.unreadMentionCount,
          mentionCount: shared.mentionCount,
          // A null value from the shared store is meaningful (for example,
          // after a message is deleted), so only retain page-local data when
          // the shared field was actually omitted.
          lastMessage: shared.lastMessage === undefined ? conversation.lastMessage : shared.lastMessage,
          lastMessageAt: shared.lastMessageAt === undefined ? conversation.lastMessageAt : shared.lastMessageAt,
          lastReaction: shared.lastReaction === undefined ? conversation.lastReaction : shared.lastReaction,
          grokEnabled: shared.grokEnabled === undefined ? conversation.grokEnabled : shared.grokEnabled,
          canToggleGrok: shared.canToggleGrok === undefined ? conversation.canToggleGrok : shared.canToggleGrok,
            notificationPreference: shared.notificationPreference === undefined
              ? conversation.notificationPreference
              : shared.notificationPreference,
        } as SSConversation;
      });
      const knownIds = new Set(prev.map(conversation => conversation._id));
      const missing = ctxConversations.filter(conversation => !knownIds.has(conversation._id));
      if (!missing.length) return sortSupraSpaceConversations(synced, uid);
      return [
        ...synced,
        ...missing.map(c => ({
          ...c,
          admins: c.admins || [],
          theme: { accent: c.theme?.accent ?? null, bubble: null, wallpaper: null, emoji: null },
        } as unknown as SSConversation)),
      ].sort((a, b) => supraSpaceConversationActivityAt(b, uid) - supraSpaceConversationActivityAt(a, uid));
    });
  }, [ctxConversations, uid]);

  const hydrateSupraSpaceCache = React.useCallback(async (cachedUserId: string, restoreActiveConversation = true) => {
    if (!cachedUserId || cacheHydratedRef.current) return false;
    const cached = await readSupraSpaceCache(cachedUserId);
    if (!cached || !cached.conversations.length) return false;

    const cachedMessages = cached.messages || {};
    const cachedStatuses = Object.keys(cachedMessages).reduce<Record<string, 'loaded'>>((acc, id) => {
      acc[id] = 'loaded';
      return acc;
    }, {});
    const cachedProfile = cached.myProfile as CrmUser | undefined;
    const cachedUsers = (cached.allUsers || []) as CrmUser[];
    const cachedActiveId = cached.activeConversationId && cached.conversations.some(c => c._id === cached.activeConversationId)
      ? cached.activeConversationId
      : null;

    cacheHydratedRef.current = true;
    convosRef.current = cached.conversations;
    msgsRef.current = cachedMessages;
    msgFetchStateRef.current = cachedStatuses;
    setUid(cachedProfile?._id || cached.userId);
    if (cachedProfile?._id) setMyProfile(cachedProfile);
    setConvos(cached.conversations);
    setMsgs(cachedMessages);
    setHasMore(cached.hasMore || {});
    setHasMoreConversations(false);
    setConversationsOffset(cached.conversations.length);
    hasMoreConversationsRef.current = false;
    conversationsOffsetRef.current = cached.conversations.length;
    setMsgFetchState(cachedStatuses);
    if (cachedUsers.length) setAllUsers(cachedUsers);
    setInitialConversationsLoading(false);
    if (restoreActiveConversation && cachedActiveId) {
      activeIdRef.current = cachedActiveId;
      forceScrollToBottomRef.current = cachedActiveId;
      setActiveId(cachedActiveId);
    }
    setLoading(false);
    initDoneRef.current = true;
    return true;
  }, []);

  React.useEffect(() => {
    (async () => {
      // The page and Mini Space must begin with the same provider-owned CRM
      // token. Booting a second token flow here could race AuthProvider on an
      // iPhone PWA cold start, then treat that transient race as a logout.
      if (!authLoaded) return;
      // AuthProvider deliberately keeps a session indeterminate during an
      // offline, rate-limited, or 5xx refresh retry. Mirror that guarantee in
      // the standalone PWA instead of redirecting during the retry window.
      if (!authSignedIn && !authIndeterminate) {
        const isSupraSpaceSubdomain = typeof window !== 'undefined' && window.location.hostname === SUPRASPACE_SUBDOMAIN;
        const returnTo = isSupraSpaceSubdomain ? `${window.location.origin}/` : '/crm/supra-space';
        router.replace(`/sign-in?redirect_url=${encodeURIComponent(returnTo)}`);
        return;
      }
      if (!sharedCrmToken) {
        // Token recovery can briefly clear the shared holder. The timeout
        // effect below releases the loader if no token arrives.
        return;
      }
      setInitFailed(false);
      const t = sharedCrmToken;
      tokenRef.current = t;
      setToken(t);
      setInitialConversationsReady(false);
      setInitialConversationsLoading(true);
      const cachedUserId = getSupraSpaceCacheUserIdFromToken(t);
      const initialUrlParams = new URLSearchParams(window.location.search);
      const initialConversationTargetId = (
        initialUrlParams.get('conversationId')
        || initialUrlParams.get('convId')
        || ''
      ).trim();
      const hasInitialConversationTarget = Boolean(
        initialConversationTargetId
        || initialUrlParams.get('userId'),
      );
      const allowSavedConversationRestore = !hasInitialConversationTarget && !isMobileSupraSpaceViewport() && !isRunningAsSupraSpaceStandalone();
      const hydratedFromCache = cachedUserId ? await hydrateSupraSpaceCache(cachedUserId, allowSavedConversationRestore) : false;
      const releaseInitialShell = () => {
        if (initDoneRef.current) return;
        setLoading(false);
        initDoneRef.current = true;
      };

      try {
        const me = await apiClient.get('/api/crm/me', { headers: { Authorization: `Bearer ${t}` } });
        const myData = (me.data?.data || me.data) as CrmUser;
        setUid(myData._id);
        setMyProfile(myData);
        apiClient
          .get('/api/supraspace/users', { headers: { Authorization: `Bearer ${t}` } })
          .then(us => setAllUsers(us.data?.data || []))
          .catch(() => setAllUsers([]));

        if (!hasInitialConversationTarget && !hydratedFromCache) releaseInitialShell();

        convosFetchInFlightRef.current = true;
        const cv = await apiClient.get('/api/supraspace/conversations', {
          headers: { Authorization: `Bearer ${t}` },
          params: {
            limit: conversationPageSize,
            offset: 0,
            ...(initialConversationTargetId ? { includeConversationId: initialConversationTargetId } : {}),
          },
        });
        const parsedConvos = readSupraSpaceConversationPayload(cv.data?.data);
        const fetchedConvos = parsedConvos.conversations;
        const availableConvos = mergeSupraSpaceConversations(fetchedConvos, convosRef.current, myData._id);
        convosRef.current = availableConvos;
        setConvos(availableConvos);
        setHasMoreConversations(parsedConvos.hasMore);
        setConversationsOffset(parsedConvos.nextOffset);
        hasMoreConversationsRef.current = parsedConvos.hasMore;
        conversationsOffsetRef.current = parsedConvos.nextOffset;

        const urlParams = new URLSearchParams(window.location.search);
        let openedInitialConversation = false;
        const openFetchedConversation = (conversationId?: string | null, messageId?: string | null) => {
          const id = (conversationId || '').trim();
          if (!id || !availableConvos.some(c => c._id === id)) return false;
          if (messageId !== undefined) {
            pendingNotificationTargetRef.current = { conversationId: id, messageId: messageId || undefined };
          }
          openConversation(id);
          setStoredSupraSpaceConversationId(id, myData._id);
          openedInitialConversation = true;
          return true;
        };
        const pendingNotificationConversationId = urlParams.get('conversationId');
        const pendingNotificationMessageId = urlParams.get('messageId');
        if (openFetchedConversation(pendingNotificationConversationId, pendingNotificationMessageId)) {
          clearSupraSpaceConversationParam('conversationId', 'messageId', 'convId');
        }

        const pendingRouteConversationId = urlParams.get('convId');
        if (!openedInitialConversation && pendingRouteConversationId) {
          const openedRouteConversation = openFetchedConversation(pendingRouteConversationId);
          handledRouteConversationIdRef.current = pendingRouteConversationId;
          clearSupraSpaceConversationParam();
          if (!openedRouteConversation) clearStoredSupraSpaceConversationId(pendingRouteConversationId, myData._id);
        }

        const pendingUserId = urlParams.get('userId');
        if (pendingUserId) {
          handledRouteUserIdRef.current = pendingUserId;
          try {
            const dmRes = await apiClient.post(
              '/api/supraspace/conversations/direct',
              { targetUserId: pendingUserId },
              { headers: { Authorization: `Bearer ${t}` } }
            );
            const c = dmRes.data?.data;
            if (c) {
              setConvos((p) => (p.find((x) => x._id === c._id) ? p : [c, ...p]));
              openConversation(c._id);
              setStoredSupraSpaceConversationId(c._id, myData._id);
              openedInitialConversation = true;
              router.replace('/crm/supra-space', { scroll: false });
            }
          } catch (dmErr: unknown) {
            console.error('[SupraSpace] Auto-open DM failed during init:', dmErr);
            toast.error(getErrorMessage(dmErr, 'Could not open conversation'));
          }
        }

        if (!openedInitialConversation && allowSavedConversationRestore && hydratedFromCache && activeIdRef.current) {
          openedInitialConversation = true;
        }

        if (!openedInitialConversation && allowSavedConversationRestore) {
          const rememberedConversationId = getStoredSupraSpaceConversationId(myData._id);
          if (rememberedConversationId) {
            const restored = openFetchedConversation(rememberedConversationId);
            if (!restored) clearStoredSupraSpaceConversationId(rememberedConversationId, myData._id);
          }
        }
      } catch (err: unknown) {
        if (isAxiosError(err) && err.response?.status === 401) {
          // This is a Space-token problem, not proof that the main login is
          // gone. Recover once through the shared CRM token store.
          const recovered = await recoverCrmToken(t);
          if (recovered && recovered !== t) return;
          setInitFailed(true);
        }
      }
      finally {
        convosFetchInFlightRef.current = false;
        setInitialConversationsLoading(false);
        setInitialConversationsReady(true);
        releaseInitialShell();
      }
    })();
  }, [authIndeterminate, authLoaded, authSignedIn, router, sharedCrmToken]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    if (!authLoaded || authIndeterminate || !authSignedIn || sharedCrmToken) return;
    const timer = window.setTimeout(() => {
      setInitFailed(true);
      setLoading(false);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [authIndeterminate, authLoaded, authSignedIn, sharedCrmToken]);

  React.useEffect(() => {
    if (loading) return;
    const onFocus = () => refreshAfterResume();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loading, refreshAfterResume]);

  React.useEffect(() => {
    if (loading) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      refreshAfterResume();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [loading, refreshAfterResume]);

  React.useEffect(() => {
    if (!socket) return;
    const onReconnect = () => refreshAfterResume(120);
    socket.on('connect', onReconnect);
    return () => { socket.off('connect', onReconnect); };
  }, [socket, refreshAfterResume]);

  React.useEffect(() => () => {
    if (uploadNoticeTimerRef.current) clearTimeout(uploadNoticeTimerRef.current);
    if (resumeRefreshTimerRef.current) clearTimeout(resumeRefreshTimerRef.current);
    if (cacheWriteTimerRef.current) clearTimeout(cacheWriteTimerRef.current);
    localAttachmentPreviewUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
    localAttachmentPreviewUrlsRef.current.clear();
  }, []);

  const routeConversationId = searchParams.get('convId');
  const notificationConversationId = searchParams.get('conversationId');
  const notificationMessageId = searchParams.get('messageId');
  React.useEffect(() => {
    const notificationId = (notificationConversationId || '').trim();
    const id = notificationId || (routeConversationId || '').trim();
    const messageId = notificationId ? (notificationMessageId || '').trim() : '';
    const routeKey = `${notificationId ? 'notification' : 'conversation'}:${id}:${messageId}`;
    if (loading || !initialConversationsReady || !id || handledRouteConversationIdRef.current === routeKey) return;

    const openRouteTarget = (availableConvos: SSConversation[]) => {
      if (!availableConvos.some(c => c._id === id)) return false;
      handledRouteConversationIdRef.current = routeKey;
      if (notificationId) {
        pendingNotificationTargetRef.current = { conversationId: id, messageId: messageId || undefined };
      }
      openConversation(id);
      clearSupraSpaceConversationParam('conversationId', 'messageId', 'convId');
      return true;
    };

    if (openRouteTarget(convos)) return;

    const t = tokenRef.current;
    if (!t) return;
    let cancelled = false;
    handledRouteConversationIdRef.current = routeKey;

    apiClient
      .get('/api/supraspace/conversations', {
        headers: { Authorization: `Bearer ${t}` },
        params: { limit: conversationPageSize, offset: 0, includeConversationId: id },
      })
      .then(r => {
        if (cancelled) return;
        const parsed = readSupraSpaceConversationPayload(r.data?.data);
        const nextConvos = mergeSupraSpaceConversations(parsed.conversations, convosRef.current, uid);
        convosRef.current = nextConvos;
        setConvos(nextConvos);
        setHasMoreConversations(parsed.hasMore);
        setConversationsOffset(parsed.nextOffset);
        hasMoreConversationsRef.current = parsed.hasMore;
        conversationsOffsetRef.current = parsed.nextOffset;
        if (openRouteTarget(nextConvos)) return;
        clearSupraSpaceConversationParam('conversationId', 'messageId', 'convId');
        if (!notificationId) clearStoredSupraSpaceConversationId(id, uid);
      })
      .catch(() => {
        if (!cancelled) handledRouteConversationIdRef.current = null;
      });

    return () => {
      cancelled = true;
    };
  }, [
    loading,
    initialConversationsReady,
    routeConversationId,
    notificationConversationId,
    notificationMessageId,
    convos,
    openConversation,
    uid,
    conversationPageSize,
  ]);

  React.useLayoutEffect(() => {
    const target = pendingNotificationTargetRef.current;
    if (!target) return;
    if (target.conversationId !== activeId) {
      pendingNotificationTargetRef.current = null;
      setMessageTargetLoading(null);
      return;
    }

    if (!target.messageId) {
      messageRevealCleanupRef.current?.();
      scrollToLatest('auto', target.conversationId);
      pendingNotificationTargetRef.current = null;
      return;
    }

    const conversationMessages = msgs[target.conversationId] || [];
    if (!conversationMessages.some(message => message._id === target.messageId)) {
      const targetKey = `${target.conversationId}:${target.messageId}`;
      if (notificationTargetFetchesRef.current.has(targetKey)) return;
      const token = tokenRef.current;
      if (!token) return;
      notificationTargetFetchesRef.current.add(targetKey);
      setMessageTargetLoading(targetKey);
      void loadSupraSpaceMessageTarget(
        (path, params) => apiClient.get(path, { headers: { Authorization: `Bearer ${token}` }, params }),
        target.conversationId, target.messageId, msgsRef.current[target.conversationId] || [],
        () => pendingNotificationTargetRef.current === target && activeIdRef.current === target.conversationId,
      ).then(({ messages, hasOlder }) => {
        if (pendingNotificationTargetRef.current !== target || activeIdRef.current !== target.conversationId) return;
        pendingScrollRestoreRef.current = null;
        suppressAutoScrollOnceRef.current = true;
        setMsgs(previous => ({ ...previous, [target.conversationId]: mergeMessages(previous[target.conversationId] || [], messages) }));
        setHasMore(previous => {
          const oldest = msgsRef.current[target.conversationId]?.[0];
          const fetchedOldest = messages[0];
          if (oldest && fetchedOldest && (new Date(oldest.createdAt).getTime() < new Date(fetchedOldest.createdAt).getTime()
            || (oldest.createdAt === fetchedOldest.createdAt && oldest._id < fetchedOldest._id))) return previous;
          return { ...previous, [target.conversationId]: hasOlder };
        });
      }).catch(() => {
        if (pendingNotificationTargetRef.current !== target) return;
        pendingNotificationTargetRef.current = null;
        toast.error('Could not load the selected message. It may no longer be available.');
      }).finally(() => {
        notificationTargetFetchesRef.current.delete(targetKey);
        setMessageTargetLoading(current => current === targetKey ? null : current);
        setMessageTargetRequest(previous => previous + 1);
      });
      return;
    }
    // Wait for older-page restoration and loading UI to finish before positioning.
    if (loadingMsgs || loadingOlderMessages || messageTargetLoading === `${target.conversationId}:${target.messageId}`) return;
    const el = document.getElementById(`ss4-msg-${target.messageId}`);
    const container = messageScrollRef.current;
    if (!el || !container) return;
    cancelOpenBottomLock();
    pendingScrollRestoreRef.current = null;
    suppressAutoScrollOnceRef.current = true;
    messageRevealCleanupRef.current?.();
    messageRevealCleanupRef.current = revealSupraSpaceMessage(el, container, target.query);
    pendingNotificationTargetRef.current = null;
  }, [activeId, messageTargetRequest, msgs, scrollToLatest, loadingMsgs, loadingOlderMessages, messageTargetLoading, cancelOpenBottomLock]);

  React.useLayoutEffect(() => () => {
    messageRevealCleanupRef.current?.();
    if (pendingNotificationTargetRef.current?.conversationId === activeId) pendingNotificationTargetRef.current = null;
  }, [activeId]);

  const targetUserId = searchParams.get('userId');
  React.useEffect(() => {
    const id = (targetUserId || '').trim();
    if (loading || !initialConversationsReady || !token || !id || handledRouteUserIdRef.current === id) return;
    handledRouteUserIdRef.current = id;
    apiClient
      .post('/api/supraspace/conversations/direct', { targetUserId: id }, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => {
        const c = r.data?.data;
        if (!c) return;
        setConvos((p) => (p.find((x) => x._id === c._id) ? p : [c, ...p]));
        openConversation(c._id);
        router.replace('/crm/supra-space', { scroll: false });
      })
      .catch((err) => {
        console.error('[SupraSpace] Auto-open DM failed:', err);
        toast.error('Could not open conversation');
      });
  }, [loading, initialConversationsReady, token, targetUserId, router]);

  React.useEffect(() => {
    if (!socket) return;
    const onMsg = ({ conversationId, message }: { conversationId: string; message: SSMessage }) => {
      const conversation = convosRef.current.find(item => item._id === conversationId);
      if ((conversation?.archivedBy || []).map(String).includes(uid)) return;
      if (isSenderCurrentlyBlocked(message.sender?._id)) return;
      appendMessageLocal(conversationId, message);
      // A realtime confirmation can arrive after the HTTP request timed out. It
      // is authoritative, so remove the local retry affordance for that message.
      setFailedSends(prev => prev.some(item => item.optimisticMessageId === message._id)
        ? prev.filter(item => item.optimisticMessageId !== message._id)
        : prev
      );
      if (conversationId === activeIdRef.current) {
        markConversationActivity(conversationId);
        ctxMarkAsRead(conversationId);
        setConvos(prev => prev.map(c => {
          if (c._id !== conversationId || !c.lastMessage) return c;
          const rb = c.lastMessage.readBy || [];
          if (rb.includes(uid)) return c;
          return { ...c, unreadCount: 0, unreadMentionCount: 0, lastMessage: { ...c.lastMessage, readBy: [...rb, uid] } };
        }));
      }
    };
    const onDel = ({ conversationId, messageId, unreadUserIds = [] }: { conversationId: string; messageId: string; unreadUserIds?: string[] }) => {
      markConversationActivity(conversationId);
      if (conversationId === activeIdRef.current) setSsAttachmentsRevision(revision => revision + 1);
      patchMsg(conversationId, messageId, { isDeleted: true, content: '', attachments: [] });
      if (conversationId === activeIdRef.current) {
        setPinnedMsgIds(prev => { const next = new Set(prev); next.delete(messageId); return next; });
        setPinnedMessages(prev => prev.filter(message => message._id !== messageId));
      }
      setConvos(p => sortSupraSpaceConversations(p.map(c => {
        if (c._id !== conversationId) return c;
        const cached = msgsRef.current[conversationId] || [];
        const prev = [...cached].filter(m => m._id !== messageId && !m.isDeleted).slice(-1)[0];
        return {
          ...c,
          ...(c.lastMessage?._id === messageId ? { lastMessage: prev, lastMessageAt: prev?.createdAt } : {}),
          ...(unreadUserIds.includes(uid) ? { unreadCount: Math.max(0, (c.unreadCount || 0) - 1) } : {}),
        };
      }), uid));
    };
    const onNew = (c: SSConversation) => {
      setConvos(p => [c, ...p.filter(x => x._id !== c._id)]);
      setMsgs(p => { const n = { ...p }; delete n[c._id]; return n; });
    };
    const onConvUpdated = (c: Partial<SSConversation> & Pick<SSConversation, '_id'>) => {
      if (!c?._id) return;
      if (c.lastMessageAt || c.lastMessage || c.lastReaction !== undefined) markConversationActivity(c._id);
      setConvos(p => sortSupraSpaceConversations(mergeConversationUpdate(p, c), uid));
    };
    const onConvDeleted = ({ conversationId }: { conversationId: string }) => {
      setConvos(p => p.filter(x => x._id !== conversationId));
      setActiveId(prev => prev === conversationId ? null : prev);
    };
    const onConvLeft = ({ conversationId }: { conversationId: string }) => {
      setConvos(p => p.map(c => c._id === conversationId ? {
        ...c,
        members: c.members.filter(member => member._id !== uid),
        archivedBy: [...new Set([...(c.archivedBy || []), uid])],
        leftBy: [...new Set([...(c.leftBy || []), uid])],
        unreadCount: 0,
        manualUnread: false,
      } : c));
      setActiveId(prev => prev === conversationId ? null : prev);
    };
    const onConvArchive = ({ conversationId, archived }: { conversationId: string; archived: boolean }) => {
      setConvos(p => p.map(c => {
        if (c._id !== conversationId) return c;
        const archivedBy = (c.archivedBy || []).filter(id => String(id) !== uid);
        return { ...c, archivedBy: archived ? [...archivedBy, uid] : archivedBy };
      }));
    };
    const onManualUnread = ({ conversationId, unread }: { conversationId: string; unread: boolean }) => {
      markConversationActivity(conversationId);
      setConvos(previous => previous.map(conversation => conversation._id === conversationId ? {
        ...conversation,
        manualUnread: unread,
        unreadCount: unread ? Math.max(1, conversation.unreadCount || 0) : 0,
      } : conversation));
      setManualUnread(previous => {
        const next = new Set(previous);
        unread ? next.add(conversationId) : next.delete(conversationId);
        return next;
      });
    };
    const onConvTheme = ({ conversationId, theme: th }: { conversationId: string; theme: SSConversation['theme'] }) => patchConv(conversationId, { theme: th });
    const onConvMoved = ({ conversationId, spaceId }: { conversationId: string; spaceId: string | null }) =>
      setConvos(p => p.map(c => c._id === conversationId ? { ...c, spaceId: spaceId || null } : c));
    const onSpaceDeleted = ({ spaceId }: { spaceId: string }) =>
      setConvos(p => p.map(c => c.spaceId === spaceId ? { ...c, spaceId: null } : c));
    const onReaction = ({ conversationId, messageId, reactions, reactionActivity, reactionTargetUserId }: {
      conversationId: string; messageId: string; reactions: SSMessage['reactions'];
      reactionActivity?: SSLastReaction | null; reactionTargetUserId?: string;
    }) => {
      patchMsg(conversationId, messageId, { reactions });
      if (reactionActivity === undefined) return;
      const affectsViewer = reactionActivity
        ? supraSpaceReactionAffectsViewer(reactionActivity, uid)
        : String(reactionTargetUserId) === String(uid);
      if (!affectsViewer) return;
      markConversationActivity(conversationId);
      setConvos(p => {
        const updated = p.map(c => {
        if (c._id !== conversationId) return c;
        if (reactionActivity === null) {
          return { ...c, lastReaction: null };
        }
        if (reactionActivity) {
          return { ...c, lastReaction: reactionActivity };
        }
        return c;
        });
        return sortSupraSpaceConversations(updated, uid);
      });
    };
    const onPoll = ({ conversationId, messageId, poll }: { conversationId: string; messageId: string; poll: SSMessage['poll'] }) => patchMsg(conversationId, messageId, { poll });
    const onEvent = ({ conversationId, messageId, event }: { conversationId: string; messageId: string; event: SSMessage['event'] }) => patchMsg(conversationId, messageId, { event });
    const onEdited = ({ conversationId, messageId, content, attachments, type }: {
      conversationId: string; messageId: string; content: string; attachments?: SSAttachment[]; type?: SSMessage['type'];
    }) => {
      const patch: Partial<SSMessage> = { content, isEdited: true };
      if (Array.isArray(attachments)) patch.attachments = attachments;
      if (type) patch.type = type;
      patchMsg(conversationId, messageId, patch);
      if (conversationId === activeIdRef.current && Array.isArray(attachments)) {
        setSsAttachmentsRevision(revision => revision + 1);
      }
      setConvos(prev => prev.map(conversation => {
        const lastMessage = conversation.lastMessage;
        if (conversation._id !== conversationId || !lastMessage || lastMessage._id !== messageId) return conversation;
        const updatedLastMessage: SSMessage = {
          ...lastMessage,
          content,
          isEdited: true,
          ...(Array.isArray(attachments) ? { attachments } : {}),
          ...(type ? { type } : {}),
        };
        return { ...conversation, lastMessage: updatedLastMessage };
      }));
    };
    const onPinned = ({ conversationId, messageId, pinned, pinnedBy, pinnedAt }: { conversationId: string; messageId: string; pinned: boolean; pinnedBy?: string[]; pinnedAt?: string | null }) => {
      setPinnedMsgIds(prev => {
        const next = new Set(prev);
        pinned ? next.add(messageId) : next.delete(messageId);
        return next;
      });
      patchMsg(conversationId, messageId, { pinnedBy: pinnedBy || [], pinnedAt: pinnedAt || null });
      if (conversationId === activeIdRef.current) void fetchPinnedMessages(conversationId);
    };
    socket.on('message:new', onMsg);
    socket.on('message:deleted', onDel);
    socket.on('message:edited', onEdited);
    socket.on('conversation:new', onNew);
    socket.on('conversation:updated', onConvUpdated);
    socket.on('conversation:deleted', onConvDeleted);
    socket.on('conversation:left', onConvLeft);
    socket.on('conversation:archive', onConvArchive);
    socket.on('conversation:manual-unread', onManualUnread);
    socket.on('conversation:theme', onConvTheme);
    socket.on('conversation:moved', onConvMoved);
    socket.on('space:deleted', onSpaceDeleted);
    socket.on('message:reaction', onReaction);
    socket.on('message:pinned', onPinned);
    socket.on('message:poll', onPoll);
    socket.on('message:event', onEvent);
    const onMsgsRead = ({ conversationId, userId }: { conversationId: string; userId: string }) => {
      if (userId === uid) {
        markConversationActivity(conversationId);
        setConvos(prev => prev.map(c => c._id === conversationId ? { ...c, unreadCount: 0, unreadMentionCount: 0 } : c));
      }
      setMsgs((prev) => {
        const convMsgs = prev[conversationId];
        if (!convMsgs) return prev;
        return {
          ...prev,
          [conversationId]: convMsgs.map((m) =>
            (m.readBy || []).includes(userId) ? m : { ...m, readBy: [...(m.readBy || []), userId] }
          ),
        };
      });
    };
    const onProfileUpdated = ({ userId, avatar, fullName }: { userId: string; avatar?: string; fullName?: string }) => {
      if (avatar) {
        setAllUsers(prev => prev.map(u => u._id === userId ? { ...u, avatar } : u));
        setConvos(prev => prev.map(conv => ({
          ...conv,
          members: conv.members.map(m => m._id === userId ? { ...m, avatar } : m),
        })));
      }
    };
    socket.on('messages:read', onMsgsRead);
    socket.on('user:profile:updated', onProfileUpdated);
    const onAllRead = ({ conversationIds }: { conversationIds: string[] }) => {
      const idSet = new Set(conversationIds);
      conversationIds.forEach(markConversationActivity);
      setConvos(prev => prev.map(c => {
        if (!idSet.has(c._id)) return c;
        if (!c.lastMessage) return { ...c, unreadCount: 0, unreadMentionCount: 0 };
        const rb = c.lastMessage.readBy || [];
        if (rb.includes(uid)) return { ...c, unreadCount: 0, unreadMentionCount: 0 };
        return { ...c, unreadCount: 0, unreadMentionCount: 0, lastMessage: { ...c.lastMessage, readBy: [...rb, uid] } };
      }));
      setManualUnread(prev => {
        if (!prev.size) return prev;
        const next = new Set(prev);
        idSet.forEach(id => next.delete(id));
        return next;
      });
    };
    socket.on('conversations:all-read', onAllRead);
    return () => {
      socket.off('message:new', onMsg); socket.off('message:deleted', onDel); socket.off('message:edited', onEdited); socket.off('conversation:new', onNew);
      socket.off('conversation:updated', onConvUpdated); socket.off('conversation:deleted', onConvDeleted); socket.off('conversation:left', onConvLeft); socket.off('conversation:archive', onConvArchive); socket.off('conversation:manual-unread', onManualUnread);
      socket.off('conversation:theme', onConvTheme); socket.off('conversation:moved', onConvMoved); socket.off('space:deleted', onSpaceDeleted); socket.off('message:reaction', onReaction); socket.off('message:pinned', onPinned);
      socket.off('message:poll', onPoll); socket.off('message:event', onEvent);
      socket.off('messages:read', onMsgsRead);
      socket.off('user:profile:updated', onProfileUpdated);
      socket.off('conversations:all-read', onAllRead);
    };
  }, [socket, appendMessageLocal, patchMsg, patchConv, fetchConversationMessages, markConversationActivity, fetchPinnedMessages]);

  React.useLayoutEffect(() => {
    const pending = pendingScrollRestoreRef.current;
    const el = messageScrollRef.current;
    if (!pending || !el || pending.convId !== activeId || pendingNotificationTargetRef.current) return;

    const heightDelta = el.scrollHeight - pending.scrollHeight;
    el.scrollTop = pending.scrollTop + heightDelta;
    suppressAutoScrollOnceRef.current = true;
    pendingScrollRestoreRef.current = null;
  }, [activeId, activeMsgs.length]);

  React.useLayoutEffect(() => {
    const el = messageScrollRef.current;
    if (!el || pendingScrollRestoreRef.current || pendingNotificationTargetRef.current) return;

    if (suppressAutoScrollOnceRef.current) {
      suppressAutoScrollOnceRef.current = false;
      return;
    }

    if (forceScrollToBottomRef.current === activeId) {
      el.scrollTop = el.scrollHeight;
      if (Date.now() > openBottomLockUntilRef.current) {
        forceScrollToBottomRef.current = null;
      }
      setShowJumpToLatest(false);
      return;
    }

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const shouldStickToBottom = distanceFromBottom < 220;
    if (shouldStickToBottom) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      setShowJumpToLatest(false);
    }
  }, [activeId, activeMsgs.length]);

  React.useEffect(() => {
    if (!activeId) return;
    const scrollEl = messageScrollRef.current;
    if (!scrollEl || forceScrollToBottomRef.current !== activeId) return;

    const shouldKeepPinned = () =>
      forceScrollToBottomRef.current === activeId &&
      Date.now() <= openBottomLockUntilRef.current;

    let animationFrame: number | null = null;
    let lastScrollHeight = scrollEl.scrollHeight;
    const pinIfOpening = () => {
      if (!shouldKeepPinned()) return;
      if (animationFrame !== null) return;
      animationFrame = requestAnimationFrame(() => {
        animationFrame = null;
        if (!shouldKeepPinned()) return;
        const nextScrollHeight = scrollEl.scrollHeight;
        if (nextScrollHeight === lastScrollHeight) return;
        lastScrollHeight = nextScrollHeight;
        pinMessageViewportToBottom(activeId);
      });
    };

    const observed = new Set<Element>();
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(pinIfOpening)
        : null;

    const observeChildren = () => {
      if (!resizeObserver) return;
      Array.from(scrollEl.children).forEach((child) => {
        if (observed.has(child)) return;
        observed.add(child);
        resizeObserver.observe(child);
      });
    };

    observeChildren();
    pinMessageViewportToBottom(activeId);

    return () => {
      if (animationFrame !== null) cancelAnimationFrame(animationFrame);
      resizeObserver?.disconnect();
    };
  }, [activeId, activeMsgs.length, pinMessageViewportToBottom]);

  React.useEffect(() => {
    const THRESH = 5;
    const onMove = (e: PointerEvent) => {
      const start = ptrStartRef.current;
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!ptrActiveRef.current) {
        if (Math.hypot(dx, dy) < THRESH) return;
        ptrActiveRef.current = true;
        if (start.type === 'conv') setDragConvId(start.id);
        else setDragSpaceId(start.id);
        const ghost = dragGhostRef.current;
        if (ghost) { ghost.textContent = start.label; ghost.style.left = `${e.clientX + 12}px`; ghost.style.top = `${e.clientY - 12}px`; ghost.style.display = 'block'; }
        return;
      }
      e.preventDefault();
      const ghost = dragGhostRef.current;
      if (ghost) { ghost.style.left = `${e.clientX + 12}px`; ghost.style.top = `${e.clientY - 12}px`; }
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      if (!el) return;
      if (start.type === 'conv') {
        const convBefore = el.closest('[data-conv-before]') as HTMLElement | null;
        const targetConvId = convBefore?.dataset.convBefore ?? null;
        const targetSection = convBefore?.dataset.convSection ?? null;
        const sourceSection = start.spaceId ?? '__channels__';
        if (targetConvId && targetConvId !== start.id && targetSection === sourceSection) {
          ptrDropConvBeforeRef.current = targetConvId;
          ptrDropZoneRef.current = null;
          setDropConvBeforeId(targetConvId);
          setDropSpaceId(null);
        } else {
          const zone = (el.closest('[data-drop-zone]') as HTMLElement | null)?.dataset.dropZone ?? null;
          ptrDropZoneRef.current = zone;
          ptrDropConvBeforeRef.current = null;
          setDropSpaceId(zone);
          setDropConvBeforeId(null);
        }
      } else {
        const raw = (el.closest('[data-drop-before]') as HTMLElement | null)?.dataset.dropBefore ?? null;
        setDropBeforeSpaceId(raw !== start.id ? raw : null);
      }
    };
    const onUp = (e: PointerEvent) => {
      const start = ptrStartRef.current;
      if (!start) return;
      if (ptrActiveRef.current) {
        if (start.type === 'conv') {
          const reorderTarget = ptrDropConvBeforeRef.current;
          const zone = ptrDropZoneRef.current;
          if (reorderTarget) {
            handleReorderConvRef.current(start.id, reorderTarget);
          } else if (zone) {
            const targetSpaceId = zone === '__channels__' ? null : zone;
            if (targetSpaceId !== (start.spaceId ?? null)) {
              handleMoveToSpaceRef.current(start.id, targetSpaceId);
            }
          }
          setDragConvId(null); setDropSpaceId(null); setDropConvBeforeId(null);
        } else {
          const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
          const beforeId = (el?.closest('[data-drop-before]') as HTMLElement | null)?.dataset.dropBefore ?? null;
          if (beforeId && beforeId !== start.id) handleSpaceDropRef.current(start.id, beforeId);
          setDragSpaceId(null); setDropBeforeSpaceId(null);
        }
      }
      const ghost = dragGhostRef.current;
      if (ghost) ghost.style.display = 'none';
      ptrStartRef.current = null;
      ptrActiveRef.current = false;
      ptrDropZoneRef.current = null;
      ptrDropConvBeforeRef.current = null;
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const activeMsgsMissing = !!(activeId && !(activeId in msgs));

  React.useEffect(() => {
    if (!activeId || !token) return;
    const status = msgFetchStateRef.current[activeId] || 'idle';
    const shouldFetch =
      !(activeId in msgsRef.current) ||
      status === 'error' ||
      status === 'stale' ||
      forceScrollToBottomRef.current === activeId;

    if (shouldFetch) {
      fetchConversationMessages(activeId, {
        force: true,
        scrollToBottom: forceScrollToBottomRef.current === activeId,
        markReadAfterSnapshot: true,
      });
      return;
    }
    markRead(activeId);
    markConversationActivity(activeId);
    ctxMarkAsRead(activeId);
    setConvos(prev => prev.map(c => {
      if (c._id !== activeId || !c.lastMessage) return c;
      const rb = c.lastMessage.readBy || [];
      if (rb.includes(uid)) return { ...c, unreadCount: 0, unreadMentionCount: 0 };
      return { ...c, unreadCount: 0, unreadMentionCount: 0, lastMessage: { ...c.lastMessage, readBy: [...rb, uid] } };
    }));
  }, [activeId, token, activeMsgsMissing, fetchConversationMessages]); // eslint-disable-line

  React.useEffect(() => {
    if (!isConnected) return;
    const joined = joinedConversationIdsRef.current;
    const currentIds = new Set(convos.map(c => c._id).filter(Boolean));
    currentIds.forEach(id => {
      if (joined.has(id)) return;
      joinConversation(id);
      joined.add(id);
    });
    Array.from(joined).forEach(id => {
      if (currentIds.has(id)) return;
      leaveConversation(id);
      joined.delete(id);
    });
  }, [convos, isConnected, joinConversation, leaveConversation]);

  React.useEffect(() => {
    if (isConnected) return;
    joinedConversationIdsRef.current.clear();
  }, [isConnected]);

  React.useEffect(() => {
    if (!activeId || !isConnected || joinedConversationIdsRef.current.has(activeId)) return;
    joinConversation(activeId);
    joinedConversationIdsRef.current.add(activeId);
  }, [activeId, isConnected, joinConversation]);

  React.useEffect(() => {
    const previousId = previousComposerConversationRef.current;
    if (previousId) {
      const currentDraft = textareaRef.current ? htmlToMarkdown(textareaRef.current) : inputTextRef.current || '';
      setConversationDraft(previousId, currentDraft);
      composerExtrasRef.current[previousId] = { files: pendingFiles, reply: replyTo, gif: pendingGif };
    }

    const nextDraftRaw = activeId ? composerDraftsRef.current[activeId] || '' : '';
    const nextDraft = clampSupraSpaceMessageText(nextDraftRaw);
    if (activeId && nextDraftRaw !== nextDraft) setConversationDraft(activeId, nextDraft);
    syncComposerText(nextDraft, true);
    const extras = activeId ? composerExtrasRef.current[activeId] : undefined;
    setReplyTo(extras?.reply || null);
    setPendingFiles(extras?.files || []);
    setPendingGif(extras?.gif || null);
    setUploadNotice(null);
    setShowInfo(false);
    setMentionQuery(null);
    setMentionAnchor(-1);
    setEmojiOpen(false);
    setMobileEmojiSearchOpen(false);
    setScheduleOpen(false);
    if (textareaRef.current) {
      textareaRef.current.innerHTML = nextDraft ? markdownTextToEditorHtml(nextDraft) : '';
    }
    previousComposerConversationRef.current = activeId;
  }, [activeId]);

  React.useEffect(() => {
    const make = (ref: React.RefObject<HTMLDivElement | null>, close: () => void) => (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const hs: Array<[boolean, (e: MouseEvent) => void]> = [
      [autrixOpen, make(autrixRef, () => setAutrixOpen(false))],
      [emojiOpen, (e: MouseEvent) => {
        const target = e.target as Node;
        if (emojiRef.current?.contains(target) || mobileEmojiRef.current?.contains(target) || mobileEmojiSheetRef.current?.contains(target)) return;
        setEmojiOpen(false);
      }],
      [createMenuOpen, make(createMenuRef, () => setCreateMenuOpen(false))],
      [gifOpen, (e: MouseEvent) => {
        const target = e.target as Node;
        if (gifRef.current?.contains(target) || mobileAttachSheetRef.current?.contains(target)) return;
        setGifOpen(false);
      }],
    ];
    const active = hs.filter(([on]) => on).map(([, h]) => h);
    active.forEach(h => document.addEventListener('mousedown', h));
    return () => active.forEach(h => document.removeEventListener('mousedown', h));
  }, [autrixOpen, emojiOpen, createMenuOpen, gifOpen]);

  React.useEffect(() => {
    if (!memberCard) return;
    const h = (e: MouseEvent) => { const el = document.getElementById('ss4-member-card'); if (el && !el.contains(e.target as Node)) setMemberCard(null); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [memberCard]);


  const handleSend = async (scheduledAt?: string, retry?: FailedSend) => {
    if (!activeId || sending) return;
    if (isArchivedActiveConv) {
      showUploadNotice('info', 'This conversation is archived. Unarchive it to send messages.');
      return;
    }
    const draftFiles = retry?.files ?? pendingFiles;
    const draftGif = retry?.gif ?? pendingGif;
    const draftReply = retry?.reply ?? replyTo;
    const currentComposerText = retry?.content ?? stripCopiedTextArtifacts(textareaRef.current?.innerText.replace(/\n$/, '') || inputTextRef.current || input);
    const hasText = Boolean(currentComposerText.trim());
    const hasPendingFiles = draftFiles.length > 0;
    const hasPendingGif = !!draftGif;
    if (!hasText && !hasPendingFiles && !hasPendingGif) return;
    if (sendInFlightRef.current) return;
    const conversationId = activeId;
    const visibleComposerText = retry?.content ?? stripCopiedTextArtifacts(textareaRef.current?.innerText || inputTextRef.current || input);
    const serializedComposerText = retry?.content ?? stripCopiedTextArtifacts(textareaRef.current ? htmlToMarkdown(textareaRef.current) : (inputTextRef.current || input).trim());
    const serializedContent = normalizeMessageMarkdownText(canonicalizeColorMarkup(serializedComposerText));
    const content = serializeSupraSpaceGroupMentions(serializedContent || (hasText
      ? normalizeMessageMarkdownText(visibleComposerText)
      : ''), mentionGroups);
    const pastedMediaReference = getSS4PastedMediaReference(content, '');
    if (hasText && !hasPendingFiles && !hasPendingGif && isOnlySS4PastedMediaReference(content, pastedMediaReference)) {
      if (pastedMediaReference?.local) {
        showUploadNotice('error', 'iPhone only shared a local file path. Use the share sheet so SupraSpace can access the actual file.');
      } else if (pastedMediaReference) {
        showUploadNotice('error', 'Paste the copied attachment again so SupraSpace can attach it as a file.');
      }
      return;
    }
    const replyMessageId = draftReply?._id;
    const restoredFailedSend = restoredFailedSendRef.current;
    const canRetryDelivery = !!retry || (!!restoredFailedSend
      && restoredFailedSend.conversationId === conversationId
      && restoredFailedSend.content === content
      && restoredFailedSend.scheduledAt === scheduledAt
      && restoredFailedSend.reply?._id === replyMessageId
      && restoredFailedSend.gif?.url === draftGif?.url
      && restoredFailedSend.files.length === draftFiles.length
      && restoredFailedSend.files.every((file, index) => file === draftFiles[index]));
    const deliveryId = retry?.id || (canRetryDelivery ? restoredFailedSend!.id : createMessageId());
    if (!canRetryDelivery) restoredFailedSendRef.current = null;
    const failedDraft: FailedSend = { id: deliveryId, conversationId, content, files: draftFiles, reply: draftReply, gif: draftGif, scheduledAt };
    const isScheduledSend = Boolean(scheduledAt);
    if (content.length > SS4_MAX_MESSAGE_CHARS) {
      showUploadNotice('error', `Message is ${content.length.toLocaleString()} characters. Limit is 10,000.`);
      return;
    }
    if (isScheduledSend && hasPendingFiles) {
      showUploadNotice('error', 'Schedule send currently supports text and GIF messages only.');
      return;
    }
    if (hasPendingFiles && hasPendingGif) {
      showUploadNotice('error', 'Send GIFs separately from file attachments.');
      return;
    }
    setConversationDraft(conversationId, '');
    delete composerExtrasRef.current[conversationId];
    syncComposerText('', true);
    if (textareaRef.current) textareaRef.current.innerHTML = '';
    pastedPlainTextRef.current = '';
    setReplyTo(null);
    setPendingFiles([]);
    setPendingGif(null);
    setSending(true);
    sendInFlightRef.current = true;
    sendTypingStop(conversationId);
    let optimisticTextId: string | null = null;
    let optimisticAttachmentId: string | null = null;
    const optimisticAttachmentUrls: string[] = [];
    try {
      if (hasPendingFiles) {
        if (hasPendingGif) {
          showUploadNotice('error', 'Send GIFs separately from file attachments.');
          return;
        }
        const filesToUpload = draftFiles;
        const localImageDimensions = await Promise.all(filesToUpload.map(getSupraSpaceImageFileDimensions));
        const tempId = deliveryId;
        optimisticAttachmentId = tempId;
        const optimisticAttachments: SSAttachment[] = filesToUpload.map((f, index) => {
          const url = URL.createObjectURL(f);
          optimisticAttachmentUrls.push(url);
          localAttachmentPreviewUrlsRef.current.add(url);
          const mimeType = getMediaMimeType(f);
          return {
            url,
            originalName: f.name,
            mimeType,
            size: f.size,
            thumbnailUrl: isImageFileLike(f) ? url : undefined,
            localPreviewUrl: url,
            ...localImageDimensions[index],
          } as SSAttachment;
        });
        const allImages = filesToUpload.every(isImageFileLike);
        const member = activeConv?.members.find(m => m._id === uid);
        scrollToLatest('auto', conversationId);
        appendMessageLocal(conversationId, {
          _id: tempId,
          conversationId,
          sender: {
            _id: uid,
            fullName: me?.fullName || member?.fullName || 'You',
            username: me?.username || member?.username || 'you',
            avatar: me?.avatar || member?.avatar,
          },
          content,
          type: allImages ? 'image' : 'file',
          attachments: optimisticAttachments,
          reactions: [],
          readBy: [uid],
          replyTo: draftReply || null,
          isEdited: false,
          isDeleted: false,
          createdAt: new Date().toISOString(),
        });

        setUploading(true);
        const fd = new FormData();
        filesToUpload.forEach(f => fd.append('files', f));
        if (content) fd.append('content', content);
        if (replyMessageId) fd.append('replyTo', replyMessageId);
        fd.append('clientMessageId', deliveryId);
        setSending(false);
        await appendSS4VideoThumbnails(fd, filesToUpload);
        const r = await apiClient.post(`/api/supraspace/conversations/${conversationId}/upload`, fd, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
          timeout: SUPRA_SPACE_DELIVERY_TIMEOUT_MS,
        });
        if (!r.data?.data) throw new Error('Attachment delivery was not confirmed.');
        replaceMessageLocal(conversationId, tempId, mergeLocalAttachmentPreviews(r.data.data, optimisticAttachmentUrls));
        showUploadNotice('success', filesToUpload.length === 1 ? 'Attachment sent.' : `${filesToUpload.length} attachments sent.`);
      } else if (hasPendingGif) {
        const tempId = scheduledAt ? null : deliveryId;
        if (tempId) {
          optimisticTextId = tempId;
          const member = activeConv?.members.find(m => m._id === uid);
          scrollToLatest('auto', conversationId);
          appendMessageLocal(conversationId, {
            _id: tempId,
            conversationId,
            sender: {
              _id: uid,
              fullName: me?.fullName || member?.fullName || 'You',
              username: me?.username || member?.username || 'you',
              avatar: me?.avatar || member?.avatar,
            },
            content,
            type: 'gif',
            gif: draftGif,
            attachments: [],
            reactions: [],
            readBy: [uid],
            replyTo: draftReply || null,
            isEdited: false,
            isDeleted: false,
            createdAt: new Date().toISOString(),
          });
        }
        const r = await apiClient.post(
          `/api/supraspace/conversations/${conversationId}/messages`,
          { content, gif: draftGif, replyTo: replyMessageId, scheduledAt, clientMessageId: deliveryId },
          { headers: { Authorization: `Bearer ${token}` }, timeout: SUPRA_SPACE_DELIVERY_TIMEOUT_MS }
        );
        if (r.status === 202) toast.success('Message scheduled');
        else if (r.data?.data) {
          if (tempId) replaceMessageLocal(conversationId, tempId, r.data.data);
          else appendMessageLocal(conversationId, r.data.data);
        }
        else throw new Error('GIF delivery was not confirmed.');
      } else {
        const tempId = scheduledAt ? null : deliveryId;
        if (tempId) {
          optimisticTextId = tempId;
          const member = activeConv?.members.find(m => m._id === uid);
          scrollToLatest('auto', conversationId);
          appendMessageLocal(conversationId, {
            _id: tempId,
            conversationId,
            sender: {
              _id: uid,
              fullName: me?.fullName || member?.fullName || 'You',
              username: me?.username || member?.username || 'you',
              avatar: me?.avatar || member?.avatar,
            },
            content,
            type: 'text',
            attachments: [],
            reactions: [],
            readBy: [uid],
            replyTo: draftReply || null,
            isEdited: false,
            isDeleted: false,
            createdAt: new Date().toISOString(),
          });
        }
        if (tempId) setSending(false);
        const r = await apiClient.post(
          `/api/supraspace/conversations/${conversationId}/messages`,
          { content, replyTo: replyMessageId, scheduledAt, clientMessageId: deliveryId },
          {
            headers: { Authorization: `Bearer ${token}` },
            timeout: SUPRA_SPACE_DELIVERY_TIMEOUT_MS,
            _skipAuthRefresh: true,
          } as AxiosRequestConfig & { _skipAuthRefresh?: boolean }
        );
        if (r.status === 202) toast.success('Message scheduled');
        else if (r.data?.data) {
          if (tempId) replaceMessageLocal(conversationId, tempId, r.data.data);
          else appendMessageLocal(conversationId, r.data.data);
        } else throw new Error('Message delivery was not confirmed.');
      }
      if (restoredFailedSendRef.current?.id === deliveryId) restoredFailedSendRef.current = null;
    } catch (error) {
      setFailedSends(previous => previous.some(item => item.id === deliveryId)
        ? previous.map(item => item.id === deliveryId ? { ...item, deliveryStatus: 'checking' } : item)
        : [...previous, { ...failedDraft, deliveryStatus: 'checking' }]);
      const reconciliation = await reconcileSupraSpaceDelivery(token, conversationId, deliveryId);
      if (reconciliation.status === 'found') {
        const deliveredMessage = reconciliation.message;
        setFailedSends(previous => previous.filter(item => item.id !== deliveryId));
        if (hasPendingFiles) {
          if (optimisticAttachmentId) replaceMessageLocal(conversationId, optimisticAttachmentId, mergeLocalAttachmentPreviews(deliveredMessage, optimisticAttachmentUrls));
          else appendMessageLocal(conversationId, deliveredMessage);
        } else if (optimisticTextId) {
          replaceMessageLocal(conversationId, optimisticTextId, deliveredMessage);
        } else if (!isScheduledSend) {
          appendMessageLocal(conversationId, deliveredMessage);
        }
        if (restoredFailedSendRef.current?.id === deliveryId) restoredFailedSendRef.current = null;
        showUploadNotice('success', 'Delivery confirmed.');
        return;
      }
      const deliveryStatus = reconciliation.status === 'missing' ? 'failed' : 'unknown';
      const deliveryItem = hasPendingFiles ? 'attachment' : hasPendingGif ? 'GIF' : 'message';
      const failureMessage = getSupraSpaceDeliveryFailureMessage(error, deliveryItem);
      const optimisticMessageId = optimisticAttachmentId || optimisticTextId || undefined;
      setFailedSends(previous => previous.map(item => item.id === deliveryId
        ? { ...item, optimisticMessageId, localPreviewUrls: optimisticAttachmentUrls, deliveryStatus, failureMessage }
        : item));
      if (hasPendingFiles) {
        // Keep the local attachment previews in the failed bubble. Retrying
        // uses the same idempotency key and refreshes those object URLs.
      }
      else if (hasPendingGif && isScheduledSend) showUploadNotice('error', failureMessage);
      else {
        // Keep the optimistic text in the timeline. Its red Retry control is
        // easier to recognize than a separate technical error panel, and the
        // same clientMessageId makes a retry idempotent.
      }
    } finally { setSending(false); setUploading(false); sendInFlightRef.current = false; }
  };

  const canScheduleSend = Boolean(composerHasText || pendingGif) && pendingFiles.length === 0 && !sending;
  const scheduleOptions = React.useMemo(() => {
    const now = new Date();
    const today8 = new Date(now); today8.setHours(8, 0, 0, 0);
    const today1 = new Date(now); today1.setHours(13, 0, 0, 0);
    const nextMonday = new Date(now);
    const daysUntilMonday = (8 - nextMonday.getDay()) % 7 || 7;
    nextMonday.setDate(nextMonday.getDate() + daysUntilMonday);
    nextMonday.setHours(8, 0, 0, 0);
    return [
      today8 > now ? { label: 'Today at 8:00 AM', at: today8 } : null,
      today1 > now ? { label: 'Today at 1:00 PM', at: today1 } : null,
      { label: 'Next Monday at 8:00 AM', at: nextMonday },
    ].filter(Boolean) as Array<{ label: string; at: Date }>;
  }, [scheduleOpen]);

  const openScheduleSheet = React.useCallback(() => {
    if (!canScheduleSend) return;
    setScheduleOpen(true);
  }, [canScheduleSend]);

  const scheduleSendFor = React.useCallback((date: Date) => {
    setScheduleOpen(false);
    handleSend(date.toISOString());
  }, [handleSend]);

  const handleUploadFiles = React.useCallback(async (selected: File[]) => {
    if (!activeId) return;
    if (isArchivedActiveConv) {
      showUploadNotice('info', 'This conversation is archived. Unarchive it to send messages.');
      return;
    }
    if (!selected.length) return;
    const seenIncoming = new Set<string>();
    const existingKeys = new Set(pendingFiles.map(attachmentFileKey));
    const uniqueSelected = selected.filter(file => {
      const key = attachmentFileKey(file);
      if (seenIncoming.has(key) || existingKeys.has(key)) return false;
      seenIncoming.add(key);
      return true;
    });
    if (!uniqueSelected.length) return;
    if (pendingFiles.length + uniqueSelected.length > SS4_MAX_UPLOAD_FILES) { showUploadNotice('error', `You can attach up to ${SS4_MAX_UPLOAD_FILES} files.`); return; }
    for (const f of uniqueSelected) {
      if (f.size === 0) { showUploadNotice('error', `${f.name} is empty.`); return; }
      const vid = isVideoFileLike(f);
      if (f.size > (vid ? SS4_MAX_VIDEO_UPLOAD_SIZE_BYTES : SS4_MAX_UPLOAD_SIZE_BYTES)) { showUploadNotice('error', `${f.name} exceeds ${vid ? '100 MB' : '25 MB'}.`); return; }
    }
    setPendingFiles(prev => [...prev, ...uniqueSelected]);
    uniqueSelected.forEach(file => { void getSupraSpaceImageFileDimensions(file); });
    showUploadNotice('info', uniqueSelected.length === 1 ? `${uniqueSelected[0].name} attached. Press Send.` : `${uniqueSelected.length} files attached.`);
  }, [activeId, isArchivedActiveConv, pendingFiles, showUploadNotice, syncComposerText]);
  handleUploadFilesRef.current = handleUploadFiles;

  const shareTargetId = searchParams.get('shareTargetId');
  React.useEffect(() => {
    const id = (shareTargetId || '').trim();
    if (!id || handledShareTargetIdRef.current === id) return;
    handledShareTargetIdRef.current = id;
    let cancelled = false;

    (async () => {
      try {
        const files = await readSS4ShareTargetFiles(id);
        if (cancelled) return;
        if (!files.length) {
          showUploadNotice('error', 'No shared image or video was received.');
          return;
        }
        if (activeIdRef.current) {
          await handleUploadFiles(files);
        } else {
          setSharedTargetFiles(files);
          showUploadNotice('info', 'Open a conversation to attach the shared media.');
        }
      } catch {
        if (!cancelled) showUploadNotice('error', 'Could not import the shared media.');
      } finally {
        if (!cancelled) clearSupraSpaceConversationParam('shareTargetId');
        fetch(`${SS4_SHARE_TARGET_PREFIX}/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [shareTargetId, handleUploadFiles, showUploadNotice]);

  React.useEffect(() => {
    if (!activeId || sharedTargetFiles.length === 0) return;
    const files = sharedTargetFiles;
    setSharedTargetFiles([]);
    void handleUploadFiles(files);
  }, [activeId, sharedTargetFiles, handleUploadFiles]);

  const handlePastedMediaReference = React.useCallback(async (reference: SS4PastedMediaReference) => {
    if (reference.local) {
      try {
        const files = await readSS4ClipboardMediaFiles();
        if (files.length > 0) {
          await handleUploadFiles(files);
          return;
        }
      } catch {
      }
      showUploadNotice('error', 'iPhone only shared a local file path. Use the share sheet so SupraSpace can access the actual file.');
      return;
    }

    try {
      showUploadNotice('info', 'Preparing copied attachment...');
      const file = await ss4PastedMediaUrlToFile(reference.url);
      await handleUploadFiles([file]);
    } catch {
      showUploadNotice('error', 'Could not read the copied attachment. Use the file picker instead.');
    }
  }, [handleUploadFiles, showUploadNotice]);

  React.useEffect(() => {
    const handleDocumentPaste = (event: ClipboardEvent) => {
      if (!activeId) return;
      const pastedAttachments = clipboardAttachmentFiles(event.clipboardData);
      if (pastedAttachments.length === 0) return;
      const target = event.target instanceof Node ? event.target : null;
      const activeElement = document.activeElement;
      const targetElement = target instanceof HTMLElement ? target : target?.parentElement || null;
      const targetInComposer = Boolean(target && (textareaRef.current?.contains(target) || composerDockRef.current?.contains(target)));
      const activeInComposer = Boolean(activeElement && (textareaRef.current?.contains(activeElement) || composerDockRef.current?.contains(activeElement)));
      const targetEditable = targetElement?.closest('input, textarea, [contenteditable="true"]');
      if (!targetInComposer && !activeInComposer && targetEditable) return;
      if (!targetInComposer && !activeInComposer && activeElement && activeElement !== document.body) return;
      event.preventDefault();
      event.stopPropagation();
      void handleUploadFilesRef.current?.(pastedAttachments);
    };
    document.addEventListener('paste', handleDocumentPaste, true);
    return () => document.removeEventListener('paste', handleDocumentPaste, true);
  }, [activeId]);

  const handleUpload = async (files: FileList | null) => {
    if (!files) return;
    await handleUploadFiles(Array.from(files));
  };
  const removePendingFile = (i: number) => setPendingFiles(prev => prev.filter((_, idx) => idx !== i));

  const handleDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files') || !activeId) return;
    e.preventDefault();
    dragCounterRef.current++;
    if (dragCounterRef.current === 1) setIsDraggingOver(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) setIsDraggingOver(false);
  };
  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files') || !activeId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDraggingOver(false);
    if (!activeId) return;
    const { files } = e.dataTransfer;
    if (files.length > 0) handleUpload(files);
  };

  const refreshActiveFormats = React.useCallback(() => {
    try {
      const el = textareaRef.current;
      const selection = window.getSelection();
      if (
        !el
        || !selection
        || selection.rangeCount === 0
        || !selection.anchorNode
        || !el.contains(selection.anchorNode)
      ) {
        return;
      }

      const caret = getRichEditorCaretFormattingSnapshot(el);
      if (!caret) return;

      const cursor = getCaretOffset(el);
      const value = el.innerText.replace(/\n$/, '');
      const lineStart = value.lastIndexOf(
        '\n',
        Math.max(cursor - 1, 0),
      ) + 1;
      const lineEndRaw = value.indexOf('\n', cursor);
      const lineEnd = lineEndRaw === -1 ? value.length : lineEndRaw;
      const line = value.slice(lineStart, lineEnd);
      const beforeCursor = line.slice(
        0,
        Math.max(0, cursor - lineStart),
      );
      const blockValue = String(
        document.queryCommandValue('formatBlock') || '',
      )
        .toLowerCase()
        .replace(/[<>]/g, '');
      const fontValue = String(
        document.queryCommandValue('fontName') || '',
      ).toLowerCase();

      const nextFormats: Record<RichTextFormat, boolean> = {
        bold: caret.bold,
        italic: caret.italic,
        underline: caret.underline,
        strike: caret.strike,
        list:
          document.queryCommandState('insertUnorderedList')
          || /^[•◦▪](?:\s|$)/.test(line.trimStart()),
        numbered:
          document.queryCommandState('insertOrderedList')
          || /^\d+\.(?:\s|$)/.test(line.trimStart()),
        quote:
          blockValue.includes('blockquote')
          || line.trimStart().startsWith('> '),
        code:
          /(monospace|courier|consolas|menlo|monaco)/i.test(fontValue)
          || beforeCursor.split('`').length % 2 === 0,
      };
      activeFormatsRef.current = nextFormats;
      setActiveFormats(prev => shallowEqualFlat(prev, nextFormats) ? prev : nextFormats);

      activeFontFamilyRef.current = caret.fontFamily;
      activeFontSizeRef.current = caret.fontSize;
      activeTextColorRef.current = caret.color;
      activeFontFamilyChosenRef.current = caret.fontFamilyExplicit;
      activeFontSizeChosenRef.current = caret.fontSizeExplicit;
      activeTextColorChosenRef.current = caret.colorExplicit;

      setActiveFontFamily(prev => prev === caret.fontFamily ? prev : caret.fontFamily);
      setActiveFontSize(prev => prev === caret.fontSize ? prev : caret.fontSize);
      setActiveTextColor(prev => prev === caret.color ? prev : caret.color);

      setActiveFontFamilyChosen(prev => prev === caret.fontFamilyExplicit ? prev : caret.fontFamilyExplicit);
      setActiveFontSizeChosen(prev => prev === caret.fontSizeExplicit ? prev : caret.fontSizeExplicit);
      setActiveTextColorChosen(prev => prev === caret.colorExplicit ? prev : caret.colorExplicit);

      const nextTypingFormats = ss4TypingPreferencesFromCaretSnapshot(caret);
      activeTypingFormatsRef.current = nextTypingFormats;
      setActiveTypingFormats(prev => shallowEqualFlat(prev, nextTypingFormats) ? prev : nextTypingFormats);
    } catch {
    }
  }, []);

  const scheduleRefreshActiveFormats = React.useCallback(() => {
    if (refreshFormatsRafRef.current !== null) return;
    refreshFormatsRafRef.current = requestAnimationFrame(() => {
      refreshFormatsRafRef.current = null;
      refreshActiveFormats();
    });
  }, [refreshActiveFormats]);

  React.useEffect(() => {
    const handleSelectionChange = () => {
      const el = textareaRef.current;
      const selection = window.getSelection();
      if (
        !el
        || !selection
        || selection.rangeCount === 0
        || !selection.anchorNode
        || !el.contains(selection.anchorNode)
      ) {
        return;
      }

      const hasActiveTypography =
        activeFontFamilyChosenRef.current
        || activeFontSizeChosenRef.current
        || activeTextColorChosenRef.current
        || Object.values(activeTypingFormatsRef.current).some(value => value !== null);

      if (!showFormatBar && !hasActiveTypography) return;
      scheduleRefreshActiveFormats();
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, [scheduleRefreshActiveFormats, showFormatBar]);

  const getCaretOffset = (el: HTMLElement): number => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
      return el.innerText.replace(/\n$/, '').length;
    }
    const range = sel.getRangeAt(0).cloneRange();
    range.selectNodeContents(el);
    range.setEnd(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset);
    return range.toString().length;
  };

  const rangeFromTextOffset = React.useCallback((el: HTMLElement, offset: number) => {
    const range = document.createRange();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let remaining = Math.max(0, offset);
    let node = walker.nextNode();

    while (node) {
      const textLength = node.textContent?.length ?? 0;
      if (remaining <= textLength) {
        range.setStart(node, remaining);
        range.collapse(true);
        return range;
      }
      remaining -= textLength;
      node = walker.nextNode();
    }

    range.selectNodeContents(el);
    range.collapse(false);
    return range;
  }, []);

  const getComposerTextBeforeCaret = React.useCallback((el: HTMLElement): string => {
    const selection = window.getSelection();
    const liveRange = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const savedRange = composerSelectionRangeRef.current;
    const sourceRange = liveRange && el.contains(liveRange.endContainer)
      ? liveRange
      : savedRange && el.contains(savedRange.endContainer)
        ? savedRange
        : null;
    if (!sourceRange) return '';
    const beforeRange = sourceRange.cloneRange();
    beforeRange.selectNodeContents(el);
    beforeRange.setEnd(sourceRange.endContainer, sourceRange.endOffset);
    return beforeRange.toString().replace(/\n$/, '');
  }, []);

  const mentionCandidateFromTextBeforeCaret = React.useCallback((textBeforeCaret: string) => {
    const match = textBeforeCaret.match(/(^|[^\w@])@\s*([^\n@]{0,80})$/);
    if (!match) return null;
    const rawQuery = match[2] || '';
    if (rawQuery && /\s$/.test(rawQuery)) return null;
    if (/[.,!?;:()[\]{}]/.test(rawQuery)) return null;
    return {
      anchor: textBeforeCaret.length - match[0].length + match[1].length,
      query: rawQuery.replace(/\s+/g, ' ').trimStart(),
      end: textBeforeCaret.length,
    };
  }, []);

  const saveComposerSelection = React.useCallback(() => {
    const el = textareaRef.current;
    const selection = window.getSelection();
    if (!el) return;
    if (!selection || selection.rangeCount === 0) {
      composerCaretOffsetRef.current = el.innerText.replace(/\n$/, '').length;
      return;
    }

    const range = selection.getRangeAt(0);
    if (el.contains(range.startContainer) && el.contains(range.endContainer)) {
      composerCaretOffsetRef.current = getCaretOffset(el);
      composerSelectionRangeRef.current = range.cloneRange();
    }
  }, []);

  const restoreComposerSelection = React.useCallback(() => {
    const el = textareaRef.current;
    const selection = window.getSelection();
    const range = composerSelectionRangeRef.current;
    if (!el || !selection || !range) return false;
    if (!el.contains(range.startContainer) || !el.contains(range.endContainer)) return false;
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }, []);

  const focusComposerAtSavedCaret = React.useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;

    const text = el.innerText.replace(/\n$/, '');
    const offset = Math.max(0, Math.min(composerCaretOffsetRef.current ?? text.length, text.length));
    el.focus();

    requestAnimationFrame(() => {
      const range = rangeFromTextOffset(el, offset);
      const selection = window.getSelection();
      if (!selection) return;
      selection.removeAllRanges();
      selection.addRange(range);
      composerCaretOffsetRef.current = offset;
    });
  }, [rangeFromTextOffset]);

  const insertComposerText = React.useCallback((text: string, options?: { preferEndOnZero?: boolean }) => {
    const el = textareaRef.current;
    if (!el) return;

    const currentText = el.innerText.replace(/\n$/, '');
    const remaining = SS4_MAX_MESSAGE_CHARS - currentText.length;
    if (remaining <= 0) {
      showMessageLimitNotice();
      return;
    }
    const insertText = clampSupraSpaceMessageText(text, remaining);
    if (!insertText) {
      showMessageLimitNotice();
      return;
    }
    if (insertText.length < text.length) showMessageLimitNotice();
    const savedOffset = composerCaretOffsetRef.current;
    if (
      options?.preferEndOnZero
      && savedOffset === 0
      && currentText.length > 0
    ) {
      composerSelectionRangeRef.current = rangeFromTextOffset(el, currentText.length);
    }

    composerSelectionRangeRef.current = insertTextAtRichEditorSelection(
      el,
      insertText,
      composerSelectionRangeRef.current,
    );
    const nextText = el.innerText.replace(/\n$/, '');
    composerCaretOffsetRef.current = getCaretOffset(el);
    syncComposerText(nextText, true);
    saveComposerSelection();
    refreshActiveFormats();
  }, [getCaretOffset, rangeFromTextOffset, refreshActiveFormats, saveComposerSelection, showMessageLimitNotice, syncComposerText]);

  const prepareMobileEmojiPicker = React.useCallback(() => {
    saveComposerSelection();
    const currentText = textareaRef.current?.innerText.replace(/\n$/, '') || inputTextRef.current || input;
    if (currentText.length > 0 && (composerCaretOffsetRef.current == null || composerCaretOffsetRef.current <= 0)) {
      composerCaretOffsetRef.current = currentText.length;
    }
    setEmojiOpen(v => !v);
  }, [input, saveComposerSelection]);

  const setEditableTextAndCaret = React.useCallback((text: string, caretOffset: number) => {
    const el = textareaRef.current;
    if (!el) return;
    el.textContent = text;
    el.focus();

    const selection = window.getSelection();
    if (!selection) return;

    const range = document.createRange();
    const textNode = el.firstChild;
    const safeOffset = Math.min(caretOffset, text.length);

    if (textNode?.nodeType === Node.TEXT_NODE) {
      range.setStart(textNode, safeOffset);
    } else {
      range.setStart(el, el.childNodes.length);
    }
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    refreshActiveFormats();
  }, [refreshActiveFormats]);

  const enforceComposerLengthFromDom = React.useCallback((el: HTMLElement, preferredCaret?: number) => {
    const currentText = el.innerText.replace(/\n$/, '');
    if (currentText.length <= SS4_MAX_MESSAGE_CHARS) return currentText;
    const nextText = clampSupraSpaceMessageText(currentText);
    const nextCaret = Math.min(preferredCaret ?? getCaretOffset(el), nextText.length);
    syncComposerText(nextText, true);
    setEditableTextAndCaret(nextText, nextCaret);
    showMessageLimitNotice();
    return nextText;
  }, [getCaretOffset, showMessageLimitNotice, setEditableTextAndCaret, syncComposerText]);

  const handleTyping = (e: React.FormEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const currentText = el.innerText.replace(/\n$/, '');
    const val = currentText.length > SS4_MAX_MESSAGE_CHARS
      ? enforceComposerLengthFromDom(el, getCaretOffset(el))
      : currentText;
    syncComposerText(val, true);
    const inputEvent = e.nativeEvent as InputEvent;
    let cursorAfterInput: number | null = null;
    const shouldInspectMention =
      inputEvent.inputType !== 'insertFromPaste' &&
      (mentionAnchor >= 0 || inputEvent.data === '@');

    if (shouldInspectMention) {
      const textBeforeCaret = getComposerTextBeforeCaret(el);
      cursorAfterInput = textBeforeCaret.length || getCaretOffset(el);
      const mentionCandidate = mentionCandidateFromTextBeforeCaret(textBeforeCaret);
      const cursor = Math.max(0, Math.min(cursorAfterInput || composerCaretOffsetRef.current || val.length, val.length));
      composerCaretOffsetRef.current = cursor === 0 && val.length > 0 ? val.length : cursor;
      if (mentionCandidate) {
        setMentionQuery(mentionCandidate.query);
        setMentionAnchor(mentionCandidate.anchor);
        setMentionIdx(0);
      } else {
        setMentionQuery(null);
        setMentionAnchor(-1);
      }
    }

    const shouldRefreshMentionChips = inputEvent.inputType.startsWith('deleteContent');
    if (shouldRefreshMentionChips && /(^|[^\w@])@\s*[A-Za-z0-9_]/.test(val)) {
      requestAnimationFrame(() => {
        const current = textareaRef.current;
        if (!current) return;
        const restoreCursor = cursorAfterInput ?? getCaretOffset(current);
        highlightMentionsInComposer(current);
        const nextText = current.innerText.replace(/\n$/, '');
        syncComposerText(nextText, true);
        const selection = window.getSelection();
        if (selection) {
          const range = rangeFromTextOffset(current, Math.min(restoreCursor, nextText.length));
          selection.removeAllRanges();
          selection.addRange(range);
        }
        saveComposerSelection();
      });
    }
    if (!activeId) return;
    sendTypingStart(activeId);
    if (typingRef.current) clearTimeout(typingRef.current);
    typingRef.current = setTimeout(() => sendTypingStop(activeId!), 2000);
  };

  const inspectMentionAnywhere = React.useCallback((value: string) => {
    if (!activeConv) return false;
    const mentionText = normalizeMentionSearchText(value);
    const mentionTokenRe = /(^|[^\w@])@\s*([A-Za-z0-9_]+(?:\s+[A-Za-z0-9_]+){0,2})/g;
    const rawCandidates: Array<{ anchor: number; query: string; length: number }> = [];
    let tokenMatch: RegExpExecArray | null;
    while ((tokenMatch = mentionTokenRe.exec(mentionText)) !== null) {
      const anchor = tokenMatch.index + tokenMatch[1].length;
      const rawQuery = tokenMatch[2].trim();
      if (!rawQuery) continue;
      const queryParts = rawQuery.split(/\s+/).filter(Boolean);
      const queryVariants = queryParts
        .map((_part, index) => queryParts.slice(0, queryParts.length - index).join(' '))
        .filter(Boolean);

      const matchedQuery = queryVariants.find(query => {
        const queryLower = query.toLowerCase();
        return queryLower === 'all'
          || mentionGroups.some(group => mentionGroupAliases(group).some(alias => alias.toLowerCase().includes(queryLower) || queryLower.includes(alias.toLowerCase())))
          || activeConv.members.some(member => {
          if (member._id === uid) return false;
          const fullName = member.fullName.trim().toLowerCase();
          const username = (member.username || '').trim().replace(/^@/, '').toLowerCase();
          const parts = fullName.split(/\s+/).filter(Boolean);
          const display = parts.length >= 2 ? `${parts[0]} ${parts[parts.length - 1]}` : parts[0];
          return fullName.includes(queryLower)
            || display.startsWith(queryLower)
            || parts[0]?.startsWith(queryLower)
            || username.startsWith(queryLower);
        });
      });

      if (matchedQuery) rawCandidates.push({ anchor, query: matchedQuery, length: matchedQuery.length });
    }

    const aliases = [
      ...(activeConv.type === 'group' ? ['all'] : []),
      ...mentionGroups.flatMap(group => mentionGroupAliases(group)),
      ...activeConv.members
        .filter(m => m._id !== uid)
        .flatMap(m => {
          const parts = m.fullName.trim().split(/\s+/).filter(Boolean);
          const display = parts.length >= 2 ? `${parts[0]} ${parts[parts.length - 1]}` : parts[0];
          return [display, m.fullName, m.username].filter(Boolean) as string[];
        }),
    ];

    const candidates: Array<{ anchor: number; query: string; length: number }> = [];
    aliases.forEach(alias => {
      const normalizedAlias = escapeRegExp(alias.trim()).replace(/\s+/g, '\\s+');
      const re = new RegExp(`(^|[^\\w@])@\\s*${normalizedAlias}(?=$|[^\\w])`, 'gi');
      let match: RegExpExecArray | null;
      while ((match = re.exec(mentionText)) !== null) {
        const anchor = match.index + match[1].length;
        const matched = mentionText.slice(anchor + 1, re.lastIndex).trim();
        candidates.push({ anchor, query: matched, length: matched.length });
      }
    });

    const best = [...rawCandidates, ...candidates].sort((a, b) => b.anchor - a.anchor || b.length - a.length)[0];
    if (!best) return false;
    setMentionQuery(best.query);
    setMentionAnchor(best.anchor);
    setMentionIdx(0);
    return true;
  }, [activeConv, mentionGroups, uid]);

  const highlightMentionsInComposer = React.useCallback((el: HTMLElement) => {
    if (!activeConv) return;
    const sourceText = el.textContent || '';
    if (!sourceText.includes('@') || sourceText.length > 12000) return;
    const aliases = [
      ...(activeConv.type === 'group' ? ['all'] : []),
      ...mentionGroups.flatMap(group => mentionGroupAliases(group)),
      ...activeConv.members
        .filter(m => m._id !== uid)
        .flatMap(m => {
          const parts = m.fullName.trim().split(/\s+/).filter(Boolean);
          const display = parts.length >= 2 ? `${parts[0]} ${parts[parts.length - 1]}` : parts[0];
          return [display, m.fullName, m.username].filter(Boolean) as string[];
        }),
    ];
    const uniqueAliases = Array.from(new Set(aliases.map(a => a.trim()).filter(Boolean)))
      .sort((a, b) => b.length - a.length); // longest first: "John Smith" wins over "John"
    if (!uniqueAliases.length) return;
    const pattern = new RegExp(
      `@\\s*(${uniqueAliases.map(a => escapeRegExp(a).replace(/\s+/g, '\\s+')).join('|')})(?=$|[^\\w])`,
      'gi',
    );

    const textNodes: Text[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode(node: Node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest('.ss4-mention-chip, code, pre')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n: Node | null;
    while ((n = walker.nextNode())) textNodes.push(n as Text);

    textNodes.forEach(node => {
      const text = node.nodeValue || '';
      pattern.lastIndex = 0;
      if (!pattern.test(text)) return;
      pattern.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(text)) !== null) {
        if (match.index > lastIndex) frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
        const span = document.createElement('span');
        span.className = 'ss4-mention-chip';
        span.style.color = 'var(--accent-text)';
        span.textContent = `@${match[1].replace(/\s+/g, ' ').trim()}`;
        frag.appendChild(span);
        lastIndex = match.index + match[0].length;
      }
      if (lastIndex < text.length) frag.appendChild(document.createTextNode(text.slice(lastIndex)));
      node.parentNode?.replaceChild(frag, node);
    });
  }, [activeConv, mentionGroups, uid]);

  const insertMention = React.useCallback((name: string) => {
    const el = textareaRef.current;
    if (!el || mentionAnchor < 0) return;
    const selection = window.getSelection();
    const textBeforeCaret = getComposerTextBeforeCaret(el);
    const candidate = mentionCandidateFromTextBeforeCaret(textBeforeCaret);
    if (!candidate) return;
    const anchor = candidate.anchor;
    const endOffset = candidate.end;
    // Mention insertion is one of the few composer actions that replaces an
    // existing DOM range. Keep it transactional: rich pasted content may span
    // several text nodes, and a browser must never be allowed to turn a range
    // mismatch into loss of an unrelated visible line (for example a VIN).
    const beforeText = el.innerText.replace(/\n$/, '');
    const candidateText = textBeforeCaret.slice(anchor, endOffset);
    const candidateIndex = candidateText ? beforeText.lastIndexOf(candidateText) : -1;
    const expectedText = candidateIndex >= 0
      ? `${beforeText.slice(0, candidateIndex)}@${name} ${beforeText.slice(candidateIndex + candidateText.length)}`
      : null;
    const currentText = el.innerText.replace(/\n$/, '');
    if (currentText.length - (endOffset - anchor) + name.length + 2 > SS4_MAX_MESSAGE_CHARS) {
      showMessageLimitNotice();
      return;
    }
    const range = rangeFromTextOffset(el, anchor);
    const endRange = rangeFromTextOffset(el, endOffset);
    range.setEnd(endRange.startContainer, endRange.startOffset);
    selection?.removeAllRanges();
    selection?.addRange(range);
    const mentionNode = document.createElement('span');
    mentionNode.className = 'ss4-mention-chip';
    mentionNode.style.color = 'var(--accent-text)';
    mentionNode.textContent = `@${name}`;
    const spaceNode = document.createTextNode(' ');
    const fragment = document.createDocumentFragment();
    fragment.appendChild(mentionNode);
    fragment.appendChild(spaceNode);
    range.deleteContents();
    range.insertNode(fragment);
    let next = el.innerText.replace(/\n$/, '');
    const caretOffset = anchor + name.length + 2;
    const restoredVisibleText = Boolean(expectedText && next !== expectedText);
    if (restoredVisibleText) {
      // This is deliberately a text-only fallback. It only runs after the
      // browser has already produced a wrong DOM result; preserving every
      // visible character is safer than keeping formatting around lost data.
      el.replaceChildren(document.createTextNode(expectedText!));
      next = expectedText!;
    }
    syncComposerText(next, true);
    setMentionQuery(null);
    setMentionAnchor(-1);
    composerCaretOffsetRef.current = caretOffset;
    const nextRange = document.createRange();
    if (restoredVisibleText) {
      const recoveredRange = rangeFromTextOffset(el, Math.min(caretOffset, next.length));
      nextRange.setStart(recoveredRange.startContainer, recoveredRange.startOffset);
    } else {
      nextRange.setStartAfter(spaceNode);
    }
    nextRange.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(nextRange);
    composerSelectionRangeRef.current = nextRange.cloneRange();
    saveComposerSelection();
    requestAnimationFrame(refreshActiveFormats);
  }, [getComposerTextBeforeCaret, mentionAnchor, mentionCandidateFromTextBeforeCaret, rangeFromTextOffset, refreshActiveFormats, saveComposerSelection, showMessageLimitNotice, syncComposerText]);

  const startRecording = async () => {
    if (recStartingRef.current || mediaRecorderRef.current?.state === 'recording' || !activeId) return;
    recStartingRef.current = true;
    const request = ++recRequestRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (request !== recRequestRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      recStreamRef.current = stream;
      const voiceMimeType = getSupportedSupraSpaceVoiceMimeType();
      const mr = voiceMimeType ? new MediaRecorder(stream, { mimeType: voiceMimeType }) : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const sendIntent = createSupraSpaceVoiceRecordingIntent();
      recChunksRef.current = chunks;
      recSendIntentRef.current = sendIntent;
      mr.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
      mr.onstop = async () => {
        const mimeType = mr.mimeType || getSupportedSupraSpaceVoiceMimeType() || 'audio/webm';
        const blob = new Blob(chunks, { type: mimeType });
        const seconds = recSecondsRef.current;
        stream.getTracks().forEach(t => t.stop());
        if (sendIntent.sendRequested && blob.size > 0 && activeId) {
          const extension = mimeType.includes('mp4') ? 'm4a' : 'webm';
          const file = new File([blob], `voice-note-${Date.now()}.${extension}`, { type: mimeType });
          const fd = new FormData(); fd.append('files', file); fd.append('duration', String(seconds));
          try {
            const r = await apiClient.post(`/api/supraspace/conversations/${activeId}/upload`, fd, { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } });
            if (r.data?.data) appendMessageLocal(activeId, r.data.data);
          } catch (e) { showUploadNotice('error', getErrorMessage(e, 'Failed to send voice note.')); }
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true); setRecSeconds(0); recSecondsRef.current = 0;
      recTimerRef.current = setInterval(() => { recSecondsRef.current += 1; setRecSeconds(recSecondsRef.current); }, 1000);
    } catch {
      if (request === recRequestRef.current) {
        recStreamRef.current?.getTracks().forEach(track => track.stop());
        showUploadNotice('error', 'Unable to start microphone recording. Check microphone access.');
      }
    } finally {
      if (request === recRequestRef.current) recStartingRef.current = false;
    }
  };
  const stopRecording = (send = false) => {
    if (recTimerRef.current) clearInterval(recTimerRef.current);
    setSupraSpaceVoiceRecordingSendIntent(recSendIntentRef.current, send);
    if (!send) recChunksRef.current = [];
    if (mediaRecorderRef.current?.state !== 'inactive') mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const selectGif = (gif: { url: string; width?: number; height?: number; title?: string }) => {
    setPendingGif(gif);
    setGifOpen(false);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleReact = React.useCallback(async (msgId: string, emoji: string) => {
    if (!activeId || isArchivedActiveConv) return;
    setMsgs(p => ({
      ...p, [activeId]: (p[activeId] || []).map(m => {
        if (m._id !== msgId) return m;
        const reactions = [...(m.reactions || [])];
        const selectedIndex = reactions.findIndex(reaction => reaction.emoji === emoji);
        if (selectedIndex >= 0) {
          const users = reactions[selectedIndex].users.includes(uid)
            ? reactions[selectedIndex].users.filter(userId => userId !== uid)
            : [...reactions[selectedIndex].users, uid];
          if (users.length === 0) reactions.splice(selectedIndex, 1);
          else reactions[selectedIndex] = { ...reactions[selectedIndex], users };
        } else reactions.push({ emoji, users: [uid] });
        return { ...m, reactions };
      })
    }));
    try {
      const response = await apiClient.post(`/api/supraspace/messages/${msgId}/react`, { emoji }, { headers: { Authorization: `Bearer ${token}` } });
      if (Array.isArray(response.data?.data?.reactions)) patchMsg(activeId, msgId, { reactions: response.data.data.reactions });
      const reactionActivity = response.data?.data?.reactionActivity;
      if (reactionActivity !== undefined) {
        setConvos(previous => sortSupraSpaceConversations(previous.map(conversation => (
          conversation._id === activeId ? { ...conversation, lastReaction: reactionActivity } : conversation
        )), uid));
      }
    } catch {
      toast.error('Could not update reaction. Please try again.');
      void fetchConversationMessages(activeId, { force: true, silent: true });
    }
  }, [activeId, isArchivedActiveConv, uid, token, patchMsg, fetchConversationMessages]);
  const handleVotePoll = React.useCallback(async (msgId: string, optionId: string) => {
    if (isArchivedActiveConv) return;
    try { const r = await apiClient.post(`/api/supraspace/messages/${msgId}/poll/vote`, { optionId }, { headers: { Authorization: `Bearer ${token}` } }); if (activeId && r.data?.data?.poll) patchMsg(activeId, msgId, { poll: r.data.data.poll }); } catch { }
  }, [activeId, isArchivedActiveConv, token, patchMsg]);
  const handleRsvp = React.useCallback(async (msgId: string, response: 'going' | 'maybe' | 'declined') => {
    if (isArchivedActiveConv) return;
    try { const r = await apiClient.post(`/api/supraspace/messages/${msgId}/event/rsvp`, { response }, { headers: { Authorization: `Bearer ${token}` } }); if (activeId && r.data?.data?.event) patchMsg(activeId, msgId, { event: r.data.data.event }); } catch { }
  }, [activeId, isArchivedActiveConv, token, patchMsg]);
  const createPoll = async (question: string, options: string[], allowMultiple: boolean) => {
    if (!activeId) return; setPollOpen(false);
    if (isArchivedActiveConv) return;
    try { const r = await apiClient.post(`/api/supraspace/conversations/${activeId}/poll`, { question, options, allowMultiple }, { headers: { Authorization: `Bearer ${token}` } }); if (r.data?.data) appendMessageLocal(activeId, r.data.data); } catch (e) { showUploadNotice('error', getErrorMessage(e, 'Failed to create poll.')); }
  };
  const createEvent = async (ev: { title: string; description: string; location: string; startTime: string; endTime: string }) => {
    if (!activeId) return; setEventOpen(false);
    if (isArchivedActiveConv) return;
    try { const r = await apiClient.post(`/api/supraspace/conversations/${activeId}/event`, ev, { headers: { Authorization: `Bearer ${token}` } }); if (r.data?.data) appendMessageLocal(activeId, r.data.data); } catch (e) { showUploadNotice('error', getErrorMessage(e, 'Failed to create event.')); }
  };
  const handleEdit = React.useCallback(async (msgId: string, content: string, replacementFiles?: File[], replaceIndex?: number | null) => {
    if (!activeId) return;
    const cleanContent = normalizeMessageMarkdownText(content);
    if (replacementFiles?.length) {
      const fd = new FormData();
      fd.append('content', cleanContent);
      if (replaceIndex !== undefined && replaceIndex !== null) fd.append('replaceIndex', String(replaceIndex));
      replacementFiles.forEach(file => fd.append('files', file));
      await appendSS4VideoThumbnails(fd, replacementFiles);
      const r = await apiClient.patch(`/api/supraspace/messages/${msgId}/attachments`, fd, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
      });
      const updated = r.data?.data;
      if (updated) {
        patchMsg(activeId, msgId, {
          content: updated.content,
          attachments: updated.attachments || [],
          type: updated.type,
          isEdited: true,
        } as Partial<SSMessage>);
      }
      return;
    }

    const r = await apiClient.patch(`/api/supraspace/messages/${msgId}`, { content: cleanContent }, { headers: { Authorization: `Bearer ${token}` } });
    if (r.data?.data) patchMsg(activeId, msgId, { content: r.data.data.content, isEdited: true });
  }, [activeId, token, patchMsg]);

  const handleDelete = React.useCallback(async (msgId: string) => {
    if (!activeId) return;
    const previousPinnedMessage = pinnedMessages.find(message => message._id === msgId);
    patchMsg(activeId, msgId, { isDeleted: true, content: '', attachments: [] });
    setPinnedMsgIds(prev => { const next = new Set(prev); next.delete(msgId); return next; });
    setPinnedMessages(prev => prev.filter(message => message._id !== msgId));
    try { await apiClient.delete(`/api/supraspace/messages/${msgId}`, { headers: { Authorization: `Bearer ${token}` } }); }
    catch {
      patchMsg(activeId, msgId, { isDeleted: false });
      if (previousPinnedMessage) setPinnedMessages(prev => prev.some(message => message._id === msgId) ? prev : [previousPinnedMessage, ...prev]);
      void fetchPinnedMessages(activeId);
    }
  }, [activeId, token, patchMsg, fetchPinnedMessages, pinnedMessages]);
  const handlePinToggle = React.useCallback(async (msgId: string) => {
    if (!activeId) return;
    if (pinRequestIdsRef.current.has(msgId)) return;
    pinRequestIdsRef.current.add(msgId);
    const alreadyPinned = pinnedMsgIds.has(msgId);
    const pinned = !alreadyPinned;
    const previousMessage = (msgsRef.current[activeId] || []).find(m => m._id === msgId);
    const previousPinnedMessages = pinnedMessages;
    const nextPinnedBy = pinned ? [uid] : [];
    setPinnedMsgIds(prev => { const n = new Set(prev); alreadyPinned ? n.delete(msgId) : n.add(msgId); return n; });
    patchMsg(activeId, msgId, { pinnedBy: nextPinnedBy, pinnedAt: pinned ? previousMessage?.pinnedAt || new Date().toISOString() : null });
    setPinnedMessages(prev => pinned
      ? (previousMessage && !prev.some(message => message._id === msgId) ? [
        { ...previousMessage, pinnedBy: nextPinnedBy, pinnedAt: previousMessage.pinnedAt || new Date().toISOString() },
        ...prev,
      ] : prev.map(message => message._id === msgId ? { ...message, pinnedBy: nextPinnedBy, pinnedAt: message.pinnedAt || new Date().toISOString() } : message))
      : prev.filter(message => message._id !== msgId));
    try {
      await apiClient.post(`/api/supraspace/messages/${msgId}/pin`, { pinned }, { headers: { Authorization: `Bearer ${token}` } });
      if (alreadyPinned) {
        toast('Message unpinned');
      } else {
        toast.success('Message pinned');
      }
      void fetchPinnedMessages(activeId);
    } catch {
      setPinnedMsgIds(prev => {
        const n = new Set(prev);
        alreadyPinned ? n.add(msgId) : n.delete(msgId);
        return n;
      });
      if (previousMessage) patchMsg(activeId, msgId, { pinnedBy: previousMessage.pinnedBy || [], pinnedAt: previousMessage.pinnedAt || null });
      setPinnedMessages(previousPinnedMessages);
      void fetchPinnedMessages(activeId);
      toast.error('Could not update pinned message');
    } finally {
      pinRequestIdsRef.current.delete(msgId);
    }
  }, [activeId, pinnedMsgIds, uid, token, patchMsg, fetchPinnedMessages, pinnedMessages]);
  const requestPinToggle = React.useCallback((msgId: string) => {
    if (pinnedMsgIds.has(msgId)) {
      setUnpinConfirmId(msgId);
      return;
    }
    void handlePinToggle(msgId);
  }, [pinnedMsgIds, handlePinToggle]);

  const jumpToMessage = React.useCallback((msgId: string) => {
    if (!activeId) return;
    setMessageTargetLoading(null);
    setPinnedModalOpen(false);
    setShowInfo(false);
    cancelOpenBottomLock();
    messageRevealCleanupRef.current?.();
    pendingScrollRestoreRef.current = null;
    suppressAutoScrollOnceRef.current = true;
    pendingNotificationTargetRef.current = { conversationId: activeId, messageId: msgId };
    setMessageTargetRequest(previous => previous + 1);
  }, [activeId, cancelOpenBottomLock]);

  const togglePinConv = React.useCallback(async (c: SSConversation) => {
    const pinned = !isPinnedConv(c);
    try {
      await apiClient.post(`/api/supraspace/conversations/${c._id}/pin`, { pinned }, { headers: { Authorization: `Bearer ${token}` } });
      patchConv(c._id, { pinnedBy: pinned ? Array.from(new Set([...(c.pinnedBy || []), uid])) : (c.pinnedBy || []).filter(x => String(x) !== uid) });
    } catch {
      toast.error(`Could not ${pinned ? 'pin' : 'unpin'} this conversation`);
    }
  }, [isPinnedConv, patchConv, uid, token]);
  const toggleArchiveConv = React.useCallback(async (c: SSConversation) => {
    const leftChannel = c.type === 'group' && (c.leftBy || []).map(String).includes(uid);
    if (leftChannel) {
      toast.info('Left channels remain read-only in Archive.');
      return;
    }
    const archived = !isArchivedConv(c);
    patchConv(c._id, { archivedBy: archived ? [...(c.archivedBy || []), uid] : (c.archivedBy || []).filter(x => String(x) !== uid) });
    try {
      await ctxArchiveConversation(c._id, archived);
    } catch {
      patchConv(c._id, { archivedBy: c.archivedBy || [] });
      toast.error('Could not update archive state.');
    }
  }, [ctxArchiveConversation, isArchivedConv, patchConv, uid]);
  const deleteConversation = async (c: SSConversation) => {
    setConfirmDelete(false); setShowInfo(false);
    try {
      const r = await apiClient.delete(`/api/supraspace/conversations/${c._id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.data?.data?.left) {
        setConvos(p => p.map(x => x._id === c._id ? {
          ...x,
          members: x.members.filter(member => member._id !== uid),
          archivedBy: [...new Set([...(x.archivedBy || []), uid])],
          leftBy: [...new Set([...(x.leftBy || []), uid])],
          unreadCount: 0,
          manualUnread: false,
        } : x));
      } else {
        setConvos(p => p.filter(x => x._id !== c._id));
      }
      setActiveId(prev => prev === c._id ? null : prev);
      setMsgs(p => { const n = { ...p }; delete n[c._id]; return n; });
      ctxRefreshConvosRef.current();
    } catch (e) { showUploadNotice('error', getErrorMessage(e, 'Failed to delete.')); }
  };
  const addMembers = async (ids: string[]) => {
    if (!activeConv) return;
    try {
      const r = await apiClient.patch(`/api/supraspace/conversations/${activeConv._id}`, { addMembers: ids }, { headers: { Authorization: `Bearer ${token}` } });
      const updatedConversation = r.data?.data as SSConversation | undefined;
      if (!updatedConversation?._id) throw new Error('The updated member list was unavailable.');
      patchConv(activeConv._id, updatedConversation);
      ctxPatchConversation(updatedConversation);
      setManageOpen(false);
      showUploadNotice('success', `${ids.length} ${ids.length === 1 ? 'member' : 'members'} added.`);
    } catch (e) {
      showUploadNotice('error', getErrorMessage(e, 'Failed to add members.'));
    }
  };
  const removeMember = async (memberId: string) => {
    if (!activeConv) return;
    const leaving = memberId === uid;
    try {
      const r = await apiClient.patch(`/api/supraspace/conversations/${activeConv._id}`, { removeMembers: [memberId] }, { headers: { Authorization: `Bearer ${token}` } });
      if (leaving) {
        setConvos(p => p.map(x => x._id === activeConv._id ? {
          ...x,
          members: x.members.filter(member => member._id !== uid),
          archivedBy: [...new Set([...(x.archivedBy || []), uid])],
          leftBy: [...new Set([...(x.leftBy || []), uid])],
          unreadCount: 0,
          manualUnread: false,
        } : x));
        setActiveId(null);
        setShowInfo(false);
      }
      else if (r.data?.data) patchConv(activeConv._id, r.data.data);
    } catch (e) { showUploadNotice('error', getErrorMessage(e, 'Failed to remove member.')); }
  };
  const setChannelGrok = async (enabled: boolean) => {
    if (!activeConv || !token || grokSaving || activeConv.canToggleGrok !== true) return;
    const previous = activeConv.grokEnabled;
    setGrokSaving(true);
    patchConv(activeConv._id, { grokEnabled: enabled });
    ctxPatchConversation({ _id: activeConv._id, grokEnabled: enabled });
    try {
      await apiClient.patch(`/api/supraspace/conversations/${activeConv._id}/grok`, { enabled }, {
        headers: { Authorization: `Bearer ${token}` },
        _skipAuthRefresh: true,
      } as AxiosRequestConfig & { _skipAuthRefresh?: boolean });
    } catch (error) {
      patchConv(activeConv._id, { grokEnabled: previous });
      ctxPatchConversation({ _id: activeConv._id, grokEnabled: previous });
      showUploadNotice('error', grokToggleErrorMessage(error));
    } finally {
      setGrokSaving(false);
    }
  };
  const updateChannelDetails = async (name: string, emoji: string) => {
    if (!activeConv || !name.trim()) return;
    const next = { name: name.trim(), emoji: emoji.trim() || null };
    patchConv(activeConv._id, next);
    try { await apiClient.patch(`/api/supraspace/conversations/${activeConv._id}`, next, { headers: { Authorization: `Bearer ${token}` } }); } catch { }
  };
  const applyTheme = async (t: { accent: string | null; wallpaper: string | null; emoji: string | null }) => {
    if (!activeConv) return; setThemeOpen(false);
    patchConv(activeConv._id, { theme: { ...(activeConv.theme || {}), ...t } });
    try { await apiClient.patch(`/api/supraspace/conversations/${activeConv._id}/theme`, { theme: { ...(activeConv.theme || {}), ...t } }, { headers: { Authorization: `Bearer ${token}` } }); } catch { }
  };
  const uploadAvatar = (file: File) => {
    if (!activeConv) return;
    const convId = activeConv._id;
    const raw = URL.createObjectURL(file);
    const img = new window.Image();
    img.onerror = () => {
      URL.revokeObjectURL(raw);
      showUploadNotice('error', 'Could not read that image file.');
    };
    img.onload = () => {
      const canvas = document.createElement('canvas'); canvas.width = 400; canvas.height = 400;
      const ctx = canvas.getContext('2d');
      if (ctx) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 400, 400); ctx.drawImage(img, 0, 0, 400, 400); }
      URL.revokeObjectURL(raw);
      let dataUrl = '';
      try {
        dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      } catch {
        showUploadNotice('error', 'Failed to process that image.');
        return;
      }
      patchConv(convId, { avatar: dataUrl });
      canvas.toBlob(blob => {
        if (!blob) return;
        const fd = new FormData(); fd.append('avatar', blob, 'avatar.jpg');
        apiClient.post(`/api/supraspace/conversations/${convId}/avatar`, fd, { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } })
          .then(r => {
            if (r.data?.data?.avatar) patchConv(convId, { avatar: r.data.data.avatar });
          })
          .catch(e => showUploadNotice('error', getErrorMessage(e, 'Failed to update the group photo.')));
      }, 'image/jpeg', 0.9);
    };
    img.src = raw;
  };

  const handleAutrix = async (action: 'improve' | 'draft' | 'formal' | 'casual') => {
    setAutrixOpen(false); setAutrixLoading(true);
    const currentDraft = textareaRef.current?.innerText.replace(/\n$/, '') || inputTextRef.current || input;
    try {
      if (action === 'draft' && !currentDraft.trim() && activeId) {
        const r = await apiClient.post('/api/supraleo/draft', { conversationId: activeId }, { headers: { Authorization: `Bearer ${token}` } });
        const reply = r.data?.data?.draft || r.data?.data?.message || '';
        const nextReply = clampSupraSpaceMessageText(reply.trim());
        if (nextReply.length < reply.trim().length) showMessageLimitNotice();
        if (nextReply) { syncComposerText(nextReply, true); if (textareaRef.current) textareaRef.current.innerText = nextReply; }
        return;
      }
      const recent = activeMsgs.slice(-10).map(m => `${m.sender?.fullName || 'User'}: ${m.content || '(attachment)'}`).join('\n');
      const cName = activeConv?.name || 'this conversation';
      const prompts: Record<string, string> = {
        improve: `Improve this draft for clarity and professionalism. Return only the improved text:\n\n"${currentDraft.trim()}"`,
        formal: `Rewrite this message in a formal, professional tone. Return only the text:\n\n"${currentDraft.trim()}"`,
        casual: `Rewrite this message in a friendly, casual tone. Return only the text:\n\n"${currentDraft.trim()}"`,
        draft: `Draft a brief professional reply for "${cName}". Return only the message text.\n\nRecent:\n${recent || '(none)'}`,
      };
      const r = await apiClient.post('/api/supraleo/refine', { text: prompts[action] }, { headers: { Authorization: `Bearer ${token}` } });
      const reply = r.data?.data?.refined || '';
      const nextReply = clampSupraSpaceMessageText(reply.trim());
      if (nextReply.length < reply.trim().length) showMessageLimitNotice();
      if (nextReply) { syncComposerText(nextReply, true); if (textareaRef.current) textareaRef.current.innerText = nextReply; }
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'AI service is unavailable');
      if (msg && !/ai sharing was not allowed/i.test(msg)) toast.error(msg);
    } finally { setAutrixLoading(false); }
  };

  const handleFormattedLineBreak = React.useCallback(() => {
    const el = textareaRef.current;
    if (!el) return false;
    const value = el.innerText.replace(/\n$/, '');
    const cursor = getCaretOffset(el);
    const lineStart = value.lastIndexOf('\n', Math.max(cursor - 1, 0)) + 1;
    const lineEndRaw = value.indexOf('\n', cursor);
    const lineEnd = lineEndRaw === -1 ? value.length : lineEndRaw;
    const line = value.slice(lineStart, lineEnd);
    const leading = line.match(/^\s*/)?.[0] || '';
    const trimmed = line.trim();
    const activeListMode = activeFormatsRef.current.list ? 'bullet' : activeFormatsRef.current.numbered ? 'numbered' : null;

    if (/^[•◦▪]$/.test(trimmed)) {
      const insert = `\n${leading}${SS4_BULLET_GLYPHS[0]} `;
      const next = `${value.slice(0, cursor)}${insert}${value.slice(cursor)}`;
      if (next.length > SS4_MAX_MESSAGE_CHARS) {
        showMessageLimitNotice();
        return true;
      }
      const caret = cursor + insert.length;
      syncComposerText(next, true);
      setEditableTextAndCaret(next, caret);
      requestAnimationFrame(refreshActiveFormats);
      return true;
    }
    const bulletMatch = line.match(/^(\s*)([•◦▪])(\s+)(.*)$/);
    if (bulletMatch) {
      const listIndent = leading;
      const insert = `\n${listIndent}${bulletMatch[2]} `;
      const next = `${value.slice(0, cursor)}${insert}${value.slice(cursor)}`;
      if (next.length > SS4_MAX_MESSAGE_CHARS) {
        showMessageLimitNotice();
        return true;
      }
      const caret = cursor + insert.length;
      syncComposerText(next, true);
      setEditableTextAndCaret(next, caret);
      requestAnimationFrame(refreshActiveFormats);
      return true;
    }
    if (/^\d+\.$/.test(trimmed)) {
      const currentNum = parseInt(trimmed, 10) || 1;
      const insert = `\n${leading}${currentNum + 1}. `;
      const next = `${value.slice(0, cursor)}${insert}${value.slice(cursor)}`;
      if (next.length > SS4_MAX_MESSAGE_CHARS) {
        showMessageLimitNotice();
        return true;
      }
      const caret = cursor + insert.length;
      syncComposerText(next, true);
      setEditableTextAndCaret(next, caret);
      requestAnimationFrame(refreshActiveFormats);
      return true;
    }
    const numberedMatch = line.match(/^(\s*)(\d+)\.(\s+)(.*)$/);
    if (numberedMatch) {
      const nextNum = parseInt(numberedMatch[2], 10) + 1;
      const insert = `\n${numberedMatch[1]}${nextNum}. `;
      const next = `${value.slice(0, cursor)}${insert}${value.slice(cursor)}`;
      if (next.length > SS4_MAX_MESSAGE_CHARS) {
        showMessageLimitNotice();
        return true;
      }
      const caret = cursor + insert.length;
      syncComposerText(next, true);
      setEditableTextAndCaret(next, caret);
      requestAnimationFrame(refreshActiveFormats);
      return true;
    }
    if (activeListMode && trimmed) {
      const markerPrefix = activeListMode === 'bullet'
        ? `${leading}${SS4_BULLET_GLYPHS[0]} `
        : `${leading}${ss4FindPriorNumberedSibling(value, lineStart, leading.length) + 1}. `;
      const nextPrefix = activeListMode === 'bullet'
        ? markerPrefix
        : `${leading}${ss4FindPriorNumberedSibling(value, lineStart, leading.length) + 2}. `;
      const contentStart = lineStart + leading.length;
      const beforeCursor = value.slice(contentStart, Math.max(contentStart, cursor));
      const afterCursor = value.slice(Math.max(contentStart, cursor), lineEnd);
      const next = `${value.slice(0, lineStart)}${markerPrefix}${beforeCursor}\n${nextPrefix}${afterCursor}${value.slice(lineEnd)}`;
      if (next.length > SS4_MAX_MESSAGE_CHARS) {
        showMessageLimitNotice();
        return true;
      }
      const caret = lineStart + markerPrefix.length + beforeCursor.length + 1 + nextPrefix.length;
      syncComposerText(next, true);
      setEditableTextAndCaret(next, caret);
      requestAnimationFrame(refreshActiveFormats);
      return true;
    }
    if (trimmed === '>') {
      const next = `${value.slice(0, lineStart)}${value.slice(cursor)}`;
      syncComposerText(next, true);
      setEditableTextAndCaret(next, lineStart);
      requestAnimationFrame(refreshActiveFormats);
      return true;
    }
    if (line.trimStart().startsWith('> ')) {
      const insert = `\n${leading}> `;
      const next = `${value.slice(0, cursor)}${insert}${value.slice(cursor)}`;
      if (next.length > SS4_MAX_MESSAGE_CHARS) {
        showMessageLimitNotice();
        return true;
      }
      const caret = cursor + insert.length;
      syncComposerText(next, true);
      setEditableTextAndCaret(next, caret);
      requestAnimationFrame(refreshActiveFormats);
      return true;
    }
    return false;
  }, [refreshActiveFormats, setEditableTextAndCaret, showMessageLimitNotice, syncComposerText]);

  const insertComposerSoftLineBreak = React.useCallback(() => {
    const el = textareaRef.current;
    if (!el) return false;
    const currentText = el.innerText.replace(/\n$/, '');
    const selectedLength = getContentEditableSelectionLength(el);
    if (currentText.length - selectedLength + 1 > SS4_MAX_MESSAGE_CHARS) {
      showMessageLimitNotice();
      return true;
    }

    el.focus();
    const selection = window.getSelection();
    if (
      !selection
      || selection.rangeCount === 0
      || !selection.anchorNode
      || !el.contains(selection.anchorNode)
    ) {
      focusComposerAtSavedCaret();
    }

    const caret = getRichEditorCaretFormattingSnapshot(el);

    insertSoftLineBreakWithCaretFormatting(
      el,
      activeFontFamilyChosen
        ? activeFontFamily
        : caret?.fontFamilyExplicit
          ? caret.fontFamily
          : null,
      activeFontSizeChosen
        ? activeFontSize
        : caret?.fontSizeExplicit
          ? caret.fontSize
          : null,
      {
        bold: caret?.bold ? true : null,
        italic: caret?.italic ? true : null,
        underline: caret?.underline ? true : null,
        strike: caret?.strike ? true : null,
      },
      activeTextColorChosen
        ? activeTextColor
        : caret?.colorExplicit
          ? caret.color
          : null,
    );

    const nextText = stripSupraSpaceTypingMarkers(
      el.innerText.replace(/\n$/, ''),
    );
    syncComposerText(nextText, true);
    saveComposerSelection();
    requestAnimationFrame(refreshActiveFormats);
    return true;
  }, [
    activeFontFamily,
    activeFontFamilyChosen,
    activeFontSize,
    activeFontSizeChosen,
    activeTextColor,
    activeTextColorChosen,
    focusComposerAtSavedCaret,
    refreshActiveFormats,
    saveComposerSelection,
    showMessageLimitNotice,
    syncComposerText,
  ]);

  const applyFormat = React.useCallback((
    type: RichTextFormat | 'link' | 'codeblock',
  ) => {
    const el = textareaRef.current;
    if (!el) return;

    const inlineFormat = (
      ['bold', 'italic', 'underline', 'strike'] as RichTextFormat[]
    ).includes(type as RichTextFormat)
      ? type as SS4InlineTypingFormat
      : null;
    const range = getRichEditorSelectionRange(
      el,
      composerSelectionRangeRef.current,
    );

    if (inlineFormat && range.collapsed) {
      el.focus();
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);

      const caretBefore = getRichEditorCaretFormattingSnapshot(el);
      const command = ss4InlineCommandForFormat(inlineFormat);
      const currentValue = caretBefore
        ? caretBefore[inlineFormat]
        : document.queryCommandState(command);
      const nextValue = !currentValue;
      const nextTypingFormats = {
        ...ss4TypingPreferencesFromCaretSnapshot(caretBefore),
        [inlineFormat]: nextValue,
      };

      document.execCommand('styleWithCSS', false, 'true');
      document.execCommand(command, false);

      insertTypingStyleCaretMarker(
        el,
        caretBefore?.fontFamilyExplicit ? caretBefore.fontFamily : null,
        caretBefore?.fontSizeExplicit ? caretBefore.fontSize : null,
        nextTypingFormats,
        caretBefore?.colorExplicit ? caretBefore.color : null,
      );

      const liveSelection = window.getSelection();
      const liveRange = liveSelection?.rangeCount
        ? liveSelection.getRangeAt(0).cloneRange()
        : range.cloneRange();
      composerSelectionRangeRef.current = liveRange;

      activeTypingFormatsRef.current = nextTypingFormats;
      activeFormatsRef.current = {
        ...activeFormatsRef.current,
        [inlineFormat]: nextValue,
      };
      setActiveTypingFormats(nextTypingFormats);
      setActiveFormats(previous => ({
        ...previous,
        [inlineFormat]: nextValue,
      }));
      requestAnimationFrame(refreshActiveFormats);
      return;
    }

    if ((type === 'list' || type === 'numbered') && range.collapsed) {
      const value = el.innerText.replace(/\n$/, '');
      const cursor = getCaretOffset(el);
      const lineStart = value.lastIndexOf('\n', Math.max(cursor - 1, 0)) + 1;
      const lineEndRaw = value.indexOf('\n', cursor);
      const lineEnd = lineEndRaw === -1 ? value.length : lineEndRaw;
      const line = value.slice(lineStart, lineEnd);
      const leading = line.match(/^\s*/)?.[0] || '';
      const contentStart = lineStart + leading.length;
      const body = line.slice(leading.length).replace(/^(?:[•◦▪]|\d+\.)\s*/, '');
      const bodyBeforeCursor = value
        .slice(contentStart, Math.max(contentStart, cursor))
        .replace(/^(?:[•◦▪]|\d+\.)\s*/, '');
      const currentActive = type === 'list'
        ? activeFormatsRef.current.list
        : activeFormatsRef.current.numbered;
      const activating = !currentActive;
      const marker = type === 'list'
        ? `${SS4_BULLET_GLYPHS[0]} `
        : `${ss4FindPriorNumberedSibling(value, lineStart, leading.length) + 1}. `;
      const replacementLine = activating
        ? `${leading}${marker}${body}`
        : `${leading}${body}`;
      const next = `${value.slice(0, lineStart)}${replacementLine}${value.slice(lineEnd)}`;

      if (next.length > SS4_MAX_MESSAGE_CHARS) {
        showMessageLimitNotice();
        return;
      }

      const caret = lineStart
        + leading.length
        + (activating ? marker.length : 0)
        + Math.min(bodyBeforeCursor.length, body.length);
      const nextFormats = {
        ...activeFormatsRef.current,
        list: type === 'list' ? activating : false,
        numbered: type === 'numbered' ? activating : false,
      };

      activeFormatsRef.current = nextFormats;
      setActiveFormats(nextFormats);
      syncComposerText(next, true);
      setEditableTextAndCaret(next, caret);
      saveComposerSelection();
      requestAnimationFrame(refreshActiveFormats);
      return;
    }

    el.focus();
    const selectedText = range.toString();

    const nextRange = executeRichEditorCommandPreservingSelection(
      el,
      range,
      () => {
        const commandMap: Partial<Record<RichTextFormat, string>> = {
          bold: 'bold',
          italic: 'italic',
          underline: 'underline',
          strike: 'strikeThrough',
          list: 'insertUnorderedList',
          numbered: 'insertOrderedList',
        };

        const command = commandMap[type as RichTextFormat];
        if (command) {
          document.execCommand(command, false);
          return;
        }

        if (type === 'quote') {
          const currentBlock = String(
            document.queryCommandValue('formatBlock') || '',
          )
            .toLowerCase()
            .replace(/[<>]/g, '');
          document.execCommand(
            'formatBlock',
            false,
            currentBlock.includes('blockquote') ? 'div' : 'blockquote',
          );
          return;
        }

        if (type === 'code') {
          document.execCommand('styleWithCSS', false, 'true');
          const currentFont = String(
            document.queryCommandValue('fontName') || '',
          ).toLowerCase();
          const codeIsActive =
            /(monospace|courier|consolas|menlo|monaco)/i.test(
              currentFont,
            );
          document.execCommand(
            'fontName',
            false,
            codeIsActive ? 'Geist' : 'monospace',
          );
          return;
        }

        if (type === 'codeblock') {
          const currentBlock = String(
            document.queryCommandValue('formatBlock') || '',
          )
            .toLowerCase()
            .replace(/[<>]/g, '');
          document.execCommand(
            'formatBlock',
            false,
            currentBlock === 'pre' ? 'div' : 'pre',
          );
          return;
        }

        if (type === 'link') {
          const href = window.prompt(
            'Enter a web or email link',
            /^https?:\/\//i.test(selectedText) ? selectedText : 'https://',
          )?.trim();
          if (!href) return;
          if (!isSafeSupraSpaceLinkHref(href)) {
            toast.error('Use an http(s) or mailto link.');
            return;
          }
          if (selectedText) {
            document.execCommand('createLink', false, href);
          } else {
            document.execCommand('insertText', false, href);
          }
        }
      },
      {
        normalizeListExit: type === 'list' || type === 'numbered',
      },
    );

    if (nextRange) {
      composerSelectionRangeRef.current = nextRange;
    }

    if (inlineFormat) {
      const nextValue = document.queryCommandState(
        ss4InlineCommandForFormat(inlineFormat),
      );
      const nextTypingFormats = {
        ...activeTypingFormatsRef.current,
        [inlineFormat]: nextValue,
      };
      const nextFormats = {
        ...activeFormatsRef.current,
        [inlineFormat]: nextValue,
      };
      activeTypingFormatsRef.current = nextTypingFormats;
      activeFormatsRef.current = nextFormats;
      setActiveTypingFormats(nextTypingFormats);
      setActiveFormats(nextFormats);
    }

    const nextText = el.innerText.replace(/\n$/, '');
    syncComposerText(nextText, true);
    saveComposerSelection();
    requestAnimationFrame(refreshActiveFormats);
  }, [
    getCaretOffset,
    refreshActiveFormats,
    saveComposerSelection,
    setEditableTextAndCaret,
    showMessageLimitNotice,
    syncComposerText,
  ]);

  const insertComposerTable = React.useCallback(() => {
    const editor = textareaRef.current;
    if (!editor) return;
    editor.focus();
    const range = getRichEditorSelectionRange(editor, composerSelectionRangeRef.current);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.execCommand('insertHTML', false, createSupraSpaceEditorTableHtml());
    const serialized = htmlToMarkdown(editor);
    if (serialized.length > SS4_MAX_MESSAGE_CHARS) {
      toast.error(SS4_MESSAGE_LIMIT_ERROR);
      return;
    }
    syncComposerText(serialized, true);
    saveComposerSelection();
  }, [saveComposerSelection, syncComposerText]);

  const handleListIndent = React.useCallback((outdent: boolean): boolean => {
    const el = textareaRef.current;
    if (!el) return false;
    const value = el.innerText.replace(/\n$/, '');
    const cursor = getCaretOffset(el);
    const lineStart = value.lastIndexOf('\n', Math.max(cursor - 1, 0)) + 1;
    const lineEndRaw = value.indexOf('\n', cursor);
    const lineEnd = lineEndRaw === -1 ? value.length : lineEndRaw;
    const line = value.slice(lineStart, lineEnd);

    const bulletMatch = line.match(/^(\s*)([•◦▪])(\s+)(.*)$/);
    const numberedMatch = !bulletMatch ? line.match(/^(\s*)(\d+)\.(\s+)(.*)$/) : null;
    if (!bulletMatch && !numberedMatch) return false;

    const leading = (bulletMatch || numberedMatch)![1];
    if (outdent && leading.length === 0) return true;
    const nextLeading = outdent
      ? leading.slice(0, Math.max(0, leading.length - SS4_LIST_INDENT_STEP.length))
      : leading + SS4_LIST_INDENT_STEP;

    let newLine: string;
    if (bulletMatch) {
      const glyphIdx = SS4_BULLET_GLYPHS.indexOf(bulletMatch[2]);
      const nextGlyphIdx = outdent
        ? ((glyphIdx - 1) % SS4_BULLET_GLYPHS.length + SS4_BULLET_GLYPHS.length) % SS4_BULLET_GLYPHS.length
        : (glyphIdx + 1) % SS4_BULLET_GLYPHS.length;
      newLine = `${nextLeading}${SS4_BULLET_GLYPHS[nextGlyphIdx]} ${bulletMatch[4]}`;
    } else {
      const priorSibling = ss4FindPriorNumberedSibling(value, lineStart, nextLeading.length);
      newLine = `${nextLeading}${priorSibling + 1}. ${numberedMatch![4]}`;
    }

    const next = `${value.slice(0, lineStart)}${newLine}${value.slice(lineEnd)}`;
    if (next.length > SS4_MAX_MESSAGE_CHARS) {
      showMessageLimitNotice();
      return true;
    }
    const caret = cursor + (newLine.length - line.length);
    syncComposerText(next, true);
    setEditableTextAndCaret(next, Math.max(lineStart, caret));
    requestAnimationFrame(refreshActiveFormats);
    return true;
  }, [refreshActiveFormats, setEditableTextAndCaret, showMessageLimitNotice, syncComposerText]);

  const applyTextColor = React.useCallback((color: string) => {
    const root = textareaRef.current;
    if (!root) return;
    activeTextColorRef.current = color;
    activeTextColorChosenRef.current = true;

    const range = getRichEditorSelectionRange(
      root,
      composerSelectionRangeRef.current,
    );
    root.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);

    if (!range.collapsed) {
      const nextRange = executeRichEditorCommandPreservingSelection(
        root,
        range,
        () => applyTextColorToRichEditorSelection(root, color),
      );
      if (nextRange) composerSelectionRangeRef.current = nextRange;
      syncComposerText(root.innerText.replace(/\n$/, ''), true);
      setActiveTextColor(prev => prev === color ? prev : color);
      setActiveTextColorChosen(prev => prev === true ? prev : true);
      saveComposerSelection();
      requestAnimationFrame(refreshActiveFormats);
      return;
    }

    const caretBefore = getRichEditorCaretFormattingSnapshot(root);
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand('foreColor', false, color);

    insertTypingStyleCaretMarker(
      root,
      caretBefore?.fontFamilyExplicit ? caretBefore.fontFamily : null,
      caretBefore?.fontSizeExplicit ? caretBefore.fontSize : null,
      ss4TypingPreferencesFromCaretSnapshot(caretBefore),
      color,
    );

    composerSelectionRangeRef.current = window.getSelection()?.rangeCount
      ? window.getSelection()!.getRangeAt(0).cloneRange()
      : range.cloneRange();

    setActiveTextColor(prev => prev === color ? prev : color);
    setActiveTextColorChosen(prev => prev === true ? prev : true);
    saveComposerSelection();
    requestAnimationFrame(refreshActiveFormats);
  }, [
    refreshActiveFormats,
    saveComposerSelection,
    syncComposerText,
  ]);

  const applyComposerFontFamily = React.useCallback((fontFamily: SS4FontFamilyId) => {
    activeFontFamilyRef.current = fontFamily;
    activeFontFamilyChosenRef.current = true;
    setActiveFontFamilyChosen(prev => prev === true ? prev : true);
    setActiveFontFamily(prev => prev === fontFamily ? prev : fontFamily);

    const root = textareaRef.current;
    if (!root) return;
    const range = getRichEditorSelectionRange(
      root,
      composerSelectionRangeRef.current,
    );

    if (!range.collapsed) {
      const nextRange = executeRichEditorCommandPreservingSelection(
        root,
        range,
        () => applyFontFamilyToRichEditorSelection(root, fontFamily),
      );
      if (nextRange) composerSelectionRangeRef.current = nextRange;
      syncComposerText(root.innerText.replace(/\n$/, ''), true);
      saveComposerSelection();
      requestAnimationFrame(refreshActiveFormats);
      return;
    }

    root.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    const caretBefore = getRichEditorCaretFormattingSnapshot(root);

    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(
      'fontName',
      false,
      ss4FontFamilyCss(fontFamily),
    );

    insertTypingStyleCaretMarker(
      root,
      fontFamily,
      caretBefore?.fontSizeExplicit ? caretBefore.fontSize : null,
      ss4TypingPreferencesFromCaretSnapshot(caretBefore),
      caretBefore?.colorExplicit ? caretBefore.color : null,
    );

    composerSelectionRangeRef.current = window.getSelection()?.rangeCount
      ? window.getSelection()!.getRangeAt(0).cloneRange()
      : range.cloneRange();

    activeFontFamilyRef.current = fontFamily;
    activeFontFamilyChosenRef.current = true;
    setActiveFontFamily(prev => prev === fontFamily ? prev : fontFamily);
    setActiveFontFamilyChosen(prev => prev === true ? prev : true);
    saveComposerSelection();
    requestAnimationFrame(refreshActiveFormats);
  }, [
    refreshActiveFormats,
    saveComposerSelection,
    syncComposerText,
  ]);

  const applyComposerFontSize = React.useCallback((fontSize: SS4FontSize) => {
    activeFontSizeRef.current = fontSize;
    activeFontSizeChosenRef.current = true;
    setActiveFontSizeChosen(prev => prev === true ? prev : true);
    setActiveFontSize(prev => prev === fontSize ? prev : fontSize);

    const root = textareaRef.current;
    if (!root) return;
    const range = getRichEditorSelectionRange(
      root,
      composerSelectionRangeRef.current,
    );

    if (!range.collapsed) {
      const nextRange = executeRichEditorCommandPreservingSelection(
        root,
        range,
        () => applyFontSizeToRichEditorSelection(root, fontSize),
      );
      if (nextRange) composerSelectionRangeRef.current = nextRange;
      syncComposerText(root.innerText.replace(/\n$/, ''), true);
      saveComposerSelection();
      requestAnimationFrame(refreshActiveFormats);
      return;
    }

    root.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    const caretBefore = getRichEditorCaretFormattingSnapshot(root);

    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand('fontSize', false, '7');

    insertTypingStyleCaretMarker(
      root,
      caretBefore?.fontFamilyExplicit ? caretBefore.fontFamily : null,
      fontSize,
      ss4TypingPreferencesFromCaretSnapshot(caretBefore),
      caretBefore?.colorExplicit ? caretBefore.color : null,
    );

    composerSelectionRangeRef.current = window.getSelection()?.rangeCount
      ? window.getSelection()!.getRangeAt(0).cloneRange()
      : range.cloneRange();

    activeFontSizeRef.current = fontSize;
    activeFontSizeChosenRef.current = true;
    setActiveFontSize(prev => prev === fontSize ? prev : fontSize);
    setActiveFontSizeChosen(prev => prev === true ? prev : true);
    saveComposerSelection();
    requestAnimationFrame(refreshActiveFormats);
  }, [
    refreshActiveFormats,
    saveComposerSelection,
    syncComposerText,
  ]);

  const handleComposerTypographyBeforeInput = React.useCallback((event: React.FormEvent<HTMLDivElement>) => {
    const inputEvent = event.nativeEvent as InputEvent;
    if (inputEvent.isComposing || inputEvent.inputType === 'insertCompositionText') return;
    if (inputEvent.inputType === 'insertFromPaste' || inputEvent.inputType === 'insertFromDrop') {
      const pastedAttachments = clipboardAttachmentFiles(inputEvent.dataTransfer);
      if (pastedAttachments.length > 0 && handleUploadFilesRef.current) {
        event.preventDefault();
        void handleUploadFilesRef.current(pastedAttachments);
        return;
      }
    }
    if (
      inputEvent.inputType === 'insertParagraph'
      || inputEvent.inputType === 'insertLineBreak'
    ) {
      if (handleFormattedLineBreak()) {
        event.preventDefault();
        return;
      }
      if (isMobileViewport || isStandaloneApp) {
        event.preventDefault();
        insertComposerSoftLineBreak();
        return;
      }
    }
    const incomingText = [
      'insertText',
      'insertCompositionText',
      'insertReplacementText',
    ].includes(inputEvent.inputType)
      ? inputEvent.data || ''
      : '';
    const root = event.currentTarget;
    const selectedFontFamily = activeFontFamilyChosenRef.current ? activeFontFamilyRef.current : null;
    const selectedFontSize = activeFontSizeChosenRef.current ? activeFontSizeRef.current : null;
    const selectedTypingFormats = activeTypingFormatsRef.current;
    const selectedTextColor = activeTextColorChosenRef.current ? activeTextColorRef.current : null;

    if (incomingText) {
      const currentText = root.innerText.replace(/\n$/, '');
      const selectedLength = getContentEditableSelectionLength(root);
      const remaining = SS4_MAX_MESSAGE_CHARS - Math.max(0, currentText.length - selectedLength);
      const limitedText = clampSupraSpaceMessageText(incomingText, remaining);

      if (!limitedText) {
        event.preventDefault();
        showMessageLimitNotice();
        return;
      }

      if (limitedText.length < incomingText.length) {
        event.preventDefault();
        const inserted = insertPreselectedTypographyText(
          event,
          selectedFontFamily,
          selectedFontSize,
          selectedTypingFormats,
          selectedTextColor,
          limitedText,
        );
        if (!inserted) document.execCommand('insertText', false, limitedText);
        showMessageLimitNotice();
        requestAnimationFrame(() => {
          const activeRoot = textareaRef.current;
          if (!activeRoot) return;
          syncComposerText(activeRoot.innerText.replace(/\n$/, ''));
          saveComposerSelection();
          refreshActiveFormats();
        });
        return;
      }
    }

    const inserted = insertPreselectedTypographyText(
      event,
      selectedFontFamily,
      selectedFontSize,
      selectedTypingFormats,
      selectedTextColor,
    );
    if (!inserted) return;
    requestAnimationFrame(() => {
      const root = textareaRef.current;
      if (!root) return;
      syncComposerText(root.innerText.replace(/\n$/, ''));
      saveComposerSelection();
      refreshActiveFormats();
    });
  }, [
    handleFormattedLineBreak,
    insertComposerSoftLineBreak,
    isMobileViewport,
    isStandaloneApp,
    refreshActiveFormats,
    saveComposerSelection,
    showMessageLimitNotice,
    syncComposerText,
  ]);

  const chooseExpandedTextColor = React.useCallback((color: string) => {
    setTextPalette(prev => {
      if (prev.includes(color)) return prev;
      const replaceIndex = prev.includes(activeTextColor) ? prev.indexOf(activeTextColor) : prev.length - 1;
      const next = [...prev];
      next[replaceIndex] = color;
      return next;
    });
    applyTextColor(color);
    setTextColorPickerOpen(false);
  }, [activeTextColor, applyTextColor]);

  const applyMobileTextColor = React.useCallback((color: string) => {
    applyTextColor(color);
    setTimeout(() => textareaRef.current?.focus(), 0);
  }, [applyTextColor]);

  const restoreComposerAfterMobilePicker = React.useCallback(() => {
    if (!isStandaloneApp && !isMobileViewport) return;
    window.setTimeout(() => {
      focusComposerAtSavedCaret();
    }, 120);
  }, [focusComposerAtSavedCaret, isMobileViewport, isStandaloneApp]);

  const prepareMobileMediaPicker = React.useCallback(() => {
    saveComposerSelection();
    setEmojiOpen(false);
    setTextColorPickerOpen(false);
    setGifOpen(false);
    setMobileAttachSheetOpen(false);
    setMobileFilePickerOpen(false);
  }, [saveComposerSelection]);

  const openMobileAttachSheet = React.useCallback((event?: React.SyntheticEvent<HTMLElement>) => {
    event?.preventDefault();
    event?.stopPropagation();
    saveComposerSelection();
    setEmojiOpen(false);
    setTextColorPickerOpen(false);
    setGifOpen(false);
    setMobileFilePickerOpen(false);
    textareaRef.current?.blur();
    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLElement && composerDockRef.current?.contains(activeElement)) {
      activeElement.blur();
    }
    window.getSelection()?.removeAllRanges();
    window.setTimeout(() => window.getSelection()?.removeAllRanges(), 0);
    setMobileAttachSheetOpen(true);
  }, [saveComposerSelection]);

  const openMobileImagePicker = React.useCallback(() => {
    prepareMobileMediaPicker();
    imageFileRef.current?.click();
  }, [prepareMobileMediaPicker]);

  const openMobileVideoPicker = React.useCallback(() => {
    prepareMobileMediaPicker();
    videoFileRef.current?.click();
  }, [prepareMobileMediaPicker]);

  const openMobileCameraPicker = React.useCallback(() => {
    prepareMobileMediaPicker();
    cameraFileRef.current?.click();
  }, [prepareMobileMediaPicker]);

  const openMobileFilesPicker = React.useCallback(() => {
    prepareMobileMediaPicker();
    fileRef.current?.click();
  }, [prepareMobileMediaPicker]);

  const pasteMediaFromClipboard = React.useCallback(async () => {
    if (!activeId) return;
    try {
      const files = await readSS4ClipboardMediaFiles();
      if (!files.length) {
        showUploadNotice('error', 'No image or video found on clipboard. Use Photos & Videos instead.');
        return;
      }
      await handleUploadFilesRef.current?.(files);
      setMobileAttachSheetOpen(false);
      setGifOpen(false);
      setMobileFilePickerOpen(false);
      restoreComposerAfterMobilePicker();
    } catch (error) {
      showUploadNotice('error', getErrorMessage(error, 'This browser cannot paste copied media here. Use Photos & Videos instead.'));
    }
  }, [activeId, restoreComposerAfterMobilePicker, showUploadNotice]);

  const formatButtonClass = React.useCallback((format: RichTextFormat) => cn(
    'h-9 w-9 flex items-center justify-center rounded-lg transition-colors hover:bg-(--bg-hover)',
    activeFormats[format] && 'ss4-video-btn'
  ), [activeFormats]);

  const formatIconStyle = React.useCallback((format: RichTextFormat): React.CSSProperties => ({
    color: activeFormats[format] ? 'var(--accent-text)' : 'var(--text-secondary)',
  }), [activeFormats]);

  const handleDM = async (targetId: string) => {
    setShowModal({ open: false, tab: 'dm' }); setActiveUsersOpen(false);
    try {
      const r = await apiClient.post('/api/supraspace/conversations/direct', { targetUserId: targetId }, { headers: { Authorization: `Bearer ${token}` } });
      const c = r.data?.data;
      setConvos(p => p.find(x => x._id === c._id) ? p : [c, ...p]); openConversation(c._id);
    } catch (e) { showUploadNotice('error', getErrorMessage(e, 'Failed to start conversation.')); }
  };
  const handleGroup = async (name: string, ids: string[], emoji?: string) => {
    setShowModal({ open: false, tab: 'dm' });
    try { const r = await apiClient.post('/api/supraspace/conversations/group', { name, emoji, memberIds: ids }, { headers: { Authorization: `Bearer ${token}` } }); setConvos(p => [r.data?.data, ...p]); openConversation(r.data?.data._id); } catch (e) { showUploadNotice('error', getErrorMessage(e, 'Failed to create channel.')); }
  };
  const handleCreateSpace = async (name: string, convIds: string[], emoji?: string) => {
    setShowModal({ open: false, tab: 'dm' });
    try {
      const r = await apiClient.post('/api/supraspace/spaces', { name, emoji }, { headers: { Authorization: `Bearer ${token}` } });
      const newSpaceId = r.data?.data?._id;
      refreshSpaces();
    } catch (e) { showUploadNotice('error', getErrorMessage(e, 'Failed to create space.')); }
  };
  const handleMoveToSpace = React.useCallback(async (convId: string, spaceId: string | null) => {
    try {
      await apiClient.patch(`/api/supraspace/conversations/${convId}/space`, { spaceId }, { headers: { Authorization: `Bearer ${token}` } });
      setConvos(p => p.map(c => c._id === convId ? { ...c, spaceId: spaceId || null } : c));
    } catch { }
  }, [token]);
  const handleDeleteSpace = async (spaceId: string) => {
    setDeleteSpaceConfirm(null);
    try {
      await apiClient.delete(`/api/supraspace/spaces/${spaceId}`, { headers: { Authorization: `Bearer ${token}` } });
      setConvos(p => p.map(c => c.spaceId === spaceId ? { ...c, spaceId: null } : c));
      setLocalSpaceOrder(p => p.filter(id => id !== spaceId));
      refreshSpaces();
    } catch { }
  };
  const handleSpaceDrop = (fromSpaceId: string, targetSpaceId: string) => {
    if (fromSpaceId === targetSpaceId) return;
    const base = localSpaceOrder.length ? localSpaceOrder : ctxSpaces.map(sp => sp._id);
    const order = [...base];
    const fromIdx = order.indexOf(fromSpaceId);
    if (fromIdx !== -1) order.splice(fromIdx, 1);
    const toIdx = order.indexOf(targetSpaceId);
    order.splice(toIdx, 0, fromSpaceId);
    setLocalSpaceOrder(order);
  };
  const handleReorderConv = (fromId: string, beforeId: string) => {
    const allGroupIds = normalList.filter(c => c.type === 'group').map(c => c._id);
    const base = localConvOrder.length ? [...localConvOrder] : allGroupIds;
    allGroupIds.forEach(id => { if (!base.includes(id)) base.push(id); });
    const fromIdx = base.indexOf(fromId);
    if (fromIdx !== -1) base.splice(fromIdx, 1);
    const toIdx = base.indexOf(beforeId);
    base.splice(toIdx >= 0 ? toIdx : base.length, 0, fromId);
    setLocalConvOrder(base);
  };

  handleMoveToSpaceRef.current = handleMoveToSpace;
  handleSpaceDropRef.current = handleSpaceDrop;
  handleReorderConvRef.current = handleReorderConv;

  const loadMore = React.useCallback(async () => {
    if (!activeId || !hasMore[activeId] || loadingMsgs || pendingNotificationTargetRef.current || messageTargetLoading) return;
    if (forceScrollToBottomRef.current === activeId) return;
    const scrollEl = messageScrollRef.current;
    if (scrollEl) {
      pendingScrollRestoreRef.current = {
        convId: activeId,
        scrollHeight: scrollEl.scrollHeight,
        scrollTop: scrollEl.scrollTop,
      };
    }
    setLoadingMsgs(true);
    setLoadingOlderMessages(true);
    try {
      const r = await apiClient.get(`/api/supraspace/conversations/${activeId}/messages`, { headers: { Authorization: `Bearer ${token}` }, params: { before: activeMsgs[0]?.createdAt, beforeId: activeMsgs[0]?._id, limit: SS4_MESSAGE_PAGE_SIZE } });
      const d = r.data?.data || [];
      setMsgs(p => {
        const nextMessages = mergeMessages(p[activeId] || [], d);
        const expectedUnreadCount = unreadBoundaryPendingCountsRef.current[activeId];
        const unreadBoundaryMessageId = findSupraSpaceUnreadBoundary(nextMessages, uid, expectedUnreadCount);
        if (unreadBoundaryMessageId) {
          delete unreadBoundaryPendingCountsRef.current[activeId];
          setUnreadBoundaryMessageIds(previous => previous[activeId] === unreadBoundaryMessageId
            ? previous
            : { ...previous, [activeId]: unreadBoundaryMessageId });
        }
        return { ...p, [activeId]: nextMessages };
      });
      setHasMore(p => ({ ...p, [activeId]: d.length === SS4_MESSAGE_PAGE_SIZE }));
    } catch {
      pendingScrollRestoreRef.current = null;
    } finally { setLoadingMsgs(false); setLoadingOlderMessages(false); }
  }, [activeId, activeMsgs, hasMore, loadingMsgs, messageTargetLoading, token, uid]);

  const refreshActiveMedia = React.useCallback(() => {
    if (!activeId) return;
    void fetchConversationMessages(activeId, { force: true, silent: true });
  }, [activeId, fetchConversationMessages]);

  const retryFailedSendActionRef = React.useRef<(item: FailedSend) => void>(() => undefined);
  React.useLayoutEffect(() => {
    retryFailedSendActionRef.current = (item: FailedSend) => {
      if (inputTextRef.current.trim() || pendingFiles.length || pendingGif) {
        showUploadNotice('info', 'Send or save your current draft before retrying this message.');
        return;
      }
      item.localPreviewUrls?.forEach(url => {
        URL.revokeObjectURL(url);
        localAttachmentPreviewUrlsRef.current.delete(url);
      });
      restoredFailedSendRef.current = item;
      setFailedSends(previous => previous.filter(entry => entry.id !== item.id));
      void handleSend(item.scheduledAt, item);
    };
  });
  const retryFailedSend = React.useCallback((item: FailedSend) => retryFailedSendActionRef.current(item), []);

  const renderTimelineDateSeparator = React.useCallback((date: string) => <DateSep date={date} />, []);
  const renderUnreadMessagesDivider = React.useCallback(() => <UnreadMessagesDivider />, []);
  const activeMentionAliases = React.useMemo(() => {
    if (!activeConv) return [];
    return [
      ...(activeConv.type === 'group' ? ['all'] : []),
      ...mentionGroups.flatMap(group => mentionGroupAliases(group)),
      ...activeConv.members
        .filter(member => member._id !== uid)
        .flatMap(member => {
          const parts = member.fullName.trim().split(/\s+/).filter(Boolean);
          const display = parts.length >= 2 ? `${parts[0]} ${parts[parts.length - 1]}` : parts[0];
          return [display, member.fullName, member.username].filter(Boolean) as string[];
        }),
    ];
  }, [activeConv, mentionGroups, uid]);
  const activeGroupMentions = React.useMemo<SupraSpaceGroupMentionRender[]>(() => (
    mentionGroups.map(group => ({
      aliases: mentionGroupAliases(group),
      memberNames: mentionGroupMemberNames(group, allUsers),
    }))
  ), [allUsers, mentionGroups]);
  const renderTimelineMessage = React.useCallback((message: SSMessage, { showAvatar, hideTime }: { showAvatar: boolean; hideTime: boolean }) => (
    <Bubble
      message={message}
      isOwn={message.sender?._id === uid}
      showAvatar={showAvatar}
      uid={uid}
      onReply={setReplyTo}
      onDelete={handleDelete}
      onPin={requestPinToggle}
      isPinned={pinnedMsgIds.has(message._id)}
      onOpenMedia={setLightbox}
      mediaGallery={activeMediaGallery}
      onRefreshMedia={refreshActiveMedia}
      onJumpToMessage={jumpToMessage}
      onReact={handleReact}
      onVotePoll={handleVotePoll}
      onRsvp={handleRsvp}
      nameFor={nameFor}
      members={msgSeenByMembers[message._id] || EMPTY_MEMBERS_ARRAY}
      mentionAliases={activeMentionAliases}
      groupMentions={activeGroupMentions}
      hideTime={hideTime}
      disableActions={isArchivedActiveConv || hasLeftChannel}
      onEditSave={handleEdit}
      onForward={setForwardMsg}
      suppressActionsDuringScroll={messageScrollActive}
      defaultReactionEmoji={activeConv?.theme?.emoji || SS4_REACTIONS[0]}
      operationalKind={getOperationalMessageKind(message, activeConv?.name)}
      messageTextSize={messageTextSize}
      failedSend={failedSends.find(item => item.optimisticMessageId === message._id)}
      onRetryFailed={retryFailedSend}
    />
  ), [activeConv?.name, activeConv?.theme?.emoji, activeGroupMentions, activeMediaGallery, activeMentionAliases, failedSends, handleDelete, handleEdit, requestPinToggle, handleReact, handleRsvp, handleVotePoll, hasLeftChannel, isArchivedActiveConv, jumpToMessage, messageScrollActive, messageTextSize, msgSeenByMembers, nameFor, pinnedMsgIds, refreshActiveMedia, retryFailedSend, setForwardMsg, setLightbox, setReplyTo, uid]);

  const handleMessageScroll = React.useCallback(() => {
    const el = messageScrollRef.current;
    if (!el || !activeId) return;
    if (forceScrollToBottomRef.current === activeId && Date.now() <= openBottomLockUntilRef.current) {
      if (userScrollGestureRef.current) {
        cancelOpenBottomLock();
      } else {
        setShowJumpToLatest(false);
        return;
      }
    }
    if (userScrollGestureRef.current) {
      setMessageScrollActive(true);
      if (messageScrollIdleTimerRef.current) clearTimeout(messageScrollIdleTimerRef.current);
      messageScrollIdleTimerRef.current = setTimeout(() => setMessageScrollActive(false), 220);
    }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowJumpToLatest(distanceFromBottom > 360);
    if (!hasMore[activeId] || loadingMsgs) return;
    if (el.scrollTop < 180) loadMore();
  }, [activeId, hasMore, loadingMsgs, loadMore, cancelOpenBottomLock]);

  React.useEffect(() => {
    return () => {
      if (messageScrollIdleTimerRef.current) clearTimeout(messageScrollIdleTimerRef.current);
      if (userScrollGestureTimerRef.current) clearTimeout(userScrollGestureTimerRef.current);
    };
  }, []);

  const openSearchResult = React.useCallback(async (convId: string, messageId: string, _createdAt?: string, query?: string) => {
    setMessageTargetLoading(null);
    setQ('');
    setMobileSearchOpen(false);
    cancelOpenBottomLock();
    messageRevealCleanupRef.current?.();
    pendingScrollRestoreRef.current = null;
    suppressAutoScrollOnceRef.current = true;
    setShowJumpToLatest(false);
    setShowInfo(false);
    activeIdRef.current = convId;
    setStoredSupraSpaceConversationId(convId, uid);
    setActiveId(convId);
    setManualUnread(p => { if (!p.has(convId)) return p; const n = new Set(p); n.delete(convId); return n; });
    pendingNotificationTargetRef.current = { conversationId: convId, messageId, query };

    // This path can reuse an already-cached message, so it cannot rely on the
    // message fetch below to create the receipt. The socket helper queues the
    // receipt through a temporary disconnect as well.
    markRead(convId);
    ctxMarkAsRead(convId);
    markConversationActivity(convId);
    setConvos(previous => previous.map(conversation => {
      if (conversation._id !== convId) return conversation;
      const lastMessage = conversation.lastMessage;
      const readBy = lastMessage?.readBy || [];
      return {
        ...conversation,
        unreadCount: 0,
        unreadMentionCount: 0,
        manualUnread: false,
        lastMessage: lastMessage && !readBy.includes(uid)
          ? { ...lastMessage, readBy: [...readBy, uid] }
          : lastMessage,
      };
    }));

    // Re-run the target reveal even when this message was already part of the
    // rendered timeline (which otherwise leaves the viewport unchanged).
    setMessageTargetRequest(previous => previous + 1);

  }, [cancelOpenBottomLock, ctxMarkAsRead, markConversationActivity, markRead, uid]);

  const typers = activeId ? (typing[activeId] || []).filter(t => t.userId !== uid) : [];
  const themeStyle = themeVars(activeConv?.theme);

  const mentionOptions = React.useMemo(() => {
    if (mentionQuery === null || !activeConv) return [];
    const q = normalizeMentionSearchText(mentionQuery).trim().toLowerCase();
    const memberOpts = activeConv.members
      .filter(m => m._id !== uid)
      .map(m => ({
        id: m._id,
        name: (() => { const p = m.fullName.trim().split(/\s+/); return p.length >= 2 ? `${p[0]} ${p[p.length - 1]}` : p[0]; })(),
        fullName: m.fullName,
        avatar: m.avatar as string | undefined,
      }));
    const allOpt = activeConv.type === 'group'
      ? [{ id: 'all', name: 'all', fullName: 'Notify all members', avatar: undefined as string | undefined, kind: 'all' as const, memberNames: [] as string[] }]
      : [];
    const groupOpts = filterMentionGroups(mentionGroups, mentionQuery).map(group => {
      const suggestion = toMentionGroupSuggestion(group, allUsers);
      return {
        id: suggestion.id,
        name: suggestion.name,
        fullName: suggestion.memberNames.length ? suggestion.memberNames.join(', ') : 'Mention group',
        avatar: undefined as string | undefined,
        kind: 'group' as const,
        memberNames: suggestion.memberNames,
      };
    });
    const opts = [...allOpt, ...groupOpts, ...memberOpts.map(option => ({ ...option, kind: 'person' as const, memberNames: [] as string[] }))];
    if (!q) return opts;
    const ranked: Array<{ option: typeof opts[number]; score: number; index: number }> = [];
    opts.forEach((option, index) => {
      if (option.kind === 'group') {
        ranked.push({ option, score: 0, index });
        return;
      }
      const name = normalizeMentionSearchText(option.name).trim().toLowerCase();
      const fullName = normalizeMentionSearchText(option.fullName).trim().toLowerCase();
      const firstName = fullName.split(/\s+/)[0] || '';
      let score: number | null = null;
      if (name === q || fullName === q) score = 0;
      else if (name.startsWith(q) || fullName.startsWith(q)) score = 1;
      else if (firstName.startsWith(q)) score = 2;
      else if (name.includes(q) || fullName.includes(q)) score = 3;
      if (score !== null) ranked.push({ option, score, index });
    });
    return ranked
      .sort((a, b) => a.score - b.score || (a.option.kind === 'group' ? -1 : 0) - (b.option.kind === 'group' ? -1 : 0) || a.option.name.length - b.option.name.length || a.index - b.index)
      .map(entry => entry.option);
  }, [allUsers, mentionGroups, mentionQuery, activeConv, uid]);

  const wallpaper = activeConv?.theme?.wallpaper || undefined;

  const matchesConversationFilter = React.useCallback((conv: SSConversation) => {
    const unread = isConvUnreadForUser(conv, uid, manualUnread);
    if (conversationFilter === 'unread') return unread;
    if (conversationFilter === 'read') return !unread;
    if (conversationFilter === 'mentions') return hasUnreadMentionForUser(conv, uid, me?.fullName, me?.username, msgs[conv._id], mentionGroups);
    return true;
  }, [conversationFilter, uid, manualUnread, me?.fullName, me?.username, mentionGroups, msgs]);
  const allKnownConversations = React.useMemo(
    () => mergeSupraSpaceConversations(convos, ctxConversations, uid),
    [convos, ctxConversations, uid],
  );
  const { visibleConvos, pinnedList, archivedList, normalList, dmList } = React.useMemo(() => {
    const matching = filterSupraSpaceConversations(allKnownConversations, c => getConvName(c, uid), q, uid);
    const visible = matching.filter(matchesConversationFilter);
    const pinned = visible.filter(c => isPinnedConv(c) && !isArchivedConv(c));
    const archived = matching.filter(c => isArchivedConv(c));
    const normal = visible.filter(c => !isPinnedConv(c) && !isArchivedConv(c));
    const dms = normal.filter(c => c.type === 'direct');
    return { visibleConvos: visible, pinnedList: pinned, archivedList: archived, normalList: normal, dmList: dms };
  }, [allKnownConversations, uid, q, matchesConversationFilter, isPinnedConv, isArchivedConv]);
  const searchStartChatPeople = React.useMemo(
    () => peopleWithoutDirectChat(allUsers, allKnownConversations, q, uid).slice(0, 8),
    [allKnownConversations, allUsers, q, uid],
  );
  const conversationSearchActive = q.trim().length > 0;
  const archivedConversationList = React.useMemo(
    () => allKnownConversations.filter(isArchivedConv),
    [allKnownConversations, isArchivedConv],
  );
  const archivedConversationCount = archivedConversationList.length;
  const isBulkEligibleConversation = React.useCallback((conversation: SSConversation, allowArchived = false) => {
    const leftChannel = conversation.type === 'group' && (conversation.leftBy || []).map(String).includes(uid);
    const isMember = safeMembers(conversation).some(member => member._id === uid);
    return !leftChannel && isMember && (allowArchived || !isArchivedConv(conversation));
  }, [isArchivedConv, uid]);
  const selectableVisibleConversationIds = React.useMemo(
    () => visibleConvos.filter(conversation => isBulkEligibleConversation(conversation)).map(conversation => conversation._id),
    [isBulkEligibleConversation, visibleConvos],
  );
  const toggleConversationSelection = React.useCallback((conversationId: string) => {
    setSelectedConversationIds(previous => {
      const next = new Set(previous);
      if (next.has(conversationId)) next.delete(conversationId);
      else next.add(conversationId);
      return next;
    });
  }, []);
  const exitConversationSelection = React.useCallback(() => {
    setConversationSelectionMode(false);
    setSelectedConversationIds(new Set());
  }, []);
  const clearArchiveRequest = React.useCallback(() => setArchiveRequest(0), []);
  const openArchivedChats = React.useCallback(() => {
    exitConversationSelection();
    setQ('');
    if (isStandaloneApp) {
      setSidebarTab('profile');
      setArchiveRequest(current => current + 1);
      return;
    }
    setShowArchived(true);
  }, [exitConversationSelection, isStandaloneApp]);
  const openArchivedConversation = React.useCallback((conversationId: string) => {
    setShowArchived(false);
    openConversation(conversationId);
  }, [openConversation]);
  const setManualUnreadState = React.useCallback((conversationId: string, unread: boolean) => {
    markConversationActivity(conversationId);
    setManualUnread(previous => {
      const next = new Set(previous);
      if (unread) next.add(conversationId);
      else next.delete(conversationId);
      return next;
    });
    setConvos(previous => previous.map(conversation => conversation._id !== conversationId ? conversation : {
      ...conversation,
      manualUnread: unread,
      unreadCount: unread ? Math.max(1, conversation.unreadCount || 0) : 0,
    }));
    void ctxMarkConversationUnread(conversationId, unread).then((persisted) => {
      if (!persisted) refreshConvos();
    });
  }, [ctxMarkConversationUnread, markConversationActivity, refreshConvos]);
  const runBulkConversationAction = React.useCallback(async (
    action: 'read' | 'unread' | 'archive' | 'unarchive',
    conversationIds = [...selectedConversationIds],
  ) => {
    if (bulkConversationAction || conversationIds.length === 0) return null;
    const allowArchived = action === 'unarchive';
    const selectedConversations = convos.filter(conversation =>
      conversationIds.includes(conversation._id) && isBulkEligibleConversation(conversation, allowArchived) &&
      (action === 'unarchive' ? isArchivedConv(conversation) : action === 'archive' ? !isArchivedConv(conversation) : true),
    );
    if (selectedConversations.length === 0) {
      toast.info('No selected chats can use that action.');
      return null;
    }
    setBulkConversationAction(action);
    const result = await runSupraSpaceBulkOperation(selectedConversations, async conversation => {
      if (action === 'read') {
        if (!(await ctxMarkConversationRead(conversation._id))) throw new Error('Could not mark conversation read');
        markConversationActivity(conversation._id);
        setConvos(previous => previous.map(item => item._id !== conversation._id ? item : {
          ...item,
          unreadCount: 0,
          unreadMentionCount: 0,
          manualUnread: false,
          lastMessage: item.lastMessage ? { ...item.lastMessage, readBy: [...new Set([...(item.lastMessage.readBy || []), uid])] } : item.lastMessage,
        }));
        setManualUnread(previous => { const next = new Set(previous); next.delete(conversation._id); return next; });
        return;
      }
      if (action === 'unread') {
        if (!(await ctxMarkConversationUnread(conversation._id, true))) throw new Error('Could not mark conversation unread');
        markConversationActivity(conversation._id);
        setConvos(previous => previous.map(item => item._id === conversation._id ? { ...item, manualUnread: true, unreadCount: Math.max(1, item.unreadCount || 0) } : item));
        setManualUnread(previous => new Set([...previous, conversation._id]));
        return;
      }
      const archived = action === 'archive';
      await ctxArchiveConversation(conversation._id, archived);
      setConvos(previous => previous.map(item => item._id !== conversation._id ? item : {
        ...item,
        archivedBy: archived
          ? [...new Set([...(item.archivedBy || []), uid])]
          : (item.archivedBy || []).filter(id => String(id) !== uid),
      }));
    });
    setBulkConversationAction(null);
    if (result.succeeded.length) {
      setSelectedConversationIds(previous => {
        const next = new Set(previous);
        result.succeeded.forEach(conversation => next.delete(conversation._id));
        return next;
      });
    }
    if (result.failed.length) toast.error(`${result.succeeded.length} updated; ${result.failed.length} could not be updated.`);
    else toast.success(`${result.succeeded.length} chat${result.succeeded.length === 1 ? '' : 's'} updated.`);
    return result;
  }, [bulkConversationAction, convos, ctxArchiveConversation, ctxMarkConversationRead, ctxMarkConversationUnread, isArchivedConv, isBulkEligibleConversation, selectedConversationIds, uid]);
  const channelList = React.useMemo(() => {
    const activeSpaceIds = new Set(ctxSpaces.map(s => s._id));
    const list = normalList.filter(c => {
      if (c.type !== 'group') return false;
      const sid = c.spaceId;
      return !sid || !activeSpaceIds.has(sid);
    });
    if (!localConvOrder.length) return list;
    return [...list].sort((a, b) => {
      const ai = localConvOrder.indexOf(a._id);
      const bi = localConvOrder.indexOf(b._id);
      if (ai === -1 && bi === -1) return 0;
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalList, localConvOrder, ctxSpaces]);
  const toggleSection = (key: string) => setCollapsedSections(p => { const n = new Set(p); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const toggleSpaceCollapse = (id: string) => setCollapsedSpaces(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const orderedSpaces = React.useMemo(() => {
    if (!localSpaceOrder.length) return ctxSpaces;
    const map = Object.fromEntries(ctxSpaces.map(sp => [sp._id, sp]));
    const result = localSpaceOrder.map(id => map[id]).filter(Boolean);
    ctxSpaces.forEach(sp => { if (!localSpaceOrder.includes(sp._id)) result.push(sp); });
    return result;
  }, [ctxSpaces, localSpaceOrder]);

  const spaceUnreadCounts = React.useMemo(() => {
    const out: Record<string, number> = {};
    for (const c of convos) {
      const spaceId = c.spaceId;
      if (!spaceId || !isConvUnreadForUser(c, uid, manualUnread)) continue;
      out[spaceId] = (out[spaceId] || 0) + Math.max(1, c.unreadCount || 0);
    }
    return out;
  }, [convos, uid, manualUnread]);

  // The mobile badge and its panel intentionally share this exact source.
  // Conversation read state is authoritative for SupraSpace; notification
  // records are cleared as a side effect of reading a conversation.
  const unreadNotificationConversations = React.useMemo(() => (
    convos.filter(c => isConvUnreadForUser(c, uid, manualUnread))
  ), [convos, uid, manualUnread]);

  const mobileRecentConversations = React.useMemo(() => (
    recentSupraSpaceConversations(convos.filter(c => !isArchivedConv(c)))
  ), [convos, isArchivedConv]);
  const mobileSearchConversationMatches = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    const memberRank = (c: SSConversation) => {
      const candidates = safeMembers(c).map(member => `${member.fullName} ${member.username}`.trim().toLowerCase());
      if (candidates.some(candidate => candidate === term)) return 0;
      if (candidates.some(candidate => candidate.startsWith(term))) return 1;
      if (candidates.some(candidate => candidate.includes(term))) return 2;
      return null;
    };
    const nameRank = (name: string) => {
      if (name === term) return 0;
      if (name.startsWith(term)) return 1;
      if (name.includes(term)) return 2;
      return null;
    };
    return convos.map(c => {
      if (mobileSearchFilter === 'spaces' && c.type !== 'group') return false;
      const name = getConvName(c, uid).toLowerCase();
      const last = c.lastMessage && !c.lastMessage.isDeleted ? c.lastMessage : null;
      const preview = last ? messagePreviewText(last.content).toLowerCase() : '';
      const attachmentText = last?.attachments?.map(att => `${att.originalName} ${att.mimeType}`).join(' ').toLowerCase() || '';
      const byName = nameRank(name);
      const byMember = memberRank(c);
      let score: number | null = null;

      if (mobileSearchFilter === 'attachments') {
        if (byName !== null) score = byName;
        else if (byMember !== null) score = 4 + byMember;
        else if (last?.attachments?.length && attachmentText.includes(term)) score = 8;
      } else if (mobileSearchFilter === 'from') {
        if (byMember !== null) score = byMember;
        else if (byName !== null) score = 5 + byName;
      } else if (mobileSearchFilter === 'saidIn' || mobileSearchFilter === 'spaces') {
        if (byName !== null) score = byName;
      } else {
        if (byName !== null) score = byName;
        else if (byMember !== null) score = 5 + byMember;
        else if (preview.includes(term)) score = 9;
        else if (attachmentText.includes(term)) score = 10;
      }

      if (score === null) return null;
      const activity = new Date(c.lastMessageAt || c.lastMessage?.createdAt || 0).getTime();
      return { conversation: c, score, activity };
    }).filter((entry): entry is { conversation: SSConversation; score: number; activity: number } => Boolean(entry))
      .sort((a, b) => {
        const aDirect = supraSpaceDirectChatSearchRank(a.conversation, term, uid);
        const bDirect = supraSpaceDirectChatSearchRank(b.conversation, term, uid);
        const aDirectHit = aDirect === null ? 1 : 0;
        const bDirectHit = bDirect === null ? 1 : 0;
        if (aDirectHit !== bDirectHit) return aDirectHit - bDirectHit;
        if (aDirect !== null && bDirect !== null && aDirect !== bDirect) return aDirect - bDirect;
        return a.score - b.score || b.activity - a.activity;
      })
      .slice(0, 20)
      .map(entry => entry.conversation);
  }, [convos, mobileSearchFilter, q, uid]);
  const mobileSearchShowsMessages = mobileSearchFilter === 'messages' || mobileSearchFilter === 'from' || mobileSearchFilter === 'saidIn';
  const renderMobileSearchConversation = (conv: SSConversation) => {
    const cName = getConvName(conv, uid);
    const cAvatar = getConvAvatar(conv, uid);
    const other = safeMembers(conv).find(member => member._id !== uid);
    const otherPresence = other ? presence[other._id] : undefined;
    const online = !!otherPresence?.onlineStatus && otherPresence.onlineStatus !== 'offline';
    const cachedConvMsgs = msgs[conv._id];
    const effectiveLastMsg = (conv.lastMessage && !conv.lastMessage.isDeleted)
      ? conv.lastMessage
      : (cachedConvMsgs?.length ? [...cachedConvMsgs].filter(m => !m.isDeleted).slice(-1)[0] || conv.lastMessage : conv.lastMessage);
    const unreadCount = manualUnread.has(conv._id) ? Math.max(1, conv.unreadCount || 0) : (conv.unreadCount || 0);
    const preview = getSupraSpaceConversationPreview({
      lastMessage: effectiveLastMsg,
      lastReaction: conv.lastReaction,
      unreadCount,
      conversationType: conv.type,
      viewerId: uid,
    });
    const isUnread = isConvUnreadForUser(conv, uid, manualUnread);
    return (
      <button
        key={conv._id}
        type="button"
        onClick={() => openConversation(conv._id)}
        className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-colors active:bg-white/5"
      >
        <span className="relative shrink-0">
          <span className={cn('h-10 w-10 rounded-full flex items-center justify-center overflow-hidden', conv.type === 'group' ? 'ss4-ava-purple' : getAvaColor(cName))}>
            {conv.type === 'group' ? <ChannelFace conv={conv} avatar={cAvatar} name={cName} size={14} /> : <GroupAvatarFace src={cAvatar} name={cName} size={12} />}
          </span>
          {conv.type === 'direct' && online ? <PresenceAvatarDot status={otherPresence!.onlineStatus} deviceType={otherPresence?.lastDeviceType ?? undefined} />
            : isUnread ? <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full" style={{ background: SS4_UNREAD_DOT_COLOR, boxShadow: '0 0 0 2px var(--bg-base)' }} /> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-semibold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>{cName}</span>
            <span className="ml-auto shrink-0" style={{ fontSize: 10.5, color: 'var(--text-disabled)' }}>{fmtRelative(conv.lastMessageAt || conv.lastMessage?.createdAt)}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className="truncate" style={{ fontSize: 12, color: isUnread ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: isUnread ? 600 : 400 }}>{preview.senderPrefix}{preview.text}</span>
            {unreadCount > 0 && (
              <span className="ml-auto shrink-0 rounded-full px-1.5 py-0.5 font-bold" style={{ fontSize: 9, background: 'var(--accent)', color: '#fff' }}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </span>
        </span>
      </button>
    );
  };

  const sharedConvRowProps = {
    activeId, activeConvId: activeConv?._id ?? null, relativeTimeNow, uid, token, theme, presence, notifPrefs, manualUnread, msgs, composerDraftPreviews, ctxSpaces, dragConvId,
    openConvMenuId, setOpenConvMenuId, isPinnedConv, isArchivedConv, ptrStartRef, convLongPressTimerRef,
    openConversation, openArchivedConversation, setConvMobileSheet, markAsRead: ctxMarkAsRead, markConversationActivity, setManualUnreadState, setManualUnread, setConvos, togglePinConv, saveNotificationPref,
    setNotifModalConv, handleMoveToSpace, toggleArchiveConv, setDeleteConfirmConv, setActiveId, setShowInfo,
    onConversationSafety: openConversationSafety,
    selectionMode: conversationSelectionMode,
    selectedConversationIds,
    toggleSelection: toggleConversationSelection,
    runBulkConversationAction,
    isStandaloneApp,
  };

  if (loading || initFailed) return (
    <>
      <div className={cn('ss4 flex items-center justify-center h-full min-h-screen')} data-theme={theme}>
        <div className="flex flex-col items-center gap-4">
          <SupraSpaceLogo size={56} />
          <div className="flex flex-col items-center gap-2">
            <p className="ss4-display font-bold" style={{ fontSize: 16, color: 'var(--text-primary)' }}>Suprah <span style={{ color: 'var(--accent-text)' }}>Space</span></p>
            <p style={{ fontSize: 11, color: 'var(--text-tertiary)', letterSpacing: '0.01em' }}>The Communication Hub That Drives Every Deal</p>
            {!initFailed && (
              <div className="flex gap-1.5">{[0, 1, 2].map(i => <span key={i} className="ss4-typing-dot h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent)', animationDelay: `${i * 0.2}s` }} />)}</div>
            )}
            {initFailed ? (
              <div className="flex flex-col items-center gap-2 mt-2">
                <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Could not restore your Space session.</p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="h-9 px-4 rounded-xl font-semibold"
                  style={{ fontSize: 13, background: 'var(--accent)', color: '#04140c' }}
                >
                  Try again
                </button>
              </div>
            ) : initSlow && (
              <div className="flex flex-col items-center gap-2 mt-2">
                <p style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>This is taking longer than usual.</p>
              </div>
            )}
          </div>
        </div>
      </div>
      <HideInNativeApp>
        <CrmPushPrompt role={me?.role || 'employee'} />
      </HideInNativeApp>
    </>
  );

  const visualViewportShellActive = isIOSDevice || (isMobileViewport && keyboardViewportOpen);
  const standaloneShellStyle: React.CSSProperties = visualViewportShellActive
    ? { position: 'fixed', top: 'var(--ss4-vv-top, 0px)', left: 0, right: 0, bottom: 'auto', height: 'var(--ss4-vvh, 100dvh)', minHeight: 0, boxSizing: 'border-box' }
    : isStandaloneApp ? { height: 'var(--ss4-vvh, 100dvh)', boxSizing: 'border-box' } : {};

  return (
    <>
      { }
      {(dragConvId || dragSpaceId) && (
        <style>{`* { cursor: grabbing !important; }`}</style>
      )}
      { }
      {typeof window !== 'undefined' && createPortal(
        <div ref={dragGhostRef} style={{
          display: 'none',
          position: 'fixed',
          pointerEvents: 'none',
          zIndex: 99999,
          background: 'var(--surface-2, #252a31)',
          border: '1px solid var(--accent, #16a34a)',
          borderRadius: 8,
          padding: '5px 12px',
          fontSize: 12,
          fontWeight: 600,
          color: 'var(--text-primary, rgba(255,255,255,0.92))',
          boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
          whiteSpace: 'nowrap',
        }} />,
        document.body
      )}
      <div
        className={cn('ss4 absolute inset-0 flex flex-col overflow-hidden')}
        data-theme={theme}
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          ...standaloneShellStyle,
        }}
      >
        {pwaUpdateAvailable && (
          <div
            role="status"
            className="fixed left-3 right-3 z-100 mx-auto flex max-w-md items-center gap-3 rounded-xl px-3 py-2.5 shadow-lg sm:left-auto sm:right-4"
            style={{
              bottom: activeId
                ? 'calc(var(--ss4-composer-height, 76px) + env(safe-area-inset-bottom, 0px) + 12px)'
                : 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-2)',
              color: 'var(--text-primary)',
            }}
          >
            <p className="min-w-0 flex-1 text-xs font-medium">An update is ready.</p>
            <button
              type="button"
              className="ss4-pill-btn h-9 shrink-0 px-3 text-xs font-semibold"
              onClick={() => {
                const hasUnsentComposerWork = composerHasText || pendingFiles.length > 0 || Boolean(pendingGif) || sharedTargetFiles.length > 0 || sending || uploading;
                if (hasUnsentComposerWork) {
                  showUploadNotice('info', 'Send or clear the current draft before updating.');
                  return;
                }
                window.dispatchEvent(new Event('supraspace:pwa-apply-update'));
              }}
            >
              Reload
            </button>
            <button type="button" aria-label="Dismiss update notice" className="ss4-icon-btn h-9 w-9 shrink-0" onClick={() => setPwaUpdateAvailable(false)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        { }
        <header className={cn('ss4-topbar shrink-0 z-40', activeId ? 'hidden lg:block' : '')} style={{ minHeight: 52 }}>
          <div className="flex items-center justify-between h-full px-3 sm:px-4 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {!embedded && (<><button onClick={() => router.push('/crm/dashboard')} className="ss4-icon-btn h-8 w-8 shrink-0"><ArrowLeft className="h-4 w-4" /></button><div className="h-5 w-px shrink-0" style={{ background: 'var(--border-2)' }} /></>)}
              <SupraSpaceLogo size={32} className="shrink-0" />
              <div className="flex items-center gap-1.5 leading-none min-w-0">
                <p className="ss4-display font-bold truncate" style={{ fontSize: 14, color: 'var(--text-primary)' }}>Suprah <span style={{ color: 'var(--accent-text)' }}>Space</span></p>
                <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: isConnected ? 'var(--positive)' : 'var(--text-disabled)', boxShadow: isConnected ? '0 0 6px rgba(52,201,125,0.7)' : 'none' }} />
                {isConnected && <span className="shrink-0 hidden sm:inline" style={{ fontSize: 9, fontWeight: 700, color: 'var(--positive)', letterSpacing: '0.06em' }}>Live</span>}
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {isStandaloneApp ? (
                <MountainTimeClock compact className="max-[420px]:hidden" />
              ) : (
                <>
                  <div className="hidden lg:flex items-center gap-2">
                    <MountainTimeClock compact />
                    <button onClick={() => setActiveUsersOpen(true)} className="ss4-video-btn h-8 px-3 flex items-center gap-1.5" title="Active users">
                      <Wifi className="h-3.5 w-3.5" />
                      <span className="font-semibold" style={{ fontSize: 11 }}>{allUsers.filter(u => u._id !== uid && presence[u._id]?.onlineStatus && presence[u._id]?.onlineStatus !== 'offline').length} active</span>
                    </button>
                  </div>
                  {isMobileViewport && (
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <button className="ss4-icon-btn h-8 w-8" title="More"><MoreVertical className="h-4 w-4" /></button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-48 rounded-xl p-1" style={{ background: theme === 'dark' ? '#141618' : '#ffffff', border: `1px solid ${theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)'}`, boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
                        <div className="px-3 py-2"><MountainTimeClock compact /></div>
                        <DropdownMenuItem className="gap-2 rounded-lg cursor-pointer text-xs" style={{ color: 'var(--text-secondary)' }} onClick={() => setActiveUsersOpen(true)}>
                          <Wifi className="h-3.5 w-3.5" /> {allUsers.filter(u => u._id !== uid && presence[u._id]?.onlineStatus && presence[u._id]?.onlineStatus !== 'offline').length} active now
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </>
              )}
              <AutrixHeaderButton className="h-11 w-11 px-0 sm:h-9 sm:w-auto sm:px-2" />
              <button onClick={toggleTheme} className="ss4-theme-btn h-8 w-8 flex items-center justify-center" title="Toggle theme">{theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}</button>
              {!isStandaloneApp && (
                <button onClick={() => setAppSettingsOpen(true)} className="ss4-theme-btn h-8 w-8 flex items-center justify-center" title="Settings">
                  <SettingsIcon className="h-3.5 w-3.5" />
                </button>
              )}
              {!isStandaloneApp && (
                isSupraSpaceStandaloneUrl ? (
                  <InstallSupraSpaceButton variant="icon" />
                ) : (
                  <a
                    href={SUPRASPACE_SUBDOMAIN_URL}
                    target="_blank"
                    rel="noopener"
                    className="ss4-theme-btn h-8 w-8 flex items-center justify-center"
                    title={isSupraSpaceAlreadyInstalled ? "Open SupraSpace" : "Get SupraSpace as its own app"}
                  >
                    {isSupraSpaceAlreadyInstalled ? <ExternalLink className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                  </a>
                )
              )}
            </div>
          </div>
        </header>

        <div className="flex flex-1 min-h-0 overflow-hidden relative">
          { }
          <aside className={cn(
            'ss4-sidebar flex-col overflow-hidden',
            'absolute inset-0 z-20',
            'lg:relative lg:inset-auto lg:z-auto lg:flex lg:w-72 lg:shrink-0 lg:translate-x-0',
            activeId ? 'hidden -translate-x-full lg:flex' : 'flex translate-x-0',
          )}>
            <div
              className="relative flex-1 min-h-0 flex-col overflow-hidden"
              style={{ display: sidebarTab === 'chats' ? 'flex' : 'none' }}
            >
              {!isStandaloneApp && showArchived && (
                <div className="absolute inset-0 z-30 flex min-h-0 flex-col" style={{ background: 'var(--bg-elevated)' }}>
                  <div className="ss4-chat-header flex shrink-0 items-center gap-2 px-3 py-3">
                    <button type="button" onClick={() => setShowArchived(false)} className="ss4-icon-btn h-8 w-8" aria-label="Back to chats"><ChevronLeft className="h-4 w-4" /></button>
                    <span className="ss4-display flex-1 font-bold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>Archived Chats</span>
                  </div>
                  <MenuArchivePanel archivedList={archivedConversationList} sharedConvRowProps={sharedConvRowProps} />
                </div>
              )}
              <div className="px-4 pt-5 pb-3 shrink-0 space-y-3">
              <div className="flex items-center justify-between">
                <span className="ss4-section-label">{conversationSelectionMode ? `${selectedConversationIds.size} selected` : 'Messages'}</span>
                <div className="flex items-center gap-1.5">
                  {!conversationSelectionMode && convos.some(c => isConvUnreadForUser(c, uid, manualUnread)) && (
                    <button
                      onClick={() => {
                        markAllRead();
                        convos.forEach(conversation => markConversationActivity(conversation._id));
                        setConvos(prev => prev.map(c => {
                          if (!c.lastMessage) return { ...c, unreadCount: 0, unreadMentionCount: 0 };
                          const rb = c.lastMessage.readBy || [];
                          if (rb.includes(uid)) return { ...c, unreadCount: 0, unreadMentionCount: 0 };
                          return { ...c, unreadCount: 0, unreadMentionCount: 0, lastMessage: { ...c.lastMessage, readBy: [...rb, uid] } };
                        }));
                        setManualUnread(new Set());
                      }}
                      className="ss4-icon-btn h-7 w-7"
                      title="Mark all as read"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => conversationSelectionMode ? exitConversationSelection() : setConversationSelectionMode(true)}
                    className="ss4-icon-btn h-7 w-7"
                    title={conversationSelectionMode ? 'Cancel chat selection' : 'Select chats'}
                    aria-label={conversationSelectionMode ? 'Cancel chat selection' : 'Select chats'}
                  >
                    {conversationSelectionMode ? <X className="h-3.5 w-3.5" /> : <CheckIcon className="h-3.5 w-3.5" />}
                  </button>
                  {!isStandaloneApp && (
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <button className="ss4-new-btn h-7 px-2.5 flex items-center gap-1.5" title="New conversation"><Plus className="h-3 w-3" /><span className="font-semibold" style={{ fontSize: 11 }}>New</span></button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="min-w-40 rounded-xl p-1" style={{ background: theme === 'dark' ? '#141618' : '#ffffff', border: `1px solid ${theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)'}`, boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
                        <DropdownMenuItem className="gap-2 rounded-lg cursor-pointer text-xs" style={{ color: 'var(--text-secondary)' }} onClick={() => setShowModal({ open: true, tab: 'dm' })}>
                          <MessageSquare className="h-3.5 w-3.5" /> Direct Message
                        </DropdownMenuItem>
                        <DropdownMenuItem className="gap-2 rounded-lg cursor-pointer text-xs" style={{ color: 'var(--text-secondary)' }} onClick={() => setShowModal({ open: true, tab: 'group' })}>
                          <Hash className="h-3.5 w-3.5" /> New Channel
                        </DropdownMenuItem>
                        <DropdownMenuItem className="gap-2 rounded-lg cursor-pointer text-xs" style={{ color: 'var(--text-secondary)' }} onClick={() => setShowModal({ open: true, tab: 'space' })}>
                          <Sparkles className="h-3.5 w-3.5" /> New Space
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </div>
              {conversationSelectionMode && (
                <div className="rounded-lg p-2 space-y-2" style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-1)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <button type="button" onClick={() => setSelectedConversationIds(new Set(selectableVisibleConversationIds))} className="ss4-pill-btn h-7 px-2.5 text-xs font-semibold" disabled={bulkConversationAction !== null}>Select all visible</button>
                    <button type="button" onClick={exitConversationSelection} className="ss4-pill-btn h-7 px-2.5 text-xs">Cancel</button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" disabled={!selectedConversationIds.size || bulkConversationAction !== null} onClick={() => { void runBulkConversationAction('read'); }} className="ss4-pill-btn h-7 px-2.5 text-xs disabled:opacity-50">Mark read</button>
                    <button type="button" disabled={!selectedConversationIds.size || bulkConversationAction !== null} onClick={() => { void runBulkConversationAction('unread'); }} className="ss4-pill-btn h-7 px-2.5 text-xs disabled:opacity-50">Mark unread</button>
                    <button type="button" disabled={!selectedConversationIds.size || bulkConversationAction !== null} onClick={() => { void runBulkConversationAction('archive'); }} className="ss4-pill-btn h-7 px-2.5 text-xs disabled:opacity-50">{bulkConversationAction === 'archive' ? 'Archiving…' : 'Archive'}</button>
                  </div>
                </div>
              )}
              <div className="relative ss4-search-field">
                <Search className="ss4-search-icon absolute top-1/2 -translate-y-1/2" />
                <input value={q} onFocus={() => openMobileSearch()} onClick={() => openMobileSearch()} onChange={e => setQ(e.target.value)} placeholder="Search chats & messages…" className="w-full ss4-search-input" style={{ fontFamily: 'var(--font-geist-sans), sans-serif' }} />
                {q.length > 0 && (
                  <button
                    onClick={() => setQ('')}
                    aria-label="Clear search"
                    className="ss4-search-clear absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full flex items-center justify-center"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              </div>
              {isStandaloneApp && (
                <SupraSpaceDayRail me={me} users={allUsers} presence={presence} uid={uid} onSelectUser={handleDM} />
              )}
              <div className={cn('px-4 pb-3 shrink-0', isStandaloneApp ? 'pt-1' : 'pt-5')}>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {CONVERSATION_FILTERS.map((filter) => {
                  const active = conversationFilter === filter.key;
                  return (
                    <button
                      key={filter.key}
                      type="button"
                      onClick={() => setConversationFilter(filter.key)}
                      className="shrink-0 rounded-full transition-colors"
                      style={{
                        background: active ? 'var(--accent)' : 'var(--bg-hover)',
                        color: active ? '#fff' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'var(--accent)' : 'var(--border-2)'}`,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: '26px',
                        minHeight: '26px',
                        maxHeight: '26px',
                        padding: '0 10px',
                        fontFamily: 'var(--font-geist-sans), sans-serif',
                        fontSize: '10.5px',
                        fontWeight: 600,
                        lineHeight: 1,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={openArchivedChats}
                className="mt-2 w-full rounded-lg px-2.5 py-1.5 flex items-center gap-2 text-left transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-1)' }}
              >
                <Archive className="h-3.5 w-3.5 shrink-0" style={{ color: '#94a3b8' }} />
                <span className="flex-1 text-xs font-semibold">Archived Chats</span>
                {archivedConversationCount > 0 && (
                  <span className="rounded-full px-1.5 py-0.5 text-[10px] font-bold" style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>{archivedConversationCount}</span>
                )}
                <ChevronRight className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-tertiary)' }} />
              </button>
            </div>
            <div className="mx-4 ss4-divider" />

            <div className={cn('flex-1 min-h-0 overflow-y-auto ss4-scroll', isStandaloneApp ? 'pb-28' : 'pb-2')} onScroll={handleConversationListScroll}>
              {initialConversationsLoading && convos.length === 0 && q.trim().length < 2 && (
                <div className="px-3 py-3 space-y-3">
                  {[0, 1, 2, 3, 4].map(index => (
                    <div key={index} className="flex items-center gap-2.5">
                      <div className="h-10 w-10 shrink-0 rounded-full animate-pulse" style={{ background: 'var(--bg-hover)' }} />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="h-3 w-32 rounded-full animate-pulse" style={{ background: 'var(--bg-hover)' }} />
                        <div className="h-2.5 w-44 rounded-full animate-pulse" style={{ background: 'var(--bg-hover)' }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {conversationSearchActive && (
                <div className="pt-1">
                  {searchStartChatPeople.length > 0 && (
                    <div className="pb-2">
                      <div className="px-3 pt-2 pb-1.5">
                        <span className="ss4-section-label">Start a chat</span>
                      </div>
                      <div className="px-2 space-y-0.5">
                        {searchStartChatPeople.map(person => (
                          <button
                            key={`start-${person._id}`}
                            type="button"
                            onClick={() => { void handleDM(person._id); setQ(''); }}
                            className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[var(--bg-hover)]"
                          >
                            <span className={cn('h-9 w-9 rounded-full flex items-center justify-center overflow-hidden text-white font-semibold shrink-0', getAvaColor(person.fullName))} style={{ fontSize: 11 }}>
                              {person.avatar ? <img src={resolveImageUrl(person.avatar)} alt="" className="h-full w-full object-cover" /> : ini(person.fullName)}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-semibold" style={{ fontSize: 13, color: 'var(--text-primary)' }}>{person.fullName}</span>
                              <span className="block truncate" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Start a direct chat</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {visibleConvos.length > 0 && (
                    <div className="px-2 space-y-0.5">
                      {visibleConvos.map(c => <ConvRow key={c._id} conv={c} {...sharedConvRowProps} />)}
                    </div>
                  )}
                  {archivedList.length > 0 && (
                    <div className="pt-2">
                      <div className="px-3 pt-2 pb-1.5"><span className="ss4-section-label">Archived</span></div>
                      <div className="px-2 space-y-0.5">{archivedList.map(c => <ConvRow key={c._id} conv={c} compact {...sharedConvRowProps} />)}</div>
                    </div>
                  )}
                  {searchStartChatPeople.length === 0 && visibleConvos.length === 0 && archivedList.length === 0 && (
                    <p className="px-4 py-6 text-center" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No matching chats</p>
                  )}
                </div>
              )}

              {!conversationSearchActive && isStandaloneApp && q.trim().length >= 2 && archivedList.length > 0 && (
                <div className="pt-1">
                  <div className="px-3 pt-2 pb-1.5 flex items-center gap-2">
                    <span className="h-6 w-6 rounded-full flex items-center justify-center shrink-0" style={{ background: 'rgba(148,163,184,0.18)' }}>
                      <Archive className="h-3 w-3" style={{ color: '#94a3b8' }} />
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Archived</span>
                  </div>
                  <div className="px-2 space-y-0.5">{archivedList.map(c => <ConvRow key={c._id} conv={c} compact {...sharedConvRowProps} />)}</div>
                </div>
              )}

              {!conversationSearchActive && pinnedList.length > 0 && (
                <div className="pt-1">
                  {isStandaloneApp ? (
                    <div className="px-3 pt-2 pb-1.5 flex items-center gap-2">
                      <span className="h-6 w-6 rounded-full flex items-center justify-center shrink-0" style={{ background: 'rgba(245,158,11,0.18)' }}>
                        <Pin className="h-3 w-3" style={{ color: '#f59e0b' }} />
                      </span>
                      <span style={{ fontSize: 13.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Pinned</span>
                      <span className="ml-auto rounded-full font-bold flex items-center justify-center" style={{ minWidth: 23, height: 23, padding: '0 7px', fontSize: 12, background: 'rgba(245,158,11,0.18)', color: '#f59e0b' }}>
                        {pinnedList.length}
                      </span>
                    </div>
                  ) : (
                    <div className="px-3 pt-2 pb-1.5"><span className="ss4-section-label"><Pin className="h-2.5 w-2.5 mr-1" /> Pinned</span></div>
                  )}
                  <div className="px-2 space-y-0.5">{pinnedList.map(c => <ConvRow key={c._id} conv={c} {...sharedConvRowProps} />)}</div>
                </div>
              )}

              { }
              {!conversationSearchActive && dmList.length > 0 && (
                <div>
                  <button className="w-full px-3 pt-3 pb-1.5 flex items-center justify-between group" onClick={() => toggleSection('dm')}>
                    {isStandaloneApp ? (
                      <span className="flex items-center gap-2">
                        <span className="h-6 w-6 rounded-full flex items-center justify-center shrink-0" style={{ background: 'rgba(22,163,74,0.18)' }}>
                          <MessageSquare className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                        </span>
                        <span style={{ fontSize: 13.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Direct Messages</span>
                      </span>
                    ) : (
                      <span className="ss4-section-label"><MessageSquare className="h-2.5 w-2.5 mr-1" /> Direct Messages</span>
                    )}
                    <ChevronLeft className="h-3 w-3 transition-transform" style={{ color: 'var(--text-tertiary)', transform: collapsedSections.has('dm') ? 'rotate(0deg)' : 'rotate(-90deg)' }} />
                  </button>
                  {!collapsedSections.has('dm') && <div className="px-2 space-y-0.5">{dmList.map(c => <ConvRow key={c._id} conv={c} {...sharedConvRowProps} />)}</div>}
                </div>
              )}

              { }
              {!conversationSearchActive && orderedSpaces.length > 0 && (
                <div>
                  <button className="w-full px-3 pt-3 pb-1.5 flex items-center justify-between" onClick={() => toggleSection('spaces')}>
                    {isStandaloneApp ? (
                      <span className="flex items-center gap-2">
                        <span className="h-6 w-6 rounded-full flex items-center justify-center shrink-0" style={{ background: 'rgba(168,85,247,0.18)' }}>
                          <Sparkles className="h-3 w-3" style={{ color: '#a855f7' }} />
                        </span>
                        <span style={{ fontSize: 13.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Spaces</span>
                      </span>
                    ) : (
                      <span className="ss4-section-label"><Sparkles className="h-2.5 w-2.5 mr-1" /> Spaces</span>
                    )}
                    <ChevronLeft className="h-3 w-3 transition-transform" style={{ color: 'var(--text-tertiary)', transform: collapsedSections.has('spaces') ? 'rotate(0deg)' : 'rotate(-90deg)' }} />
                  </button>
                  {!collapsedSections.has('spaces') && orderedSpaces.map((space, idx) => {
                    const spaceConvsRaw = normalList.filter(c => c.type === 'group' && c.spaceId === space._id);
                    const spaceConvs = localConvOrder.length
                      ? [...spaceConvsRaw].sort((a, b) => { const ai = localConvOrder.indexOf(a._id); const bi = localConvOrder.indexOf(b._id); return (ai === -1 ? 9999 : ai) - (bi === -1 ? 9999 : bi); })
                      : spaceConvsRaw;
                    const isCollapsed = collapsedSpaces.has(space._id);
                    const isConvDropTarget = dropSpaceId === space._id && !!dragConvId;
                    const isSpaceDropTarget = dropBeforeSpaceId === space._id && !!dragSpaceId && dragSpaceId !== space._id;
                    return (
                      <div key={space._id}
                        data-drop-zone={space._id}
                        data-drop-before={space._id}>
                        { }
                        {isSpaceDropTarget && (
                          <div style={{ height: 2, background: 'var(--accent)', borderRadius: 1, margin: '2px 8px' }} />
                        )}
                        <div
                          style={{ borderRadius: 8, transition: 'background .15s', background: isConvDropTarget ? 'rgba(22,163,74,0.12)' : 'transparent', outline: isConvDropTarget ? '1.5px dashed var(--accent)' : 'none', margin: '0 4px 2px' }}>
                          <div className="group flex items-center gap-1 px-2 py-1.5">
                            { }
                            <div
                              onPointerDown={(e) => {
                                if (e.button !== 0) return;
                                e.stopPropagation();
                                e.preventDefault();
                                ptrStartRef.current = { x: e.clientX, y: e.clientY, type: 'space', id: space._id, label: space.name };
                              }}
                              className="cursor-grab shrink-0 flex items-center opacity-0 group-hover:opacity-40 hover:opacity-80! transition-opacity"
                              style={{ padding: '0 1px' }}>
                              <GripVertical className="h-3 w-3" style={{ color: 'var(--text-tertiary)' }} />
                            </div>
                            <button className="flex items-center gap-1.5 flex-1 min-w-0 text-left" onClick={() => toggleSpaceCollapse(space._id)}>
                              <ChevronLeft className="h-3 w-3 shrink-0 transition-transform" style={{ color: 'var(--text-tertiary)', transform: isCollapsed ? 'rotate(0deg)' : 'rotate(-90deg)' }} />
                              <span className="truncate" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '0.02em', textTransform: 'uppercase' }}>
                                {space.emoji ? `${space.emoji} ` : ''}{space.name}
                              </span>
                              <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginLeft: 2 }}>{spaceConvs.length}</span>
                            </button>
                            { }
                            <button onClick={(e) => { e.stopPropagation(); setDeleteSpaceConfirm(space._id); }}
                              className="shrink-0 opacity-0 group-hover:opacity-60 hover:opacity-100! transition-opacity h-5 w-5 flex items-center justify-center rounded"
                              style={{ color: 'var(--text-tertiary)' }}>
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                          {!isCollapsed && (
                            <div className="px-1 pb-1 space-y-0.5">
                              {spaceConvs.map(c => (
                                <React.Fragment key={c._id}>
                                  {dropConvBeforeId === c._id && <div style={{ height: 2, background: 'var(--accent)', borderRadius: 1, margin: '1px 4px' }} />}
                                  <ConvRow conv={c} draggable {...sharedConvRowProps} />
                                </React.Fragment>
                              ))}
                              {spaceConvs.length === 0 && (
                                <p className="px-3 py-1.5 text-center" style={{ fontSize: 10.5, color: 'var(--text-disabled)' }}>Drag a channel here</p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              { }
              {!conversationSearchActive && (channelList.length > 0 || !!dragConvId) && (
                <div
                  data-drop-zone="__channels__"
                  style={{ borderRadius: 8, transition: 'background .15s', background: dropSpaceId === '__channels__' ? 'rgba(22,163,74,0.12)' : 'transparent', outline: dropSpaceId === '__channels__' ? '1.5px dashed var(--accent)' : 'none', margin: dropSpaceId === '__channels__' ? '0 4px 2px' : undefined }}>
                  <button className="w-full px-3 pt-3 pb-1.5 flex items-center justify-between" onClick={() => toggleSection('channels')}>
                    {isStandaloneApp ? (
                      <span className="flex items-center gap-2">
                        <span className="h-6 w-6 rounded-full flex items-center justify-center shrink-0" style={{ background: 'rgba(148,163,184,0.18)' }}>
                          <Hash className="h-3 w-3" style={{ color: '#94a3b8' }} />
                        </span>
                        <span style={{ fontSize: 13.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Channels</span>
                      </span>
                    ) : (
                      <span className="ss4-section-label"><Hash className="h-2.5 w-2.5 mr-1" /> Channels</span>
                    )}
                    <ChevronLeft className="h-3 w-3 transition-transform" style={{ color: 'var(--text-tertiary)', transform: collapsedSections.has('channels') ? 'rotate(0deg)' : 'rotate(-90deg)' }} />
                  </button>
                  {!collapsedSections.has('channels') && (
                    <div className="px-2 space-y-0.5">
                      {channelList.map(c => (
                        <React.Fragment key={c._id}>
                          {dropConvBeforeId === c._id && <div style={{ height: 2, background: 'var(--accent)', borderRadius: 1, margin: '1px 4px' }} />}
                          <ConvRow conv={c} draggable {...sharedConvRowProps} />
                        </React.Fragment>
                      ))}
                      {channelList.length === 0 && dragConvId && (
                        <p className="px-3 py-1.5 text-center" style={{ fontSize: 10.5, color: 'var(--text-disabled)' }}>Drop here to remove from Space</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {!initialConversationsLoading && normalList.length === 0 && pinnedList.length === 0 && q.trim().length < 2 && (
                <div className="flex flex-col items-center justify-center h-40 gap-3 px-3">
                  <div className="h-10 w-10 rounded-xl ss4-empty-icon flex items-center justify-center"><MessageSquare className="h-4 w-4" style={{ color: 'var(--accent)' }} /></div>
                  <p className="text-center" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                    {conversationFilter === 'all' ? 'No conversations yet' : `No ${CONVERSATION_FILTERS.find(f => f.key === conversationFilter)?.label.toLowerCase()} conversations`}
                  </p>
                </div>
              )}

              {!conversationSearchActive && !isStandaloneApp && archivedList.length > 0 && (
                <div className="pt-3">
                  <button type="button" onClick={openArchivedChats} className="w-full px-3 pt-2 pb-1.5 flex items-center justify-between">
                    <span className="ss4-section-label"><Archive className="h-2.5 w-2.5 mr-1" /> Archived · {archivedList.length}</span>
                    <ChevronLeft className="h-3.5 w-3.5" style={{ color: 'var(--text-tertiary)', transform: 'rotate(-90deg)', transition: 'transform .15s' }} />
                  </button>
                </div>
              )}
              {q.trim().length >= 2 && (
                <div className="pt-3">
                  <div className="mx-3 mb-2 ss4-divider" />
                  <div className="px-3 pb-1.5 flex items-center justify-between">
                    <span className="ss4-section-label">Messages{searching ? '…' : ` · ${msgResults.length}`}</span>
                  </div>
                  {msgResults.map((m) => {
                    const rawConv = m.conversationId;
                    const resultConversationId = typeof rawConv === 'string' ? rawConv : rawConv?._id;
                    const cName = typeof rawConv === 'object' && rawConv?.type === 'group' ? (rawConv.name || 'Channel') : 'Direct message';
                    return (
                      <button key={m._id} onClick={() => resultConversationId && openSearchResult(resultConversationId, m._id, m.createdAt, q)} className="ss4-conv w-full flex flex-col items-start gap-0.5 px-3 py-2 text-left">
                        <span className="font-semibold truncate w-full" style={{ fontSize: 11.5, color: 'var(--accent-text)' }}>{cName} · {m.sender?.fullName}</span>
                        <span className="w-full whitespace-normal break-words" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{renderSearchExcerpt(m.content, q)}</span>
                      </button>
                    );
                  })}
                  {(msgSearchHasMore || msgSearchError) && <button type="button" onClick={loadMoreMsgSearch} disabled={searching} className="ss4-pill-btn w-full py-2">{searching ? 'Loading...' : msgSearchError ? 'Retry search' : 'Load older matches'}</button>}
                  {!searching && !msgSearchError && msgResults.length === 0 && <p className="px-3 py-2" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>No matching messages</p>}
                </div>
              )}
              {loadingMoreConversations && q.trim().length < 2 && (
                <div className="px-3 py-3 space-y-2">
                  {[0, 1, 2].map(index => (
                    <div key={index} className="flex items-center gap-2">
                      <div className="h-9 w-9 shrink-0 rounded-full animate-pulse" style={{ background: 'var(--bg-hover)' }} />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="h-3 w-28 rounded-full animate-pulse" style={{ background: 'var(--bg-hover)' }} />
                        <div className="h-2.5 w-40 rounded-full animate-pulse" style={{ background: 'var(--bg-hover)' }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              </div>
            </div>

            {mobileSearchOpen && (isStandaloneApp || isMobileViewport) && (
              <div
                className="fixed inset-0 z-[90] flex flex-col md:hidden"
                style={{
                  background: 'var(--bg-base)',
                  color: 'var(--text-primary)',
                  height: isIOSStandaloneApp ? 'var(--ss4-vvh, 100dvh)' : '100dvh',
                }}
              >
                <div className="flex shrink-0 items-center gap-2 px-3" style={{ height: 58, borderBottom: '1px solid var(--border-2)' }}>
                  <button type="button" onClick={closeMobileSearch} className="ss4-icon-btn h-10 w-10 shrink-0" aria-label="Back">
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <div className="relative min-w-0 flex-1 ss4-search-field">
                    <Search className="ss4-search-icon absolute top-1/2 -translate-y-1/2" />
                    <input
                      ref={mobileSearchInputRef}
                      value={q}
                      onChange={e => setQ(e.target.value)}
                      placeholder="Search in chat"
                      className="w-full ss4-search-input"
                      style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)', fontFamily: 'var(--font-geist-sans), sans-serif' }}
                    />
                    {q.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setQ('');
                          mobileSearchInputRef.current?.focus();
                        }}
                        aria-label="Clear search"
                        className="ss4-search-clear absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="shrink-0 overflow-x-auto no-scrollbar px-4 py-3" style={{ borderBottom: '1px solid var(--border-2)' }}>
                  <div className="flex gap-2">
                    {([
                      { key: 'messages', label: 'Messages' },
                      { key: 'spaces', label: 'Spaces' },
                      { key: 'from', label: 'From' },
                      { key: 'saidIn', label: 'Said in' },
                      { key: 'attachments', label: 'Attachments' },
                    ] as const).map(filter => {
                      const active = mobileSearchFilter === filter.key;
                      return (
                        <button
                          key={filter.key}
                          type="button"
                          onClick={() => setMobileSearchFilter(filter.key)}
                          className="shrink-0 rounded-full border px-3 font-semibold"
                          style={{
                            height: 31,
                            background: active ? 'var(--accent)' : 'transparent',
                            borderColor: active ? 'var(--accent)' : 'var(--border-2)',
                            color: active ? '#fff' : 'var(--text-secondary)',
                            fontSize: 11,
                          }}
                        >
                          {filter.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto ss4-scroll px-4 pb-10" style={{ WebkitOverflowScrolling: 'touch' }}>
                  {q.trim().length < 2 ? (
                    <div className="pt-4">
                      <p className="px-1 pb-2 font-bold uppercase" style={{ fontSize: 11, letterSpacing: '0.08em', color: 'var(--text-tertiary)' }}>Recent chats</p>
                      <div className="space-y-0.5">
                        {mobileRecentConversations.map(renderMobileSearchConversation)}
                      </div>
                      {mobileRecentConversations.length === 0 && (
                        <p className="px-1 py-4" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No recent conversations</p>
                      )}
                    </div>
                  ) : (
                    <div className="pt-4">
                      {searchStartChatPeople.length > 0 && mobileSearchFilter === 'messages' && (
                        <div className="pb-3">
                          <p className="px-1 pb-2 font-bold uppercase" style={{ fontSize: 11, letterSpacing: '0.08em', color: 'var(--text-tertiary)' }}>Start a chat</p>
                          <div className="space-y-0.5">
                            {searchStartChatPeople.map(person => (
                              <button
                                key={`mobile-start-${person._id}`}
                                type="button"
                                onClick={() => { void handleDM(person._id); setQ(''); }}
                                className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left"
                              >
                                <span className={cn('h-10 w-10 rounded-full flex items-center justify-center overflow-hidden text-white font-semibold', getAvaColor(person.fullName))} style={{ fontSize: 12 }}>
                                  {person.avatar ? <img src={resolveImageUrl(person.avatar)} alt="" className="h-full w-full object-cover" /> : ini(person.fullName)}
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate font-semibold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>{person.fullName}</span>
                                  <span className="block truncate" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Start a direct chat</span>
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {mobileSearchConversationMatches.length > 0 && (
                        <div className="pb-3">
                          <p className="px-1 pb-2 font-bold uppercase" style={{ fontSize: 11, letterSpacing: '0.08em', color: 'var(--text-tertiary)' }}>
                            {mobileSearchFilter === 'spaces' ? 'Spaces' : mobileSearchFilter === 'attachments' ? 'Attachments' : 'Conversations'}
                          </p>
                          <div className="space-y-0.5">
                            {mobileSearchConversationMatches.map(renderMobileSearchConversation)}
                          </div>
                        </div>
                      )}
                      {mobileSearchShowsMessages && (
                        <div className="pb-4">
                          <p className="px-1 pb-2 font-bold uppercase" style={{ fontSize: 11, letterSpacing: '0.08em', color: 'var(--text-tertiary)' }}>
                            Messages{searching ? '…' : ` · ${msgResults.length}`}
                          </p>
                          <div className="space-y-0.5">
                            {msgResults.map((m) => {
                              const rawConv = m.conversationId;
                              const resultConversationId = typeof rawConv === 'string' ? rawConv : rawConv?._id;
                              const localConv = convos.find(c => c._id === resultConversationId);
                              const populatedConv = typeof rawConv === 'object' && rawConv ? rawConv : undefined;
                              const resultConv = localConv || populatedConv;
                              const cName = resultConv?.type === 'group'
                                ? resultConv.name || 'Channel'
                                : localConv ? getConvName(localConv, uid) : 'Direct message';
                              return (
                                <button
                                  key={m._id}
                                  type="button"
                                  disabled={!resultConversationId}
                                  onClick={() => resultConversationId && openSearchResult(resultConversationId, m._id, m.createdAt, q)}
                                  className="flex w-full flex-col items-start rounded-2xl px-2.5 py-2.5 text-left transition-colors active:bg-white/5 disabled:opacity-50"
                                >
                                  <span className="max-w-full truncate font-semibold" style={{ fontSize: 13, color: 'var(--text-primary)' }}>{cName}</span>
                                  <span className="max-w-full truncate" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{m.sender?.fullName || 'Unknown sender'}</span>
                                  <span className="mt-1 max-w-full whitespace-normal break-words" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{renderSearchExcerpt(m.content, q)}</span>
                                </button>
                              );
                            })}
                            {(msgSearchHasMore || msgSearchError) && <button type="button" onClick={loadMoreMsgSearch} disabled={searching} className="ss4-pill-btn w-full py-2">{searching ? 'Loading...' : msgSearchError ? 'Retry search' : 'Load older matches'}</button>}
                          </div>
                        </div>
                      )}
                      {searching && (
                        <div className="space-y-3 px-1 py-3">
                          {[0, 1, 2].map(index => (
                            <div key={index} className="flex items-center gap-3">
                              <div className="h-10 w-10 shrink-0 rounded-full animate-pulse" style={{ background: 'var(--bg-hover)' }} />
                              <div className="min-w-0 flex-1 space-y-2">
                                <div className="h-3 w-32 rounded-full animate-pulse" style={{ background: 'var(--bg-hover)' }} />
                                <div className="h-2.5 w-44 rounded-full animate-pulse" style={{ background: 'var(--bg-hover)' }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {!searching && mobileSearchConversationMatches.length === 0 && (!mobileSearchShowsMessages || msgResults.length === 0) && (
                        <p className="px-1 py-6 text-center" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No results found</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {isStandaloneApp && sidebarTab === 'chats' && !mobileSearchOpen && (
              <div
                className="fixed z-50"
                style={{
                  right: 18,
                  bottom: isIOSStandaloneApp
                    ? 'calc(106px + var(--ss4-safe-bottom, env(safe-area-inset-bottom, 0px)))'
                    : 'calc(106px + env(safe-area-inset-bottom))',
                }}
              >
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="h-13 w-13 rounded-full flex items-center justify-center"
                      style={{ background: 'linear-gradient(135deg, var(--accent), #8b7cf6)', boxShadow: '0 6px 18px rgba(22,163,74,0.45)' }}
                      aria-label="New"
                    >
                      <Plus className="h-5 w-5 text-white" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" side="top" sideOffset={10} className="min-w-40 rounded-xl p-1" style={{ background: theme === 'dark' ? '#141618' : '#ffffff', border: `1px solid ${theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)'}`, boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
                    <DropdownMenuItem className="gap-2 rounded-lg cursor-pointer text-xs" style={{ color: 'var(--text-secondary)' }} onClick={() => setShowModal({ open: true, tab: 'dm' })}>
                      <MessageSquare className="h-3.5 w-3.5" /> Direct Message
                    </DropdownMenuItem>
                    <DropdownMenuItem className="gap-2 rounded-lg cursor-pointer text-xs" style={{ color: 'var(--text-secondary)' }} onClick={() => setShowModal({ open: true, tab: 'group' })}>
                      <Hash className="h-3.5 w-3.5" /> New Channel
                    </DropdownMenuItem>
                    <DropdownMenuItem className="gap-2 rounded-lg cursor-pointer text-xs" style={{ color: 'var(--text-secondary)' }} onClick={() => setShowModal({ open: true, tab: 'space' })}>
                      <Sparkles className="h-3.5 w-3.5" /> New Space
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}

            {isStandaloneApp && sidebarTab === 'spaces' && (
              <PeoplePanel
                users={allUsers}
                presence={presence}
                uid={uid}
                onSelect={(targetId) => { setSidebarTab('chats'); handleDM(targetId); }}
                showFilters
              />
            )}

            {isStandaloneApp && sidebarTab === 'notifications' && (
              <NotificationsPanel
                unreadConversations={unreadNotificationConversations}
                uid={uid}
                manualUnread={manualUnread}
                notifPrefs={notifPrefs}
                onOpenNotification={(conversationId, messageId) => {
                  setSidebarTab('chats');
                  if (messageId) openSearchResult(conversationId, messageId);
                  else openConversation(conversationId);
                }}
              />
            )}

            {isStandaloneApp && sidebarTab === 'profile' && (
              <MenuTab me={me} allUsers={allUsers} presence={presence} uid={uid} token={token || ''} archivedList={archivedConversationList} sharedConvRowProps={sharedConvRowProps} archiveRequest={archiveRequest} onArchiveRequestHandled={clearArchiveRequest} />
            )}

            {isStandaloneApp && !mobileSearchOpen && (
              <div
                className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 md:hidden"
                style={{
                  paddingBottom: isIOSStandaloneApp
                    ? 'calc(var(--ss4-safe-bottom, env(safe-area-inset-bottom, 0px)) + 8px)'
                    : 'calc(env(safe-area-inset-bottom) + 8px)',
                }}
              >
                <div
                  className="pointer-events-auto relative mx-auto overflow-visible rounded-3xl border px-1.5 pb-1.5 pt-4 backdrop-blur-2xl"
                  style={{
                    width: 'min(calc(100vw - 24px), 420px)',
                    background: 'color-mix(in srgb, var(--bg-base) 88%, transparent)',
                    borderColor: 'var(--border-2)',
                    boxShadow: '0 12px 38px rgba(0,0,0,0.38)',
                  }}
                >
                  <div className="pointer-events-none absolute inset-x-8 top-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, var(--accent), transparent)', opacity: 0.55 }} />
                  <div className="grid items-end" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))' }}>
                    {([
                      { key: 'chats', label: 'Home', Icon: Home },
                      { key: 'spaces', label: 'People', Icon: Users },
                      { key: 'notifications', label: 'Notifications', Icon: Bell },
                      { key: 'profile', label: 'Menu', Icon: Menu },
                    ] as const).map(({ key, label, Icon }) => {
                      const active = sidebarTab === key;
                      const badgeCount = key === 'notifications'
                        ? unreadNotificationConversations.length
                        : 0;
                      return (
                        <button
                          key={key}
                          onClick={() => setSidebarTab(key)}
                          className={cn('relative flex flex-col items-center gap-0.5', active ? '-mt-7' : 'py-1')}
                        >
                          <motion.div
                            whileTap={{ scale: active ? 0.9 : 0.84 }}
                            transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                            className="relative flex items-center justify-center"
                            style={active
                              ? { height: 52, width: 52, borderRadius: 999, background: 'var(--accent)', boxShadow: '0 8px 24px rgba(0,0,0,0.28)' }
                              : { height: 32, width: 40, borderRadius: 12, background: 'transparent' }}
                          >
                            {active && (
                              <motion.div
                                layoutId="ss4ActiveNavCircle"
                                className="absolute inset-0 rounded-full"
                                style={{ background: 'var(--accent)' }}
                                transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                              />
                            )}
                            <span className="relative z-10">
                              <Icon
                                className={active ? 'h-5.5 w-5.5' : 'h-5 w-5'}
                                strokeWidth={active ? 2.5 : 1.8}
                                style={{ color: active ? '#fff' : 'var(--text-tertiary)' }}
                              />
                              {badgeCount > 0 && (
                                <span
                                  className="absolute -top-1.5 -right-2 rounded-full flex items-center justify-center font-bold"
                                  style={{ minWidth: 16, height: 16, padding: '0 3px', fontSize: 9.5, background: '#ef4444', color: '#fff' }}
                                >
                                  {badgeCount > 9 ? '9+' : badgeCount}
                                </span>
                              )}
                            </span>
                          </motion.div>
                          <span style={{ fontSize: 9, fontWeight: active ? 700 : 500, textTransform: 'uppercase', letterSpacing: '0.04em', color: active ? 'var(--accent)' : 'var(--text-tertiary)' }}>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </aside>

          { }
          <main
            className={cn(
              'flex-col min-h-0 overflow-hidden',
              'absolute inset-0 z-10',
              'lg:relative lg:inset-auto lg:z-auto lg:flex lg:flex-1 lg:translate-x-0',
              !activeId ? 'hidden translate-x-full lg:flex' : 'flex translate-x-0',
            )}
            style={themeStyle}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            <div
              data-supraspace-chat-boundary="true"
              className="relative flex-1 flex min-h-0 flex-col overflow-hidden min-w-0"
              style={{ background: 'var(--bg-base)' }}
            >
              {isDraggingOver && activeId && (
                <div className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
                  <div className="flex flex-col items-center gap-3 px-8 py-6 rounded-2xl" style={{ background: 'var(--bg-elevated)', border: '2px dashed var(--accent)', textAlign: 'center', maxWidth: 300 }}>
                    <Paperclip className="h-9 w-9" style={{ color: 'var(--accent)' }} />
                    <p className="font-bold" style={{ fontSize: 15, color: 'var(--text-primary)' }}>Drop to attach</p>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Files will be added to your message</p>
                  </div>
                </div>
              )}
              {!activeId && (
                <div className="hidden lg:flex flex-1 items-center justify-center flex-col gap-4" style={{ background: 'var(--bg-base)' }}>
                  <SupraSpaceLogo size={64} />
                  <div className="text-center">
                    <p className="ss4-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)' }}>Suprah <span style={{ color: 'var(--accent-text)' }}>Space</span></p>
                    <p className="mt-1.5" style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>The Communication Hub That Drives Every Deal</p>
                    <p className="mt-0.5" style={{ fontSize: 12, color: 'var(--text-disabled)' }}>Select a conversation to start messaging</p>
                  </div>
                </div>
              )}

              {activeId && activeConv && (
                <>
                  { }
                  <div className="ss4-chat-header shrink-0 flex items-center gap-2.5 px-3 py-3.5 lg:px-4 lg:py-3">
                    <button className="lg:hidden ss4-icon-btn h-10 w-10 shrink-0" onClick={() => { setActiveId(null); setShowInfo(false); }} aria-label="Back to conversations"><ChevronLeft className="h-5 w-5" /></button>
                    <button onClick={() => setShowInfo(true)} className="flex items-center gap-3 min-w-0 flex-1 text-left">
                      <div className="relative shrink-0">
                        <div className={cn('h-10.5 w-10.5 lg:h-9 lg:w-9 rounded-full flex items-center justify-center overflow-hidden', activeConv.type === 'group' ? 'ss4-ava-purple' : getAvaColor(getConvName(activeConv, uid)))}>
                          {activeConv.type === 'group' ? <ChannelFace conv={activeConv} avatar={resolveImageUrl(getConvAvatar(activeConv, uid))} name={getConvName(activeConv, uid)} size={14} /> : getConvAvatar(activeConv, uid) ? <SS4AvatarImage src={getConvAvatar(activeConv, uid)} name={getConvName(activeConv, uid)} className="w-full h-full object-cover" size={14} /> : <span className="text-white font-semibold text-sm lg:text-[11px]">{ini(getConvName(activeConv, uid))}</span>}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="ss4-display font-bold leading-tight truncate text-[17px] lg:text-sm" style={{ color: 'var(--text-primary)' }}>{getConvName(activeConv, uid)}</p>
                          {isGrokEnabled(activeConv) && <GrokChannelBadge />}
                        </div>
                        <p className="mt-0.5 leading-tight text-[13px] lg:mt-1 lg:text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          {activeConv.type === 'group' ? `${safeMembers(activeConv).length} members` : (() => {
                            const o = safeMembers(activeConv).find(m => m._id !== uid);
                            const status = o ? presence[o._id]?.onlineStatus : undefined;
                            if (!status || status === 'offline') return 'Offline';
                            return <span style={{ color: status === 'online' ? 'var(--positive)' : 'var(--text-tertiary)' }}>{'\u{1f7e2}'} {S.label[status]}</span>;
                          })()}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {pinnedBannerHidden && (
                        <button onClick={() => setPinnedBannerHidden(false)} className="ss4-icon-btn h-10 w-10 lg:h-8 lg:w-8" title="Show pinned message" aria-label="Show pinned message">
                          <Pin className="h-5 w-5 lg:h-4 lg:w-4" />
                        </button>
                      )}
                      <div className="lg:hidden">
                        <AutrixHeaderButton className="h-11 w-11 px-0" />
                      </div>
                      <button onClick={() => setThreadReportOpen(true)} className="hidden lg:flex ss4-icon-btn h-8 w-8" title="Download thread report">
                        <FileText className="h-5 w-5 lg:h-4 lg:w-4" />
                      </button>
                      {safetyAvailable && activeConv.type === 'direct' && (
                        <DropdownMenu modal={false}>
                          <DropdownMenuTrigger asChild>
                            <button className="ss4-icon-btn h-10 w-10 lg:h-8 lg:w-8" aria-label="Conversation safety actions" title="Report or block">
                              <MoreVertical className="h-5 w-5 lg:h-4 lg:w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="z-[10040] min-w-40 rounded-xl p-1">
                            <DropdownMenuItem className="gap-2 rounded-lg cursor-pointer" onClick={() => openConversationSafety(activeConv, 'report')}>
                              <Flag className="h-3.5 w-3.5" /> Report
                            </DropdownMenuItem>
                            <DropdownMenuItem className="gap-2 rounded-lg cursor-pointer" onClick={() => openConversationSafety(activeConv, 'block')}>
                              <Ban className="h-3.5 w-3.5" /> Block
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                      <button onClick={() => setShowInfo(v => !v)} className={cn('ss4-icon-btn h-10 w-10 lg:h-8 lg:w-8', showInfo && 'ss4-video-btn')} title="Details"><Info className="h-5 w-5 lg:h-4 lg:w-4" /></button>
                    </div>
                  </div>

                  { }
                  {(() => {
                    const pinnedMsgs = activePinnedMsgs;
                    if (pinnedMsgs.length === 0 || pinnedBannerHidden) return null;
                    const latest = pinnedMsgs[pinnedMsgs.length - 1];
                    return (
                      <div className="shrink-0 flex items-center gap-2 px-3 py-1.5 transition-colors sm:gap-2.5 sm:px-4 sm:py-2"
                        style={{ background: 'var(--accent-muted)', borderBottom: '1px solid var(--border-1)' }}>
                        <Pin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                        <div className="min-w-0 flex-1 cursor-pointer"
                          onClick={() => setPinnedModalOpen(true)}>
                          <p className="font-semibold" style={{ fontSize: 10, color: 'var(--accent-text)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>Pinned Messages{pinnedMsgs.length > 1 ? ' (' + pinnedMsgs.length + ')' : ''}</p>
                          <p className="truncate" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{latest.sender?.fullName || 'Deleted User'}: {messagePreviewText(latest.content) || String.fromCodePoint(128206) + ' Attachment'}</p>
                        </div>
                        <button onClick={() => { setPinnedBannerHidden(true); toast('Pinned message hidden for you. It stays pinned for everyone. Use the pin button at the top to show it again.'); }} className="ss4-icon-btn h-6 w-6 shrink-0" title="Hide pinned message" aria-label="Hide pinned message"><X className="h-3 w-3" /></button>
                      </div>
                    );
                  })()}

                  {/* Messages */}
                  <div className="relative flex-1 min-h-0">
                    {messageTargetLoading?.startsWith(`${activeId}:`) && <div role="status" className="absolute top-3 left-1/2 -translate-x-1/2 z-20 rounded-full px-4 py-2 text-xs shadow" style={{ background: 'var(--surface-2)', color: 'var(--text-primary)' }}>Loading selected message...</div>}
                    <div
                      ref={messageScrollRef}
                      onScroll={handleMessageScroll}
                      onWheel={markUserScrollGesture}
                      onTouchMove={markUserScrollGesture}
                      data-supraspace-message-scroll="true"
                      className="ss4-chat-messages h-full overflow-y-auto py-2 space-y-2 ss4-scroll sm:py-3 sm:space-y-2.5"
                      style={{ ...(wallpaper ? { backgroundImage: wallpaper } : {}), overflowAnchor: 'none' }}
                      onLoadCapture={typeof ResizeObserver === 'undefined' ? () => {
                        if (activeId && forceScrollToBottomRef.current === activeId && Date.now() <= openBottomLockUntilRef.current) {
                          pinMessageViewportToBottom(activeId);
                        }
                      } : undefined}
                    >
                      {hasMore[activeId] && (
                        <div className="flex justify-center pb-3">
                          <button onClick={loadMore} className="font-medium px-4 py-1.5 rounded-full inline-flex items-center gap-1.5" style={{ fontSize: 11, color: 'var(--text-tertiary)', background: 'var(--bg-hover)' }}>
                            {loadingMsgs ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Scroll up for earlier messages'}
                          </button>
                        </div>
                      )}
                      {loadingOlderMessages && activeMsgs.length > 0 && (
                        <div className="px-4 pb-3 space-y-2">
                          {[0, 1].map(index => (
                            <div key={index} className="flex items-end gap-2">
                              <div className="h-7 w-7 shrink-0 rounded-full animate-pulse" style={{ background: 'var(--bg-hover)' }} />
                              <div className="h-10 w-44 max-w-[58%] rounded-2xl animate-pulse" style={{ background: 'var(--bg-hover)' }} />
                            </div>
                          ))}
                        </div>
                      )}
                      {(loadingMsgs || activeMsgStatus === 'loading') && activeMsgs.length === 0 && <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--accent)' }} /></div>}
                      {!loadingMsgs && activeMsgs.length === 0 && activeConv && activeMsgStatus !== 'error' && activeMsgStatus !== 'stale' && !activeConvHasHistorySignal && (
                        <div className="flex flex-col items-center justify-center py-16 gap-2 select-none">
                          <span style={{ fontSize: 44, lineHeight: 1 }}>{'\u{1f44b}'}</span>
                          <p className="font-semibold mt-2" style={{ fontSize: 15, color: 'var(--text-primary)' }}>
                            {activeConv.type === 'direct'
                              ? `Say Hi to ${safeMembers(activeConv).find(m => m._id !== uid)?.fullName || 'your friend'}!`
                              : `Welcome to ${activeConv.name || 'this channel'}!`}
                          </p>
                          <p style={{ fontSize: 12.5, color: 'var(--text-tertiary)' }}>
                            {activeConv.type === 'direct' ? 'Send a message to start the conversation.' : 'Be the first to send a message.'}
                          </p>
                        </div>
                      )}
                      <MessageTimeline
                        messages={activeMsgs}
                        unreadBoundaryMessageId={activeId ? unreadBoundaryMessageIds[activeId] : null}
                        dateLabel={fmtDate}
                        renderDateSeparator={renderTimelineDateSeparator}
                        renderUnreadSeparator={renderUnreadMessagesDivider}
                        renderMessage={renderTimelineMessage}
                      />
                      {typers.length > 0 && (
                        <div className="flex gap-2 px-4 py-1 sm:gap-2.5 sm:px-5">
                          <div className="w-7 sm:w-8" />
                          <div className="flex items-center gap-2 px-3 py-2 rounded-2xl rounded-tl-sm sm:gap-2.5 sm:px-4 sm:py-2.5" style={{ background: 'var(--bubble-other-bg)', border: '1px solid var(--bubble-other-border)' }}>
                            <span className="italic" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{typers.map(t => t.fullName).join(', ')} {typers.length === 1 ? 'is' : 'are'} typing</span>
                            <div className="flex gap-1">{[0, 1, 2].map(i => <span key={i} className="ss4-typing-dot h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent)', animationDelay: `${i * 0.2}s` }} />)}</div>
                          </div>
                        </div>
                      )}
                      <div ref={endRef} />
                    </div>
                    {showJumpToLatest && (
                      <button
                        type="button"
                        onClick={() => scrollToLatest('smooth')}
                        className="absolute bottom-3 left-1/2 z-20 h-10 w-10 -translate-x-1/2 rounded-full shadow-xl flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
                        style={{ background: 'var(--accent)', color: '#fff', border: '1px solid rgba(255,255,255,0.18)' }}
                        title="Jump to latest"
                        aria-label="Jump to latest messages"
                      >
                        <ChevronDown className="h-5 w-5" />
                      </button>
                    )}
                  </div>

                  { }
                  <div
                    ref={composerDockRef}
                    className="ss4-chat-composer-dock shrink-0 px-2.5 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+0.25rem)] space-y-1 md:pb-2 sm:px-4 sm:pt-2 sm:space-y-1.5"
                    style={isIOSDevice
                      ? { paddingBottom: 'calc(var(--ss4-safe-bottom, env(safe-area-inset-bottom, 0px)) + 0.25rem)' }
                      : undefined}
                  >
                    {failedSends.filter(item => item.conversationId === activeId && !item.optimisticMessageId).map(item => (
                      <div key={item.id} role="status" className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: 'var(--border-2)', background: 'var(--bg-hover)', color: 'var(--text-primary)' }}>
                        <div className="flex min-w-0 items-center gap-2">
                          <AlertCircle className="h-4 w-4 shrink-0" style={{ color: item.deliveryStatus === 'failed' ? 'var(--danger)' : 'var(--text-secondary)' }} />
                          <span className="shrink-0 font-medium">
                            {item.deliveryStatus === 'checking' ? 'Checking…' : 'Couldn’t send'}
                          </span>
                          <span className="min-w-0 flex-1 truncate" style={{ color: 'var(--text-tertiary)' }}>{messagePreviewText(item.content) || item.files.map(file => file.name).join(', ') || 'Message'}</span>
                        </div>
                        {item.deliveryStatus !== 'checking' && item.failureMessage && (
                          <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>{item.failureMessage}</p>
                        )}
                        {item.deliveryStatus !== 'checking' && <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <button type="button" className="min-h-9 px-2.5 ss4-pill-btn" onClick={() => retryFailedSend(item)}>Retry</button>
                          <button type="button" className="min-h-9 px-2.5 ss4-pill-btn" onClick={() => {
                            if (window.confirm('Discard this unsent message and its files?')) {
                              if (restoredFailedSendRef.current?.id === item.id) restoredFailedSendRef.current = null;
                              setFailedSends(previous => previous.filter(entry => entry.id !== item.id));
                            }
                          }}>Discard</button>
                        </div>}
                      </div>
                    ))}
                    {replyTo && (
                      <div className="ss4-reply-bar flex items-center gap-2 px-3 py-2.5">
                        <Reply className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                        <div className="min-w-0 flex-1"><p className="font-semibold" style={{ fontSize: 11, color: 'var(--accent-text)' }}>{replyTo.sender?.fullName || 'Deleted User'}</p><p className="truncate mt-0.5" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{messagePreviewText(replyTo.content) || '\u{1f4ce} Attachment'}</p></div>
                        <button onClick={() => setReplyTo(null)} className="ss4-icon-btn p-1 h-6 w-6"><X className="h-3.5 w-3.5" /></button>
                      </div>
                    )}
                    {pendingFiles.length > 0 && (
                      <div className="ss4-reply-bar flex flex-col gap-2 px-3 py-2.5">
                        <div className="flex items-center justify-between"><p className="font-semibold" style={{ fontSize: 11, color: 'var(--accent-text)' }}>{pendingFiles.length} attachment{pendingFiles.length === 1 ? '' : 's'} ready</p><button onClick={() => setPendingFiles([])} className="ss4-icon-btn h-6 px-2" style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>Clear all</button></div>
                        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">{pendingFiles.map((file, index) => <FilePreviewItem key={`${file.name}-${index}`} file={file} onRemove={() => removePendingFile(index)} onPreview={isImageFileLike(file) || isVideoFileLike(file) ? () => setPendingMediaPreviewIndex(pendingFiles.slice(0, index).filter(item => isImageFileLike(item) || isVideoFileLike(item)).length) : undefined} />)}</div>
                      </div>
                    )}
                    {pendingGif && (
                      <div className="ss4-reply-bar flex items-start gap-3 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <p className="font-semibold truncate" style={{ fontSize: 11, color: 'var(--accent-text)' }}>
                              GIF ready to send
                            </p>
                            <button onClick={() => setPendingGif(null)} className="ss4-icon-btn h-6 w-6 shrink-0" title="Remove GIF">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <img
                            src={pendingGif.url}
                            alt={pendingGif.title || 'Selected GIF'}
                            className="rounded-lg object-cover"
                            style={{ maxWidth: 220, maxHeight: 150, border: '1px solid var(--border-2)' }}
                          />
                        </div>
                      </div>
                    )}

                    {isReportGroup || isShiftAlertsGroup || hasLeftChannel || isArchivedActiveConv ? (
                      <div className="ss4-input-wrap flex items-center justify-center gap-2 px-4 py-3" style={{ minHeight: 56 }}>
                        <span style={{ fontSize: 12, color: 'var(--text-tertiary)', fontWeight: 500 }}>
                          {hasLeftChannel ? 'Read-only history · You left this channel' : isArchivedActiveConv ? 'This conversation is archived. Unarchive it to send messages.' : isShiftAlertsGroup ? 'Read-only · Shift alerts are posted here automatically' : 'Read-only · DayPulse reports are posted here automatically'}
                        </span>
                        {isArchivedActiveConv && !hasLeftChannel && <button type="button" onClick={() => activeConv && toggleArchiveConv(activeConv)} className="ss4-pill-btn h-7 px-2.5 text-xs">Unarchive</button>}
                      </div>
                    ) : recording ? (
                      <div className="ss4-input-wrap flex items-center gap-3 px-4 py-3">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--danger)', boxShadow: '0 0 8px var(--danger)' }} />
                        <span className="ss4-mono flex-1" style={{ fontSize: 13, color: 'var(--text-primary)' }}>Recording… {fmtDuration(recSeconds)}</span>
                        <button onClick={() => stopRecording()} className="ss4-icon-btn h-8 w-8" title="Cancel"><Trash2 className="h-4 w-4" style={{ color: 'var(--danger)' }} /></button>
                        <button onClick={() => stopRecording(true)} className="ss4-send-btn h-8 w-8 flex items-center justify-center" title="Send"><Send className="h-3.5 w-3.5" style={{ color: '#fff' }} /></button>
                      </div>
                    ) : (
                      <div className="ss4-input-wrap flex flex-col">
                        {mentionQuery !== null && mentionOptions.length > 0 && (
                          <div className="px-2 pt-1.5 pb-1 overflow-y-auto overscroll-contain" style={{ borderBottom: '1px solid var(--border-1)', maxHeight: 'min(280px, 34vh)' }}>
                            {mentionOptions.map((opt, idx) => (
                              <button key={opt.id}
                                onMouseDown={e => { e.preventDefault(); insertMention(opt.name); }}
                                className={cn('w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left transition-colors',
                                  idx === mentionIdx ? 'bg-(--accent-muted)' : 'hover:bg-(--bg-hover)'
                                )}>
                                {opt.id === 'all' || opt.kind === 'group'
                                  ? <div className="h-6 w-6 rounded-full flex items-center justify-center shrink-0" style={{ background: 'var(--accent-muted)' }}>
                                    <Users className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                                  </div>
                                  : <div className={cn('h-6 w-6 rounded-full flex items-center justify-center overflow-hidden text-white font-semibold shrink-0', getAvaColor(opt.fullName))} style={{ fontSize: 9 }}>
                                    {opt.avatar ? <img src={resolveImageUrl(opt.avatar)} alt="" className="w-full h-full object-cover" /> : ini(opt.fullName)}
                                  </div>
                                }
                                <div className="min-w-0 flex items-baseline gap-1.5">
                                  <span className="font-semibold" style={{ fontSize: 12, color: 'var(--accent-text)' }}>
                                    {renderMentionSuggestionLabel(opt.id === 'all' || opt.kind === 'group' ? opt.name : opt.fullName, mentionQuery)}
                                  </span>
                                  {(opt.id === 'all' || opt.kind === 'group') && <span className="truncate" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{opt.fullName}</span>}
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                        {showFormatBar && (
                          <div className="hidden md:flex items-center gap-1 px-3 pt-2.5 pb-1.5 flex-wrap" style={{ borderBottom: '1px solid var(--border-1)' }}>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('bold'); }} className={formatButtonClass('bold')} title="Bold" aria-pressed={activeFormats.bold}>
                              <Bold className="h-3.5 w-3.5" style={formatIconStyle('bold')} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('italic'); }} className={formatButtonClass('italic')} title="Italic" aria-pressed={activeFormats.italic}>
                              <Italic className="h-3.5 w-3.5" style={formatIconStyle('italic')} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('underline'); }} className={formatButtonClass('underline')} title="Underline" aria-pressed={activeFormats.underline}>
                              <Underline className="h-3.5 w-3.5" style={formatIconStyle('underline')} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('strike'); }} className={formatButtonClass('strike')} title="Strikethrough" aria-pressed={activeFormats.strike}>
                              <Strikethrough className="h-3.5 w-3.5" style={formatIconStyle('strike')} />
                            </button>
                            <select
                              value={activeFontFamily}
                              onPointerDown={() => saveComposerSelection()}
                              onChange={event => applyComposerFontFamily(event.target.value as SS4FontFamilyId)}
                              className="h-9 max-w-36 rounded-lg px-2 outline-none"
                              style={{ background: 'var(--surface-2)', color: 'var(--text-primary)', border: '1px solid var(--border-2)', fontSize: 11 }}
                              aria-label="Font family"
                              title="Choose a font before typing or apply it to selected text"
                            >
                              <option value="" disabled>Font</option>
                              {SS4_FONT_FAMILIES.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                            </select>
                            <select
                              value={activeFontSize}
                              onPointerDown={() => saveComposerSelection()}
                              onChange={event => applyComposerFontSize(Number.parseInt(event.target.value, 10) as SS4FontSize)}
                              className="h-9 w-18 rounded-lg px-2 outline-none"
                              style={{ background: 'var(--surface-2)', color: 'var(--text-primary)', border: '1px solid var(--border-2)', fontSize: 11 }}
                              aria-label="Font size"
                              title="Choose a size before typing or apply it to selected text"
                            >
                              <option value="" disabled>Size</option>
                              {SS4_FONT_SIZES.map(size => <option key={size} value={size}>{size}</option>)}
                            </select>
                            <div className="w-px h-4 mx-0.5 shrink-0" style={{ background: 'var(--border-1)' }} />
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('list'); }} className={formatButtonClass('list')} title="Bullet list (Tab to nest)" aria-pressed={activeFormats.list}>
                              <List className="h-3.5 w-3.5" style={formatIconStyle('list')} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('numbered'); }} className={formatButtonClass('numbered')} title="Numbered list (Tab to nest)" aria-pressed={activeFormats.numbered}>
                              <ListOrdered className="h-3.5 w-3.5" style={formatIconStyle('numbered')} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('quote'); }} className={formatButtonClass('quote')} title="Quote" aria-pressed={activeFormats.quote}>
                              <TextQuote className="h-3.5 w-3.5" style={formatIconStyle('quote')} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('link'); }} className="h-9 w-9 flex items-center justify-center rounded-lg transition-colors hover:bg-(--bg-hover)" title="Link">
                              <Link2 className="h-3.5 w-3.5" style={{ color: 'var(--text-secondary)' }} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('code'); }} className={formatButtonClass('code')} title="Inline code" aria-pressed={activeFormats.code}>
                              <Code2 className="h-3.5 w-3.5" style={formatIconStyle('code')} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); insertComposerTable(); }} className="h-9 w-9 flex items-center justify-center rounded-lg transition-colors hover:bg-(--bg-hover)" title="Insert a 3 by 3 table">
                              <Table2 className="h-3.5 w-3.5" style={{ color: 'var(--text-secondary)' }} />
                            </button>
                            <button
                              type="button"
                              onMouseDown={e => e.preventDefault()}
                              onClick={() => setPasteMode(mode => mode === 'formatted' ? 'plain' : 'formatted')}
                              className={cn('h-9 px-2.5 flex items-center gap-1.5 rounded-lg transition-colors hover:bg-(--bg-hover)', pasteMode === 'formatted' && 'ss4-video-btn')}
                              title={pasteMode === 'formatted' ? 'Paste mode: Keep formatting. Ctrl/⌘+Shift+V pastes text only once.' : 'Paste mode: Text only. Click to keep formatting by default.'}
                              aria-pressed={pasteMode === 'formatted'}
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span className="font-semibold" style={{ fontSize: 10 }}>{pasteMode === 'formatted' ? 'Keep format' : 'Text only'}</span>
                            </button>
                            <div className="w-px h-4 mx-0.5 shrink-0" style={{ background: 'var(--border-1)' }} />
                            <div className="relative flex items-center gap-2 px-1" title="Text color">
                              <button
                                type="button"
                                onMouseDown={e => { e.preventDefault(); saveComposerSelection(); setTextColorPickerOpen(v => !v); }}
                                className="h-9 w-9 flex items-center justify-center rounded-lg transition-colors hover:bg-(--bg-hover)"
                                title="More text colors"
                                aria-expanded={textColorPickerOpen}
                              >
                                <Palette className="h-3.5 w-3.5 shrink-0" style={{ color: textColorPickerOpen ? 'var(--accent-text)' : 'var(--text-secondary)' }} />
                              </button>
                              {textPalette.map(color => (
                                <button
                                  key={color}
                                  onMouseDown={e => { e.preventDefault(); saveComposerSelection(); applyTextColor(color); }}
                                  className="relative h-6 w-6 rounded-full border transition-transform hover:scale-110"
                                  style={{
                                    background: color,
                                    borderColor: activeTextColor === color ? 'var(--accent)' : color === '#ffffff' ? 'var(--border-3)' : 'rgba(255,255,255,0.2)',
                                    boxShadow: activeTextColor === color ? '0 0 0 2px var(--bg-base), 0 0 0 4px var(--accent)' : undefined,
                                  }}
                                  aria-pressed={activeTextColor === color}
                                  title={`Text color ${color}`}
                                >
                                  {activeTextColor === color && (
                                    <CheckIcon
                                      className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2"
                                      style={{ color: color === '#ffffff' || color === '#facc15' ? '#111827' : '#ffffff' }}
                                    />
                                  )}
                                </button>
                              ))}
                              {textColorPickerOpen && (
                                <div
                                  className="absolute bottom-full left-0 z-50 mb-2 grid grid-cols-6 gap-2 overflow-y-auto rounded-xl p-3 shadow-2xl"
                                  style={{ background: 'var(--surface-3,#18181c)', border: '1px solid var(--border-2)', width: 260, maxHeight: 210 }}
                                >
                                  {SS4_MORE_TEXT_COLORS.map(color => (
                                    <button
                                      key={color}
                                      type="button"
                                      onMouseDown={e => { e.preventDefault(); saveComposerSelection(); chooseExpandedTextColor(color); }}
                                      className="relative h-8 w-8 rounded-full border transition-transform hover:scale-110"
                                      style={{
                                        background: color,
                                        borderColor: activeTextColor === color ? 'var(--accent)' : color === '#ffffff' ? 'var(--border-3)' : 'rgba(255,255,255,0.22)',
                                        boxShadow: activeTextColor === color ? '0 0 0 2px var(--surface-3,#18181c), 0 0 0 4px var(--accent)' : undefined,
                                      }}
                                      aria-pressed={activeTextColor === color}
                                      title={`Use ${color}`}
                                    >
                                      {activeTextColor === color && (
                                        <CheckIcon
                                          className="absolute left-1/2 top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2"
                                          style={{ color: color === '#ffffff' || color === '#facc15' ? '#111827' : '#ffffff' }}
                                        />
                                      )}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div className="w-px h-4 mx-0.5 shrink-0" style={{ background: 'var(--border-1)' }} />
                            <button
                              onMouseDown={e => { e.preventDefault(); handleAutrix('improve'); }}
                              disabled={autrixLoading || !composerHasText}
                              className="h-9 px-3 flex items-center gap-1.5 rounded-lg font-semibold transition-colors hover:bg-(--bg-hover) disabled:opacity-40"
                              title="Refine with AI"
                            >
                              {autrixLoading
                                ? <Loader2 className="h-3 w-3 animate-spin" style={{ color: '#b49dff' }} />
                                : <Sparkles className="h-3 w-3" style={{ color: '#b49dff' }} />}
                              <span style={{ fontSize: 11, color: '#b49dff' }}>Refine</span>
                            </button>
                          </div>
                        )}
                        <div className="ss4-composer-main flex flex-col max-md:grid max-md:grid-cols-[44px_minmax(0,1fr)_auto] max-md:items-end max-md:gap-2 px-3 pt-2.5 pb-1.5 sm:px-3.5 sm:pt-3 sm:pb-2">
                          <div className="ss4-mobile-leading relative flex md:hidden">
                            <button
                              type="button"
                              onPointerDown={e => e.stopPropagation()}
                              onClick={openMobileAttachSheet}
                              className="ss4-mobile-round-action"
                              title="Add to message"
                              aria-label="Add to message"
                              aria-haspopup="dialog"
                              aria-expanded={mobileAttachSheetOpen}
                            >
                              <Plus className="h-6 w-6" />
                            </button>
                            <input id={fileInputId} ref={fileRef} type="file" multiple className="absolute inset-0 h-full w-full opacity-0 pointer-events-none" tabIndex={-1} onChange={e => { handleUpload(e.target.files); if (e.target.files?.length && !mobileFilePickerOpen) setMobileAttachSheetOpen(false); if (e.target.files?.length) restoreComposerAfterMobilePicker(); e.target.value = ''; }} />
                            <input id={imageInputId} ref={imageFileRef} type="file" accept={SS4_MEDIA_INPUT_ACCEPT} multiple className="absolute inset-0 h-full w-full opacity-0 pointer-events-none" tabIndex={-1} onChange={e => { handleUpload(e.target.files); if (e.target.files?.length) setMobileAttachSheetOpen(false); if (e.target.files?.length) restoreComposerAfterMobilePicker(); e.target.value = ''; }} />
                            <input id={videoInputId} ref={videoFileRef} type="file" accept={SS4_VIDEO_INPUT_ACCEPT} multiple className="absolute inset-0 h-full w-full opacity-0 pointer-events-none" tabIndex={-1} onChange={e => { handleUpload(e.target.files); if (e.target.files?.length) setMobileAttachSheetOpen(false); if (e.target.files?.length) restoreComposerAfterMobilePicker(); e.target.value = ''; }} />
                            <input id={cameraInputId} ref={cameraFileRef} type="file" accept={SS4_MEDIA_INPUT_ACCEPT} capture="environment" className="absolute inset-0 h-full w-full opacity-0 pointer-events-none" tabIndex={-1} onChange={e => { handleUpload(e.target.files); if (e.target.files?.length) setMobileAttachSheetOpen(false); if (e.target.files?.length) restoreComposerAfterMobilePicker(); e.target.value = ''; }} />
                          </div>
                          <div
                            className="ss4-composer-pill relative flex-1 min-w-0"
                            onClick={e => {
                              const target = e.target as HTMLElement;
                              if (target.closest('button') || target.closest('.ss4-composer-editor')) return;
                              focusComposerAtSavedCaret();
                            }}
                          >
                            {!composerHasText && <span className="ss4-composer-placeholder absolute top-0.5 left-0 text-sm pointer-events-none select-none" style={{ color: 'var(--text-disabled)' }}>Message...</span>}
                            <div
                              ref={textareaRef}
                              contentEditable
                              role="textbox"
                              aria-label="Message"
                              aria-multiline="true"
                              suppressContentEditableWarning
                              onBeforeInput={handleComposerTypographyBeforeInput}
                              onInput={event => {
                                if (activeFontSizeChosenRef.current) {
                                  normalizeRichEditorFontSizeElements(
                                    textareaRef.current,
                                    activeFontSizeRef.current,
                                  );
                                }
                                handleTyping(event);
                                if (showFormatBar) {
                                  saveComposerSelection();
                                  scheduleRefreshActiveFormats();
                                }
                              }}
                              onFocus={() => {
                                saveComposerSelection();
                                scheduleRefreshActiveFormats();
                              }}
                              onSelect={() => {
                                saveComposerSelection();
                                scheduleRefreshActiveFormats();
                              }}
                              onMouseDown={e => e.stopPropagation()}
                              onMouseUp={() => {
                                saveComposerSelection();
                                scheduleRefreshActiveFormats();
                              }}
                              onKeyUp={() => {
                                if (showFormatBar) {
                                  saveComposerSelection();
                                  scheduleRefreshActiveFormats();
                                }
                              }}
                              onCompositionEnd={event => {
                                syncComposerText(event.currentTarget.innerText.replace(/\n$/, ''), true);
                              }}
                              onKeyDown={e => {
                                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                                if ((e.key === 'Backspace' || e.key === 'Delete' || e.key.length === 1) && !e.ctrlKey && !e.metaKey && !e.altKey) keepSupraSpaceListMarkerOnSelectionEdit(e.currentTarget);
                                if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey && removeSupraSpaceInvisibleMarkersBeforeCaret(e.currentTarget)) {
                                  e.preventDefault();
                                  document.execCommand('delete');
                                  return;
                                }
                                if (isSupraSpacePlainTextPasteShortcut(e)) {
                                  pastePlainTextShortcutRef.current = true;
                                  window.setTimeout(() => {
                                    pastePlainTextShortcutRef.current = false;
                                  }, 750);
                                }
                                if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
                                  const snapshot = pasteUndoRef.current;
                                  const editor = textareaRef.current;
                                  if (snapshot && editor?.innerHTML === snapshot.afterHtml) {
                                    e.preventDefault();
                                    restoreRichEditorHtmlSnapshot(editor, snapshot.beforeHtml);
                                    pasteUndoRef.current = null;
                                    syncComposerText(editor.innerText.replace(/\n$/, ''), true);
                                    saveComposerSelection();
                                    refreshActiveFormats();
                                    return;
                                  }
                                }

                                if (
                                  e.key === 'Enter'
                                  && e.altKey
                                  && !e.ctrlKey
                                  && !e.metaKey
                                ) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  insertComposerSoftLineBreak();
                                  return;
                                }

                                if (
                                  e.key === 'Enter'
                                  && (e.ctrlKey || e.metaKey)
                                ) {
                                  e.preventDefault();
                                  handleSend();
                                  return;
                                }

                                if (
                                  mentionQuery !== null
                                  && mentionOptions.length > 0
                                ) {
                                  if (e.key === 'ArrowDown') {
                                    e.preventDefault();
                                    setMentionIdx(index => Math.min(
                                      index + 1,
                                      mentionOptions.length - 1,
                                    ));
                                    return;
                                  }
                                  if (e.key === 'ArrowUp') {
                                    e.preventDefault();
                                    setMentionIdx(index => Math.max(index - 1, 0));
                                    return;
                                  }
                                  if (
                                    e.key === 'Enter'
                                    || e.key === 'Tab'
                                  ) {
                                    e.preventDefault();
                                    insertMention(mentionOptions[mentionIdx].name);
                                    return;
                                  }
                                  if (e.key === 'Escape') {
                                    setMentionQuery(null);
                                    setMentionAnchor(-1);
                                    return;
                                  }
                                }

                                const selection = window.getSelection();
                                const anchorNode = selection?.anchorNode;
                                const anchorElement = anchorNode instanceof HTMLElement
                                  ? anchorNode
                                  : anchorNode?.parentElement;

                                if (
                                  e.key === 'Enter'
                                  && !e.shiftKey
                                  && !e.altKey
                                ) {
                                  e.preventDefault();
                                  handleSend();
                                  return;
                                }

                                if (
                                  e.key === 'Enter'
                                  && e.shiftKey
                                ) {
                                  e.preventDefault();
                                  insertComposerSoftLineBreak();
                                  return;
                                }

                                if (e.key === 'Tab') {
                                  if (
                                    anchorElement
                                    && textareaRef.current?.contains(anchorElement)
                                    && anchorElement.closest('li')
                                  ) {
                                    e.preventDefault();
                                    document.execCommand(
                                      e.shiftKey ? 'outdent' : 'indent',
                                      false,
                                    );
                                    const el = textareaRef.current;
                                    if (el) {
                                      normalizeContentEditableListArtifacts(el);
                                      syncComposerText(
                                        el.innerText.replace(/\n$/, ''),
                                        true,
                                      );
                                      saveComposerSelection();
                                      requestAnimationFrame(refreshActiveFormats);
                                    }
                                    return;
                                  }

                                  if (handleListIndent(e.shiftKey)) {
                                    e.preventDefault();
                                    return;
                                  }
                                }

                                if (e.key === 'Escape') {
                                  setMentionQuery(null);
                                  setMentionAnchor(-1);
                                  setTextColorPickerOpen(false);
                                  return;
                                }

                                if (e.ctrlKey || e.metaKey) {
                                  const key = e.key.toLowerCase();

                                  if (key === 'b') {
                                    e.preventDefault();
                                    applyFormat('bold');
                                    return;
                                  }
                                  if (key === 'i') {
                                    e.preventDefault();
                                    applyFormat('italic');
                                    return;
                                  }
                                  if (key === 'u') {
                                    e.preventDefault();
                                    applyFormat('underline');
                                    return;
                                  }
                                  if (key === 'k') {
                                    e.preventDefault();
                                    applyFormat('link');
                                    return;
                                  }
                                  if (key === 'e') {
                                    e.preventDefault();
                                    applyFormat('code');
                                    return;
                                  }
                                  if (e.shiftKey && key === 'x') {
                                    e.preventDefault();
                                    applyFormat('strike');
                                    return;
                                  }
                                  if (e.shiftKey && key === 'c') {
                                    e.preventDefault();
                                    applyFormat('codeblock');
                                    return;
                                  }
                                  if (e.shiftKey && key === '7') {
                                    e.preventDefault();
                                    applyFormat('numbered');
                                    return;
                                  }
                                  if (e.shiftKey && key === '8') {
                                    e.preventDefault();
                                    applyFormat('list');
                                    return;
                                  }
                                  if (e.shiftKey && key === '9') {
                                    e.preventDefault();
                                    applyFormat('quote');
                                  }
                                }
                              }}
                              onPaste={e => {
                                const pastedAttachments = clipboardAttachmentFiles(e.clipboardData);
                                if (pastedAttachments.length > 0) {
                                  e.preventDefault();
                                  handleUploadFiles(pastedAttachments);
                                  return;
                                }

                                const text = e.clipboardData?.getData('text/plain') || '';
                                const html = e.clipboardData?.getData('text/html') || '';
                                const pastedMediaReference = getSS4PastedMediaReference(text, html);
                                if (pastedMediaReference) {
                                  e.preventDefault();
                                  void handlePastedMediaReference(pastedMediaReference);
                                  return;
                                }
                                const shortcutPlainText = pastePlainTextShortcutRef.current;
                                pastePlainTextShortcutRef.current = false;

                                const plainText = clipboardPayloadToPlainText(text, html);
                                if (plainText || html) {
                                  e.preventDefault();
                                  setMentionQuery(null);
                                  setMentionAnchor(-1);
                                  const beforePasteHtml = textareaRef.current?.innerHTML || '';
                                  const preferFormattedPaste = pasteMode === 'formatted' && !shortcutPlainText;
                                  const richEditorHtml = preferFormattedPaste
                                    ? clipboardPayloadToRichEditorHtml(text, html)
                                    : '';
                                  const currentText = textareaRef.current?.innerText.replace(/\n$/, '') || '';
                                  const selectedLength = textareaRef.current ? getContentEditableSelectionLength(textareaRef.current) : 0;
                                  const remaining = SS4_MAX_MESSAGE_CHARS - Math.max(0, currentText.length - selectedLength);
                                  const limitedPlainText = clampSupraSpaceMessageText(plainText, remaining);
                                  const pasteExceededLimit = limitedPlainText.length < plainText.length;
                                  if (!limitedPlainText && pasteExceededLimit) {
                                    showMessageLimitNotice();
                                    return;
                                  }
                                  if (limitedPlainText.trim()) {
                                    pastedPlainTextRef.current = [pastedPlainTextRef.current, limitedPlainText].filter(Boolean).join('\n');
                                  }
                                  const usePlainText = !preferFormattedPaste
                                    || !richEditorHtml.trim()
                                    || richPasteDropsVisibleText(text, html)
                                    || pasteExceededLimit
                                    || (!hasRichFormatting(html) && shouldPreferPlainTextLayout(plainText, richEditorHtml));
                                  if (usePlainText) insertPlainTextWithSoftBreaksAtRichEditorSelection(textareaRef.current!, limitedPlainText);
                                  else insertRichHtmlAtRichEditorSelection(textareaRef.current!, richEditorHtml);
                                  if (pasteExceededLimit) showMessageLimitNotice();
                                  requestAnimationFrame(() => {
                                    const el = textareaRef.current;
                                    if (el) {
                                      normalizeContentEditableListArtifacts(el);
                                      normalizeRichEditorListExitArtifacts(el);
                                      const nextText = enforceComposerLengthFromDom(el);
                                      pasteUndoRef.current = {
                                        beforeHtml: beforePasteHtml,
                                        afterHtml: el.innerHTML,
                                      };
                                      syncComposerText(nextText);
                                      saveComposerSelection();
                                      refreshActiveFormats();
                                      scrollSupraSpaceEditorCaretIntoView(el);
                                    }
                                  });
                                  return;
                                }
                              }}
                              onBlur={() => setTimeout(() => { setMentionQuery(null); setMentionAnchor(-1); }, 150)}
                              className="ss4-composer-editor ss4-rich-edit text-sm focus:outline-none max-h-36 min-h-7 py-0.5 overflow-y-auto"
                              style={{ fontFamily: 'var(--font-geist-sans), sans-serif', lineHeight: '1.55', caretColor: 'var(--accent)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'anywhere', maxWidth: '100%', overflowX: 'hidden', outline: 'none' }}
                            />
                            <div ref={mobileEmojiRef} className="relative ss4-mobile-emoji flex md:hidden">
                              <button
                                onPointerDown={e => { e.preventDefault(); prepareMobileEmojiPicker(); }}
                                onClick={e => { if (e.detail === 0) prepareMobileEmojiPicker(); }}
                                className="ss4-icon-btn h-8 w-8"
                                title="Emoji"
                              >
                                <Smile className="h-5 w-5" />
                              </button>
                              {emojiOpen && (
                                <div
                                  className="ss4-overlay fixed inset-0 z-200 flex items-end md:hidden"
                                  onClick={() => { setEmojiOpen(false); setMobileEmojiSearchOpen(false); }}
                                >
                                  <div
                                    ref={mobileEmojiSheetRef}
                                    role="dialog"
                                    aria-modal="true"
                                    aria-label="Choose an emoji"
                                    className="ss4-mobile-emoji-sheet flex w-full flex-col rounded-t-[28px]"
                                    onClick={e => e.stopPropagation()}
                                    style={{
                                      background: 'var(--bg-elevated)',
                                      boxShadow: '0 -16px 48px rgba(0,0,0,0.55)',
                                      height: `calc(var(--ss4-vvh, 100dvh) - 72px)`,
                                      maxHeight: `calc(var(--ss4-vvh, 100dvh) - 72px)`,
                                      minHeight: 0,
                                      overflow: 'hidden',
                                      paddingBottom: isIOSStandaloneApp
                                        ? 'calc(var(--ss4-safe-bottom, env(safe-area-inset-bottom, 0px)) + 12px)'
                                        : 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
                                    }}
                                  >
                                    <div className="grid grid-cols-[48px_minmax(0,1fr)_48px] items-center px-5 pt-4 pb-3 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => { setEmojiOpen(false); setMobileEmojiSearchOpen(false); }}
                                        className="flex h-11 w-11 items-center justify-center rounded-full"
                                        style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--text-primary)' }}
                                      >
                                        <X className="h-6 w-6" />
                                      </button>
                                      <h3 className="text-center font-bold" style={{ color: 'var(--text-primary)', fontSize: 18 }}>Add emoji</h3>
                                      <button
                                        type="button"
                                        onClick={() => setMobileEmojiSearchOpen(v => !v)}
                                        className="flex h-11 w-11 items-center justify-center justify-self-end rounded-full"
                                        style={{ color: 'var(--text-primary)' }}
                                      >
                                        <Search className="h-5 w-5" />
                                      </button>
                                    </div>
                                    <div className="flex-1 min-h-0 overflow-hidden">
                                      <EmojiPicker
                                        onEmojiClick={(d: EmojiClickData) => { insertComposerText(d.emoji, { preferEndOnZero: true }); setEmojiOpen(false); setMobileEmojiSearchOpen(false); }}
                                        theme={theme === 'dark' ? EmojiTheme.DARK : EmojiTheme.LIGHT}
                                        width="100%"
                                        height="100%"
                                        searchDisabled={!mobileEmojiSearchOpen}
                                        autoFocusSearch
                                        skinTonesDisabled
                                        lazyLoadEmojis
                                      />
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onPointerDown={event => { event.preventDefault(); event.stopPropagation(); saveComposerSelection(); }}
                              onClick={event => {
                                setTextColorPickerOpen(false);
                                setShowFormatBar(value => !value);
                                if (event.detail === 0) setTimeout(() => textareaRef.current?.focus(), 0);
                              }}
                              className="ss4-mobile-format-trigger md:hidden"
                              title="Formatting options"
                              aria-label="Formatting options"
                              aria-controls={showFormatBar ? 'ss4-mobile-format-toolbar' : undefined}
                              aria-pressed={showFormatBar}
                            >
                              <span className="text-xs font-semibold leading-none">Aa</span>
                            </button>
                          </div>
                          <div className="ss4-mobile-trailing flex md:hidden">
                            {!composerHasText && <button type="button" onPointerDown={e => { e.preventDefault(); e.stopPropagation(); prepareMobileMediaPicker(); }} onClick={openMobileAttachSheet} className="ss4-icon-btn ss4-mobile-media-action" title="Add attachment" aria-label="Add attachment" aria-haspopup="dialog" aria-expanded={mobileAttachSheetOpen}><ImageIcon className="h-6 w-6" /></button>}
                            {composerHasText || pendingFiles.length > 0 || pendingGif ? (
                              <button
                                type="button"
                                onClick={() => handleSend()}
                                disabled={sending}
                                className="ss4-mobile-send"
                                title="Send"
                              >
                                {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                              </button>
                            ) : (
                              <button onClick={startRecording} className="ss4-icon-btn ss4-mobile-media-action" title="Voice message"><Mic className="h-6 w-6" /></button>
                            )}
                          </div>
                        </div>
                        {showFormatBar && (
                          <>
                            <div id="ss4-mobile-format-toolbar" className="ss4-mobile-format-toolbar md:hidden">
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('bold'); }} className={cn('ss4-mobile-format-btn', activeFormats.bold && 'ss4-video-btn')} title="Bold" aria-pressed={activeFormats.bold}>
                              <Bold style={formatIconStyle('bold')} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('italic'); }} className={cn('ss4-mobile-format-btn', activeFormats.italic && 'ss4-video-btn')} title="Italic" aria-pressed={activeFormats.italic}>
                              <Italic style={formatIconStyle('italic')} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('underline'); }} className={cn('ss4-mobile-format-btn', activeFormats.underline && 'ss4-video-btn')} title="Underline" aria-pressed={activeFormats.underline}>
                              <Underline style={formatIconStyle('underline')} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('strike'); }} className={cn('ss4-mobile-format-btn', activeFormats.strike && 'ss4-video-btn')} title="Strikethrough" aria-pressed={activeFormats.strike}>
                              <Strikethrough style={formatIconStyle('strike')} />
                            </button>
                            <div className="relative flex shrink-0 items-center">
                              <button type="button" onPointerDown={e => { e.preventDefault(); e.stopPropagation(); saveComposerSelection(); setTextColorPickerOpen(v => !v); }} className={cn('ss4-mobile-format-btn', activeTextColorChosen && 'ss4-video-btn')} title="Text color" aria-expanded={textColorPickerOpen}>
                                <span className="font-bold leading-none" style={{ color: activeTextColorChosen ? activeTextColor : 'var(--text-secondary)', fontSize: 18, textDecoration: 'underline', textDecorationThickness: 2, textUnderlineOffset: 5 }}>A</span>
                              </button>
                            </div>
                            {textColorPickerOpen && (
                              <div className="ss4-mobile-format-color-pop md:hidden" aria-label="Text colors">
                                {SS4_MOBILE_TEXT_COLORS.map(({ value, swatch, label }) => {
                                  const selected = activeTextColor.toLowerCase() === value && (activeTextColorChosen || value === '#ffffff');
                                  const checkColor = value === '#facc15' || value === '#ffffff' || value === '#94a3b8' ? '#111827' : '#ffffff';
                                  return (
                                    <button
                                      key={value}
                                      type="button"
                                      onPointerDown={e => { e.preventDefault(); e.stopPropagation(); saveComposerSelection(); applyMobileTextColor(value); }}
                                      className="ss4-mobile-color-swatch"
                                      style={{ background: swatch }}
                                      aria-pressed={selected}
                                      title={label}
                                    >
                                      {selected && <CheckIcon style={{ color: checkColor }} />}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                            <div className="ss4-mobile-format-divider" />
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('list'); }} className={cn('ss4-mobile-format-btn', activeFormats.list && 'ss4-video-btn')} title="Bullet list" aria-pressed={activeFormats.list}>
                              <List style={formatIconStyle('list')} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('link'); }} className="ss4-mobile-format-btn" title="Link">
                              <Link2 style={{ color: 'var(--text-secondary)' }} />
                            </button>
                            <button type="button" onMouseDown={e => { e.preventDefault(); applyFormat('quote'); }} className={cn('ss4-mobile-format-btn', activeFormats.quote && 'ss4-video-btn')} title="Quote" aria-pressed={activeFormats.quote}>
                              <TextQuote style={formatIconStyle('quote')} />
                            </button>
                            <div className="ss4-mobile-format-divider" />
                            <button type="button" onPointerDown={e => e.preventDefault()} onClick={event => { setTextColorPickerOpen(false); setShowFormatBar(false); if (event.detail === 0) setTimeout(() => textareaRef.current?.focus(), 0); }} className="ss4-mobile-format-btn ml-auto" title="Close formatting" aria-label="Close formatting">
                              <X style={{ color: 'var(--text-secondary)' }} />
                            </button>
                            </div>
                          </>
                        )}
                        {composerHasText && (
                          <div className="flex items-center justify-end px-3 pb-1 sm:px-3.5">
                            <ComposerCounter metrics={composerMetrics} />
                          </div>
                        )}
                        <div className="ss4-desktop-toolbar hidden md:flex items-center justify-between px-2.5 pb-2 pt-0.5 sm:px-3 sm:pb-2.5 sm:pt-1">
                          <div className="flex items-center gap-0.5">
                            <button onClick={() => fileRef.current?.click()} className="ss4-icon-btn h-7 w-7 sm:h-8 sm:w-8" title="Attach files"><Paperclip className="h-4 w-4" /></button>
                            <button onClick={startRecording} className="ss4-icon-btn h-7 w-7 sm:h-8 sm:w-8" title="Voice message"><Mic className="h-4 w-4" /></button>
                            <div ref={gifRef} className="relative">
                              <button onClick={() => setGifOpen(v => !v)} className="ss4-icon-btn h-7 w-7 sm:h-8 sm:w-8" title="GIF"><Film className="h-4 w-4" /></button>
                              {gifOpen && <GifPicker onPick={selectGif} onClose={() => setGifOpen(false)} />}
                            </div>
                            <div ref={emojiRef} className="relative">
                              <button
                                onPointerDown={e => { e.preventDefault(); saveComposerSelection(); setEmojiOpen(v => !v); }}
                                onClick={e => { if (e.detail === 0) setEmojiOpen(v => !v); }}
                                className="ss4-icon-btn h-7 w-7 sm:h-8 sm:w-8"
                                title="Emoji"
                              >
                                <Smile className="h-4 w-4" />
                              </button>
                              {emojiOpen && (
                                <div
                                  className="absolute bottom-full left-0 mb-2 z-50"
                                  onPointerDown={e => e.stopPropagation()}
                                >
                                  <EmojiPicker onEmojiClick={(d: EmojiClickData) => { insertComposerText(d.emoji); setEmojiOpen(false); }} theme={theme === 'dark' ? EmojiTheme.DARK : EmojiTheme.LIGHT} width={300} height={380} searchDisabled={false} skinTonesDisabled lazyLoadEmojis />
                                </div>
                              )}
                            </div>
                            <div ref={createMenuRef} className="relative">
                              <button onClick={() => setCreateMenuOpen(v => !v)} className="ss4-icon-btn h-7 w-7 sm:h-8 sm:w-8" title="Poll or event"><Plus className="h-4 w-4" /></button>
                              {createMenuOpen && (
                                <div className="absolute bottom-full left-0 mb-2 z-50 rounded-xl overflow-hidden py-1" style={{ width: 160, background: 'var(--bg-elevated)', border: '1px solid var(--border-3)', boxShadow: '0 12px 32px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.12)' }}>
                                  <button onClick={() => { setCreateMenuOpen(false); setPollOpen(true); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-(--bg-hover)" style={{ fontSize: 12, color: 'var(--text-secondary)' }}><BarChart3 className="h-3.5 w-3.5" /> Create Poll</button>
                                  <button onClick={() => { setCreateMenuOpen(false); setEventOpen(true); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-(--bg-hover)" style={{ fontSize: 12, color: 'var(--text-secondary)' }}><CalendarPlus className="h-3.5 w-3.5" /> Create Event</button>
                                </div>
                              )}
                            </div>
                            <div ref={autrixRef} className="relative">
                              <button onClick={() => setAutrixOpen(v => !v)} className="ss4-ai-btn h-7 px-2 flex items-center gap-1.5 sm:h-8 sm:px-2.5" title="Suprah Autrix">
                                {autrixLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: '#b49dff' }} /> : <Sparkles className="h-3.5 w-3.5" style={{ color: '#b49dff' }} />}
                                <span className="ss4-ai-text font-semibold hidden sm:inline" style={{ fontSize: 11 }}>Autrix</span>
                              </button>
                              {autrixOpen && (
                                <div className="absolute bottom-full left-0 mb-2 z-50 rounded-xl overflow-hidden py-1" style={{ width: 180, background: 'var(--bg-elevated)', border: '1px solid var(--border-3)', boxShadow: '0 12px 32px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.12)' }}>
                                  {([['improve', 'Improve writing'], ['formal', 'Make formal'], ['casual', 'Make casual'], ['draft', 'Draft a reply']] as const).map(([action, label]) => (
                                    <button key={action} onClick={() => handleAutrix(action)} className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-(--bg-hover)" style={{ fontSize: 12, color: 'var(--text-secondary)' }}><Sparkles className="h-3 w-3" style={{ color: '#b49dff' }} /> {label}</button>
                                  ))}
                                  <div className="mx-2 my-1 ss4-divider" />
                                  <button onClick={() => { setAutrixOpen(false); setSummarizeOpen(true); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-(--bg-hover)" style={{ fontSize: 12, color: 'var(--text-secondary)' }}><FileText className="h-3 w-3" style={{ color: '#b49dff' }} /> Summarize chat</button>
                                </div>
                              )}
                            </div>
                            <button
                              onClick={() => setShowFormatBar(v => !v)}
                              className={cn('ss4-icon-btn h-9 w-9', showFormatBar && 'ss4-video-btn')}
                              title="Formatting options"
                            >
                              <Type className="h-4 w-4" />
                            </button>
                          </div>
                          <button onClick={() => handleSend()} disabled={sending || (!composerHasText && pendingFiles.length === 0 && !pendingGif)} className="ss4-send-btn h-7 w-7 flex items-center justify-center shrink-0 sm:h-8 sm:w-8">
                            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>
                    )}

                    {uploadNotice && (
                      <p className="px-1" style={{ fontSize: 11, color: uploadNotice.kind === 'error' ? 'var(--danger)' : uploadNotice.kind === 'success' ? 'var(--positive)' : 'var(--text-tertiary)' }}>{uploadNotice.text}</p>
                    )}
                    {scheduleOpen && (
                      <div className="fixed inset-0 z-80 flex items-end justify-center bg-black/45 md:items-center" onClick={() => setScheduleOpen(false)}>
                        <div
                          className="w-full max-w-md rounded-t-3xl border px-0 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-2xl md:rounded-2xl"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-2)' }}
                          onClick={e => e.stopPropagation()}
                        >
                          <div className="mx-auto mb-5 h-1 w-12 rounded-full" style={{ background: 'var(--text-secondary)' }} />
                          <div className="px-6 pb-5">
                            <h3 className="font-bold" style={{ color: 'var(--text-primary)', fontSize: 16 }}>Schedule send</h3>
                          </div>
                          <div className="border-t" style={{ borderColor: 'var(--border-1)' }}>
                            {scheduleOptions.map(option => (
                              <button
                                key={option.label}
                                onClick={() => scheduleSendFor(option.at)}
                                className="block w-full px-6 py-4 text-left transition-colors hover:bg-(--bg-hover)"
                                style={{ color: 'var(--text-primary)', fontSize: 16 }}
                              >
                                {option.label}
                              </button>
                            ))}
                          </div>
                          <div className="border-t px-6 py-4 space-y-3" style={{ borderColor: 'var(--border-1)' }}>
                            <label className="flex items-center gap-3 font-semibold" style={{ color: 'var(--text-primary)', fontSize: 15 }}>
                              <CalendarPlus className="h-5 w-5" />
                              Pick a custom time
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="datetime-local"
                                value={customScheduleAt}
                                onChange={e => setCustomScheduleAt(e.target.value)}
                                className="min-w-0 flex-1 rounded-lg border px-3 py-2"
                                style={{ background: 'var(--input-bg)', borderColor: 'var(--input-border)', color: 'var(--text-primary)', fontSize: 16 }}
                              />
                              <button
                                onClick={() => {
                                  const date = new Date(customScheduleAt);
                                  if (!customScheduleAt || Number.isNaN(date.getTime()) || date.getTime() <= Date.now() + 30_000) {
                                    toast.error('Pick a future time');
                                    return;
                                  }
                                  scheduleSendFor(date);
                                }}
                                className="ss4-send-btn px-4 font-semibold"
                                style={{ borderRadius: 10, fontSize: 13 }}
                              >
                                Set
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            { }
            {showInfo && activeId && activeConv && (() => {
              const cName = getConvName(activeConv, uid);
              const cAvatar = getConvAvatar(activeConv, uid);
              const pinnedMsgs = activePinnedMsgs;
              return (
                <div className="absolute inset-0 z-30 flex flex-col" style={{ background: 'var(--bg-elevated)' }}>
                  <div className="ss4-chat-header shrink-0 flex items-center gap-2.5 px-4 py-3">
                    <button onClick={() => setShowInfo(false)} className="ss4-icon-btn h-8 w-8"><ChevronLeft className="h-4 w-4" /></button>
                    <p className="ss4-display font-bold flex-1" style={{ fontSize: 14, color: 'var(--text-primary)' }}>Details</p>
                    <button onClick={() => setShowInfo(false)} className="ss4-icon-btn h-8 w-8"><X className="h-4 w-4" /></button>
                  </div>

                  <div className="flex-1 overflow-y-auto ss4-scroll">
                    { }
                    <div className="flex flex-col items-center gap-3 px-5 pt-6 pb-4">
                      <div className="relative">
                        <div className={cn('h-20 w-20 rounded-2xl flex items-center justify-center overflow-hidden', activeConv.type === 'group' ? 'ss4-ava-purple' : getAvaColor(cName))}>
                          {activeConv.type === 'group' ? <ChannelFace conv={activeConv} avatar={cAvatar} name={cName} size={28} /> : cAvatar ? <SS4AvatarImage src={cAvatar} name={cName} className="w-full h-full object-cover" size={26} /> : <span className="text-white font-bold" style={{ fontSize: 26 }}>{ini(cName)}</span>}
                        </div>
                        {activeConv.type === 'group' && !isArchivedActiveConv && !hasLeftChannel && (
                          <>
                            <input ref={avatarFileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) uploadAvatar(f); e.target.value = ''; }} />
                            <button onClick={() => avatarFileRef.current?.click()} className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full flex items-center justify-center" style={{ background: 'var(--accent)', border: '2px solid var(--bg-elevated)' }} title="Change photo"><ImageIcon className="h-3.5 w-3.5" style={{ color: '#fff' }} /></button>
                          </>
                        )}
                      </div>

                      {activeConv.type === 'group' && editingGcName && !isArchivedActiveConv && !hasLeftChannel ? (
                        <div className="flex items-center gap-2 w-full max-w-xs">
                          <input value={gcEmojiInput} onChange={e => setGcEmojiInput(e.target.value)} onKeyDown={e => {
                                if (e.nativeEvent.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { updateChannelDetails(gcNameInput, gcEmojiInput); setEditingGcName(false); } }} placeholder="#" className="w-11 h-8 rounded-lg px-2 text-sm ss4-search-input text-center" maxLength={4} />
                          <input autoFocus value={gcNameInput} onChange={e => setGcNameInput(e.target.value)} onKeyDown={e => {
                                if (e.nativeEvent.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { updateChannelDetails(gcNameInput, gcEmojiInput); setEditingGcName(false); } }} className="flex-1 h-8 rounded-lg px-3 text-sm ss4-search-input text-center" />
                          <button onClick={() => { updateChannelDetails(gcNameInput, gcEmojiInput); setEditingGcName(false); }} className="ss4-send-btn h-8 w-8 flex items-center justify-center"><CheckIcon className="h-3.5 w-3.5" /></button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 max-w-full">
                          <p className="ss4-display font-bold text-center truncate min-w-0" style={{ fontSize: 18, color: 'var(--text-primary)' }}>{activeConv.type === 'group' && activeConv.emoji ? `${activeConv.emoji} ` : ''}{cName}</p>
                          {isGrokEnabled(activeConv) && <GrokChannelBadge />}
                         
                          {activeConv.type === 'group' && !isArchivedActiveConv && !hasLeftChannel && <button onClick={() => { setGcNameInput(cName); setGcEmojiInput(activeConv.emoji || ''); setEditingGcName(true); }} className="ss4-icon-btn h-6 w-6 shrink-0"><Pencil className="h-3 w-3" /></button>}
                        </div>
                      )}
                      <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{activeConv.type === 'group' ? `${activeConv.members.length} members` : 'Direct message'}</p>

                      {activeConv.type === 'group' && !isArchivedActiveConv && !hasLeftChannel && (
                        <div className="flex items-center gap-2 mt-1">
                          <button onClick={() => setManageOpen(true)} className="ss4-pill-btn h-8 px-3 flex items-center gap-1.5" style={{ fontSize: 12 }}><UserPlus className="h-3.5 w-3.5" /> Add</button>
                          <button onClick={() => setThemeOpen(true)} className="ss4-pill-btn h-8 px-3 flex items-center gap-1.5" style={{ fontSize: 12 }}><Palette className="h-3.5 w-3.5" /> Theme</button>
                        </div>
                      )}
                      {activeConv.type === 'direct' && !isArchivedActiveConv && !hasLeftChannel && (
                        <button onClick={() => setThemeOpen(true)} className="ss4-pill-btn h-8 px-3 flex items-center gap-1.5 mt-1" style={{ fontSize: 12 }}><Palette className="h-3.5 w-3.5" /> Theme</button>
                      )}
                      <button onClick={() => setThreadReportOpen(true)} className="ss4-pill-btn h-10 px-3 flex items-center gap-1.5 mt-1" style={{ fontSize: 12 }}>
                        <FileText className="h-3.5 w-3.5" /> Thread report
                      </button>
                      <div className="w-full max-w-sm pt-2">
                        <GrokChannelControl
                          grokEnabled={activeConv.grokEnabled}
                          canToggleGrok={activeConv.canToggleGrok}
                          disabled={grokSaving}
                          onToggle={(enabled) => { void setChannelGrok(enabled); }}
                        />
                      </div>
                    </div>

                    { }
                    <div className="px-4">
                      <div className="ss4-tab-bar flex gap-1">
                        {(['members', 'media', 'files', 'pinned', 'search'] as const).map(t => (
                          <button key={t} onClick={() => setInfoTab(t)} className={cn('flex-1 h-7 ss4-tab capitalize', t === infoTab && 'ss4-tab-active')}>{t === 'files' ? 'Attachments' : t}</button>
                        ))}
                      </div>
                    </div>

                    <div className="px-4 py-3">
                      {infoTab === 'members' && (
                        <div className="space-y-0.5">
                          {safeMembers(activeConv).map(m => {
                            const memberPresence = presence[m._id];
                            const isOnline = !!memberPresence?.onlineStatus && memberPresence.onlineStatus !== 'offline';
                            const memberIsAdmin = (activeConv.admins || []).map(String).includes(m._id);
                            return (
                              <div key={m._id} className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-(--bg-hover)">
                                <button onClick={e => setMemberCard({ member: m, pos: { x: e.clientX, y: e.clientY } })} className="relative shrink-0">
                                  <div className={cn('h-9 w-9 rounded-full flex items-center justify-center overflow-hidden', getAvaColor(m.fullName))}>
                                    {m.avatar ? <img src={resolveImageUrl(m.avatar)} alt="" className="w-full h-full object-cover" /> : <span className="text-white font-semibold" style={{ fontSize: 12 }}>{ini(m.fullName)}</span>}
                                  </div>
                                  {isOnline && <PresenceAvatarDot status={memberPresence!.onlineStatus} deviceType={memberPresence?.lastDeviceType ?? undefined} />}
                                </button>
                                <div className="min-w-0 flex-1">
                                  <p className="font-semibold truncate" style={{ fontSize: 13, color: 'var(--text-primary)' }}>{m.fullName}{m._id === uid ? ' (You)' : ''}</p>
                                  <p style={{ fontSize: 11, color: isOnline ? 'var(--positive)' : 'var(--text-tertiary)' }}>{memberIsAdmin ? 'Admin' : (isOnline ? 'Active now' : 'Offline')}</p>
                                </div>
                                {activeConv.type === 'group' && isAdmin && m._id !== uid && (
                                  <button onClick={() => removeMember(m._id)} className="ss4-icon-btn h-7 w-7" title="Remove" style={{ color: 'var(--danger)' }}><UserMinus className="h-3.5 w-3.5" /></button>
                                )}
                              </div>
                            );
                          })}
                          {activeConv.type === 'group' && (
                            <button onClick={() => removeMember(uid)} className="w-full flex items-center gap-2 px-2 py-2.5 mt-2 rounded-lg hover:bg-(--danger-muted)" style={{ color: 'var(--danger)', fontSize: 13 }}><LogOut className="h-4 w-4" /> Leave channel</button>
                          )}
                        </div>
                      )}

                      {infoTab === 'media' && (
                        ssAttachmentsLoading && ssMediaItems.length === 0
                          ? <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--text-tertiary)' }} /></div>
                          : ssMediaItems.length === 0
                          ? <p className="text-center py-8" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No media yet</p>
                          : <div className="grid grid-cols-3 gap-1.5">
                            {ssMediaItems.map(({ messageId, attachment: a }, i) => {
                              const isVid = isVideoAttachment(a);
                              return (
                                <button key={`${messageId}-${i}`} onClick={() => {
                                  const gallery = ssMediaItems.map(({ attachment }) => ({
                                    src: getAttachmentMediaUrl(attachment),
                                    type: isVideoAttachment(attachment) ? 'video' as const : 'image' as const,
                                    name: attachment.originalName,
                                    mimeType: getAttachmentMimeType(attachment),
                                    poster: attachment.thumbnailUrl,
                                  }));
                                  setLightbox({ src: getAttachmentMediaUrl(a), type: isVid ? 'video' : 'image', name: a.originalName, mimeType: getAttachmentMimeType(a), poster: a.thumbnailUrl, gallery, index: i });
                                }} className="aspect-square rounded-lg overflow-hidden relative" style={{ background: 'var(--bg-hover)' }}>
                                  {isVid ? <><SS4AttachmentImage attachment={a} alt={a.originalName} className="w-full h-full object-cover" /><div className="absolute inset-0 flex items-center justify-center bg-black/30"><Play className="h-5 w-5" style={{ color: '#fff' }} /></div></> : <SS4AttachmentImage attachment={a} alt={a.originalName} className="w-full h-full object-cover" />}
                                </button>
                              );
                            })}
                          </div>
                      )}

                      {infoTab === 'files' && (
                        ssAttachmentsLoading && ssFileItems.length === 0
                          ? <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--text-tertiary)' }} /></div>
                          : ssFileItems.length === 0
                          ? <p className="text-center py-8" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No attachments yet</p>
                          : <div className="space-y-1.5">
                            {ssFileItems.map(({ messageId, attachment: a }, i) => a.mimeType?.startsWith('audio/') ? (
                              <div key={`${messageId}-${i}`} className="rounded-xl px-3 py-2.5 ss4-file-other">
                                <p className="mb-1.5 text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{a.originalName}</p>
                                <VoicePlayer convId={activeId} msgId={messageId} duration={a.duration} own={false} sourceUrl={a.url} />
                              </div>
                            ) : (
                              <a key={`${messageId}-${i}`} href={a.url} download={a.originalName} className="flex items-center gap-3 rounded-xl px-3 py-2.5 no-underline ss4-file-other">
                                <div className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'var(--accent-muted)' }}><FileText className="h-4 w-4" style={{ color: 'var(--accent)' }} /></div>
                                <div className="min-w-0 flex-1"><p className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{a.originalName}</p><p className="ss4-mono mt-0.5" style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{fmtSize(a.size)}</p></div>
                                <Download className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                              </a>
                            ))}
                          </div>
                      )}

                      {infoTab === 'pinned' && (
                        pinnedMsgs.length === 0
                          ? <p className="text-center py-8" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No pinned messages</p>
                          : <div className="space-y-2">
                            {pinnedMsgs.map(m => (
                              <button key={m._id} onClick={() => { setShowInfo(false); if (activeId) openSearchResult(activeId, m._id, m.createdAt); }} className="w-full text-left rounded-xl px-3 py-2.5" style={{ background: 'var(--surface-2)', border: '1px solid var(--border-2)' }}>
                                <p className="font-semibold" style={{ fontSize: 11, color: 'var(--accent-text)' }}>{m.sender?.fullName || 'Deleted User'}</p>
                                <p className="truncate mt-0.5" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{messagePreviewText(m.content) || '\u{1f4ce} Attachment'}</p>
                              </button>
                            ))}
                          </div>
                      )}
                      {infoTab === 'search' && (
                        <div className="space-y-2">
                          <div className="relative">
                            <Search className="ss4-search-icon absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5" />
                            <input
                              autoFocus
                              value={convSearchQuery}
                              onChange={e => setConvSearchQuery(e.target.value)}
                              placeholder={`Search in ${cName}…`}
                              className="w-full h-9 rounded-lg pl-9 pr-3 text-xs ss4-search-input"
                              style={{ fontFamily: 'var(--font-geist-sans), sans-serif' }}
                            />
                          </div>
                          {convSearchQuery.trim().length >= 2 && (
                            convSearching && convSearchResults.length === 0 ? (
                              <p className="text-center py-6" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Searching…</p>
                            ) : convSearchError && convSearchResults.length === 0 ? (
                              <button type="button" onClick={loadMoreConvSearch} className="ss4-pill-btn w-full py-2">Search failed. Retry</button>
                            ) : convSearchResults.length === 0 ? (
                              <p className="text-center py-6" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No matching messages</p>
                            ) : (
                              <div className="space-y-2">
                                {convSearchResults.map(m => (
                                  <button
                                    key={m._id}
                                    onClick={() => { setShowInfo(false); openSearchResult(activeId, m._id, m.createdAt, convSearchQuery); }}
                                    className="w-full text-left rounded-xl px-3 py-2.5"
                                    style={{ background: 'var(--surface-2)', border: '1px solid var(--border-2)' }}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="font-semibold truncate" style={{ fontSize: 11, color: 'var(--accent-text)' }}>{m.sender?.fullName || 'Deleted User'}</p>
                                      <p className="shrink-0" style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>{fmtRelative(m.createdAt)}</p>
                                    </div>
                                    <p className="mt-0.5 whitespace-normal break-words" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{renderSearchExcerpt(m.content, convSearchQuery)}</p>
                                  </button>
                                ))}
                                {(convSearchHasMore || convSearchError) && <button type="button" onClick={loadMoreConvSearch} disabled={convSearching} className="ss4-pill-btn w-full py-2">{convSearching ? 'Loading...' : convSearchError ? 'Retry search' : 'Load older matches'}</button>}
                              </div>
                            )
                          )}
                        </div>
                      )}
                    </div>

                    { }
                    {(activeConv.type === 'direct' || isAdmin) && (
                      <div className="px-4 pb-8 pt-2">
                        <div className="mx-1 mb-3 ss4-divider" />
                        <p className="ss4-section-label mb-2" style={{ color: 'var(--danger)' }}>Conversation management</p>
                        {!confirmDelete ? (
                          <button onClick={() => setConfirmDelete(true)} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg hover:bg-(--danger-muted)" style={{ color: 'var(--danger)', fontSize: 13, border: '1px solid var(--danger-muted)' }}><Trash2 className="h-4 w-4" /> Delete conversation</button>
                        ) : (
                          <div className="rounded-xl p-3 space-y-2.5" style={{ background: 'var(--danger-muted)', border: '1px solid rgba(240,92,92,0.3)' }}>
                            <p style={{ fontSize: 12, color: 'var(--text-primary)' }}>{activeConv.type === 'direct' ? 'Remove this conversation from your inbox? The other person will still keep their copy.' : 'Delete this conversation for everyone? This cannot be undone.'}</p>
                            <div className="flex items-center gap-2">
                              <button onClick={() => setConfirmDelete(false)} className="flex-1 h-8 rounded-lg ss4-pill-btn" style={{ fontSize: 12 }}>Cancel</button>
                              <button onClick={() => deleteConversation(activeConv)} className="flex-1 h-8 rounded-lg font-semibold" style={{ fontSize: 12, background: 'var(--danger)', color: '#fff' }}>Delete</button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </main>
        </div>

        { }
        {showModal.open && (
          <NewConversationModal
            users={allUsers.filter(user => user._id !== uid)}
            theme={theme}
            defaultTab={showModal.tab}
            onClose={() => setShowModal({ open: false, tab: 'dm' })}
            onStartDM={handleDM}
            onCreateGroup={handleGroup}
            onCreateSpace={handleCreateSpace}
            getAvatarClass={getAvaColor}
            getInitials={ini}
          />
        )}

        {manageOpen && activeConv && !isArchivedActiveConv && !hasLeftChannel && (
          <ManageMembersModal
            users={allUsers}
            existingIds={safeMembers(activeConv).map(m => m._id)}
            onClose={() => setManageOpen(false)}
            onAdd={addMembers}
            getAvatarClass={getAvaColor}
            getInitials={ini}
          />
        )}
        {themeOpen && activeConv && !isArchivedActiveConv && !hasLeftChannel && (
          <ConversationSettingsModal
            current={activeConv.theme}
            conversation={activeConv}
            userId={uid}
            token={token}
            reactionChoices={SS4_REACTIONS}
            onClose={() => setThemeOpen(false)}
            onApply={applyTheme}
            onMemberSettingsSaved={(settings) => patchConv(activeConv._id, (conversation) => ({
              ...conversation,
              viewerQuickReactions: settings.quickReactions,
              members: conversation.members.map(member => member._id === uid ? { ...member, displayNickname: settings.nickname || undefined } : member),
            }))}
          />
        )}        {threadReportOpen && activeConv && (
          <ThreadReportModal
            conversationName={getConvName(activeConv, uid)}
            date={threadReportDate}
            working={threadReportWorking}
            onDateChange={setThreadReportDate}
            onClose={() => setThreadReportOpen(false)}
            onAction={handleThreadReportAction}
          />
        )}
        {showMobileInstallGate && (
          <div className="ss4 fixed inset-0 z-200 flex items-center justify-center p-4" data-theme={theme} style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} onClick={() => setMobileInstallPromptClosed(true)}>
            <div className="relative flex flex-col items-center gap-5 text-center w-full max-w-xs rounded-2xl px-6 py-8" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-2)', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setMobileInstallPromptClosed(true)}
                className="absolute right-3 top-3 h-8 w-8 rounded-full flex items-center justify-center"
                style={{ color: 'var(--text-tertiary)' }}
                title="Close"
              >
                <X className="h-4 w-4" />
              </button>
              <SupraSpaceLogo size={64} />
              <div className="flex flex-col items-center gap-2">
                <p className="ss4-display font-bold" style={{ fontSize: 19, color: 'var(--text-primary)' }}>
                  {isSupraSpaceAlreadyInstalled ? 'Open SupraSpace' : 'Get SupraSpace'}
                </p>
                <p style={{ fontSize: 13, color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
                  {isSupraSpaceAlreadyInstalled
                    ? "You already installed SupraSpace on this device — messaging now lives there. Tap below to open it."
                    : 'Messaging on mobile now lives in its own dedicated app — lighter, faster, and built just for chat. Install it to keep chatting.'}
                </p>
              </div>
              <a
                href={SUPRASPACE_SUBDOMAIN_URL}
                target="_blank"
                rel="noopener"
                className="w-full h-11 rounded-xl flex items-center justify-center gap-2 font-semibold"
                style={{ background: 'var(--accent)', color: '#fff', fontSize: 14 }}
              >
                {isSupraSpaceAlreadyInstalled ? <ExternalLink className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                {isSupraSpaceAlreadyInstalled ? 'Open SupraSpace' : 'Install SupraSpace'}
              </a>
              <button
                type="button"
                onClick={dismissMobileInstallPromptPermanently}
                className="text-xs font-medium underline-offset-4 hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                Don&apos;t show again
              </button>
            </div>
          </div>
        )}
        {appSettingsOpen && (
          <div className="ss4-overlay fixed inset-0 z-200 flex items-center justify-center p-4" onClick={() => setAppSettingsOpen(false)}>
            <div
              className="ss4"
              data-theme={theme}
              onClick={e => e.stopPropagation()}
              style={{ background: 'var(--bg-elevated)', borderRadius: 14, width: '100%', maxWidth: 440, maxHeight: 'calc(100dvh - 32px)', display: 'flex', flexDirection: 'column', boxShadow: '0 8px 40px rgba(0,0,0,0.6)' }}
            >
              <div className="flex items-center justify-between px-5 py-4 shrink-0" style={{ borderBottom: '1px solid var(--border-1)' }}>
                <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)' }}>Settings</h2>
                <button onClick={() => setAppSettingsOpen(false)} className="ss4-icon-btn h-8 w-8 flex items-center justify-center" aria-label="Close settings">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <SupraSpaceSettingsPanel me={me} allUsers={allUsers} />
            </div>
          </div>
        )}
        {mobileAttachSheetOpen && activeId && (
          <div className="ss4-overlay fixed inset-0 z-200 flex items-end md:hidden" onClick={() => { setMobileAttachSheetOpen(false); setGifOpen(false); setMobileFilePickerOpen(false); }}>
            <div
              ref={mobileAttachSheetRef}
              role="dialog"
              aria-modal="true"
              aria-label={gifOpen ? 'Choose a GIF' : mobileFilePickerOpen ? 'Manage attachments' : 'Add to message'}
              className="flex w-full select-none flex-col rounded-t-[28px] px-5 pt-3"
              onClick={e => e.stopPropagation()}
              style={{
                background: 'var(--bg-elevated)',
                boxShadow: '0 -16px 48px rgba(0,0,0,0.55)',
                height: (gifOpen || mobileFilePickerOpen) ? `calc(var(--ss4-vvh, 100dvh) - 72px)` : undefined,
                maxHeight: `calc(var(--ss4-vvh, 100dvh) - 72px)`,
                minHeight: 0,
                overflow: 'hidden',
                overscrollBehavior: 'contain',
                paddingBottom: isIOSStandaloneApp
                  ? 'calc(var(--ss4-safe-bottom, env(safe-area-inset-bottom, 0px)) + 24px)'
                  : 'calc(env(safe-area-inset-bottom, 0px) + 24px)',
              }}
            >
              <div className="flex items-center justify-between pb-2 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="h-1 w-9 rounded-full" style={{ background: 'var(--border-3)' }} />
                  <p className="font-semibold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>
                    {gifOpen ? 'Choose a GIF' : mobileFilePickerOpen ? 'Attachments' : 'Add to message'}
                  </p>
                </div>
                <button
                  type="button"
                  className="ss4-icon-btn h-10 w-10"
                  aria-label="Close attachment menu"
                  onClick={() => { setMobileAttachSheetOpen(false); setGifOpen(false); setMobileFilePickerOpen(false); }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {gifOpen ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <GifPicker inline mobile onPick={(gif) => { selectGif(gif); setMobileAttachSheetOpen(false); }} onClose={() => { setGifOpen(false); setMobileAttachSheetOpen(false); }} />
                </div>
              ) : mobileFilePickerOpen && !isIOSDevice ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <MobileFilePicker files={pendingFiles} maxFiles={SS4_MAX_UPLOAD_FILES} onBrowse={() => fileRef.current?.click()} onRemove={removePendingFile} onClear={() => setPendingFiles([])} onClose={() => { setMobileFilePickerOpen(false); setMobileAttachSheetOpen(false); }} />
                </div>
              ) : (
                <div className="min-h-0 overflow-y-auto overscroll-contain space-y-1">
                  {!isIOSDevice && (
                    <>
                      <label htmlFor={imageInputId} onClick={() => { setGifOpen(false); setMobileFilePickerOpen(false); }} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                        <ImageIcon className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                        <span className="font-semibold" style={{ fontSize: 14 }}>Photos & Videos</span>
                      </label>
                      <label htmlFor={videoInputId} onClick={() => { setGifOpen(false); setMobileFilePickerOpen(false); }} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                        <Video className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                        <span className="font-semibold" style={{ fontSize: 14 }}>Videos</span>
                      </label>
                      <label htmlFor={cameraInputId} onClick={() => { setGifOpen(false); setMobileFilePickerOpen(false); }} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                        <Camera className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                        <span className="font-semibold" style={{ fontSize: 14 }}>Camera</span>
                      </label>
                    </>
                  )}
                  {isIOSDevice && (
                    <>
                      <button type="button" onClick={openMobileImagePicker} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                        <ImageIcon className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                        <span className="font-semibold" style={{ fontSize: 14 }}>Photo Library</span>
                      </button>
                      <button type="button" onClick={openMobileCameraPicker} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                        <Camera className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                        <span className="font-semibold" style={{ fontSize: 14 }}>Take Photo or Video</span>
                      </button>
                      <button type="button" onClick={openMobileFilesPicker} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                        <Folder className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                        <span className="font-semibold" style={{ fontSize: 14 }}>Choose Files</span>
                      </button>
                    </>
                  )}
                  <button type="button" onClick={pasteMediaFromClipboard} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                    <Copy className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                    <span className="font-semibold" style={{ fontSize: 14 }}>Paste Media</span>
                  </button>
                  <button type="button" onClick={() => { setMobileFilePickerOpen(false); setGifOpen(true); }} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                    <Film className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                    <span className="font-semibold" style={{ fontSize: 14 }}>GIF</span>
                  </button>
                  {!isIOSDevice && (
                    <button type="button" onClick={() => { setGifOpen(false); setMobileFilePickerOpen(true); }} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                      <Folder className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                      <span className="font-semibold" style={{ fontSize: 14 }}>Files</span>
                    </button>
                  )}
                  {canScheduleSend && (
                    <button type="button" onClick={() => { setMobileAttachSheetOpen(false); openScheduleSheet(); }} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                      <Clock className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                      <span className="font-semibold" style={{ fontSize: 14 }}>Schedule message</span>
                    </button>
                  )}
                  <button type="button" onClick={() => { setMobileAttachSheetOpen(false); setEventOpen(true); }} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                    <CalendarPlus className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                    <span className="font-semibold" style={{ fontSize: 14 }}>Calendar</span>
                  </button>
                  <button type="button" onClick={() => { setMobileAttachSheetOpen(false); setTextColorPickerOpen(false); setShowFormatBar(true); setTimeout(() => textareaRef.current?.focus(), 0); }} className="w-full flex items-center gap-5 rounded-2xl px-3 py-3.5 text-left active:bg-white/5" style={{ color: 'var(--text-primary)' }}>
                    <Type className="h-6 w-6 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                    <span className="font-semibold" style={{ fontSize: 14 }}>Format</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        {pollOpen && <PollModal onClose={() => setPollOpen(false)} onCreate={createPoll} />}
        {eventOpen && <EventModal onClose={() => setEventOpen(false)} onCreate={createEvent} />}
        {activeUsersOpen && (
          <ActiveUsersModal
            users={allUsers}
            presence={presence}
            userId={uid}
            onClose={() => setActiveUsersOpen(false)}
            getAvatarClass={getAvaColor}
            getInitials={ini}
          />
        )}
        {summarizeOpen && activeId && (
          <SummarizeModal token={token} conversationId={activeId} onClose={() => setSummarizeOpen(false)} />
        )}
        {pinnedModalOpen && activeConv && (
          <div
            className="fixed inset-0 z-60 flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => setPinnedModalOpen(false)}
          >
            <div
              className="ss4 flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-3xl shadow-2xl sm:max-w-lg sm:rounded-2xl"
              data-theme={theme}
              style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-2)' }}
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 px-4 py-3.5" style={{ borderBottom: '1px solid var(--border-1)' }}>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}>
                  <Pin className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold" style={{ fontSize: 15, color: 'var(--text-primary)' }}>Pinned messages</h3>
                  <p className="truncate" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                    {getConvName(activeConv, uid)} · {activePinnedMsgs.length} pinned
                  </p>
                </div>
                <button onClick={() => setPinnedModalOpen(false)} className="ss4-icon-btn h-9 w-9 shrink-0" aria-label="Close pinned messages">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 ss4-scroll">
                    {pinnedMessagesLoading ? (
                      <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--text-tertiary)' }} /></div>
                    ) : activePinnedMsgs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                    <PinOff className="h-8 w-8" style={{ color: 'var(--text-tertiary)' }} />
                    <p className="font-semibold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>No pinned messages</p>
                    <p className="max-w-xs" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Pinned messages from this conversation will appear here.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activePinnedMsgs.slice().reverse().map(m => (
                      <div key={m._id} className="rounded-2xl p-3" style={{ background: 'var(--surface-2)', border: '1px solid var(--border-2)' }}>
                        <button type="button" onClick={() => jumpToMessage(m._id)} className="block w-full text-left">
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate font-semibold" style={{ fontSize: 12, color: 'var(--accent-text)' }}>{m.sender?.fullName || 'Deleted User'}</p>
                              <p className="ss4-mono mt-0.5" style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>{fmtDate(m.createdAt)} · {fmtTime(m.createdAt)}</p>
                            </div>
                            <ChevronLeft className="h-3.5 w-3.5 rotate-180 shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                          </div>
                          <p className="line-clamp-3 leading-relaxed" style={{ fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                            {messagePreviewText(m.content) || String.fromCodePoint(128206) + ` ${m.attachments?.length || 1} attachment${(m.attachments?.length || 1) === 1 ? '' : 's'}`}
                          </p>
                        </button>
                        <div className="mt-3 flex items-center justify-end gap-2">
                          <button type="button" onClick={() => jumpToMessage(m._id)} className="ss4-pill-btn h-8 px-3" style={{ fontSize: 12 }}>
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => setUnpinConfirmId(m._id)}
                            className="h-8 rounded-lg px-3 font-semibold"
                            style={{ fontSize: 12, color: 'var(--danger)', background: 'var(--danger-muted)', border: '1px solid rgba(240,92,92,0.22)' }}
                          >
                            Unpin
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        {forwardMsg && (
          <ForwardMessageModal message={forwardMsg} users={allUsers.filter(u => u._id !== uid)} conversations={mergeSupraSpaceConversations(convos, ctxConversations, uid)} token={token} onClose={() => setForwardMsg(null)} />
        )}
        {notifModalConv && (
          <NotificationSettingsModal
            conversation={notifModalConv}
            conversationName={getConvName(notifModalConv, uid)}
            preferences={notifPrefs[notifModalConv._id] ?? notifModalConv.notificationPreference ?? { type: 'all', muted: false }}
            onSave={preferences => saveNotificationPref(notifModalConv._id, preferences)}
            onClose={() => setNotifModalConv(null)}
          />
        )}

        { }
        {memberCard && (() => {
          const m = memberCard.member;
          const memberCardPresence = presence[m._id];
          const isOnline = !!memberCardPresence?.onlineStatus && memberCardPresence.onlineStatus !== 'offline';
          return (
            <div className="ss4-overlay fixed inset-0 z-100 flex items-center justify-center p-4" onClick={() => setMemberCard(null)}>
              <div id="ss4-member-card" className="ss4-modal w-full max-w-xs overflow-hidden" onClick={e => e.stopPropagation()}>
                <div className="flex flex-col items-center gap-3 px-5 pt-6 pb-4">
                  <div className="relative">
                    <div className={cn('h-16 w-16 rounded-2xl flex items-center justify-center overflow-hidden', getAvaColor(m.fullName))}>
                      {m.avatar ? <img src={resolveImageUrl(m.avatar)} alt="" className="w-full h-full object-cover" /> : <span className="text-white font-bold" style={{ fontSize: 22 }}>{ini(m.fullName)}</span>}
                    </div>
                    {isOnline && <PresenceAvatarDot status={memberCardPresence!.onlineStatus} deviceType={memberCardPresence?.lastDeviceType ?? undefined} sizeClass="size-3" />}
                  </div>
                  <div className="text-center">
                    <p className="ss4-display font-bold" style={{ fontSize: 16, color: 'var(--text-primary)' }}>{m.fullName}</p>
                    <p style={{ fontSize: 11, color: isOnline && memberCardPresence?.onlineStatus === 'online' ? 'var(--positive)' : 'var(--text-tertiary)' }}>{isOnline ? `\u{1f7e2} ${S.label[memberCardPresence!.onlineStatus]}` : 'Offline'}</p>
                  </div>
                  {m._id !== uid && (
                    <button onClick={() => { setMemberCard(null); handleDM(m._id); }} className="w-full h-9 rounded-lg ss4-send-btn font-semibold flex items-center justify-center gap-2" style={{ fontSize: 13 }}><MessageSquare className="h-3.5 w-3.5" /> Message</button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {lightbox && (() => {
          const gallery = lightbox.gallery;
          const index = lightbox.index ?? 0;
          const hasGallery = !!gallery && gallery.length > 1;
          const goTo = (i: number) => setLightbox(prev => {
            if (!prev?.gallery?.[i]) return prev;
            return { ...prev, ...prev.gallery[i], index: i };
          });
          return (
            <LightboxModal
              src={lightbox.src}
              type={lightbox.type}
              name={lightbox.name}
              mimeType={lightbox.mimeType}
              poster={lightbox.poster}
              onClose={() => setLightbox(null)}
              onPrev={hasGallery && index > 0 ? () => goTo(index - 1) : undefined}
              onNext={hasGallery && index < gallery!.length - 1 ? () => goTo(index + 1) : undefined}
              galleryPosition={hasGallery ? { index, total: gallery!.length } : undefined}
            />
          );
        })()}

        {pendingMediaPreviewIndex !== null && (
          <PreSendMediaPreview
            files={pendingFiles}
            initialIndex={pendingMediaPreviewIndex}
            onClose={() => setPendingMediaPreviewIndex(null)}
          />
        )}

        { }
        {conversationSafety && (() => {
          const conv = conversationSafety.conv;
          const other = safeMembers(conv).find(member => member._id !== uid);
          const cached = msgs[conv._id] || [];
          const incoming = [...cached].reverse().find(message => message.sender?._id && message.sender._id !== uid && !message.isDeleted)
            || (conv.lastMessage && conv.lastMessage.sender?._id && conv.lastMessage.sender._id !== uid ? conv.lastMessage as unknown as SSMessage : null);
          if (conversationSafety.action === 'report' && !incoming?._id) {
            return null;
          }
          return (
            <MessageSafetyActions
              presentation="host"
              request={conversationSafety.action}
              surface="supraspace"
              conversationId={conv._id}
              messageId={incoming?._id || conv._id}
              senderId={other?._id || incoming?.sender?._id}
              senderName={other?.fullName || incoming?.sender?.fullName}
              canBlock={Boolean(other?._id)}
              content={incoming?.content}
            />
          );
        })()}
        {convMobileSheet && (() => {
          const sheetConv = convos.find(c => c._id === convMobileSheet);
          if (!sheetConv) return null;
          const pinned = isPinnedConv(sheetConv);
          const archived = isArchivedConv(sheetConv);
          const sheetLeftChannel = sheetConv.type === 'group' && (sheetConv.leftBy || []).map(String).includes(uid);
          const canMutateSheetConversation = !archived && !sheetLeftChannel;
          const cName = getConvName(sheetConv, uid);
          const sheetIsUnread = isConvUnreadForUser(sheetConv, uid, manualUnread);
          const toggleSheetReadState = () => {
            if (sheetIsUnread) {
              markRead(sheetConv._id);
              markConversationActivity(sheetConv._id);
              ctxMarkAsRead(sheetConv._id);
              setManualUnread(p => { const n = new Set(p); n.delete(sheetConv._id); return n; });
              setConvos(prev => prev.map(c => {
                if (c._id !== sheetConv._id || !c.lastMessage) return c._id === sheetConv._id ? { ...c, unreadCount: 0, unreadMentionCount: 0 } : c;
                const rb = c.lastMessage.readBy || [];
                if (uid && !rb.includes(uid)) return { ...c, unreadCount: 0, unreadMentionCount: 0, lastMessage: { ...c.lastMessage, readBy: [...rb, uid] } };
                return { ...c, unreadCount: 0, unreadMentionCount: 0 };
              }));
            } else {
              setManualUnreadState(sheetConv._id, true);
            }
            setConvMobileSheet(null);
          };
          const sheetActions: { icon: React.ReactNode; label: string; danger?: boolean; onClick: () => void }[] = [
            ...(safetyAvailable && sheetConv.type === 'direct' ? [
              { icon: <Flag className="h-5 w-5" />, label: 'Report', onClick: () => openConversationSafety(sheetConv, 'report') },
              { icon: <Ban className="h-5 w-5" />, label: 'Block', danger: true, onClick: () => openConversationSafety(sheetConv, 'block') },
            ] : []),
            ...(canMutateSheetConversation ? [
              { icon: <MailOpen className="h-5 w-5" />, label: sheetIsUnread ? 'Mark as read' : 'Mark as unread', onClick: toggleSheetReadState },
              { icon: pinned ? <PinOff className="h-5 w-5" /> : <Pin className="h-5 w-5" />, label: pinned ? 'Unpin' : 'Pin', onClick: () => { togglePinConv(sheetConv); setConvMobileSheet(null); } },
              ...(sheetConv.type === 'group' && ctxSpaces.length > 0
                ? [{ icon: <Sparkles className="h-5 w-5" />, label: 'Move to Space', onClick: () => { setConvMobileSheet(null); setMoveSpaceSheetConv(sheetConv._id); } }]
                : []),
              { icon: <Archive className="h-5 w-5" />, label: 'Archive', onClick: () => { toggleArchiveConv(sheetConv); setConvMobileSheet(null); } },
              { icon: <Trash2 className="h-5 w-5" />, label: 'Delete conversation', danger: true, onClick: () => { setConvMobileSheet(null); setDeleteConfirmConv(sheetConv); } },
            ] : []),
            ...(archived && !sheetLeftChannel
              ? [{ icon: <ArchiveRestore className="h-5 w-5" />, label: 'Unarchive', onClick: () => { toggleArchiveConv(sheetConv); setConvMobileSheet(null); } }]
              : []),
          ];
          return (
            <div className="ss4-overlay fixed inset-0 z-200 flex items-end" onClick={() => setConvMobileSheet(null)}>
              <div role="dialog" aria-modal="true" aria-label={`${cName} actions`} className="w-full max-h-[calc(var(--ss4-vvh,100dvh)-1rem)] overflow-y-auto rounded-t-2xl pb-safe" onClick={e => e.stopPropagation()}
                style={{ background: 'var(--surface-2,#1c1d20)', boxShadow: '0 -8px 32px rgba(0,0,0,0.5)', paddingBottom: 'env(safe-area-inset-bottom, 12px)', overscrollBehavior: 'contain' }}>
                <div className="flex justify-center pt-3 pb-1">
                  <div className="w-10 h-1 rounded-full" style={{ background: 'var(--border-2,rgba(255,255,255,0.15))' }} />
                </div>
                <p className="text-center font-semibold px-4 pt-1 pb-3 truncate" style={{ fontSize: 14, color: 'var(--text-primary)' }}>{cName}</p>
                <div style={{ height: 1, background: 'var(--border-2,rgba(255,255,255,0.1))', margin: '0 16px 4px' }} />
                {canMutateSheetConversation && <button
                  className="w-full flex items-center gap-4 px-6 py-3.5 transition-colors active:bg-white/5"
                  style={{ color: 'var(--text-primary)', fontSize: 15 }}
                  onClick={() => { setNotifModalConv(sheetConv); setConvMobileSheet(null); }}
                >
                  <Bell className="h-5 w-5" /> Notification settings
                </button>}
                {sheetActions.map(a => (
                  <button key={a.label} className="w-full flex items-center gap-4 px-6 py-3.5 transition-colors active:bg-white/5"
                    style={{ color: a.danger ? 'var(--danger)' : 'var(--text-primary)', fontSize: 15 }}
                    onClick={a.onClick}>
                    {a.icon} {a.label}
                  </button>
                ))}
                <div style={{ height: 8 }} />
              </div>
            </div>
          );
        })()}

        { }
        {moveSpaceSheetConv && (() => {
          const conv = convos.find(c => c._id === moveSpaceSheetConv);
          if (!conv) return null;
          const currentSpaceId = conv.spaceId;
          return (
            <div className="ss4-overlay fixed inset-0 z-200 flex items-end" onClick={() => setMoveSpaceSheetConv(null)}>
              <div role="dialog" aria-modal="true" aria-label="Move conversation to Space" className="w-full max-h-[calc(var(--ss4-vvh,100dvh)-1rem)] flex flex-col rounded-t-2xl" onClick={e => e.stopPropagation()}
                style={{ background: 'var(--surface-2,#1c1d20)', boxShadow: '0 -8px 32px rgba(0,0,0,0.5)', paddingBottom: 'env(safe-area-inset-bottom, 12px)' }}>
                <div className="flex justify-center pt-3 pb-1 shrink-0">
                  <div className="w-10 h-1 rounded-full" style={{ background: 'var(--border-2,rgba(255,255,255,0.15))' }} />
                </div>
                <p className="text-center font-semibold px-4 pt-1 pb-3 truncate shrink-0" style={{ fontSize: 14, color: 'var(--text-primary)' }}>Move to Space</p>
                <div style={{ height: 1, background: 'var(--border-2,rgba(255,255,255,0.1))', margin: '0 16px 4px' }} />
                <div className="flex-1 min-h-0 overflow-y-auto pb-2">
                  {currentSpaceId && (
                    <button
                      className="w-full flex items-center gap-4 px-6 py-3.5 transition-colors active:bg-white/5"
                      style={{ color: 'var(--text-primary)', fontSize: 15 }}
                      onClick={() => { handleMoveToSpace(conv._id, null); setMoveSpaceSheetConv(null); }}
                    >
                      <ArrowLeft className="h-5 w-5" /> Remove from Space
                    </button>
                  )}
                  {ctxSpaces.filter(sp => sp._id !== currentSpaceId).map(sp => (
                    <button
                      key={sp._id}
                      className="w-full flex items-center gap-4 px-6 py-3.5 transition-colors active:bg-white/5"
                      style={{ color: 'var(--text-primary)', fontSize: 15 }}
                      onClick={() => { handleMoveToSpace(conv._id, sp._id); setMoveSpaceSheetConv(null); }}
                    >
                      <Sparkles className="h-5 w-5" /> {sp.emoji ? `${sp.emoji} ` : ''}{sp.name}
                    </button>
                  ))}
                  {ctxSpaces.length === 0 && (
                    <p className="text-center py-6" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No spaces yet</p>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        { }
        {deleteSpaceConfirm && (
          <div className="ss4-overlay fixed inset-0 z-210 flex items-center justify-center p-4" onClick={() => setDeleteSpaceConfirm(null)}>
            <div className="ss4-modal w-full max-w-xs overflow-hidden" onClick={e => e.stopPropagation()}
              style={{ background: 'var(--surface-2,#1c1d20)', borderRadius: 20, padding: '24px 20px 20px' }}>
              <div className="flex items-center justify-center mb-4">
                <div className="h-12 w-12 rounded-2xl flex items-center justify-center" style={{ background: 'var(--danger-muted,rgba(239,68,68,0.15))' }}>
                  <Trash2 className="h-5 w-5" style={{ color: 'var(--danger)' }} />
                </div>
              </div>
              <p className="text-center font-bold mb-1" style={{ fontSize: 15, color: 'var(--text-primary)' }}>Delete Space?</p>
              <p className="text-center mb-1" style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
                &quot;{orderedSpaces.find(sp => sp._id === deleteSpaceConfirm)?.name}&quot;
              </p>
              <p className="text-center mb-5" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Are you sure you want to delete this space? Channels inside it will be moved back to Channels. This cannot be undone.
              </p>
              <div className="flex gap-2">
                <button onClick={() => setDeleteSpaceConfirm(null)} className="flex-1 h-10 rounded-xl font-semibold" style={{ fontSize: 13, background: 'var(--bg-hover,rgba(255,255,255,0.07))', color: 'var(--text-primary)' }}>Cancel</button>
                <button onClick={() => handleDeleteSpace(deleteSpaceConfirm)} className="flex-1 h-10 rounded-xl font-semibold" style={{ fontSize: 13, background: 'var(--danger)', color: '#fff' }}>Delete</button>
              </div>
            </div>
          </div>
        )}
        {deleteConfirmConv && (
          <div className="ss4-overlay fixed inset-0 z-210 flex items-center justify-center p-4" onClick={() => setDeleteConfirmConv(null)}>
            <div className="ss4-modal w-full max-w-xs overflow-hidden" onClick={e => e.stopPropagation()}
              style={{ background: 'var(--surface-2,#1c1d20)', borderRadius: 20, padding: '24px 20px 20px' }}>
              <div className="flex items-center justify-center mb-4">
                <div className="h-12 w-12 rounded-2xl flex items-center justify-center" style={{ background: 'var(--danger-muted,rgba(239,68,68,0.15))' }}>
                  <Trash2 className="h-5 w-5" style={{ color: 'var(--danger)' }} />
                </div>
              </div>
              <p className="text-center font-bold mb-1" style={{ fontSize: 15, color: 'var(--text-primary)' }}>Delete conversation?</p>
              <p className="text-center mb-5" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {deleteConfirmConv.type === 'direct' ? `"${getConvName(deleteConfirmConv, uid)}" will be removed only from your inbox. The other person will still keep their copy.` : `"${getConvName(deleteConfirmConv, uid)}" will be deleted for everyone. This cannot be undone.`}
              </p>
              <div className="flex gap-2">
                <button onClick={() => setDeleteConfirmConv(null)} className="flex-1 h-10 rounded-xl font-semibold" style={{ fontSize: 13, background: 'var(--bg-hover,rgba(255,255,255,0.07))', color: 'var(--text-primary)' }}>Cancel</button>
                <button onClick={() => { deleteConversation(deleteConfirmConv); setDeleteConfirmConv(null); }} className="flex-1 h-10 rounded-xl font-semibold" style={{ fontSize: 13, background: 'var(--danger)', color: '#fff' }}>Delete</button>
              </div>
            </div>
          </div>
        )}
        {unpinConfirmId && (
          <div className="ss4-overlay fixed inset-0 z-210 flex items-center justify-center p-4" onClick={() => setUnpinConfirmId(null)}>
            <div role="alertdialog" aria-modal="true" aria-label="Unpin this message?" className="ss4-modal w-full max-w-xs overflow-hidden" onClick={e => e.stopPropagation()}
              style={{ background: 'var(--surface-2,#1c1d20)', borderRadius: 20, padding: '24px 20px 20px' }}>
              <div className="flex items-center justify-center mb-4">
                <div className="h-12 w-12 rounded-2xl flex items-center justify-center" style={{ background: 'var(--danger-muted,rgba(239,68,68,0.15))' }}>
                  <PinOff className="h-5 w-5" style={{ color: 'var(--danger)' }} />
                </div>
              </div>
              <p className="text-center font-bold mb-1" style={{ fontSize: 15, color: 'var(--text-primary)' }}>Unpin this message?</p>
              <p className="text-center mb-5" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>It will be removed from the pinned messages for everyone in this conversation.</p>
              <div className="flex gap-2">
                <button onClick={() => setUnpinConfirmId(null)} className="flex-1 h-10 rounded-xl font-semibold" style={{ fontSize: 13, background: 'var(--bg-hover,rgba(255,255,255,0.07))', color: 'var(--text-primary)' }}>Cancel</button>
                <button onClick={() => { const id = unpinConfirmId; setUnpinConfirmId(null); if (pinnedMsgIds.has(id)) void handlePinToggle(id); }} className="flex-1 h-10 rounded-xl font-semibold" style={{ fontSize: 13, background: 'var(--danger)', color: '#fff' }}>Unpin</button>
              </div>
            </div>
          </div>
        )}
      </div>
      <HideInNativeApp>
        <CrmPushPrompt role={me?.role || 'employee'} />
      </HideInNativeApp>
      <SupraLeoAI hideTrigger />
    </>
  );
}
