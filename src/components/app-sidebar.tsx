"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Radar,
  Car,
  ChevronRight,
  ClipboardList,
  Clock,
  FolderKanban,
  HeartHandshake,
  LayoutDashboard,
  Mail,
  MessageSquare,
  MessagesSquare,
  RadioTower,
  Settings,
  Truck,
  User,
  CreditCard,
  Users,
  Wrench,
  MapPin,
  Gift,
  Wallet,
  PlusSquare,
  Rss,
  CalendarDays,
  Megaphone,
  GitCommitHorizontal,
  Crown,
  Video, // ➕ SUPRAH MEET
  Snowflake,
  Handshake, // ➕ DEAL DESK
  CarFront, // ➕ VEHICLE TRANSFERS
  FileText,
  CalendarOff,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { useUser, useAuthActions } from "@/providers/AuthProvider";
import { useOrg } from "@/hooks/useOrg";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useProfileContext } from "@/context/ProfileContext";
import { resolveImageUrl, cn } from "@/lib/utils";
import { isSupraSpaceInstalled } from "@/lib/supraspace-install";
// Native iOS app — sidebar sections are filtered to the v1 feature scope.
import { filterNavForNativeApp } from "@/lib/native-app";
import { useIsNativeApp } from "@/components/mobile/useIsNativeApp";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  LogOut,
  User as UserIcon,
  Settings as SettingsIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useSupraSpaceMessenger } from "@/context/SupraSpaceMessengerContext";
import { useProjectNotifications } from "@/context/ProjectNotificationContext";
import { useCalendarNotifications } from "@/context/CalendarNotificationContext";
import { useWhatsNew } from "@/context/WhatsNewContext";
import { useFeedBadge } from "@/lib/feed-notification-store";
import { useDispatchChatUnread } from "@/hooks/useDispatchChatUnread";
// Suprah YapLine — live PTT session count. Singleton useSyncExternalStore
// store (no provider needed), same pattern as the Feeds badge below.
import { useYapLineActiveCount } from "@/lib/yapline-store";
// ➕ MEET BADGE — count of the user's meetings scheduled for today (MDT).
import { useMeetTodayCount } from "@/hooks/useMeetTodayCount";
import { useNotifications } from "@/context/NotificationContext";
// ➕ DEAL DESK — live "needs me" count + the global 5-minute offer popup/toasts.
import { useDealDeskBadge } from "@/lib/deal-desk/hooks";
import { useMyDocumentsBadge } from "@/hooks/useMyDocumentsBadge";
import { usePendingTimeOffBadge } from "@/hooks/usePendingTimeOffBadge";
import { useOneRoomAccess } from "@/lib/one-room";
import { DealDeskLive } from "@/components/deal-desk/DealDeskLive";
// 🎄 Holiday layer — ornaments + holly on the header, sparkles + sleigh in the
// background, and the on/off toggle in the user menu.
import {
  SidebarFestiveAmbient,
  SidebarFestiveHeader,
  useChristmasEffects,
} from "@/components/seasonal";
import { isLocatorNotification } from "@/components/notifications/notification-utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type SidebarNavItem = {
  title: string;
  url: string;
  icon: LucideIcon;
  isNew?: boolean;
};

const ONE_ROOM_URL = "/crm/one-room";
const SUPRASPACE_EMBEDDED_HREF = "/crm/supra-space";
const SUPRASPACE_SUBDOMAIN_URL = "https://space.suprah-app.com/";

function isMobileSupraSpaceHandoffDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const mobileUa = /Android|iPhone|iPad|iPod/i.test(ua) || iPadOS;
  return mobileUa || window.matchMedia("(max-width: 767px)").matches;
}

const data = {
  // Core workspace — the day-to-day CRM surfaces.
  navMain: [
    {
      title: "Dashboard",
      url: "/",
      icon: LayoutDashboard,
    },
    {
      title: "CRM",
      url: "/crm",
      icon: Users,
    },
    // ➕ DEAL DESK — AI Deal Builder, Supra New Deal channel, Deal Queue, F&I rotation.
    {
      title: "Deal Desk",
      url: "/crm/deal-desk",
      icon: Handshake,
      isNew: true,
    },
    // ➕ VEHICLE TRANSFERS — lot "order line": request a car, lot techs pull the next one.
    {
      title: "Vehicle Transfers",
      url: "/crm/transfers",
      icon: CarFront,
      isNew: true,
    },
    // One chat per customer for the CRM, Lot Techs and Deal Desk. Only shown to people who can enter.
    {
      title: "One Room",
      url: ONE_ROOM_URL,
      icon: MessagesSquare,
      isNew: true,
    },
    {
      title: "Timeproof Clock",
      url: "/crm/timeproof-clock",
      icon: Clock,
    },
    {
      title: "Team Pulse",
      url: "/team-pulse",
      icon: Activity,
    },
    {
      title: "Team Engagement",
      url: "/crm/hr",
      icon: HeartHandshake,
    },
    {
      title: "My Documents",
      url: "/crm/my-documents",
      icon: FileText,
    },
    {
      title: "Time Off",
      url: "/crm/time-off",
      icon: CalendarOff,
    },
  ] satisfies SidebarNavItem[],

  // Apps — feature modules the team opens as standalone tools.
  apps: [
    {
      title: "Suprah Calendar",
      url: "/crm/suprah-calendar",
      icon: CalendarDays,
    },
    {
      title: "Suprah Space",
      url: "/crm/supra-space",
      icon: MessageSquare,
    },
    // ➕ MEET BADGE — isNew removed: the live today-count badge below
    // replaces the static "New" tag on this item.
    {
      title: "Suprah Meet",
      url: "/crm/suprah-meet",
      icon: Video,
    },
    {
      title: "Suprah YapLine",
      url: "/crm/yapline",
      icon: RadioTower,
      isNew: true,
    },
    {
      title: "Suprah One Desk",
      url: "/crm/suprah-mail",
      icon: Mail,
      isNew: true,
    },
    {
      title: "Feeds",
      url: "/crm/feeds",
      icon: Rss,
    },
    {
      title: "Conversations",
      url: "/crm/conversations",
      icon: PlusSquare,
    },
    {
      title: "Project Management",
      url: "/project",
      icon: FolderKanban,
    },
  ] satisfies SidebarNavItem[],

  // Services — operational / logistics + money movement.
  services: [
    {
      title: "All Inventory",
      url: "/inventory",
      icon: Car,
    },
    {
      title: "Transportation",
      url: "/transportation",
      icon: Truck,
    },
    {
      title: "Suprah Radar",
      url: "/suprah-radar",
      icon: Radar,
      isNew: true,
    },
    {
      title: "Driver Tracker",
      url: "/driver-tracker",
      icon: User,
    },
    {
      title: "SuprahPay",
      url: "/billing",
      icon: CreditCard,
    },
    {
      title: "Reports",
      url: "/reports",
      icon: ClipboardList,
    },
  ] satisfies SidebarNavItem[],

  // Platform — global announcements and repository activity, visible to every org.
  platform: [
    {
      title: "What's New",
      url: "/whats-new",
      icon: Megaphone,
    },
    {
      title: "Repo Update",
      url: "/repo-updates",
      icon: GitCommitHorizontal,
    },
  ] satisfies SidebarNavItem[],

  premium: [
    {
      title: "Subscription",
      url: "/subscription",
      icon: Crown,
      isNew: true,
    },
  ] satisfies SidebarNavItem[],

  account: [
    {
      title: "Profile",
      url: "/profile",
      icon: User,
    },
    {
      title: "Settings",
      url: "/settings",
      icon: Settings,
    },
  ] satisfies SidebarNavItem[],
};

const customerData = {
  navMain: [
    {
      title: "My Garage",
      url: "/dashboard/garage",
      icon: Wrench,
    },
    {
      title: "Service Network",
      url: "/dashboard/network",
      icon: MapPin,
    },
    {
      title: "Refer & Earn",
      url: "/dashboard/referrals",
      icon: Gift,
    },
    {
      title: "Digital Wallet",
      url: "/dashboard/wallet",
      icon: Wallet,
    },
  ] satisfies SidebarNavItem[],
};

// Shared button styling for nav rows: subtle primary tint + glow when active,
// a small lift on hover. All tokens are theme-native.
const navItemClass =
  "group/item relative transition-all duration-200 hover:translate-x-0.5 " +
  "data-[active=true]:bg-primary/10 data-[active=true]:text-primary " +
  "data-[active=true]:font-medium data-[active=true]:shadow-sm data-[active=true]:shadow-primary/10";

// Signature element: a glowing rail indicator on the active row.
function ActiveStrip() {
  return (
    <span className="pointer-events-none absolute left-0 top-1/2 h-5 w-0.75 -translate-y-1/2 rounded-full bg-linear-to-b from-primary to-primary/40 shadow-md shadow-primary/50 group-data-[collapsible=icon]:hidden" />
  );
}

// Section label with a small digital tick; hidden when collapsed to icons.
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-4 flex items-center gap-2 px-4 py-2 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70 group-data-[collapsible=icon]:hidden">
      <span className="h-px w-3 bg-linear-to-r from-primary/60 to-transparent" />
      {children}
    </div>
  );
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  const router = useRouter();
  const { setOpenMobile } = useSidebar();
  const { user } = useUser();
  const { signOut } = useAuthActions();
  const [logoutOpen, setLogoutOpen] = React.useState(false);
  const xmas = useChristmasEffects();

  const { isCustomer } = useOrg();
  const { avatarUrl } = useProfileContext();
  const { totalUnread } = useSupraSpaceMessenger();
  const [handoffSupraSpaceToPwa, setHandoffSupraSpaceToPwa] = React.useState(false);
  React.useEffect(() => {
    setHandoffSupraSpaceToPwa(isMobileSupraSpaceHandoffDevice() && isSupraSpaceInstalled());
  }, []);
  const { unreadCount: pmUnread } = useProjectNotifications();
  const { badgeCount: calendarUnread } = useCalendarNotifications();
  const { unreadCount: whatsNewUnread } = useWhatsNew();
  // Feeds badge — singleton useSyncExternalStore store (no provider needed).
  // total = unseen posts since last visit + unread mentions/comments/@all.
  const feedBadge = useFeedBadge();
  // YapLine badge — count of live PTT sessions in the user's conversations.
  // Singleton useSyncExternalStore store, same pattern as the Feeds badge.
  const yapLive = useYapLineActiveCount();
  // ➕ MEET BADGE — the user's meetings scheduled for today (MDT); polls the
  // visibility-scoped meetings list every 60s.
  const meetToday = useMeetTodayCount();
  // Locator badge — geofence/shift alerts admins asked to keep visible from the
  // sidebar, not just buried in the general bell. Red (not the usual emerald/blue)
  // since these are the "something needs attention" alerts, distinct from the
  // informational badges above.
  const { notifications: allNotifications } = useNotifications();
  const dispatchChatEnabled = ["employee", "admin", "super_admin"].includes(
    String(user?.role ?? ""),
  );
  const { unreadTotal: driverTrackerUnread } = useDispatchChatUnread({
    enabled: dispatchChatEnabled,
  });

  // ➕ DEAL DESK — deals that need this user right now (offers, pickups, needs-info).
  const dealDeskNeedsMe = useDealDeskBadge(!isCustomer);
  const myDocumentsPending = useMyDocumentsBadge(!isCustomer);
  const pendingTimeOff = usePendingTimeOffBadge(!isCustomer);

  const locatorUnread = React.useMemo(
    () => allNotifications.filter((n) => !n.isRead && isLocatorNotification(n)).length,
    [allNotifications],
  );

  const oneRoom = useOneRoomAccess(!isCustomer).data?.features.length;
  const activeNavMain: SidebarNavItem[] = React.useMemo(
    () => (isCustomer ? customerData.navMain : data.navMain.filter((item) => oneRoom || item.url !== ONE_ROOM_URL)),
    [isCustomer, oneRoom],
  );

  // Native iOS app: only the v1-scoped items appear in the sidebar/drawer.
  // isNativeApp is false on the website and during SSR, so web is unchanged.
  const isNativeApp = useIsNativeApp();
  const navMainItems = React.useMemo(
    () => (isNativeApp ? filterNavForNativeApp(activeNavMain) : activeNavMain),
    [isNativeApp, activeNavMain],
  );
  const appsItems = React.useMemo(
    () => (isNativeApp ? filterNavForNativeApp(data.apps) : data.apps),
    [isNativeApp],
  );
  const servicesItems = React.useMemo(
    () => (isNativeApp ? filterNavForNativeApp(data.services) : data.services),
    [isNativeApp],
  );
  const platformItems = React.useMemo(
    () => (isNativeApp ? filterNavForNativeApp(data.platform) : data.platform),
    [isNativeApp],
  );
  const premiumItems = React.useMemo(
    () => (isNativeApp ? filterNavForNativeApp(data.premium) : data.premium),
    [isNativeApp],
  );

  const closeMobileSidebar = React.useCallback(() => {
    // Mobile Sidebar is rendered as a controlled Radix Sheet. Closing its
    // openMobile state also removes the backdrop/focus trap/scroll lock.
    // This state is separate from the desktop collapsed/expanded state, so
    // desktop sidebar behavior is not changed.
    setOpenMobile(false);
  }, [setOpenMobile]);

  // Route-change fallback: if navigation is started programmatically or a
  // child Link completes before its click handler is observed, make sure the
  // mobile Sheet cannot survive into the destination module.
  React.useEffect(() => {
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);

  React.useEffect(() => {
    router.prefetch("/profile");
    router.prefetch("/settings");
  }, [router]);

  return (
    <Sidebar variant="inset" collapsible="icon" className="isolate overflow-hidden border-r bg-sidebar" {...props}>
      {/* Greenish digital ambient — animated, reduced-motion aware */}
      <style>{`
        @keyframes green-float   { 0%,100% { transform: translate(0,0); } 50% { transform: translate(8px,-12px); } }
        @keyframes green-float-2 { 0%,100% { transform: translate(0,0); } 50% { transform: translate(-10px,10px); } }
        @keyframes green-pulse   { 0%,100% { opacity: .025; } 50% { opacity: .055; } }
        @keyframes digital-scan  { 0% { transform: translateY(-25%); opacity: 0; } 12% { opacity: 1; } 88% { opacity: 1; } 100% { transform: translateY(125%); opacity: 0; } }
        @keyframes grid-drift    { 0% { background-position: 0 0, 0 0; } 100% { background-position: 24px 24px, 24px 24px; } }
        @keyframes data-fall     { 0% { transform: translateY(-6rem); opacity: 0; } 8% { opacity: .22; } 92% { opacity: .22; } 100% { transform: translateY(120vh); opacity: 0; } }
        @keyframes ring-spin     { to { transform: rotate(360deg); } }
        @keyframes hud-flicker   { 0%,100% { opacity: .12; } 45% { opacity: .22; } 55% { opacity: .10; } }
        .green-glow-a      { animation: green-float 14s ease-in-out infinite, green-pulse 8s ease-in-out infinite; }
        .green-glow-b      { animation: green-float-2 16s ease-in-out infinite, green-pulse 10s ease-in-out infinite; }
        .digital-scan-line { animation: digital-scan 7s linear infinite; }
        .grid-drift        { animation: grid-drift 22s linear infinite; }
        .data-stream       { animation: data-fall 7s linear infinite; }
        .hud-corner        { animation: hud-flicker 4s ease-in-out infinite; }
        .logo-ring         { animation: ring-spin 18s linear infinite; }
        @media (prefers-reduced-motion: reduce) {
          .green-glow-a, .green-glow-b, .digital-scan-line,
          .grid-drift, .data-stream, .hud-corner, .logo-ring { animation: none; }
        }
      `}</style>

      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden opacity-60 dark:opacity-80">
        {/* soft green cast over the entire sidebar */}
        <div className="absolute inset-0 bg-linear-to-br from-emerald-500/2.5 via-transparent to-emerald-500/[0.035] dark:from-emerald-500/[0.035] dark:via-emerald-500/1.5 dark:to-emerald-500/5" />

        {/* digital grid — slowly drifts so the surface feels "live" */}
        <div className="grid-drift absolute inset-0 bg-size-[24px_24px] bg-[linear-gradient(to_right,rgba(16,185,129,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(16,185,129,0.025)_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,rgba(16,185,129,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(16,185,129,0.035)_1px,transparent_1px)]" />

        {/* drifting green glows */}
        <div className="green-glow-a absolute -left-10 top-16 size-40 rounded-full bg-emerald-400 opacity-[0.035] blur-3xl" />
        <div className="green-glow-b absolute -right-12 bottom-24 size-44 rounded-full bg-emerald-500 opacity-[0.035] blur-3xl" />

        {/* falling data streams — thin light trails, matrix-ish but restrained.
            left / duration / delay are staggered per line for an organic feel. */}
        <div
          className="data-stream absolute top-0 h-20 w-px bg-linear-to-b from-transparent via-emerald-400/20 to-transparent"
          style={{ left: "22%", animationDuration: "7s", animationDelay: "0s" }}
        />
        <div
          className="data-stream absolute top-0 h-16 w-px bg-linear-to-b from-transparent via-emerald-300/18 to-transparent"
          style={{ left: "52%", animationDuration: "9.5s", animationDelay: "2.4s" }}
        />
        <div
          className="data-stream absolute top-0 h-24 w-px bg-linear-to-b from-transparent via-emerald-400/18 to-transparent"
          style={{ left: "78%", animationDuration: "6s", animationDelay: "1.2s" }}
        />

        {/* sweeping scanline */}
        <div className="digital-scan-line absolute inset-x-0 top-0 h-20 bg-linear-to-b from-transparent via-emerald-500/[0.14] to-transparent dark:via-emerald-400/10" />

        {/* HUD corner ticks — subtle framing with a gentle flicker */}
        <div className="hud-corner absolute left-1.5 top-1.5 size-3 rounded-tl-sm border-l-2 border-t-2 border-emerald-500/20" />
        <div className="hud-corner absolute right-1.5 top-1.5 size-3 rounded-tr-sm border-r-2 border-t-2 border-emerald-500/20" style={{ animationDelay: "1s" }} />
        <div className="hud-corner absolute bottom-1.5 left-1.5 size-3 rounded-bl-sm border-b-2 border-l-2 border-emerald-500/20" style={{ animationDelay: "2s" }} />
        <div className="hud-corner absolute bottom-1.5 right-1.5 size-3 rounded-br-sm border-b-2 border-r-2 border-emerald-500/20" style={{ animationDelay: "0.5s" }} />
      </div>

      {/* 🎄 twinkling stars + a sleigh gliding behind the nav every ~30s */}
      <SidebarFestiveAmbient />

      {/* ➕ DEAL DESK — mounted here because the sidebar is on every staff page:
          the 5-minute F&I offer pops up wherever the Finance Manager is. */}
      {!isCustomer && <DealDeskLive />}

      <SidebarHeader className="relative z-10 flex h-[calc(4rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] items-center justify-center px-6 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-linear-to-r after:from-transparent after:via-border after:to-transparent">
        {/* soft halo behind the mark */}
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary opacity-[0.10] blur-2xl"
        />
        {/* rotating scanner ring around the logo (hidden when collapsed) */}
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 size-20 -translate-x-1/2 -translate-y-1/2 group-data-[collapsible=icon]:hidden"
        >
          <div
            className="logo-ring size-full rounded-full opacity-40"
            style={{
              background:
                "conic-gradient(from 0deg, transparent 0deg, rgba(16,185,129,0.55) 45deg, transparent 130deg)",
              WebkitMask:
                "radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 2px))",
              mask: "radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 2px))",
            }}
          />
        </div>
        <div className="relative flex w-full items-center justify-center group-data-[collapsible=icon]:justify-center">
          <Image
            src="/favicon.png"
            alt="Logo"
            width={300}
            height={300}
            className="object-contain group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:h-8 dark:invert-0 invert"
            priority
          />
        </div>
        {/* 🎄 swinging ornaments + holly sprig (hidden when collapsed) */}
        <SidebarFestiveHeader />
      </SidebarHeader>

      {/* Subtle, thin scrollbar: faint thumb at rest, firmer on hover. The nav still
          scrolls as before — this just gives a little visibility instead of fully
          hiding the bar.
            Firefox      -> scrollbar-width: thin + faint scrollbar-color
            WebKit/Blink -> 6px bar, transparent track, low-opacity rounded thumb */}
      <SidebarContent className="relative z-10 p-2 [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border/50 [&::-webkit-scrollbar-thumb:hover]:bg-border">
        {/* ── Main ── */}
        <SidebarMenu>
          {navMainItems.map((item) => {
            const isActive =
              pathname === item.url || pathname.startsWith(item.url + "/");
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  asChild
                  tooltip={item.title}
                  isActive={isActive}
                  className={navItemClass}
                >
                  <Link href={item.url} onClick={closeMobileSidebar}>
                    {isActive && <ActiveStrip />}
                    <item.icon className="transition-transform duration-200 group-hover/item:scale-110" />
                    <span className="font-medium tracking-widest">{item.title}</span>

                    {/* Team Pulse: unread Locator/TimeProof alerts (geofence,
                        shift alerts, location requests) — surfaced here so admins
                        don't have to open the tab to know something needs a look.
                        Disappears entirely once everything's read (locatorUnread
                        hits 0), same as every other badge on this sidebar. */}
                    {item.title === "Team Pulse" && locatorUnread > 0 && (
                      <Badge
                        variant="secondary"
                        className="ml-auto text-[9px] h-4 min-w-4 px-1 leading-none bg-blue-600 text-white border-none group-data-[collapsible=icon]:hidden"
                      >
                        {locatorUnread > 99 ? "99+" : locatorUnread}
                      </Badge>
                    )}

                    {/* ➕ DEAL DESK: deals waiting on this user (an F&I offer,
                        a deal to pick up, a needs-info request). Live over the
                        /deal-desk socket. Falls back to "New" while at 0. */}
                    {item.title === "Deal Desk" && dealDeskNeedsMe > 0 && (
                      <Badge
                        variant="secondary"
                        className="ml-auto text-[9px] h-4 min-w-4 px-1 leading-none bg-orange-500 text-white border-none animate-pulse group-data-[collapsible=icon]:hidden"
                      >
                        {dealDeskNeedsMe > 99 ? "99+" : dealDeskNeedsMe}
                      </Badge>
                    )}
                    {item.title === "My Documents" && myDocumentsPending > 0 && (
                      <Badge
                        variant="secondary"
                        className="ml-auto text-[9px] h-4 min-w-4 px-1 leading-none bg-emerald-600 text-white border-none group-data-[collapsible=icon]:hidden"
                      >
                        {myDocumentsPending > 99 ? "99+" : myDocumentsPending}
                      </Badge>
                    )}
                    {item.title === "Team Engagement" && pendingTimeOff > 0 && (
                      <Badge
                        variant="secondary"
                        className="ml-auto text-[9px] h-4 min-w-4 px-1 leading-none bg-amber-500 text-white border-none group-data-[collapsible=icon]:hidden"
                      >
                        {pendingTimeOff > 99 ? "99+" : pendingTimeOff}
                      </Badge>
                    )}
                    {item.title === "Deal Desk" && dealDeskNeedsMe === 0 && item.isNew && (
                      <Badge
                        variant="secondary"
                        className="ml-auto text-[8px] h-4 px-1 leading-none uppercase tracking-tighter bg-primary text-primary-foreground border-none group-data-[collapsible=icon]:hidden"
                      >
                        New
                      </Badge>
                    )}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>

        {/* ── Apps ── */}
        {!isCustomer && appsItems.length > 0 && (
          <>
            <SectionLabel>Apps</SectionLabel>

            <SidebarMenu>
              {appsItems.map((item) => {
                const isActive =
                  pathname === item.url || pathname.startsWith(item.url + "/");
                const handoffToInstalledApp =
                  item.url === SUPRASPACE_EMBEDDED_HREF &&
                  handoffSupraSpaceToPwa &&
                  // Never hand off to the PWA from inside the native app —
                  // Suprah Space opens embedded like everything else.
                  !isNativeApp;
                const href = handoffToInstalledApp ? SUPRASPACE_SUBDOMAIN_URL : item.url;
                const linkTargetProps = handoffToInstalledApp ? { target: "_blank" as const, rel: "noopener" } : {};
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      tooltip={item.title}
                      isActive={isActive}
                      className={navItemClass}
                    >
                      <Link href={href} onClick={closeMobileSidebar} {...linkTargetProps}>
                        {isActive && <ActiveStrip />}
                        <item.icon className="transition-transform duration-200 group-hover/item:scale-110" />
                        <span className="tracking-widest">{item.title}</span>

                        {/* Suprah Calendar: today's remaining items + overdue/
                            due-today tasks — same count as the in-page bell
                            (CalendarNotificationContext, layout-mounted so it's
                            live everywhere, not just on the calendar page). */}
                        {item.title === "Suprah Calendar" && calendarUnread > 0 && (
                          <Badge
                            variant="secondary"
                            className="ml-auto text-[9px] h-4 min-w-4 px-1 leading-none bg-emerald-600 text-white border-none group-data-[collapsible=icon]:hidden"
                          >
                            {calendarUnread > 99 ? "99+" : calendarUnread}
                          </Badge>
                        )}

                        {/* Suprah Space: unread team-chat messages. */}
                        {item.title === "Suprah Space" && totalUnread > 0 && (
                          <Badge
                            variant="secondary"
                            className="ml-auto text-[9px] h-4 min-w-4 px-1 leading-none bg-blue-500 text-white border-none group-data-[collapsible=icon]:hidden"
                          >
                            {totalUnread > 99 ? "99+" : totalUnread}
                          </Badge>
                        )}

                        {/* ➕ MEET BADGE — Suprah Meet: how many of the user's
                            meetings are still scheduled for today (MDT).
                            Replaces the static "New" tag. Polls the
                            visibility-scoped meetings list every 60s via
                            useMeetTodayCount; hidden at 0 and when the
                            sidebar is collapsed to icons. */}
                        {item.title === "Suprah Meet" && meetToday > 0 && (
                          <Badge
                            variant="secondary"
                            className="ml-auto text-[9px] h-4 min-w-4 px-1 leading-none bg-emerald-600 text-white border-none group-data-[collapsible=icon]:hidden"
                          >
                            {meetToday > 99 ? "99+" : meetToday}
                          </Badge>
                        )}

                        {/* Suprah YapLine: always-on "Live" tag — the app's
                            branding, matching Suprah Space's ● Live treatment.
                            Steady emerald while channels are quiet; switches to
                            a pulsing rose alert whenever a PTT session is on
                            the air in one of the user's conversations. */}
                        {item.title === "Suprah YapLine" && (
                          <Badge
                            variant="secondary"
                            className={cn(
                              "ml-auto pointer-events-none text-[8px] h-4 px-1 leading-none uppercase tracking-tighter text-white border-none group-data-[collapsible=icon]:hidden",
                              yapLive > 0
                                ? "bg-rose-500 animate-pulse"
                                : "bg-emerald-600",
                            )}
                          >
                            Live
                          </Badge>
                        )}

                        {/* Generic "New" tag for newly introduced Apps modules.
                            YapLine is excluded because it already carries its
                            custom Live badge above. (Suprah Meet no longer sets
                            isNew — its live today-count badge replaces it.) */}
                        {item.isNew && item.title !== "Suprah YapLine" && (
                          <Badge
                            variant="secondary"
                            className="ml-auto text-[8px] h-4 px-1 leading-none uppercase tracking-tighter bg-primary text-primary-foreground border-none group-data-[collapsible=icon]:hidden"
                          >
                            New
                          </Badge>
                        )}

                        {/* Feeds: unseen posts since last visit + unread
                            mentions/comments/@all announcements. Comes from
                            the feed-notification singleton store — polls every
                            60s and listens on its own socket for feed:new /
                            feed:notify, so it updates instantly even when the
                            Feeds page is closed. Cleared when the Feeds page
                            advances the read watermark. */}
                        {item.title === "Feeds" && feedBadge.total > 0 && (
                          <Badge
                            variant="secondary"
                            className="ml-auto text-[9px] h-4 min-w-4 px-1 leading-none bg-emerald-600 text-white border-none group-data-[collapsible=icon]:hidden"
                          >
                            {feedBadge.total > 99 ? "99+" : feedBadge.total}
                          </Badge>
                        )}

                        {/* Project Management: unread task-activity badge.
                            Count comes from ProjectNotificationContext —
                            assignments, comments, and status changes on the
                            logged-in user's tasks only. */}
                        {item.title === "Project Management" && pmUnread > 0 && (
                          <Badge
                            variant="secondary"
                            className="ml-auto text-[9px] h-4 min-w-4 px-1 leading-none bg-emerald-600 text-white border-none group-data-[collapsible=icon]:hidden"
                          >
                            {pmUnread > 99 ? "99+" : pmUnread}
                          </Badge>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </>
        )}

        {/* ── Services ── */}
        {!isCustomer && servicesItems.length > 0 && (
          <>
            <SectionLabel>Services</SectionLabel>

            <SidebarMenu>
              {servicesItems.map((item) => {
                const isActive =
                  pathname === item.url || pathname.startsWith(item.url + "/");
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      tooltip={item.title}
                      isActive={isActive}
                      className={navItemClass}
                    >
                      <Link href={item.url} onClick={closeMobileSidebar}>
                        {isActive && <ActiveStrip />}
                        <item.icon className="transition-transform duration-200 group-hover/item:scale-110" />
                        <span className="tracking-widest">{item.title}</span>
                        {/* Driver Tracker: unread private dispatcher↔driver
                            messages for the currently logged-in dispatcher only.
                            This count is fully separate from Suprah Space. */}
                        {item.title === "Driver Tracker" &&
                          driverTrackerUnread > 0 && (
                            <Badge
                              variant="secondary"
                              className="ml-auto text-[9px] h-4 min-w-4 px-1 leading-none bg-emerald-600 text-white border-none group-data-[collapsible=icon]:hidden"
                            >
                              {driverTrackerUnread > 99
                                ? "99+"
                                : driverTrackerUnread}
                            </Badge>
                          )}

                        {/* Preserve origin/main's generic New badge for newly
                            introduced service modules such as Suprah Radar. */}
                        {item.isNew && (
                          <Badge
                            variant="secondary"
                            className="ml-auto text-[8px] h-4 px-1 leading-none uppercase tracking-tighter bg-primary text-primary-foreground border-none group-data-[collapsible=icon]:hidden"
                          >
                            New
                          </Badge>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </>
        )}

        {/* ── Platform (What's New + Repo Update) ── */}
        {!isCustomer && platformItems.length > 0 && (
          <>
            <SectionLabel>Platform</SectionLabel>

            <SidebarMenu>
              {platformItems.map((item) => {
                const isActive =
                  pathname === item.url || pathname.startsWith(item.url + "/");
                const isWhatsNew = item.url === "/whats-new";
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      tooltip={item.title}
                      isActive={isActive}
                      className={navItemClass}
                    >
                      <Link href={item.url} onClick={closeMobileSidebar}>
                        {isActive && <ActiveStrip />}
                        <item.icon
                          className={cn(
                            "transition-transform duration-200 group-hover/item:scale-110",
                            isWhatsNew && whatsNewUnread > 0 && "text-amber-500",
                          )}
                        />
                        <span className="tracking-widest">{item.title}</span>

                        {/* What's New: count of releases this user hasn't opened yet.
                            Comes from WhatsNewContext — drops as soon as a release's
                            walkthrough modal is opened. */}
                        {isWhatsNew && whatsNewUnread > 0 && (
                          <Badge
                            variant="secondary"
                            className="ml-auto text-[9px] h-4 min-w-4 px-1 leading-none bg-amber-500 text-white border-none animate-pulse group-data-[collapsible=icon]:hidden"
                          >
                            {whatsNewUnread > 99 ? "99+" : whatsNewUnread}
                          </Badge>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </>
        )}

        {/* ── Premium ── */}
        {!isCustomer && premiumItems.length > 0 && (
          <>
            <SectionLabel>Premium</SectionLabel>
            <SidebarMenu>
              {premiumItems.map((item) => {
                const isActive =
                  pathname === item.url || pathname.startsWith(item.url + "/");
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      tooltip={item.title}
                      isActive={isActive}
                      className={cn(
                        navItemClass,
                        item.isNew &&
                        "bg-primary/5 text-primary hover:bg-primary/10 hover:text-primary",
                      )}
                    >
                      <Link href={item.url} onClick={closeMobileSidebar}>
                        {isActive && <ActiveStrip />}
                        <item.icon
                          className={cn(
                            "transition-transform duration-200 group-hover/item:scale-110",
                            item.isNew && "animate-pulse",
                          )}
                        />
                        <span className="font-medium tracking-widest">{item.title}</span>
                        {item.isNew && (
                          <Badge
                            variant="secondary"
                            className="ml-auto text-[8px] h-4 px-1 leading-none uppercase tracking-tighter bg-primary text-primary-foreground border-none group-data-[collapsible=icon]:hidden"
                          >
                            New
                          </Badge>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </>
        )}

        {/* ── Account ── */}
        <SectionLabel>Account</SectionLabel>

        <SidebarMenu>
          {data.account.map((item) => {
            const isActive = pathname === item.url;
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  asChild
                  tooltip={item.title}
                  isActive={isActive}
                  className={navItemClass}
                >
                  <Link href={item.url} onClick={closeMobileSidebar}>
                    {isActive && <ActiveStrip />}
                    <item.icon className="transition-transform duration-200 group-hover/item:scale-110" />
                    <span className="tracking-widest">{item.title}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarContent>

      <SidebarFooter className="relative z-10 border-t bg-sidebar px-2 py-3 group-data-[collapsible=icon]:p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="w-full gap-3 rounded-lg border border-transparent transition-colors data-[state=open]:border-border data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground group-data-[collapsible=icon]:justify-center"
                >
                  <Avatar className="h-8 w-8 shrink-0 rounded-lg ring-1 ring-inset ring-border group-data-[collapsible=icon]:h-7 group-data-[collapsible=icon]:w-7">
                    <AvatarImage
                      src={resolveImageUrl(
                        avatarUrl !== null ? avatarUrl : user?.imageUrl,
                      )}
                      alt={user?.fullName || ""}
                    />
                    <AvatarFallback className="rounded-lg">
                      {user?.firstName?.substring(0, 1).toUpperCase() || "US"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                    <span className="truncate text-[13px] font-semibold text-sidebar-foreground">
                      {user?.fullName}
                    </span>
                    <span className="truncate text-[12px] font-medium text-sidebar-foreground/80">
                      {user?.primaryEmailAddress?.emailAddress}
                    </span>
                  </div>
                  <ChevronRight className="ml-auto size-4 shrink-0 transition-transform duration-200 group-data-[collapsible=icon]:hidden" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg"
                side="bottom"
                align="end"
                sideOffset={4}
              >
                <DropdownMenuLabel className="p-0 font-normal">
                  <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                    <Avatar className="h-8 w-8 rounded-lg">
                      <AvatarImage
                        src={resolveImageUrl(
                          avatarUrl !== null ? avatarUrl : user?.imageUrl,
                        )}
                        alt={user?.fullName || ""}
                      />
                      <AvatarFallback className="rounded-lg">
                        {user?.firstName?.substring(0, 1).toUpperCase() || "US"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left leading-tight">
                      <span className="truncate text-[13px] font-semibold text-sidebar-foreground">
                        {user?.fullName}
                      </span>
                      <span className="truncate text-[12px] font-medium text-sidebar-foreground/80">
                        {user?.primaryEmailAddress?.emailAddress}
                      </span>
                    </div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    closeMobileSidebar();
                    router.push("/profile");
                  }}
                >
                  <UserIcon className="mr-2 size-4" />
                  Profile
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    closeMobileSidebar();
                    router.push("/settings");
                  }}
                >
                  <SettingsIcon className="mr-2 size-4" />
                  Settings
                </DropdownMenuItem>
                {/* 🎄 Reachable from every route (CRM pages use CrmHeader,
                    which doesn't carry the header toggle). */}
                {xmas.available && (
                  <DropdownMenuItem
                    onSelect={(e) => {
                      e.preventDefault();
                      xmas.setEnabled(!xmas.enabled);
                    }}
                  >
                    <Snowflake
                      className={cn("mr-2 size-4", xmas.enabled && "text-sky-400")}
                    />
                    {xmas.enabled ? "Turn off holiday effects" : "Turn on holiday effects"}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setLogoutOpen(true); }}>
                  <LogOut className="mr-2 size-4" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />

      <AlertDialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out?</AlertDialogTitle>
            <AlertDialogDescription>
              You will be signed out of your account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => signOut()}>
              Sign out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sidebar>
  );
}
