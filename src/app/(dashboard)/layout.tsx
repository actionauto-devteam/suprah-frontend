"use client";

import * as React from "react";

import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUser, useAuthActions, useAuth } from "@/providers/AuthProvider";
import { NotificationBell } from "@/components/notifications";
import { NotificationProvider } from "@/context/NotificationContext";
import { CrmNotificationProvider } from "@/context/CrmNotificationContext";
import { CalendarNotificationProvider } from "@/context/CalendarNotificationContext";
import { useCalendarSocket } from "@/hooks/useCalendarSocket";
import { ProjectNotificationProvider } from "@/context/ProjectNotificationContext";
import { useProjectSocket } from "@/hooks/useProjectSocket";
import { SupraSpaceMessengerProvider } from "@/context/SupraSpaceMessengerContext";
import { MessengerDropdown } from "@/components/supraspace/MessengerDropdown";
import { ChatPopupManager } from "@/components/supraspace/ChatPopupManager";
// Suprah YapLine — global floating PTT dock. Mounted once here so incoming
// voice broadcasts are received on EVERY route.
// Module-level singleton store — no provider needed.
import { YapLineDock } from "@/components/yapline/YapLineDock";
import IncomingCallCenter from "@/components/communications/IncomingCallCenter";
import { useCommunicationSocket } from "@/hooks/useCommunicationSocket";
import { commActions, connectCommunicationSocket, onCommunicationReconnect } from "@/lib/communicationStore";
import { onSocketChange } from "@/lib/socket.client";
import { ProfileProvider, useProfileContext } from "@/context/ProfileContext";
import { ProfileToastProvider } from "@/components/ProfileToast";
import { resolveImageUrl, cn } from "@/lib/utils";
import { usePathname, useRouter } from "next/navigation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { useOrg } from "@/hooks/useOrg";
import { adminStore } from "@/store/admin-store";
import { usePresence } from "@/hooks/usePresence";
import { usePresenceSocket } from "@/hooks/usePresenceSocket";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import {
  dealershipNav,
  dealershipMobileModules,
} from "@/components/layout/mobile-nav-config";
// Native iOS app (Capacitor shell) — feature restrictions lifted Nov 2026:
// the app shows the full platform and the same bottom nav as the mobile
// website. isNativeApp still gates genuinely web-only UI (browser push).
import { useIsNativeApp } from "@/components/mobile/useIsNativeApp";
import { ThemeModeToggle } from "@/components/layout/ThemeModeToggle";
import { DashboardSearch } from "@/components/layout/DashboardSearch";
import { CrmHeader } from "@/components/layout/CrmHeader";
import { MountainTimeClock } from "@/components/layout/MountainTimeClock";
import { CrmPushPrompt } from "@/components/crm/CrmPushPrompt";
import { AutrixHeaderButton } from "@/components/supra-leo-ai/AutrixHeaderButton";
import { SupraLeoAI } from "@/components/supra-leo-ai/SupraLeoAI";
import { DebugConsole } from "@/components/pwa/DebugConsole";
import { useCrmWebPush } from "@/hooks/useCrmWebPush";
import { apiClient } from "@/lib/api-client";
import { startCrmTokenRefreshLoop } from "@/lib/crm-token";
import { ExtensionAutoSignIn } from "@/components/crm/ExtensionAutoSignIn";
import { useEmbedMode } from "@/components/layout/useEmbedMode";
import { EmbedServiceWorkerBridge } from "@/components/layout/EmbedServiceWorkerBridge";
// Suprah Meet — the meeting session lives at this shell level so navigating
// anywhere keeps the call alive (minimize + floating mini window).
import { MeetSessionProvider } from "@/components/suprah-meet/MeetSessionProvider"; // ← ADDED
import { MeetAlerts } from "@/components/suprah-meet/MeetAlerts";
import { StaffOnly } from "@/components/auth/StaffOnly";
import { PlanGuard } from "@/components/billing/PlanLockedScreen";
// 🎄 Holiday layer — snowfall + per-user toggle. Self-gated by season and the
// user's preference (singleton store, no provider needed).
import { ChristmasSnow, ChristmasToggle } from "@/components/seasonal";
import { PunchLoader } from "@/components/loading/PunchLoader";
import { WorkspaceBootFallback } from "@/components/loading/WorkspaceBootFallback";
import { shouldHoldWorkspaceBoot, workspaceBootScreen, WORKSPACE_BOOT_TIMEOUT_MS } from "@/lib/workspace-boot";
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

/* ────────────────────────────────────────────────────────────────────────────
 * Public routes
 *
 * Paths listed here are rendered COMPLETELY BARE: no auth providers, no
 * sign-in checks, no org redirects, no sidebar/header chrome, no presence
 * sockets. Anyone — logged in or not, including automated compliance
 * crawlers (10DLC/TCR carrier review) — gets the page content directly.
 *
 * The bypass happens in DashboardLayout (bottom of file) BEFORE any provider
 * or DashboardLayoutContent mounts, so none of the auth logic ever runs for
 * these paths.
 * ──────────────────────────────────────────────────────────────────────────── */
const PUBLIC_PATHS = ["/privacy-policy", "/terms", "/support", "/delete-account", "/meet", "/crm/appointments/tv"];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

function DashboardLayoutContent({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user } = useUser();
  const { signOut, refreshUser } = useAuthActions();
  const { avatarUrl } = useProfileContext();
  // Restrictions lifted (Nov 2026): the native iOS app uses the same bottom
  // nav as the mobile website — full platform access. nativeAppNav /
  // nativeAppModules remain in mobile-nav-config for a possible future
  // re-scoping. isNativeApp is still needed below to suppress the browser
  // web-push prompt inside the app shell.
  const isNativeApp = useIsNativeApp();
  const embedded = useEmbedMode();
  const bottomNavItems = isNativeApp
    ? dealershipNav.filter((item) => item.href !== "/subscription")
    : dealershipNav;
  const bottomNavModules = isNativeApp
    ? dealershipMobileModules.filter((item) => item.href !== "/subscription")
    : dealershipMobileModules;
  useCrmWebPush();
  usePresence();
  usePresenceSocket();
  const { organization, isLoaded: isOrgLoaded, isSuperAdmin, isDriver, userRole } = useOrg();
  const router = useRouter();
  const pathname = usePathname();
  const { isImpersonating } = adminStore.useStore();
  const isCrmRoute = pathname === "/crm" || pathname.startsWith("/crm/");
  // SupraSpace renders its own top bar + push prompt already (same component
  // whether reached here, inside the dashboard, or at the separate /supraspace
  // standalone-app route) — showing the dashboard's copies too would duplicate
  // that chrome.
  const isSupraSpaceRoute =
    pathname === "/crm/supra-space" || pathname.startsWith("/crm/supra-space/");
  const isMeetRoomRoute = pathname.startsWith("/crm/suprah-meet/room/");
  const isAppointmentsTvRoute = pathname === "/crm/appointments/tv";
  const hideShellChrome = isMeetRoomRoute || isAppointmentsTvRoute;
  const isStandaloneCrmShell = pathname === "/crm";
  const showCrmHeader = isCrmRoute && !isStandaloneCrmShell && !isSupraSpaceRoute;
  const showCrmMessenger =
    pathname === "/crm/dashboard" ||
    pathname === "/crm/conversations" ||
    pathname === "/crm/feeds" ||
    pathname === "/crm/hr" ||
    pathname === "/crm/time-off" ||
    pathname === "/crm/my-documents";
  const showCrmPushPrompt =
    isCrmRoute &&
    !isSupraSpaceRoute &&
    pathname !== "/crm/dashboard" &&
    !pathname.startsWith("/crm/timeproof-clock");
  const [logoutOpen, setLogoutOpen] = React.useState(false);
  const [leadConvoActive, setLeadConvoActive] = React.useState(false);
  const [mailWorkspaceActive, setMailWorkspaceActive] = React.useState(false);
  const [activeHeaderDrawer, setActiveHeaderDrawer] = React.useState<"notifications" | "messenger" | null>(null);
  const notificationDrawerOpen = activeHeaderDrawer === "notifications";
  const updateHeaderDrawer = React.useCallback((drawer: "notifications" | "messenger", open: boolean) => {
    setActiveHeaderDrawer(current => open ? drawer : current === drawer ? null : current);
  }, []);
  const setNotificationDrawerOpen = React.useCallback((open: boolean) => updateHeaderDrawer("notifications", open), [updateHeaderDrawer]);

  React.useEffect(() => {
    const handler = (e: Event) => {
      setLeadConvoActive((e as CustomEvent<{ active: boolean }>).detail.active);
    };
    window.addEventListener("crm-leads:convo-state", handler);
    return () => window.removeEventListener("crm-leads:convo-state", handler);
  }, []);

  React.useEffect(() => {
    const handler = (e: Event) => {
      setMailWorkspaceActive(
        Boolean((e as CustomEvent<{ active?: boolean }>).detail?.active),
      );
    };
    window.addEventListener("suprah-mail:workspace-state", handler);
    return () => window.removeEventListener("suprah-mail:workspace-state", handler);
  }, []);

  React.useEffect(() => {
    if (pathname !== "/crm/suprah-mail" && !pathname.startsWith("/crm/suprah-mail/")) {
      setMailWorkspaceActive(false);
    }
  }, [pathname]);

  React.useEffect(() => {
    // A notification click can navigate between modules. Close the drawer on
    // route changes so the destination always opens with its full workspace.
    setActiveHeaderDrawer(null);
  }, [pathname]);

  const [isRedirecting, setIsRedirecting] = React.useState(false);
  const [hasResolvedOrgAccess, setHasResolvedOrgAccess] = React.useState(false);
  const [bootTimedOut, setBootTimedOut] = React.useState(false);
  const [bootAttempt, setBootAttempt] = React.useState(0);

  React.useEffect(() => {
    setBootTimedOut(false);
    const timer = window.setTimeout(() => {
      setBootTimedOut(true);
    }, WORKSPACE_BOOT_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [bootAttempt]);

  const retryWorkspaceBoot = React.useCallback(() => {
    setBootAttempt((attempt) => attempt + 1);
    void refreshUser();
  }, [refreshUser]);

  React.useEffect(() => {
    router.prefetch("/profile");
    router.prefetch("/settings");
  }, [router]);

  // Renew the CRM JWT only when it is near expiry, including on the existing
  // 10h cadence. Backend renewal rotates the session hash, so an eager
  // refresh on every dashboard load invalidates tokens other holders still
  // have in memory. startCrmTokenRefreshLoop writes the new token through
  // the shared store so every tab and component adopts it together.
  React.useEffect(() => {
    if (!isCrmRoute) return;
    return startCrmTokenRefreshLoop();
  }, [isCrmRoute]);

  React.useEffect(() => {
    if (isOrgLoaded) {
      setHasResolvedOrgAccess(true);
    }
  }, [isOrgLoaded]);

  React.useEffect(() => {
    if (!isOrgLoaded) return;

    if (isSuperAdmin && !isImpersonating) {
      if (
        window.location.pathname === "/" ||
        window.location.pathname === "/org-selection"
      ) {
        setIsRedirecting(true);
        router.push("/admin/dashboard");
      }
      return;
    }

    if (isDriver) {
      router.push("/driver");
      return;
    }

    const isCustomer = userRole === "customer";
    const isEmployee = userRole === "employee";

    if (isCustomer) {
      router.push("/customer");
      return;
    }

    if (!organization && isEmployee) {
      router.push("/org-selection");
      return;
    }
  }, [
    isOrgLoaded,
    organization,
    isSuperAdmin,
    isDriver,
    router,
    isImpersonating,
    userRole,
  ]);

  const { isLoaded, isSignedIn, authIndeterminate } = useAuth();
  // authIndeterminate means the bootstrap call (session refresh / profile
  // fetch) failed transiently — rate limit, cold start, brief network blip —
  // not that the user is actually signed out. AuthProvider's own redirection
  // engine already knows this and deliberately does NOT send them to
  // /sign-in while indeterminate (it retries in the background instead). This
  // guard used to only check isLoaded/isSignedIn, so it didn't know the
  // difference: isSignedIn is derived from `!!user`, which is still null
  // during an indeterminate bootstrap, so a real, still-signed-in user could
  // render blank here for up to BACKGROUND_RETRY_MS before the retry
  // succeeded and the real dashboard appeared — the "briefly blank on
  // initial load" bug. Falling through to the loading spinner instead keeps
  // this in sync with AuthProvider's own judgment call.
  if (isLoaded && !isSignedIn && !authIndeterminate) return null;

  const isCustomer = userRole === "customer";
  const isEmployee = userRole === "employee";

  const bootScreen = workspaceBootScreen(
    shouldHoldWorkspaceBoot({
      hasResolvedOrgAccess,
      isCustomer,
      isDriver,
      organization,
      isEmployee,
      isSuperAdmin,
      isRedirecting,
      authIndeterminate,
    }),
    bootTimedOut,
  );
  if (bootScreen === "fallback") {
    return <WorkspaceBootFallback onRetry={retryWorkspaceBoot} />;
  }
  if (bootScreen === "loader") {
    return (
      <PunchLoader variant={authIndeterminate ? "reconnecting" : "preparing"} />
    );
  }

  return (
    <SidebarProvider className="h-dvh overflow-hidden pt-[env(safe-area-inset-top)] print:h-auto print:overflow-visible">
      {!embedded && !hideShellChrome && <AppSidebar />}
      {/* min-w-0 + w-full: lets this flex child shrink below its content's
          intrinsic width instead of forcing the whole page wider than the
          viewport (the classic flex-child overflow bug). */}
      <SidebarInset
        className={cn(
          "min-w-0 w-full min-h-0 overflow-hidden transition-[padding] duration-300 ease-out print:h-auto print:overflow-visible",
          activeHeaderDrawer !== null && "lg:pr-85 xl:pr-95",
        )}
      >
        {showCrmHeader && !embedded && !hideShellChrome && (
          <CrmHeader
            showMessenger={showCrmMessenger}
            messengerDrawerOpen={activeHeaderDrawer === "messenger"}
            onMessengerDrawerOpenChange={(open) => updateHeaderDrawer("messenger", open)}
            notificationDrawerOpen={notificationDrawerOpen}
            onNotificationDrawerOpenChange={setNotificationDrawerOpen}
          />
        )}
        {!isCrmRoute && !embedded && (
          <header className="flex h-16 shrink-0 items-center justify-between px-2 sm:px-4 border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60 print:hidden">
            <div className="flex items-center justify-between gap-2 sm:gap-4 flex-1 min-w-0">
              <div className="flex items-center gap-2 text-sm text-muted-foreground border-r pr-4 h-8">
                <SidebarTrigger className="-ml-1" />
                <div className="hidden md:flex items-center gap-2 text-sm text-muted-foreground border-r pr-4 h-8">
                  <span className="font-medium whitespace-nowrap">Location:</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1 font-normal"
                      >
                        All Locations <ChevronDown className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuItem>All Locations</DropdownMenuItem>
                      <DropdownMenuItem>Lehi, UT</DropdownMenuItem>
                      <DropdownMenuItem>Orem, UT</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <React.Suspense
                  fallback={
                    <div className="w-10 h-9 bg-muted animate-pulse rounded-md" />
                  }
                >
                  <DashboardSearch />
                </React.Suspense>
              </div>

              <div className="flex items-center gap-1 max-[420px]:gap-0.5 sm:gap-3">
                <MountainTimeClock compact className="max-[420px]:hidden" />

                <ThemeModeToggle compact />

                {/* 🎄 Only renders during the holiday window. */}
                <ChristmasToggle className="max-[420px]:hidden" />

                <AutrixHeaderButton className="h-11 w-11 px-0 sm:h-9 sm:w-auto sm:px-2" />

                { }
                <NotificationBell
                  open={notificationDrawerOpen}
                  onOpenChange={setNotificationDrawerOpen}
                />

                { }
                <div className="max-[420px]:hidden">
                  <MessengerDropdown open={activeHeaderDrawer === "messenger"} onOpenChange={(open) => updateHeaderDrawer("messenger", open)} />
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      className="relative h-8 w-8 rounded-full"
                    >
                      <Avatar className="h-8 w-8">
                        <AvatarImage
                          src={resolveImageUrl(
                            avatarUrl !== null ? avatarUrl : user?.imageUrl,
                          )}
                          alt={user?.fullName || ""}
                        />
                        <AvatarFallback>
                          {user?.firstName?.substring(0, 1).toUpperCase() || "AA"}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56" align="end" forceMount>
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-1">
                        <p className="text-sm font-medium leading-none">
                          {user?.fullName}
                        </p>
                        <p className="text-xs leading-none text-muted-foreground">
                          {user?.primaryEmailAddress?.emailAddress}
                        </p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => router.push("/profile")}>
                      Profile
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/settings")}>
                      Settings
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setLogoutOpen(true); }}>
                      Log out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>
        )}
        <main
          data-app-scroll=""
          className={cn(
            // min-w-0 + overflow-x-hidden keep wide children (grids, charts)
            // contained to the content column instead of pushing the page
            // horizontally.
            "relative bg-background md:pb-0 min-w-0 overflow-x-hidden print:overflow-visible",
            (leadConvoActive || mailWorkspaceActive || hideShellChrome || embedded) ? "pb-0" : "pb-[calc(var(--mobile-bottom-nav-offset,6.25rem)+2.75rem+env(safe-area-inset-bottom,0px))]",
            // Same fixed-viewport-shell + internally-scrolling-main treatment for every
            // route, not just /crm/* — this was previously CRM-only, which left every
            // other page (Team Pulse/Locator, Reports, etc.) with an unbounded page that
            // either overflowed or, worse, had overflow-hidden with no scroll at all,
            // making tall content unreachable.
            "overflow-y-auto " +
            "flex-1 min-h-0 print:h-auto print:overflow-visible " +
            "[scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] " +
            "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar]:h-1.5 " +
            "[&::-webkit-scrollbar-track]:bg-transparent " +
            "[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border/50 " +
            "[&::-webkit-scrollbar-thumb:hover]:bg-border"
          )}
        >
          {isStandaloneCrmShell && (
            <div className="absolute left-3 top-3 z-40">
              <SidebarTrigger className="h-8 w-8 rounded-lg border border-border/50 bg-card/95 p-0 shadow-sm backdrop-blur hover:bg-card" />
            </div>
          )}
          {/* Plan limits (2026-11-27): "Not on your plan" for pages the dealership's plan doesn't include; every other page as before. */}
          <PlanGuard>{children}</PlanGuard>
        </main>
          {!hideShellChrome && !embedded && (
          <MobileBottomNav items={bottomNavItems} allItems={bottomNavModules} />
        )}
      </SidebarInset>

      { }
      {!embedded && !isAppointmentsTvRoute && (
        <>
          <ChatPopupManager />
          <SupraLeoAI hideTrigger />
          <React.Suspense fallback={null}>
            <DebugConsole />
          </React.Suspense>
        </>
      )}

      { /* Suprah YapLine — always-on PTT dock, every route. Incoming voice
           broadcasts, the LIVE join pills, and the mini-player all survive
           navigation because this single mount keeps the store's socket and
           WebRTC peers alive across the whole dashboard shell. */}
      {!embedded && !hideShellChrome && <YapLineDock />}

      { /* 🎄 Snowfall over the whole shell. Sits under dialogs/sheets (z-50),
           never takes pointer events, and stays off inside live Meet rooms. */}
      {!hideShellChrome && !embedded && <ChristmasSnow />}

      {isCrmRoute && !embedded && !isAppointmentsTvRoute && <IncomingCallCenter />}

      {embedded ? <EmbedServiceWorkerBridge /> : <ExtensionAutoSignIn enabled />}

      {/* Browser web-push prompt — meaningless inside the native iOS app
          (WKWebView has no web push; native push will come via APNs). */}
      {showCrmPushPrompt && !isNativeApp && !embedded && !isAppointmentsTvRoute && (
        <CrmPushPrompt role={userRole || "employee"} />
      )}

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
    </SidebarProvider>
  );
}

/**
 * Owns the shared calendar socket + notification provider at the layout
 * level (not page-scoped) so both AppSidebar's badge and the Suprah
 * Calendar page itself read from one live instance.
 */
function CalendarNotificationsGate({ children }: { children: React.ReactNode }) {
  const socket = useCalendarSocket();
  return (
    <CalendarNotificationProvider socket={socket}>
      {children}
    </CalendarNotificationProvider>
  );
}

const RINGING_RECHECK_MS = 4000;
const RINGING_RECHECK_CONNECTED_MS = 10000;

function CommunicationSocketGate({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  const socket = useCommunicationSocket(enabled);
  const { orgId } = useAuth();

  React.useEffect(() => {
    if (!enabled || !orgId) return;
    const recoverRingingCalls = () => {
      const requestedAt = Date.now();
      apiClient
        .get("/api/crm/communications/calls/ringing")
        .then((res) => commActions.replaceRinging(res.data?.data?.items || [], requestedAt))
        .catch(() => undefined);
    };
    const stopRecovery = onCommunicationReconnect(recoverRingingCalls);
    const stopWatching = onSocketChange((next) => connectCommunicationSocket(next, orgId));
    if (socket) connectCommunicationSocket(socket, orgId);
    let lastRecheck = 0;
    const recheckOnTimer = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (socket?.connected && now - lastRecheck < RINGING_RECHECK_CONNECTED_MS) return;
      lastRecheck = now;
      recoverRingingCalls();
    };
    const recheckWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      lastRecheck = Date.now();
      recoverRingingCalls();
    };
    const recheck = window.setInterval(recheckOnTimer, RINGING_RECHECK_MS);
    document.addEventListener("visibilitychange", recheckWhenVisible);
    return () => {
      stopRecovery();
      stopWatching();
      window.clearInterval(recheck);
      document.removeEventListener("visibilitychange", recheckWhenVisible);
    };
  }, [enabled, socket, orgId]);

  return <>{children}</>;
}

/**
 * Project notifications live at the dashboard-shell level so AppSidebar and
 * /project consume the SAME unread state and the SAME shared socket. The hook
 * reuses socket.client.ts's singleton; it does not create a second connection.
 */
function ProjectNotificationsGate({ children }: { children: React.ReactNode }) {
  const socket = useProjectSocket();
  return (
    <ProjectNotificationProvider socket={socket}>
      {children}
    </ProjectNotificationProvider>
  );
}

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const embedded = useEmbedMode();

  // ── Public-route bypass ──
  // Must come before any provider or DashboardLayoutContent mounts so that
  // no auth check, org redirect, socket, or dashboard chrome runs for these
  // paths. Logged-out visitors (and carrier compliance crawlers) see the
  // page content directly.
  if (isPublicPath(pathname)) {
    return <>{children}</>;
  }

  const isCrmRoute = pathname === "/crm" || pathname.startsWith("/crm/");

  const content = (
    <SupraSpaceMessengerProvider>
      {/* Suprah Meet — session + mini window survive navigation anywhere in
          the dashboard shell (same pattern as YapLine, but context-based). */}
      <MeetSessionProvider>
        {/* Invitation/reminder records are durable; this adds the immediate
            in-app live/starting-soon prompt wherever the user is working.
            Staff only: customers and drivers never get meeting alerts. */}
        {!embedded && pathname !== "/crm/appointments/tv" && (
          <StaffOnly>
            <MeetAlerts />
          </StaffOnly>
        )}
        <DashboardLayoutContent>{children}</DashboardLayoutContent>
      </MeetSessionProvider>
    </SupraSpaceMessengerProvider>
  );

  return (
    <ProfileProvider>
      <ProfileToastProvider>
        <NotificationProvider>
          {/* Keep both notification identities available in the shared drawer.
              CrmNotificationProvider is safe outside CRM routes: without a
              crm_token it remains idle and exposes an empty CRM feed. */}
          <CrmNotificationProvider>
            <ProjectNotificationsGate>
              <CalendarNotificationsGate>
                <CommunicationSocketGate enabled={isCrmRoute}>{content}</CommunicationSocketGate>
              </CalendarNotificationsGate>
            </ProjectNotificationsGate>
          </CrmNotificationProvider>
        </NotificationProvider>
      </ProfileToastProvider>
    </ProfileProvider>
  );
}