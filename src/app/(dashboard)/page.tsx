"use client";

import * as React from "react";
import {
  Clock,
  Activity,
  Users,
  LayoutDashboard,
  MessageSquare,
  PlusSquare,
  Rss,
  HeartHandshake,
  FileText,
  Car,
  Truck,
  User,
  ClipboardList,
  CreditCard,
  Crown,
  Settings,
  ArrowRight,
  Bell,
  X,
  Heart,
  MessageCircle,
  CalendarDays,
  Star,
  Package,
  Target,
  TreePine,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { useAuthActions } from "@/providers/AuthProvider";
import { useWebPush } from "@/hooks/useWebPush";
import { useRouter, usePathname } from "next/navigation";
import { isMobileMonitoringDept } from "@/lib/departments";
import { apiClient } from "@/lib/api-client";
import { useCalendar } from "@/hooks/useCalendar";
import {
  addDays,
  expandOccurrences,
  fmtTime,
  fromZoned,
  sameDay,
  startOfDay,
  zonedNow,
} from "@/utils/calendar.utils";
import { useTeamMembers } from "@/hooks/useTeamPulse";
// Native iOS app — quick-nav pills are filtered to the v1 feature scope.
import { filterNavForNativeApp } from "@/lib/native-app";
import { useIsNativeApp } from "@/components/mobile/useIsNativeApp";

import { LogisticsMonitor } from "./components/LogisticsMonitor";
import { RevenueIntelligence } from "./components/RevenueIntelligence";
import {
  Panel,
  PanelSkeleton,
  StatTile,
  ini,
  timeAgo,
} from "./components/DashboardPanel";
import { MyClockStatus } from "./components/MyClockStatus";
import { MyTasksSummary } from "./components/MyTasksSummary";
import { WhoIsOut } from "./components/WhoIsOut";
import { TeamShiftsWidget } from "@/components/hr/TeamShiftsWidget";
import { InventorySnapshot } from "./components/InventorySnapshot";
import { StoriesRail } from "@/components/dashboard/StoriesRail";
import { SalesFinanceLeaderboard } from "@/components/dashboard/sales-finance-leaderboard/SalesFinanceLeaderboard";
import { YouTubeMusicPanel } from "@/components/dashboard/YouTubeMusicPanel";
import { EmployeeOfMonthPanel } from "./components/EmployeeOfMonthPanel";
// Suprah YapLine — live PTT channels + recent voice activity, embedded
// directly below the Feeds section per the dashboard layout spec.
import { YapLineWidget } from "@/components/yapline/YapLineWidget";
import { denverDayPeriod, denverTzAbbr } from "@/lib/timezone";
// 🎄 Holiday layer — lights + snow cap on the welcome banner.
import { ChristmasLights, SnowCap, useChristmasEffects } from "@/components/seasonal";

/* ────────────────────────────────────────────────────────────────────────────
 * Shared bits
 * ──────────────────────────────────────────────────────────────────────────── */

const QUICK_NAV: { label: string; href: string; icon: LucideIcon }[] = [
  { label: "CRM", href: "/crm", icon: Users },
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Team Pulse", href: "/team-pulse", icon: Activity },
  { label: "Suprah Space", href: "/crm/supra-space", icon: MessageSquare },
  { label: "Conversations", href: "/crm/conversations", icon: PlusSquare },
  { label: "Feeds", href: "/crm/feeds", icon: Rss },
  { label: "Team Engagement", href: "/crm/hr", icon: HeartHandshake },
  { label: "My Documents", href: "/crm/my-documents", icon: FileText },
  { label: "Time Off", href: "/crm/time-off", icon: CalendarDays },
  { label: "All Inventory", href: "/inventory", icon: Car },
  { label: "Transportation", href: "/transportation", icon: Truck },
  { label: "Driver Tracker", href: "/driver-tracker", icon: User },
  { label: "Reports", href: "/reports", icon: ClipboardList },
  { label: "SupraPay", href: "/billing", icon: CreditCard },
  { label: "Subscription", href: "/subscription", icon: Crown },
  { label: "Profile", href: "/profile", icon: User },
  { label: "Settings", href: "/settings", icon: Settings },
];

/** Strip @[Name](id) mention tokens down to plain "@Name" for previews. */
function stripMentions(content: string): string {
  return (content || "").replace(
    /@\[([^\]\n]{1,80})\]\(([a-fA-F0-9]{24}|all)\)/g,
    (_f, name, id) => (id === "all" ? "@Everyone" : `@${name}`),
  );
}

function greeting(now: Date): string {
  const period = denverDayPeriod(now);
  if (period === "morning") return "Good morning";
  if (period === "afternoon") return "Good afternoon";
  return "Good evening";
}

/**
 * Stronger dashboard zone heading.
 *
 * Keeps the QA-approved grouped layout intact while making each group easier
 * to scan. Color is deliberately limited to the small icon treatment and
 * divider so the cards themselves continue to carry the content hierarchy.
 */
type SectionLabelTone = "emerald" | "cyan" | "violet" | "amber";

const SECTION_LABEL_TONES: Record<
  SectionLabelTone,
  { iconShell: string; icon: string; rule: string }
> = {
  emerald: {
    iconShell: "border-emerald-500/20 bg-emerald-500/8 dark:bg-emerald-500/10",
    icon: "text-emerald-500",
    rule: "from-emerald-500/35 via-border/35 to-transparent",
  },
  cyan: {
    iconShell: "border-cyan-500/20 bg-cyan-500/8 dark:bg-cyan-500/10",
    icon: "text-cyan-500",
    rule: "from-cyan-500/35 via-border/35 to-transparent",
  },
  violet: {
    iconShell: "border-violet-500/20 bg-violet-500/8 dark:bg-violet-500/10",
    icon: "text-violet-500",
    rule: "from-violet-500/35 via-border/35 to-transparent",
  },
  amber: {
    iconShell: "border-amber-500/20 bg-amber-500/8 dark:bg-amber-500/10",
    icon: "text-amber-500",
    rule: "from-amber-500/35 via-border/35 to-transparent",
  },
};

function SectionLabel({
  children,
  icon: Icon,
  tone = "emerald",
}: {
  children: React.ReactNode;
  icon: LucideIcon;
  tone?: SectionLabelTone;
}) {
  const styles = SECTION_LABEL_TONES[tone];

  return (
    <div className="flex items-center gap-3 px-1 py-0.5">
      <span
        aria-hidden="true"
        className={`flex size-7 shrink-0 items-center justify-center rounded-lg border ${styles.iconShell}`}
      >
        <Icon className={`size-3.5 ${styles.icon}`} />
      </span>
      <h2 className="shrink-0 text-xs font-black uppercase tracking-[0.16em] text-foreground/90 sm:text-sm">
        {children}
      </h2>
      <span
        aria-hidden="true"
        className={`h-px flex-1 bg-linear-to-r ${styles.rule}`}
      />
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
 * Latest Posts — 5 most recent feed posts
 * ──────────────────────────────────────────────────────────────────────────── */

interface FeedAttachment {
  url: string;
  thumbnailUrl?: string | null;
  mimeType: string;
  originalName: string;
}
interface FeedPost {
  _id: string;
  authorName: string;
  authorAvatar?: string;
  content: string;
  attachments?: FeedAttachment[];
  commentCount?: number;
  createdAt: string;
}

function isImage(a: FeedAttachment) {
  return (
    a.mimeType?.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)$/i.test(a.originalName)
  );
}

function LatestPosts() {
  const router = useRouter();
  const [posts, setPosts] = React.useState<FeedPost[]>([]);
  const [reactions, setReactions] = React.useState<Record<string, number>>({});
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback((signal?: AbortSignal) => {
    return apiClient
      .get("/api/crm/feeds?page=1&limit=5", { signal })
      .then(async (res) => {
        const list: FeedPost[] = res.data?.data?.posts || res.data?.posts || [];
        setPosts(list);
        if (list.length) {
          try {
            const r = await apiClient.post(
              "/api/crm/feeds/reactions/bulk",
              { targetIds: list.map((p) => p._id) },
              { signal },
            );
            const map = r.data?.data?.reactions || {};
            const counts: Record<string, number> = {};
            for (const id of Object.keys(map)) {
              const summary = map[id]?.summary || {};
              counts[id] = Object.values(summary).reduce(
                (acc: number, v: any) => acc + (v?.count || 0),
                0,
              );
            }
            setReactions(counts);
          } catch {
            /* reactions are non-critical */
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    const id = setInterval(() => load(), 60_000);
    return () => {
      controller.abort();
      clearInterval(id);
    };
  }, [load]);

  return (
    <Panel
      title="Latest Posts"
      icon={Rss}
      accent="text-emerald-500"
      action="Open Feeds"
      onAction={() => router.push("/crm/feeds")}
    >
      {loading ? (
        <PanelSkeleton rows={4} />
      ) : posts.length === 0 ? (
        <p className="text-xs text-muted-foreground/60 text-center py-6">
          Nothing posted yet.
        </p>
      ) : (
        <div className="space-y-3">
          {posts.slice(0, 5).map((post) => {
            const media = post.attachments?.find(isImage);
            return (
              <button
                key={post._id}
                onClick={() => router.push("/crm/feeds")}
                className="w-full text-left flex gap-3 rounded-2xl border border-border/30 bg-background/40 p-3 hover:border-emerald-500/30 hover:bg-emerald-500/4 transition-all"
              >
                <Avatar className="size-9 shrink-0 ring-1 ring-border/40">
                  <AvatarImage src={post.authorAvatar} />
                  <AvatarFallback className="bg-emerald-600 text-white text-[10px] font-bold">
                    {ini(post.authorName)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold truncate">
                      {post.authorName}
                    </span>
                    <span className="text-[10px] text-muted-foreground/50">
                      {timeAgo(post.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-foreground/70 line-clamp-2 leading-relaxed">
                    {stripMentions(post.content)}
                  </p>
                  <div className="mt-1.5 flex items-center gap-3 text-[10px] font-medium text-muted-foreground/60">
                    <span className="flex items-center gap-1">
                      <Heart className="size-3" /> {reactions[post._id] ?? 0}
                    </span>
                    <span className="flex items-center gap-1">
                      <MessageCircle className="size-3" />{" "}
                      {post.commentCount ?? 0}
                    </span>
                  </div>
                </div>
                {media && (
                  <div className="size-14 shrink-0 overflow-hidden rounded-xl border border-border/40 bg-muted/20">
                    <img
                      src={media.thumbnailUrl || media.url}
                      alt=""
                      className="size-full object-cover"
                    />
                  </div>
                )}
              </button>
            );
          })}
          {posts.length >= 5 && (
            <button
              onClick={() => router.push("/crm/feeds")}
              className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border border-border/30 bg-background/40 py-2.5 text-[11px] font-bold text-muted-foreground/70 hover:border-emerald-500/30 hover:text-emerald-600 transition-colors"
            >
              View all posts in Feeds
              <ArrowRight className="size-3" />
            </button>
          )}
        </div>
      )}
    </Panel>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
 * Calendar Summary — user's items for the next 30 days (real, via useCalendar)
 * ──────────────────────────────────────────────────────────────────────────── */

const CAL_TYPE_DOT: Record<string, string> = {
  event: "bg-emerald-400",
  meeting: "bg-cyan-400",
  task: "bg-amber-400",
  reminder: "bg-violet-400",
  appointment: "bg-teal-300",
};

function CalendarSummary() {
  const router = useRouter();
  const now = React.useMemo(() => zonedNow(), []);
  const wallStart = React.useMemo(() => startOfDay(now), [now]);
  const wallEnd = React.useMemo(() => addDays(wallStart, 30), [wallStart]);

  const { items, loading } = useCalendar(
    fromZoned(wallStart),
    fromZoned(wallEnd),
  );

  const { today, upcoming, next } = React.useMemo(() => {
    const occ = expandOccurrences(items || [], wallStart, wallEnd).sort(
      (a, b) => a.start.getTime() - b.start.getTime(),
    );
    const nowT = now.getTime();
    const todayList = occ.filter((o) => sameDay(o.start, now));
    const upcomingList = occ.filter(
      (o) => o.start.getTime() > nowT && !sameDay(o.start, now),
    );
    const nextEvent = occ.find((o) => o.start.getTime() > nowT) || null;
    return { today: todayList, upcoming: upcomingList, next: nextEvent };
  }, [items, wallStart, wallEnd, now]);

  return (
    <Panel
      title="My Calendar"
      icon={CalendarDays}
      accent="text-cyan-500"
      action="View More"
      onAction={() => router.push("/crm/suprah-calendar")}
    >
      {loading ? (
        <PanelSkeleton rows={4} />
      ) : (
        <div className="space-y-4">
          {next ? (
            <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/6 p-3.5">
              <p className="text-[9px] font-black uppercase tracking-widest text-cyan-500/70 mb-1">
                Next up
              </p>
              <p className="text-sm font-bold truncate">{next.item.title}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {sameDay(next.start, now)
                  ? "Today"
                  : next.start.toLocaleDateString([], {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })}
                {" · "}
                {next.item.allDay ? "All day" : fmtTime(next.start)}
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground/60 text-center py-2">
              Nothing scheduled soon.
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            {[
              { label: "Today", value: today.length, tone: "text-emerald-500" },
              {
                label: "Upcoming",
                value: upcoming.length,
                tone: "text-cyan-500",
              },
            ].map((c) => (
              <StatTile
                key={c.label}
                label={c.label}
                value={c.value}
                tone={c.tone}
              />
            ))}
          </div>

          {today.length > 0 && (
            <div className="space-y-1.5">
              {today.slice(0, 3).map((o, i) => (
                <div
                  key={`${o.item.id}-${i}`}
                  className="flex items-center gap-2.5 text-xs"
                >
                  <span
                    className={`size-2 rounded-full shrink-0 ${CAL_TYPE_DOT[o.item.type] ?? "bg-muted-foreground"}`}
                  />
                  <span className="font-mono text-[10px] tabular-nums text-muted-foreground/70 w-14 shrink-0">
                    {o.item.allDay ? "All day" : fmtTime(o.start)}
                  </span>
                  <span className="truncate font-medium text-foreground/80">
                    {o.item.title}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
 * Leads summary
 * ──────────────────────────────────────────────────────────────────────────── */

function LeadsSummary() {
  const router = useRouter();
  const [stats, setStats] = React.useState<{
    new: number;
    followUp: number;
    total: number;
  } | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const controller = new AbortController();
    apiClient
      .get("/api/leads", { params: { limit: 50 }, signal: controller.signal })
      .then((res) => {
        const d = res.data?.data || res.data || {};
        const list: any[] = Array.isArray(d.leads)
          ? d.leads
          : Array.isArray(d)
            ? d
            : [];
        setStats({
          new: list.filter((l) => (l.status || "").toLowerCase() === "new")
            .length,
          followUp: list.filter((l) =>
            (l.status || "").toLowerCase().includes("follow"),
          ).length,
          total: d.total ?? list.length,
        });
      })
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  return (
    <Panel
      title="Leads"
      icon={Target}
      accent="text-primary"
      action="View More"
      onAction={() => router.push("/crm/leads")}
    >
      {loading ? (
        <PanelSkeleton rows={2} />
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: "New", value: stats?.new ?? 0, tone: "text-emerald-500" },
            {
              label: "Follow-up",
              value: stats?.followUp ?? 0,
              tone: "text-amber-500",
            },
            {
              label: "Total",
              value: stats?.total ?? 0,
              tone: "text-foreground",
            },
          ].map((c) => (
            <StatTile
              key={c.label}
              label={c.label}
              value={c.value}
              tone={c.tone}
            />
          ))}
        </div>
      )}
    </Panel>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
 * Team Pulse snapshot — who's online right now
 * ──────────────────────────────────────────────────────────────────────────── */

function TeamPulseSnapshot() {
  const router = useRouter();
  const { data: members = [], isLoading } = useTeamMembers();

  const online = members.filter((m) => m.onlineStatus === "online");
  const activeCount = members.filter(
    (m) => m.onlineStatus !== "offline",
  ).length;
  const offlineCount = members.length - activeCount;
  const shown = online.slice(0, 6);
  const extra = online.length - shown.length;

  return (
    <Panel
      title="Team Pulse"
      icon={Activity}
      accent="text-primary"
      action="Open Team Pulse"
      onAction={() => router.push("/team-pulse")}
    >
      {isLoading ? (
        <PanelSkeleton rows={2} />
      ) : members.length === 0 ? (
        <p className="text-xs text-muted-foreground/60 text-center py-6">
          No teammates yet.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {[
              {
                label: "Online",
                value: online.length,
                tone: "text-emerald-500",
              },
              { label: "Active", value: activeCount, tone: "text-primary" },
              {
                label: "Offline",
                value: offlineCount,
                tone: "text-muted-foreground/60",
              },
            ].map((c) => (
              <StatTile
                key={c.label}
                label={c.label}
                value={c.value}
                tone={c.tone}
              />
            ))}
          </div>

          {online.length > 0 ? (
            <button
              onClick={() => router.push("/team-pulse?tab=team")}
              className="flex w-full items-center gap-3 rounded-2xl border border-border/30 bg-background/40 p-2.5 hover:border-emerald-500/30 hover:bg-emerald-500/4 transition-all text-left"
            >
              <div className="flex -space-x-2 shrink-0">
                {shown.map((m) => (
                  <Avatar key={m._id} className="size-7 ring-2 ring-card">
                    <AvatarImage src={m.avatar} />
                    <AvatarFallback className="bg-emerald-600 text-white text-[9px] font-bold">
                      {ini(m.name)}
                    </AvatarFallback>
                  </Avatar>
                ))}
                {extra > 0 && (
                  <div className="flex size-7 items-center justify-center rounded-full bg-muted ring-2 ring-card text-[9px] font-black text-muted-foreground">
                    +{extra}
                  </div>
                )}
              </div>
              <span className="text-[11px] font-medium text-muted-foreground/70 truncate">
                {online.length} {online.length === 1 ? "person" : "people"}{" "}
                online now
              </span>
            </button>
          ) : (
            <p className="text-xs text-muted-foreground/50 text-center py-2">
              Nobody's online right now.
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
 * Reviews summary
 * ──────────────────────────────────────────────────────────────────────────── */

function ReviewsSummary() {
  const router = useRouter();
  const [data, setData] = React.useState<{
    avg: number;
    total: number;
    pending: number;
  } | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const controller = new AbortController();
    apiClient
      .get("/api/crm/reviews", {
        params: { page: 1, source: "all", sort: "newest" },
        signal: controller.signal,
      })
      .then((res) => {
        const d = res.data?.data || res.data || {};
        const summary = d.summary || {};
        const list: any[] = d.reviews || [];
        setData({
          avg: summary.averageRating ?? 0,
          total: summary.totalReviews ?? list.length,
          pending: list.filter((r) => !r.response).length,
        });
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  return (
    <Panel
      title="Reviews"
      icon={Star}
      accent="text-amber-500"
      action="View More"
      onAction={() => router.push("/crm/reviews")}
    >
      {loading ? (
        <PanelSkeleton rows={2} />
      ) : (
        <div className="space-y-3">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black tabular-nums text-amber-500">
              {(data?.avg ?? 0).toFixed(1)}
            </span>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`size-3.5 ${n <= Math.round(data?.avg ?? 0) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/25"}`}
                />
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <StatTile label="Total" value={data?.total ?? 0} />
            <StatTile
              label="Needs reply"
              value={data?.pending ?? 0}
              tone="text-rose-500"
            />
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
 * Aftermarket summary
 * ──────────────────────────────────────────────────────────────────────────── */

function AftermarketSummary() {
  const router = useRouter();
  const [stats, setStats] = React.useState<{
    total: number;
    live: number;
    quote: number;
  } | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const controller = new AbortController();
    apiClient
      .get("/api/crm/aftermarket", {
        params: { limit: 100 },
        signal: controller.signal,
      })
      .then((res) => {
        const list: any[] = res.data?.data?.products || [];
        setStats({
          total: list.length,
          live: list.filter((p) => p.isActive).length,
          quote: list.filter((p) => p.price == null).length,
        });
      })
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  return (
    <Panel
      title="Aftermarket"
      icon={Package}
      accent="text-violet-500"
      action="View More"
      onAction={() => router.push("/crm/aftermarket")}
    >
      {loading ? (
        <PanelSkeleton rows={2} />
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {[
            {
              label: "Products",
              value: stats?.total ?? 0,
              tone: "text-foreground",
            },
            {
              label: "Live",
              value: stats?.live ?? 0,
              tone: "text-emerald-500",
            },
            {
              label: "Quote",
              value: stats?.quote ?? 0,
              tone: "text-violet-500",
            },
          ].map((c) => (
            <StatTile
              key={c.label}
              label={c.label}
              value={c.value}
              tone={c.tone}
            />
          ))}
        </div>
      )}
    </Panel>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
 * Dashboard
 * ──────────────────────────────────────────────────────────────────────────── */

// Dashboard hierarchy grids. Grouping cards by purpose keeps each row
// visually coherent instead of forcing unrelated widgets into one 3×3 wall.
const THREE_CARD_GRID =
  "grid items-stretch gap-3 sm:gap-4 lg:gap-5 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3";
const FOUR_CARD_GRID =
  "grid items-stretch gap-3 sm:gap-4 lg:gap-5 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4";
const TWO_CARD_GRID =
  "grid items-stretch gap-3 sm:gap-4 lg:gap-5 grid-cols-1 lg:grid-cols-2";

export default function Dashboard() {
  const router = useRouter();
  const pathname = usePathname();
  // Native iOS app: show only the v1 features in the quick-nav pill row.
  const isNativeApp = useIsNativeApp();
  const quickNav = React.useMemo(
    () => (isNativeApp ? filterNavForNativeApp(QUICK_NAV) : QUICK_NAV),
    [isNativeApp],
  );
  const { user: rawUser } = useAuthActions();
  const firstName = ((rawUser as any)?.fullName || "").split(" ")[0] || "there";
  const isLotTech = isMobileMonitoringDept(
    (rawUser as any)?.personalInfo?.department,
  );
  const isAdmin = ["admin", "super_admin"].includes((rawUser as any)?.role);
  const {
    isSupported: pushSupported,
    isSubscribed: pushSubscribed,
    isLoading: pushLoading,
    subscribe: pushSubscribe,
  } = useWebPush();
  const [pushDismissed, setPushDismissed] = React.useState(false);
  React.useEffect(() => {
    if (sessionStorage.getItem("push_admin_dismissed")) setPushDismissed(true);
  }, []);
  const [currentTime, setCurrentTime] = React.useState(new Date());
  const [revenuePeriod, setRevenuePeriod] = React.useState<string>("1Y");
  const xmas = useChristmasEffects();
  // Dec 24–25 (Denver) says "Merry Christmas"; the rest of the window says
  // "Happy Holidays".
  const denverMonthDay = currentTime.toLocaleDateString("en-US", {
    month: "numeric",
    day: "numeric",
    timeZone: "America/Denver",
  });
  const holidayLabel =
    denverMonthDay === "12/24" || denverMonthDay === "12/25"
      ? "Merry Christmas"
      : "Happy Holidays";

  const { data: metrics, isLoading, error } = useDashboardStats(revenuePeriod);

  React.useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-full p-4">
        <div className="text-center p-8 border border-destructive/20 bg-destructive/5 rounded-3xl backdrop-blur-sm max-w-sm w-full">
          <p className="text-destructive font-black tracking-tight text-lg mb-2">
            System Down
          </p>
          <p className="text-muted-foreground text-sm mb-6">
            Metrics failed to load. Check your connection and try again.
          </p>
          <Button
            variant="outline"
            className="border-destructive/20 hover:bg-destructive/10"
            onClick={() => window.location.reload()}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-scope relative w-full max-w-none min-w-0 overflow-x-clip p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 min-h-full pb-24 md:pb-12 animate-in fade-in duration-500">
      {/* ── Digital backdrop: subtle grid + ambient glow ── */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[linear-gradient(to_right,rgba(120,120,120,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(120,120,120,0.05)_1px,transparent_1px)] bg-size-[48px_48px] mask-[radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent_80%)]" />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(700px_circle_at_15%_-5%,rgba(16,185,129,0.06),transparent_55%),radial-gradient(600px_circle_at_85%_0%,rgba(34,211,238,0.04),transparent_55%)]" />

      {/* ── Header banner with embedded compact Spotify ── */}
      <div
        className={`relative rounded-3xl border border-border/40 bg-card/40 px-4 py-5 backdrop-blur-xl sm:px-7 sm:py-6 ${
          xmas.enabled ? "pt-9 sm:pt-10" : ""
        }`}
      >
        {/* 🎄 settled snow on the banner's top edge */}
        <SnowCap className="inset-x-8 -top-2 w-[calc(100%-4rem)]" />
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
          {/* 🎄 string lights hanging just under the snow */}
          <ChristmasLights count={22} className="absolute inset-x-6 top-2.5" />
          <div className="absolute -right-20 -top-24 size-64 rounded-full bg-emerald-500/10 blur-3xl" />
          <div className="absolute -left-16 -bottom-20 size-56 rounded-full bg-green-500/8 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-emerald-400/50 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center gap-x-6 gap-y-4">
          {/* Greeting */}
          <div className="min-w-0 flex-2 basis-76">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="border-emerald-500/25 bg-emerald-500/8 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-emerald-500"
              >
                Suprah.AI
              </Badge>
              <span className="flex items-center gap-1.5">
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-400/70" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-green-500" />
                </span>
                <span className="text-[9px] font-black uppercase tracking-widest text-green-500">
                  Live
                </span>
              </span>
              {xmas.enabled && (
                <Badge
                  variant="outline"
                  className="gap-1 border-rose-500/25 bg-rose-500/8 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-rose-500"
                >
                  <TreePine className="size-3 text-emerald-500" />
                  {holidayLabel}
                </Badge>
              )}
              <div className="size-1 shrink-0 rounded-full bg-border" />
              <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                <Clock className="size-3 shrink-0" />
                <span className="whitespace-nowrap">
                  {currentTime.toLocaleDateString("en-US", {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    timeZone: "America/Denver",
                  })}
                </span>
                <span className="whitespace-nowrap font-black tabular-nums text-primary/70">
                  {currentTime.toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "America/Denver",
                  })}
                  <span className="ml-0.5 text-[8px] font-bold text-muted-foreground/50">
                    {denverTzAbbr(currentTime)}
                  </span>
                </span>
              </span>
            </div>
            <h1 className="text-xl font-black tracking-tight text-foreground sm:text-3xl lg:text-4xl">
              Welcome to{" "}
              <span className="bg-linear-to-r from-green-400 to-emerald-400 bg-clip-text text-transparent drop-shadow-[0_0_18px_rgba(34,197,94,0.25)]">
                Suprah.AI
              </span>
            </h1>
            <p className="mt-1 text-xs font-medium text-muted-foreground/70 sm:text-sm">
              {greeting(currentTime)}, {firstName}. Here's your intelligent workspace.
            </p>
          </div>

          <div className="hidden lg:block h-16 w-px shrink-0 self-center bg-linear-to-b from-transparent via-border/50 to-transparent" />

          {/* Embedded compact Spotify */}
          <div className="min-w-0 flex-1 basis-[16rem]">
            <YouTubeMusicPanel compact bare />
          </div>
        </div>
      </div>

      <SalesFinanceLeaderboard />

      {/* ── Social strip: Stories + Notes ── */}
      <StoriesRail me={rawUser} />

      {/* ── Alerts (conditional) ── */}
      {isLotTech && (
        <button
          onClick={() => router.push("/crm/timeproof-clock")}
          className="group w-full flex items-center gap-4 px-5 py-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/8 hover:bg-emerald-500/12 active:scale-[0.99] transition-all text-left"
        >
          <div className="h-11 w-11 rounded-xl bg-emerald-600/15 flex items-center justify-center shrink-0 group-hover:bg-emerald-600/20 transition-colors">
            <Clock className="h-5 w-5 text-emerald-500" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-black tracking-tight text-foreground">
              Timeproof Clock
            </p>
            <p className="text-[11px] text-muted-foreground/60 font-medium mt-0.5">
              Clock in, track your shift, share your location
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-emerald-500/60 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>
      )}

      {isAdmin &&
        pushSupported &&
        !pushSubscribed &&
        !pushLoading &&
        !pushDismissed && (
          <div className="flex items-start gap-4 px-5 py-4 rounded-2xl border border-amber-500/25 bg-amber-500/8">
            <div className="h-11 w-11 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
              <Bell className="h-5 w-5 text-amber-500" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-black tracking-tight text-foreground">
                Enable Admin Alerts
              </p>
              <p className="text-[11px] text-muted-foreground/60 font-medium mt-0.5">
                Get push notifications for Lot Tech clock-in, clock-out, and
                location events — even on lock screen.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 mt-0.5">
              <button
                onClick={() => pushSubscribe()}
                className="text-xs font-bold px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white transition-colors active:scale-95"
              >
                Enable
              </button>
              <button
                onClick={() => {
                  setPushDismissed(true);
                  sessionStorage.setItem("push_admin_dismissed", "1");
                }}
                className="p-1.5 rounded-lg text-muted-foreground/40 hover:text-muted-foreground/70 hover:bg-muted/40 transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

      {/* ── Mobile quick nav ── */}
      <div className="flex md:hidden gap-1.5 overflow-x-auto no-scrollbar -mx-3 sm:mx-0 px-3 sm:px-0">
        {quickNav.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <button
              key={item.href + item.label}
              onClick={() => router.push(item.href)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full border whitespace-nowrap shrink-0 text-[10px] font-black uppercase tracking-wide transition-all active:scale-95 ${
                active
                  ? "bg-primary/10 border-primary/30 text-primary"
                  : "border-border/40 bg-card/40 text-muted-foreground hover:bg-primary/10 hover:border-primary/30 hover:text-primary"
              }`}
            >
              <item.icon className="size-3 shrink-0" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ── Zone: Feed & Voice — primary content, matching the original dashboard flow ── */}
      <section className="space-y-3 sm:space-y-4">
        <SectionLabel icon={Rss} tone="emerald">
          Feed &amp; Voice
        </SectionLabel>
        <LatestPosts />
        <YapLineWidget />
      </section>

      {/* ── Zone: Recognition — Employee of the Month ── */}
      <section className="space-y-3 sm:space-y-4">
        <SectionLabel icon={Star} tone="amber">
          Recognition
        </SectionLabel>
        <EmployeeOfMonthPanel />
      </section>

      {/* ── Zone: Today — immediate personal actions ── */}
      <section className="space-y-3 sm:space-y-4">
        <SectionLabel icon={CalendarDays} tone="cyan">
          Today
        </SectionLabel>
        <div className={THREE_CARD_GRID}>
          <CalendarSummary />
          <MyTasksSummary />
          <MyClockStatus />
        </div>
      </section>

      {/* ── Zone: Business overview — compact dealership health ── */}
      <section className="space-y-3 sm:space-y-4">
        <SectionLabel icon={LayoutDashboard} tone="emerald">
          Business Overview
        </SectionLabel>
        <div className={FOUR_CARD_GRID}>
          <LeadsSummary />
          <InventorySnapshot />
          <ReviewsSummary />
          <AftermarketSummary />
        </div>
      </section>

      {/* ── Zone: Team availability ── */}
      <section className="space-y-3 sm:space-y-4">
        <SectionLabel icon={Users} tone="violet">
          Team
        </SectionLabel>
        <TeamShiftsWidget />
        <div className={TWO_CARD_GRID}>
          <TeamPulseSnapshot />
          <WhoIsOut />
        </div>
      </section>

      {/* ── Zone: Operations — driver/load information is no longer duplicated ── */}
      <section className="space-y-3 sm:space-y-4">
        <SectionLabel icon={Truck} tone="amber">
          Operations
        </SectionLabel>
        <div className={TWO_CARD_GRID}>
          <Panel
            title="Driver Status"
            icon={Truck}
            accent="text-emerald-500"
            action="Driver Tracker"
            onAction={() => router.push("/driver-tracker")}
          >
            <LogisticsMonitor
              data={metrics?.logistics}
              isLoading={isLoading}
              mode="drivers"
              embedded
            />
          </Panel>

          <Panel
            title="Load Status"
            icon={Package}
            accent="text-cyan-500"
            action="Transportation"
            onAction={() => router.push("/transportation")}
          >
            <LogisticsMonitor
              data={metrics?.logistics}
              isLoading={isLoading}
              mode="loads"
              embedded
            />
          </Panel>
        </div>
      </section>

      {/* ── Zone: Performance ── */}
      <section className="space-y-3 sm:space-y-4">
        <SectionLabel icon={Activity} tone="emerald">
          Performance
        </SectionLabel>
        <div className="min-w-0 max-w-full overflow-x-auto">
          <RevenueIntelligence
            trajectory={metrics?.revenueTrajectory || []}
            livePayments={metrics?.livePayments || []}
            period={revenuePeriod}
            onPeriodChange={setRevenuePeriod}
            isLoading={isLoading}
          />
        </div>
      </section>
    </div>
  );
}