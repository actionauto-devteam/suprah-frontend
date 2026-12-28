"use client";

import * as React from "react";
import {
  Building2,
  Car,
  CircleHelp,
  ClipboardList,
  Facebook,
  Footprints,
  Globe,
  Instagram,
  LayoutGrid,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  MessageSquareText,
  Music2,
  Pencil,
  Phone,
  Repeat,
  Search,
  Store,
  Tag,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  resolveCustomerSource,
  type CustomerSourceIconKey,
  type CustomerSourceInput,
} from "@/lib/customerSource";

const ICONS: Record<CustomerSourceIconKey, LucideIcon> = {
  website: Globe,
  facebook: Facebook,
  instagram: Instagram,
  google: Search,
  tiktok: Music2,
  cargurus: Car,
  autotrader: Store,
  carscom: Car,
  truecar: Car,
  ksl: MapPin,
  phone: Phone,
  sms: MessageSquare,
  email: Mail,
  walkin: Footprints,
  referral: Users,
  repeat: Repeat,
  manual: Pencil,
  campaign: Megaphone,
  third_party: Building2,
  dealerscloud: ClipboardList,
  supra: MessageSquareText,
  crm: LayoutGrid,
  demo: Tag,
  other: CircleHelp,
};

const TONE: Record<CustomerSourceIconKey, string> = {
  website: "text-sky-700/70 dark:text-sky-300/70",
  facebook: "text-blue-700/70 dark:text-blue-300/70",
  instagram: "text-fuchsia-700/70 dark:text-fuchsia-300/70",
  google: "text-amber-700/70 dark:text-amber-300/70",
  tiktok: "text-slate-600/80 dark:text-slate-300/70",
  cargurus: "text-emerald-700/70 dark:text-emerald-300/70",
  autotrader: "text-orange-700/70 dark:text-orange-300/70",
  carscom: "text-indigo-700/70 dark:text-indigo-300/70",
  truecar: "text-cyan-700/70 dark:text-cyan-300/70",
  ksl: "text-violet-700/70 dark:text-violet-300/70",
  phone: "text-slate-600/80 dark:text-slate-300/70",
  sms: "text-slate-600/80 dark:text-slate-300/70",
  email: "text-slate-600/80 dark:text-slate-300/70",
  walkin: "text-slate-600/80 dark:text-slate-300/70",
  referral: "text-slate-600/80 dark:text-slate-300/70",
  repeat: "text-slate-600/80 dark:text-slate-300/70",
  manual: "text-slate-600/80 dark:text-slate-300/70",
  campaign: "text-slate-600/80 dark:text-slate-300/70",
  third_party: "text-slate-600/80 dark:text-slate-300/70",
  dealerscloud: "text-emerald-700/70 dark:text-emerald-300/70",
  supra: "text-emerald-700/70 dark:text-emerald-300/70",
  crm: "text-violet-700/70 dark:text-violet-300/70",
  demo: "text-slate-500/80 dark:text-slate-400/70",
  other: "text-slate-500/80 dark:text-slate-400/70",
};

export function CustomerSourceIcon({
  source,
  sourceProvider,
  leadSource,
  showLabel = false,
  fallbackLabel,
  className,
  iconClassName,
}: CustomerSourceInput & {
  showLabel?: boolean;
  fallbackLabel?: string;
  className?: string;
  iconClassName?: string;
}) {
  const resolved = resolveCustomerSource({ source, sourceProvider, leadSource });
  if (!resolved) {
    if (!fallbackLabel) return null;
    const Fallback = CircleHelp;
    return (
      <span
        className={cn("inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-muted-foreground", className)}
        title={`Source: ${fallbackLabel}`}
        aria-label={`Source: ${fallbackLabel}`}
        data-testid="customer-source-icon"
        data-source-key="missing"
      >
        <Fallback className={cn("size-3.5", iconClassName)} aria-hidden="true" />
        {showLabel ? fallbackLabel : <span className="sr-only">{fallbackLabel}</span>}
      </span>
    );
  }

  const Icon = ICONS[resolved.key] || CircleHelp;
  return (
    <span
      className={cn(
        "inline-flex min-w-0 shrink-0 items-center gap-1 text-[11px] font-medium",
        TONE[resolved.key],
        className,
      )}
      title={resolved.tooltip}
      aria-label={resolved.tooltip}
      data-testid="customer-source-icon"
      data-source-key={resolved.key}
    >
      <Icon className={cn("size-3.5", iconClassName)} aria-hidden="true" />
      {showLabel ? <span className="truncate">{resolved.label}</span> : <span className="sr-only">{resolved.label}</span>}
    </span>
  );
}
