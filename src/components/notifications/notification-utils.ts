import {
  Bell, Package, Truck, ShieldCheck, Mail, User, UserPlus,
  CheckCircle2, XCircle, DollarSign, Calendar, Car, MapPin,
  CreditCard, Users, Megaphone, MessageSquare, Clock, Tag,
  TrendingUp, AlertTriangle, Shield, Award, Send, LogIn, Video,
  BarChart3, Boxes, Fingerprint, Timer, Bot, StickyNote, PhoneMissed, AtSign, type LucideIcon,
} from 'lucide-react';
import { Notification, NotificationCategory } from '@/types/notification';
import { shipmentNotificationRoute } from '@/lib/customer-shipment-tracking';
import { leadNotificationRoute } from '@/lib/notification-lead-route';
import { dealDeskMentionRoute } from '@/lib/deal-desk/mentions';
import {
  notificationPreferenceCategories,
  adminNotificationPreferenceCategories,
} from './notification-preference-categories';

type IconColorMap = {
  icon: LucideIcon;
  gradient: string;
  bg: string;
};

const TYPE_MAP: Record<string, IconColorMap> = {
  quote_created: { icon: Package, gradient: 'from-blue-500 to-cyan-500', bg: 'bg-blue-500' },
  quote_updated: { icon: TrendingUp, gradient: 'from-indigo-500 to-purple-500', bg: 'bg-indigo-500' },
  quote_deleted: { icon: Package, gradient: 'from-red-500 to-rose-500', bg: 'bg-red-500' },
  quote_converted: { icon: Tag, gradient: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-500' },
  shipment_created: { icon: Truck, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  shipment_updated: { icon: Truck, gradient: 'from-teal-500 to-cyan-500', bg: 'bg-teal-500' },
  shipment_deleted: { icon: Truck, gradient: 'from-orange-500 to-red-500', bg: 'bg-orange-500' },
  shipment_status_changed: { icon: BarChart3, gradient: 'from-sky-500 to-blue-500', bg: 'bg-sky-500' },
  shipment_assigned: { icon: Send, gradient: 'from-violet-500 to-purple-500', bg: 'bg-violet-500' },
  shipment_picked_up: { icon: Truck, gradient: 'from-amber-500 to-yellow-500', bg: 'bg-amber-500' },
  shipment_delivered: { icon: CheckCircle2, gradient: 'from-green-500 to-emerald-600', bg: 'bg-green-500' },
  proof_of_delivery: { icon: ShieldCheck, gradient: 'from-emerald-500 to-green-600', bg: 'bg-emerald-500' },
  vehicle_added: { icon: Car, gradient: 'from-blue-500 to-indigo-500', bg: 'bg-blue-500' },
  vehicle_updated: { icon: Car, gradient: 'from-sky-500 to-cyan-500', bg: 'bg-sky-500' },
  vehicle_sold: { icon: DollarSign, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  vehicle_status_changed: { icon: Car, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  inventory_sync: { icon: Boxes, gradient: 'from-purple-500 to-violet-500', bg: 'bg-purple-500' },
  new_inventory_alert: { icon: Boxes, gradient: 'from-cyan-500 to-blue-500', bg: 'bg-cyan-500' },
  appointment_created: { icon: Calendar, gradient: 'from-purple-500 to-violet-500', bg: 'bg-purple-500' },
  appointment_updated: { icon: Calendar, gradient: 'from-indigo-500 to-blue-500', bg: 'bg-indigo-500' },
  appointment_cancelled: { icon: Calendar, gradient: 'from-red-500 to-rose-500', bg: 'bg-red-500' },
  appointment_reminder: { icon: Clock, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  guest_response: { icon: Users, gradient: 'from-teal-500 to-emerald-500', bg: 'bg-teal-500' },
  appointment_confirmed_via_sms: { icon: CheckCircle2, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  appointment_reschedule_requested: { icon: Calendar, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  appointment_reschedule_preference_received: { icon: Calendar, gradient: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-500' },
  sms_opt_out: { icon: MessageSquare, gradient: 'from-red-500 to-rose-500', bg: 'bg-red-500' },
  vehicle_reengagement_blocked: { icon: AlertTriangle, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  ai_agent_handoff_needed: { icon: Bot, gradient: 'from-fuchsia-500 to-purple-500', bg: 'bg-fuchsia-500' },
  ai_technical_failures_alert: { icon: Bot, gradient: 'from-zinc-500 to-slate-600', bg: 'bg-zinc-500' },
  lead_note_mention: { icon: StickyNote, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  deal_desk_mention: { icon: AtSign, gradient: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-500' },
  one_room_mention: { icon: MessageSquare, gradient: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-500' },
  one_room_prep: { icon: Car, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  one_room_ready: { icon: CheckCircle2, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  one_room_payment: { icon: CreditCard, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  missed_call: { icon: PhoneMissed, gradient: 'from-red-500 to-rose-500', bg: 'bg-red-500' },
  lead_message: { icon: MessageSquare, gradient: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-500' },
  lead_rep_replied: { icon: Users, gradient: 'from-sky-500 to-blue-500', bg: 'bg-sky-500' },
  lead_split_deal: { icon: Users, gradient: 'from-violet-500 to-indigo-500', bg: 'bg-violet-500' },
  automation_alert: { icon: Bell, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  new_lead: { icon: UserPlus, gradient: 'from-blue-500 to-cyan-500', bg: 'bg-blue-500' },
  lead_new_inquiry: { icon: UserPlus, gradient: 'from-sky-500 to-blue-500', bg: 'bg-sky-500' },
  lead_inquiry_review: { icon: AlertTriangle, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  lead_assigned: { icon: User, gradient: 'from-indigo-500 to-purple-500', bg: 'bg-indigo-500' },
  lead_status_changed: { icon: TrendingUp, gradient: 'from-teal-500 to-green-500', bg: 'bg-teal-500' },
  crm_message: { icon: MessageSquare, gradient: 'from-blue-500 to-indigo-500', bg: 'bg-blue-500' },
  suprah_meet_invited: { icon: Video, gradient: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-500' },
  suprah_meet_reminder: { icon: Video, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  suprah_meet_live: { icon: Video, gradient: 'from-rose-500 to-orange-500', bg: 'bg-rose-500' },
  crm_task_assigned: { icon: Clock, gradient: 'from-orange-500 to-amber-500', bg: 'bg-orange-500' },
  crm_task_due: { icon: AlertTriangle, gradient: 'from-red-500 to-orange-500', bg: 'bg-red-500' },
  crm_biometric: { icon: Fingerprint, gradient: 'from-violet-500 to-indigo-500', bg: 'bg-violet-500' },
  crm_timeproof: { icon: Timer, gradient: 'from-sky-500 to-blue-500', bg: 'bg-sky-500' },
  driver_request: { icon: UserPlus, gradient: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-500' },
  driver_request_approved: { icon: CheckCircle2, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  driver_request_rejected: { icon: XCircle, gradient: 'from-red-500 to-rose-500', bg: 'bg-red-500' },
  driver_assigned: { icon: Truck, gradient: 'from-violet-500 to-purple-500', bg: 'bg-violet-500' },
  load_accepted: { icon: CheckCircle2, gradient: 'from-emerald-500 to-green-600', bg: 'bg-emerald-500' },
  load_amendment_acknowledged: { icon: CheckCircle2, gradient: 'from-blue-500 to-cyan-500', bg: 'bg-blue-500' },
  load_amendment_required: { icon: AlertTriangle, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  load_details_changed: { icon: AlertTriangle, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  load_picked_up: { icon: Truck, gradient: 'from-amber-500 to-yellow-500', bg: 'bg-amber-500' },
  load_in_transit: { icon: Truck, gradient: 'from-cyan-500 to-blue-500', bg: 'bg-cyan-500' },
  load_delivered: { icon: CheckCircle2, gradient: 'from-green-500 to-emerald-600', bg: 'bg-green-500' },
  driver_location_update: { icon: MapPin, gradient: 'from-blue-500 to-sky-500', bg: 'bg-blue-500' },
  driver_tracker_offline_alert: { icon: AlertTriangle, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  driver_tracker_geofence_alert: { icon: MapPin, gradient: 'from-rose-500 to-red-500', bg: 'bg-rose-500' },
  location_share_requested: { icon: MapPin, gradient: 'from-blue-500 to-sky-500', bg: 'bg-blue-500' },
  driver_dispatch_alert: { icon: AlertTriangle, gradient: 'from-red-500 to-orange-500', bg: 'bg-red-500' },
  driver_dispatch_message: { icon: MessageSquare, gradient: 'from-blue-500 to-cyan-500', bg: 'bg-blue-500' },
  dispatch_channel: { icon: MessageSquare, gradient: 'from-blue-500 to-cyan-500', bg: 'bg-blue-500' },
  driver_payout: { icon: DollarSign, gradient: 'from-green-500 to-emerald-600', bg: 'bg-green-500' },
  driver_document_expiring: { icon: AlertTriangle, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  driver_document_verified: { icon: CheckCircle2, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  driver_document_rejected: { icon: XCircle, gradient: 'from-red-500 to-rose-500', bg: 'bg-red-500' },
  new_load_available: { icon: Truck, gradient: 'from-emerald-500 to-green-600', bg: 'bg-emerald-500' },
  new_load_check_first: { icon: AlertTriangle, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  new_load_unavailable: { icon: XCircle, gradient: 'from-slate-400 to-slate-500', bg: 'bg-slate-500' },
  driver_status_request: { icon: Calendar, gradient: 'from-blue-500 to-cyan-500', bg: 'bg-blue-500' },
  driver_emergency_request: { icon: AlertTriangle, gradient: 'from-red-500 to-rose-500', bg: 'bg-red-500' },
  driver_status_request_approved: { icon: CheckCircle2, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  driver_status_request_rejected: { icon: XCircle, gradient: 'from-red-500 to-rose-500', bg: 'bg-red-500' },
  driver_status_request_completed: { icon: Calendar, gradient: 'from-emerald-500 to-green-600', bg: 'bg-emerald-500' },
  driver_profile_approved: { icon: ShieldCheck, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  payment_received: { icon: CreditCard, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  payment_pending: { icon: CreditCard, gradient: 'from-amber-500 to-yellow-500', bg: 'bg-amber-500' },
  payment_failed: { icon: CreditCard, gradient: 'from-red-500 to-rose-500', bg: 'bg-red-500' },
  payment_request: { icon: CreditCard, gradient: 'from-blue-500 to-indigo-500', bg: 'bg-blue-500' },
  payment_refunded: { icon: CreditCard, gradient: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-500' },
  payout_processed: { icon: DollarSign, gradient: 'from-emerald-500 to-green-600', bg: 'bg-emerald-500' },
  team_invite_sent: { icon: Send, gradient: 'from-blue-500 to-cyan-500', bg: 'bg-blue-500' },
  team_member_joined: { icon: UserPlus, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  team_member_left: { icon: User, gradient: 'from-gray-500 to-slate-500', bg: 'bg-gray-500' },
  role_changed: { icon: Shield, gradient: 'from-purple-500 to-violet-500', bg: 'bg-purple-500' },
  eotm_winner_announced: { icon: Award, gradient: 'from-amber-500 to-yellow-500', bg: 'bg-amber-500' },
  password_changed: { icon: ShieldCheck, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  email_changed: { icon: Mail, gradient: 'from-blue-500 to-indigo-500', bg: 'bg-blue-500' },
  profile_updated: { icon: User, gradient: 'from-violet-500 to-purple-500', bg: 'bg-violet-500' },
  login_alert: { icon: LogIn, gradient: 'from-red-500 to-orange-500', bg: 'bg-red-500' },
  system_announcement: { icon: Megaphone, gradient: 'from-indigo-500 to-blue-500', bg: 'bg-indigo-500' },
  message_received: { icon: MessageSquare, gradient: 'from-blue-500 to-cyan-500', bg: 'bg-blue-500' },
  reminder: { icon: Clock, gradient: 'from-amber-500 to-orange-500', bg: 'bg-amber-500' },
  general: { icon: Bell, gradient: 'from-gray-500 to-slate-500', bg: 'bg-gray-500' },
  referral_joined: { icon: Award, gradient: 'from-blue-500 to-indigo-500', bg: 'bg-blue-500' },
  referral_rewarded: { icon: DollarSign, gradient: 'from-emerald-500 to-green-600', bg: 'bg-emerald-500' },
  delivery_confirmed: { icon: CheckCircle2, gradient: 'from-green-500 to-emerald-500', bg: 'bg-green-500' },
  proof_submitted: { icon: ShieldCheck, gradient: 'from-teal-500 to-emerald-500', bg: 'bg-teal-500' },
  aftermarket_inquiry: { icon: Megaphone, gradient: 'from-orange-500 to-amber-500', bg: 'bg-orange-500' },
  aftermarket_invoice: { icon: CreditCard, gradient: 'from-blue-500 to-indigo-500', bg: 'bg-blue-500' },
  aftermarket_order: { icon: Tag, gradient: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-500' },
};

const DEFAULT_MAP: IconColorMap = {
  icon: Bell,
  gradient: 'from-gray-500 to-slate-500',
  bg: 'bg-gray-500',
};

export function getNotificationMeta(type: string): IconColorMap {
  return TYPE_MAP[type] || DEFAULT_MAP;
}

// Flat (non-gradient) icon tint per color family — full class strings are
// written out literally so Tailwind's static content scan picks them up even
// though the lookup key is resolved at runtime (a template-literal class
// name like `bg-${color}-500/10` would never be generated by Tailwind).
const FLAT_COLOR_MAP: Record<string, { iconBg: string; iconText: string }> = {
  blue: { iconBg: 'bg-blue-500/10', iconText: 'text-blue-600 dark:text-blue-400' },
  indigo: { iconBg: 'bg-indigo-500/10', iconText: 'text-indigo-600 dark:text-indigo-400' },
  red: { iconBg: 'bg-red-500/10', iconText: 'text-red-600 dark:text-red-400' },
  rose: { iconBg: 'bg-rose-500/10', iconText: 'text-rose-600 dark:text-rose-400' },
  emerald: { iconBg: 'bg-emerald-500/10', iconText: 'text-emerald-600 dark:text-emerald-400' },
  green: { iconBg: 'bg-green-500/10', iconText: 'text-green-600 dark:text-green-400' },
  teal: { iconBg: 'bg-teal-500/10', iconText: 'text-teal-600 dark:text-teal-400' },
  cyan: { iconBg: 'bg-cyan-500/10', iconText: 'text-cyan-600 dark:text-cyan-400' },
  sky: { iconBg: 'bg-sky-500/10', iconText: 'text-sky-600 dark:text-sky-400' },
  violet: { iconBg: 'bg-violet-500/10', iconText: 'text-violet-600 dark:text-violet-400' },
  purple: { iconBg: 'bg-purple-500/10', iconText: 'text-purple-600 dark:text-purple-400' },
  amber: { iconBg: 'bg-amber-500/10', iconText: 'text-amber-600 dark:text-amber-400' },
  orange: { iconBg: 'bg-orange-500/10', iconText: 'text-orange-600 dark:text-orange-400' },
  yellow: { iconBg: 'bg-yellow-500/10', iconText: 'text-yellow-600 dark:text-yellow-400' },
  gray: { iconBg: 'bg-gray-500/10', iconText: 'text-gray-600 dark:text-gray-400' },
  slate: { iconBg: 'bg-slate-500/10', iconText: 'text-slate-600 dark:text-slate-400' },
};

/** Flat (non-gradient, non-glow) icon box tint for a notification type. */
export function getNotificationFlatColor(type: string): { iconBg: string; iconText: string } {
  const { bg } = getNotificationMeta(type);
  const colorName = bg.match(/^bg-([a-z]+)-\d+$/)?.[1] ?? 'gray';
  return FLAT_COLOR_MAP[colorName] ?? FLAT_COLOR_MAP.gray;
}

// Human-readable labels for every notification type — used anywhere a raw
// `type` string would otherwise leak into the UI as snake_case (e.g. the
// "type" filter dropdown). Falls back to a title-cased version of the raw
// type for anything not explicitly listed, so nothing ever renders raw.
const TYPE_LABELS: Record<string, string> = {
  quote_created: 'Quote Created',
  quote_updated: 'Quote Updated',
  quote_deleted: 'Quote Deleted',
  quote_converted: 'Quote Converted',
  quote_accepted: 'Quote Accepted',
  shipment_created: 'Shipment Created',
  shipment_updated: 'Shipment Updated',
  shipment_deleted: 'Shipment Deleted',
  shipment_status_changed: 'Shipment Status Changed',
  shipment_assigned: 'Shipment Assigned',
  shipment_picked_up: 'Shipment Picked Up',
  shipment_delivered: 'Shipment Delivered',
  proof_of_delivery: 'Proof of Delivery',
  shipment_arrived_at_pickup: 'Arrived at Pickup',
  shipment_arrived_at_delivery: 'Arrived at Delivery',
  vehicle_added: 'Vehicle Added',
  vehicle_updated: 'Vehicle Updated',
  vehicle_sold: 'Vehicle Sold',
  vehicle_status_changed: 'Vehicle Status Changed',
  inventory_sync: 'Inventory Sync',
  new_inventory_alert: 'New Inventory Alert',
  appointment_created: 'Appointment Created',
  appointment_updated: 'Appointment Updated',
  appointment_cancelled: 'Appointment Cancelled',
  appointment_reminder: 'Appointment Reminder',
  guest_response: 'Guest Response',
  appointment_confirmed_via_sms: 'Confirmed by Text',
  appointment_reschedule_requested: 'Reschedule Requested',
  appointment_reschedule_preference_received: 'Reschedule Time Received',
  sms_opt_out: 'Text Opt-Out',
  vehicle_reengagement_blocked: 'Re-engagement Needs Review',
  ai_agent_handoff_needed: 'AI Agent Needs Help',
  ai_technical_failures_alert: 'AI Safety Check Failures',
  lead_note_mention: 'Mentioned in a Note',
  deal_desk_mention: 'Mentioned on a Deal',
  one_room_mention: 'Mentioned in One Room',
  one_room_prep: 'Vehicle Needs Prep',
  one_room_ready: 'Vehicle Ready',
  one_room_payment: 'Payment Received',
  missed_call: 'Missed Call',
  lead_message: 'Customer Message',
  lead_rep_replied: 'Teammate Replied',
  lead_split_deal: 'Split Deal',
  automation_alert: 'Automation Alert',
  new_lead: 'New Lead',
  lead_new_inquiry: 'New Inquiry on Lead',
  lead_inquiry_review: 'Inquiry Needs Review',
  lead_assigned: 'Lead Assigned',
  lead_status_changed: 'Lead Status Changed',
  crm_message: 'New Message',
  crm_task_assigned: 'Task Assigned',
  crm_task_due: 'Task Due',
  crm_biometric: 'Biometric Event',
  crm_timeproof: 'TimeProof Alert',
  driver_request: 'Driver Request',
  driver_request_approved: 'Driver Request Approved',
  driver_request_rejected: 'Driver Request Rejected',
  driver_assigned: 'Driver Assigned',
  load_accepted: 'Load Accepted',
  load_amendment_acknowledged: 'Load Update Acknowledged',
  load_amendment_required: 'Load Updated by Dispatch',
  load_details_changed: 'Load Details Changed',
  load_picked_up: 'Load Picked Up',
  load_in_transit: 'Load In Transit',
  load_delivered: 'Load Delivered',
  driver_location_update: 'Driver Location Update',
  driver_payout: 'Driver Payout',
  driver_document_expiring: 'Document Expiring Soon',
  driver_document_verified: 'Document Verified',
  driver_document_rejected: 'Document Rejected',
  new_load_available: 'New Load You Can Request',
  new_load_check_first: 'New Load: Check Before Requesting',
  new_load_unavailable: 'Load No Longer Available',
  driver_status_request: 'Work Availability Request',
  driver_emergency_request: 'Emergency Release Request',
  driver_status_request_approved: 'Work Availability Approved',
  driver_status_request_rejected: 'Work Availability Declined',
  driver_status_request_completed: 'Work Availability Updated',
  driver_profile_approved: 'Driver Profile Approved',
  payment_received: 'Payment Received',
  payment_pending: 'Payment Pending',
  payment_failed: 'Payment Failed',
  payment_request: 'Payment Request',
  payment_refunded: 'Refund',
  payout_processed: 'Payout Processed',
  team_invite_sent: 'Team Invite Sent',
  team_member_joined: 'Team Member Joined',
  team_member_left: 'Team Member Left',
  role_changed: 'Role Changed',
  eotm_winner_announced: 'Employee of the Month',
  password_changed: 'Password Changed',
  email_changed: 'Email Changed',
  profile_updated: 'Profile Updated',
  login_alert: 'Login Alert',
  system_announcement: 'System Announcement',
  message_received: 'Message Received',
  reminder: 'Reminder',
  general: 'General',
  referral_joined: 'Referral Joined',
  referral_rewarded: 'Referral Reward',
  delivery_confirmed: 'Delivery Confirmed',
  proof_submitted: 'Proof Submitted',
  ping: 'Ping',
  absence_requested: 'Absence Requested',
  absence_approved: 'Absence Approved',
  absence_rejected: 'Absence Rejected',
  board_note_posted: 'Team Board Post',
  location_share_requested: 'Location Share Requested',
  agent_idle: 'Went Idle',
  agent_idle_escalation: 'Idle 15+ Minutes',
  agent_idle_stage2: 'Idle 20 Minutes — 2nd Warning',
  agent_idle_stage3: 'Shift Auto-Ended — 30 Minutes Idle',
  agent_screen_recording_missing: 'Screen Recording Permission Revoked',
  aftermarket_inquiry: 'Aftermarket Inquiry',
  aftermarket_invoice: 'Aftermarket Invoice',
  aftermarket_order: 'Aftermarket Order',
  feed_mention_post: 'Mentioned in a Post',
  feed_mention_comment: 'Mentioned in a Comment',
  feed_comment_on_post: 'New Comment',
  feed_announcement: 'Feed Announcement',
  pm_task_assigned: 'Project Task Assigned',
  pm_task_comment: 'Project Task Comment',
  pm_task_status: 'Project Task Status Changed',
  pm_task_updated: 'Project Task Updated',
  pm_group_added: 'Added to Project Group',
  pm_task_mention: 'Mentioned in a Task',
  pm_task_deadline: 'Project Task Deadline',
  calendar_event_reminder: 'Event Reminder',
  calendar_event_today: "Today's Event",
  suprah_meet_invited: 'Meeting Invitation',
  suprah_meet_reminder: 'Meeting Starts Soon',
  suprah_meet_live: 'Meeting Is Live',
  driver_tracker_geofence_alert: 'Geofence Alert',
  driver_tracker_offline_alert: 'Driver Offline',
  driver_tracker_place_visit: 'Place Visit',
  driver_dispatch_alert: 'Driver Dispatch Alert',
  driver_dispatch_message: 'Dispatch Chat Message',
  dispatch_channel: 'Dispatch Channel',
  wallet_low_balance: 'Low Balance',
  wallet_payout_failed: 'Payout Failed',
  admin_broadcast: 'Admin Broadcast',
  admin_system_alert: 'System Alert',
  admin_staff_activity: 'Staff Activity',
  admin_security_audit: 'Security & Audit',
};

function humanizeFallback(type: string): string {
  return type
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/** Human-readable label for a raw notification type (never renders snake_case). */
export function getNotificationTypeLabel(type: string): string {
  return TYPE_LABELS[type] || humanizeFallback(type);
}

/**
 * Maps a legacy notification type to the new backend `NotificationCategory`
 * key (camelCase, matches NotificationPreferences fields) — only needed as a
 * fallback for notifications persisted before the `category` field existed
 * on the Notification doc. Every notification created from here on already
 * carries `category` directly from the backend.
 */
function inferLegacyCategory(type: string): NotificationCategory {
  if (type.startsWith('quote_') || type.startsWith('shipment_') || type === 'proof_of_delivery'
    || type === 'proof_submitted' || type === 'delivery_confirmed' || type.startsWith('driver_request')
    || type === 'driver_assigned' || type === 'load_accepted' || type === 'load_amendment_acknowledged'
    || type === 'load_amendment_required' || type === 'load_details_changed' || type === 'load_picked_up'
    || type === 'load_in_transit' || type === 'load_delivered'
    || type === 'driver_payout') return 'transportation';
  if (type.startsWith('vehicle_') || type.startsWith('inventory_') || type === 'new_inventory_alert') return 'inventory';
  if (type.startsWith('appointment_') || type === 'guest_response') return 'appointments';
  if (type.startsWith('new_lead') || type.startsWith('lead_') || type.startsWith('crm_')
    || type === 'reminder' || type === 'location_share_requested' || type === 'sms_opt_out'
    || type.startsWith('aftermarket_') || type.startsWith('suprah_meet_')) return 'crm';
  if (type.startsWith('feed_')) return 'feeds';
  if (type.startsWith('pm_')) return 'projectManagement';
  if (type.startsWith('calendar_')) return 'calendar';
  if (type === 'driver_location_update' || type.startsWith('driver_tracker_') || type === 'driver_dispatch_alert' || type === 'driver_dispatch_message' || type === 'dispatch_channel') return 'driverTracker';
  if (type.startsWith('payment_') || type.startsWith('payout_') || type.startsWith('wallet_')) return 'wallet';
  if (type.startsWith('team_') || type === 'role_changed' || type === 'board_note_posted'
    || type === 'ping' || type.startsWith('absence_') || type === 'eotm_winner_announced') return 'team';
  if (['password_changed', 'email_changed', 'profile_updated', 'login_alert'].includes(type)) return 'account';
  if (type.startsWith('referral_')) return 'referrals';
  if (type === 'admin_broadcast') return 'adminBroadcasts';
  if (type === 'admin_system_alert') return 'adminSystemAlerts';
  if (type === 'admin_staff_activity') return 'adminStaffActivity';
  if (type === 'admin_security_audit') return 'adminSecurityAudit';
  if (type === 'agent_idle' || type === 'agent_idle_escalation' || type === 'agent_idle_stage2' || type === 'agent_idle_stage3' || type === 'agent_screen_recording_missing') return 'adminStaffActivity';
  return 'system';
}

/** Resolves the notification's category, preferring the backend-provided field. */
export function resolveNotificationCategory(notification: Notification): NotificationCategory {
  return notification.category ?? inferLegacyCategory(notification.type);
}

/**
 * Everything admins actually monitor via the Locator/TimeProof feature: geofence
 * enter/exit alerts, shift alerts (connection lost, stale clockout, location turned
 * off mid-shift — all fired through the same admin_staff_activity type), an admin
 * asking someone to share, and TimeProof-side location/idle alerts. Used to power
 * the sidebar's Locator badge and the dedicated notification feed on the Locator
 * tab, kept separate from the general bell/inbox per that feature's own request.
 */
const LOCATOR_NOTIFICATION_TYPES = new Set([
  'driver_tracker_geofence_alert',
  'location_share_requested',
  'admin_staff_activity',
  'crm_timeproof',
  'agent_idle',
  'agent_idle_escalation',
  'agent_idle_stage2',
  'agent_idle_stage3',
  'agent_screen_recording_missing',
]);

export function isLocatorNotification(notification: Notification): boolean {
  return LOCATOR_NOTIFICATION_TYPES.has(notification.type);
}

const CATEGORY_LABEL_BY_KEY: Record<string, string> = Object.fromEntries(
  [...notificationPreferenceCategories, ...adminNotificationPreferenceCategories].map(
    (c) => [c.key, c.label],
  ),
);

/** Human-readable label for the notification's category (e.g. "Project Management"). */
export function getNotificationCategoryLabel(notification: Notification): string {
  if (notification.type === 'crm_message') return 'SupraSpace';
  const key = resolveNotificationCategory(notification);
  return CATEGORY_LABEL_BY_KEY[key] || key;
}

const ROUTE_MAP: Record<string, string> = {
  quote_created: '/transportation', quote_updated: '/transportation', quote_deleted: '/transportation', quote_converted: '/transportation',
  shipment_created: '/transportation', shipment_updated: '/transportation', shipment_deleted: '/transportation',
  shipment_status_changed: '/transportation', shipment_assigned: '/transportation', shipment_picked_up: '/transportation',
  shipment_delivered: '/transportation', proof_of_delivery: '/transportation',
  vehicle_added: '/inventory', vehicle_updated: '/inventory', vehicle_sold: '/inventory',
  vehicle_status_changed: '/inventory', inventory_sync: '/inventory', new_inventory_alert: '/inventory',
  appointment_created: '/crm/appointments', appointment_updated: '/crm/appointments',
  appointment_cancelled: '/crm/appointments', appointment_reminder: '/crm/appointments', guest_response: '/crm/appointments',
  appointment_confirmed_via_sms: '/crm/appointments', appointment_reschedule_requested: '/crm/appointments',
  appointment_reschedule_preference_received: '/crm/appointments',
  sms_opt_out: '/crm/leads',
  vehicle_reengagement_blocked: '/crm/vehicle-reengagement',
  ai_agent_handoff_needed: '/crm/leads',
  ai_technical_failures_alert: '/crm/ai-tasks',
  lead_note_mention: '/crm/leads',
  deal_desk_mention: '/crm/deal-desk',
  deal_mention: '/crm/deal-desk',
  deal_thread_mention: '/crm/deal-desk',
  deal_desk_message: '/crm/deal-desk',
  one_room_mention: '/crm/one-room', one_room_prep: '/crm/one-room', one_room_ready: '/crm/one-room', one_room_payment: '/crm/one-room',
  missed_call: '/crm/leads',
  lead_message: '/crm/leads', lead_rep_replied: '/crm/leads', lead_split_deal: '/crm/leads',
  automation_alert: '/crm/settings/ai-agent?tab=automation',
  new_lead: '/crm/leads', lead_assigned: '/crm/leads', lead_status_changed: '/crm/leads', lead_new_inquiry: '/crm/leads', lead_inquiry_review: '/crm/leads?review=1',
  reminder: '/crm/leads',
  crm_message: '/crm/supra-space', crm_task_assigned: '/crm/leads', crm_task_due: '/crm/leads',
  suprah_meet_invited: '/crm/suprah-meet', suprah_meet_reminder: '/crm/suprah-meet', suprah_meet_live: '/crm/suprah-meet',
  crm_biometric: '/crm/biometrics', crm_timeproof: '/crm/biometrics',
  driver_request: '/driver-tracker', driver_request_approved: '/driver/loads', driver_request_rejected: '/driver/loads',
  driver_assigned: '/driver/loads', load_accepted: '/driver-tracker', load_amendment_acknowledged: '/transportation',
  load_amendment_required: '/driver/loads', load_details_changed: '/driver-tracker',
  load_picked_up: '/transportation', load_in_transit: '/transportation', load_delivered: '/transportation',
  driver_payout: '/driver/earnings',
  message_received: '/crm/supra-space',
  aftermarket_inquiry: '/crm/support-center?tab=aftermarket', aftermarket_invoice: '/customer/payments', aftermarket_order: '/crm/aftermarket',
  driver_location_update: '/driver-tracker',
  driver_tracker_offline_alert: '/driver-tracker',
  driver_dispatch_alert: '/driver/notifications',
  driver_dispatch_message: '/notifications',
  dispatch_channel: '/crm/suprah-mail',
  payment_request: '/customer/payments', payment_refunded: '/customer/payments', payment_received: '/billing', payment_pending: '/billing', payment_failed: '/billing',
  payout_processed: '/billing',
  team_invite_sent: '/settings', team_member_joined: '/settings', team_member_left: '/settings', role_changed: '/settings',
  eotm_winner_announced: '/recognition/employee-of-the-month',
  password_changed: '/profile', email_changed: '/profile', profile_updated: '/profile', login_alert: '/profile',
  referral_joined: '/customer/refer', referral_rewarded: '/customer/refer',
  system_announcement: '/notifications', general: '/notifications',
  delivery_confirmed: '/transportation', proof_submitted: '/transportation',
};

const DRIVER_ROUTE_MAP: Record<string, string> = {
  driver_dispatch_alert: '/driver/notifications',
  driver_dispatch_message: '/driver/channels',
  dispatch_channel: '/driver/channels',
  driver_request_approved: '/driver/loads', driver_request_rejected: '/driver/loads',
  driver_assigned: '/driver/loads', driver_payout: '/driver/earnings',
  driver_document_expiring: '/driver/documents',
  // Older document notices were sent without a link.
  driver_document_verified: '/driver/documents', driver_document_rejected: '/driver/documents',
  new_load_available: '/driver/available-loads', new_load_check_first: '/driver/available-loads',
  new_load_unavailable: '/driver/available-loads',
  // Work Availability is set on the Driver Page; verification lives on Documents.
  driver_status_request_approved: '/driver', driver_status_request_rejected: '/driver',
  driver_status_request_completed: '/driver', driver_profile_approved: '/driver/documents',
  shipment_assigned: '/driver/loads', shipment_picked_up: '/driver/loads', shipment_delivered: '/driver/loads',
  password_changed: '/driver/profile', email_changed: '/driver/profile', profile_updated: '/driver/profile', login_alert: '/driver/profile',
};

const CUSTOMER_ROUTE_MAP: Record<string, string> = {
  payment_request: '/customer/payments', payment_refunded: '/customer/payments', payment_received: '/customer/payments',
  payment_pending: '/customer/payments', payment_failed: '/customer/payments',
  referral_joined: '/customer/refer', referral_rewarded: '/customer/refer',
  password_changed: '/customer/settings', email_changed: '/customer/settings',
  profile_updated: '/customer/settings', login_alert: '/customer/settings',
  aftermarket_invoice: '/customer/payments',
};

const ADMIN_ROUTE_MAP: Record<string, string> = {
  payout_processed: '/admin/payouts', driver_payout: '/admin/payouts',
  password_changed: '/admin/dashboard', email_changed: '/admin/dashboard',
  profile_updated: '/admin/dashboard', login_alert: '/admin/dashboard',
};

const PROJECT_MANAGEMENT_NOTIFICATION_TYPES = new Set([
  'pm_task_assigned',
  'pm_task_comment',
  'pm_task_status',
  'pm_task_updated',
  'pm_group_added',
  'pm_task_mention',
  'pm_task_deadline',
]);

const LEGACY_PROJECT_MANAGEMENT_PATHS = new Set([
  '/crm/project',
  '/crm/project/',
  '/projects',
  '/projects/',
]);

function parseInternalRoute(route: string): URL | null {
  if (/^(?:blob|javascript|data):/i.test(route.trim())) return null;
  try {
    const parsed = new URL(route, 'http://suprah.local');
    if (parsed.protocol === 'blob:' || parsed.protocol === 'javascript:' || parsed.protocol === 'data:') return null;
    return parsed;
  } catch {
    return null;
  }
}

function safeMetadataRoute(route: string): string | null {
  const trimmed = route.trim();
  if (!trimmed || /^(?:blob|javascript|data):/i.test(trimmed)) return null;
  if (trimmed.includes('://') || trimmed.startsWith('//')) return null;
  if (!trimmed.startsWith('/')) return null;
  return trimmed;
}

function getProjectManagementNotificationRoute(notification: Notification): string {
  const metadataTaskId = String(notification.metadata?.taskId ?? '').trim();
  const metadataGroupId = String(notification.metadata?.groupId ?? '').trim();
  const metadataRoute = typeof notification.metadata?.route === 'string'
    ? notification.metadata.route.trim()
    : '';
  const parsedRoute = metadataRoute ? parseInternalRoute(metadataRoute) : null;
  const routeTaskId = String(parsedRoute?.searchParams.get('task') ?? '').trim();
  const routeGroupId = String(parsedRoute?.searchParams.get('group') ?? '').trim();
  const taskId = metadataTaskId || routeTaskId;
  const groupId = metadataGroupId || routeGroupId;

  const params = new URLSearchParams();
  if (groupId) params.set('group', groupId);
  if (taskId) params.set('task', taskId);

  const query = params.toString();
  return query ? `/project?${query}` : '/project';
}

const GENERIC_DRIVER_ROUTES = new Set(['', '/driver', '/driver/', '/driver/loads', '/driver/loads/']);

function getLegacyDriverLoadRoute(notification: Notification, metadataRoute: string): string | null {
  if (!GENERIC_DRIVER_ROUTES.has(metadataRoute.trim())) return null;
  const loadId = String(notification.metadata?.loadId ?? '').trim();
  // Account-application approvals share these types but carry no load.
  if (!/^[a-f0-9]{24}$/i.test(loadId)) return null;

  if (notification.type === 'driver_request_rejected') return '/driver/available-loads';
  if (notification.type === 'driver_assigned' || notification.type === 'driver_request_approved') {
    // "Load Reassigned" / release approvals mean the load left this driver.
    if (/reassigned$|release request approved/i.test(String(notification.title ?? ''))) return '/driver/loads';
    return `/driver/loads/${encodeURIComponent(loadId)}`;
  }
  return null;
}

function getRoleContext(pathname: string): 'driver' | 'customer' | 'admin' | 'dashboard' {
  if (pathname.startsWith('/driver')) return 'driver';
  if (pathname.startsWith('/customer')) return 'customer';
  if (pathname.startsWith('/admin')) return 'admin';
  return 'dashboard';
}

export function getNotificationRoute(notification: Notification, pathname?: string): string | null {
  if (notification.type === 'crm_message') {
    const conversationId = String(notification.metadata?.conversationId ?? '').trim();
    const messageId = String(notification.metadata?.messageId ?? '').trim();
    if (conversationId) {
      const params = new URLSearchParams({ conversationId });
      if (messageId) params.set('messageId', messageId);
      return `/crm/supra-space?${params.toString()}`;
    }
  }

  // GPS-offline alerts must always open the affected driver's isolated
  // Dispatch Chat. Derive the deep link from driverId on the frontend too so
  // notifications created before metadata.route was added remain clickable.
  if (notification.type === 'driver_tracker_offline_alert') {
    const driverId = String(notification.metadata?.driverId ?? '').trim();

    if (driverId) {
      return `/driver-tracker?driverId=${encodeURIComponent(driverId)}&openDispatchChat=1`;
    }

    // Still take Dispatch to Driver Tracker if an old record lacks driverId.
    return '/driver-tracker';
  }

  const metadataRoute = typeof notification.metadata?.route === 'string'
    ? notification.metadata.route
    : '';

  // New request notifications carry an exact contextual route from the backend.
  // Older stored rows may either have no route or the former generic
  // /driver-tracker?driverId=... route. Upgrade both to the authoritative
  // load-state resolver when loadId + driverId are available, while preserving
  // an explicit Dispatch Chat deep link if one was intentionally stored.
  if (notification.type === 'driver_request') {
    const loadId = String(notification.metadata?.loadId ?? '').trim();
    const driverId = String(notification.metadata?.driverId ?? '').trim();
    const loadNumber = String(notification.metadata?.loadNumber ?? loadId).trim();
    const objectIdPattern = /^[a-f0-9]{24}$/i;
    const parsedMetadataRoute = metadataRoute ? parseInternalRoute(metadataRoute) : null;
    const isDriverTrackerRoute = parsedMetadataRoute?.pathname === '/driver-tracker';
    const hasExactLoadTarget = Boolean(
      parsedMetadataRoute?.searchParams.get('loadInquiryId') &&
      parsedMetadataRoute?.searchParams.get('inquiryDriverId')
    );
    const hasExplicitChatTarget = parsedMetadataRoute?.searchParams.get('openDispatchChat') === '1';

    if (
      objectIdPattern.test(loadId) &&
      objectIdPattern.test(driverId) &&
      (!metadataRoute || (isDriverTrackerRoute && !hasExactLoadTarget && !hasExplicitChatTarget))
    ) {
      return `/driver-tracker?loadInquiryId=${encodeURIComponent(loadId)}&inquiryDriverId=${encodeURIComponent(driverId)}&inquiryLoadNumber=${encodeURIComponent(loadNumber)}`;
    }

    if (!metadataRoute) return '/driver-tracker';
  }

  // Project Management's actual frontend route is /project. Repair the old
  // /crm/project alias and the short-lived mistaken /projects alias (or a
  // missing route) so stored notifications keep working, while preserving any
  // future valid custom PM destination supplied in metadata.
  if (PROJECT_MANAGEMENT_NOTIFICATION_TYPES.has(notification.type)) {
    const normalizedRoute = metadataRoute.trim();
    const parsedRoute = normalizedRoute ? parseInternalRoute(normalizedRoute) : null;
    const routePathname = parsedRoute?.pathname ?? '';

    // Compare the pathname, not the full route string. Existing notifications
    // can contain `/projects?task=...`; an exact-string comparison would miss
    // that legacy route and incorrectly pass it through to Next.js as a 404.
    if (!normalizedRoute || LEGACY_PROJECT_MANAGEMENT_PATHS.has(routePathname)) {
      return getProjectManagementNotificationRoute(notification);
    }

    return safeMetadataRoute(metadataRoute) || getProjectManagementNotificationRoute(notification);
  }

  // Driver load notifications created before exact routes were stored point
  // at a generic page (or nowhere). Open the specific load when the driver
  // still has it, otherwise the list where they can act next.
  const driverLoadRoute = getLegacyDriverLoadRoute(notification, metadataRoute);
  if (driverLoadRoute) return driverLoadRoute;

  // A customer's shipment step opens that shipment, not just the list.
  const shipmentRoute = shipmentNotificationRoute(notification);
  if (shipmentRoute) return shipmentRoute;
  // Prefer the contextual route embedded in metadata for all other types.
  // Blob, javascript, and data targets are dropped — router.push would load them in this tab.

  const leadRoute = leadNotificationRoute(notification.type, notification.metadata);
  if (leadRoute) return leadRoute;

  const dealRoute = dealDeskMentionRoute(notification.type, notification.metadata);
  if (dealRoute) return dealRoute;

  const safeRoute = safeMetadataRoute(metadataRoute);
  if (safeRoute) return safeRoute;

  if (!pathname) return ROUTE_MAP[notification.type] || '/notifications';

  const role = getRoleContext(pathname);

  if (role === 'driver') return DRIVER_ROUTE_MAP[notification.type] || ROUTE_MAP[notification.type] || '/driver/notifications';
  if (role === 'customer') return CUSTOMER_ROUTE_MAP[notification.type] || ROUTE_MAP[notification.type] || '/customer/notifications';
  if (role === 'admin') return ADMIN_ROUTE_MAP[notification.type] || ROUTE_MAP[notification.type] || '/admin/notifications';
  return ROUTE_MAP[notification.type] || '/notifications';
}

const _TZ = 'America/Denver';

export function formatNotificationDate(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;

  const dateInMDT = date.toLocaleDateString('en-US', { timeZone: _TZ });
  const nowInMDT = now.toLocaleDateString('en-US', { timeZone: _TZ });
  const yesterdayInMDT = new Date(Date.now() - 86400000).toLocaleDateString('en-US', { timeZone: _TZ });

  const timeStr = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: _TZ });

  if (dateInMDT === nowInMDT) return `Today, ${timeStr}`;
  if (dateInMDT === yesterdayInMDT) return `Yesterday, ${timeStr}`;

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: _TZ });
}

export function formatFullDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: _TZ,
  });
}
