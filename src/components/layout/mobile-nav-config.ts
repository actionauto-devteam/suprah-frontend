import {
    Activity,
    Bell,
    Building2,
    Calendar,
    CalendarDays,
    CalendarOff,
    Car,
    ClipboardList,
    Clock,
    CreditCard,
    Crown,
    FolderKanban,
    GitCommitHorizontal,
    Heart,
    FileText,
    HeartHandshake,
    LayoutDashboard,
    Mail,
    Megaphone,
    MessageSquare,
    Package,
    PlusSquare,
    Radar,
    RadioTower,
    Rss,
    Settings,
    Truck,
    User,
    Users,
    Video,
    Wallet,
    Wrench,
} from "lucide-react";
import type { BottomNavItem } from "@/components/layout/MobileBottomNav";

/**
 * Existing five-item dealership nav contract.
 * Keep this stable so old shell detection and callers remain compatible.
 */
export const dealershipNav: BottomNavItem[] = [
    { label: "Dashboard", href: "/", icon: LayoutDashboard },
    { label: "Inventory", href: "/inventory", icon: Car },
    { label: "CRM", href: "/crm", icon: Users, isCenter: true },
    { label: "Pulse", href: "/team-pulse", icon: Activity },
    { label: "SupraSpace", href: "/crm/supra-space", icon: MessageSquare },
];

/**
 * Full dealership module registry used by the mobile navigation customizer.
 * Routes/icons mirror AppSidebar, but AppSidebar itself is intentionally left
 * untouched to avoid changing its badge, permission, and desktop behavior.
 */
export const dealershipMobileModules: BottomNavItem[] = [
    // Core workspace
    { label: "CRM", href: "/crm", icon: Users },
    { label: "Timeproof Clock", href: "/crm/timeproof-clock", icon: Clock },
    { label: "Team Pulse", href: "/team-pulse", icon: Activity },
    { label: "Team Engagement", href: "/crm/hr", icon: HeartHandshake },
    { label: "My Documents", href: "/crm/my-documents", icon: FileText },
    { label: "Time Off", href: "/crm/time-off", icon: CalendarOff },
    { label: "Dashboard", href: "/", icon: LayoutDashboard },

    // Apps
    { label: "Suprah Calendar", href: "/crm/suprah-calendar", icon: CalendarDays },
    { label: "Suprah Space", href: "/crm/supra-space", icon: MessageSquare },
    { label: "Suprah YapLine", href: "/crm/yapline", icon: RadioTower },
    { label: "Suprah One Desk", href: "/crm/suprah-mail", icon: Mail },
    { label: "Feeds", href: "/crm/feeds", icon: Rss },
    { label: "Conversations", href: "/crm/conversations", icon: PlusSquare },
    { label: "Project Management", href: "/project", icon: FolderKanban },

    // Services
    { label: "All Inventory", href: "/inventory", icon: Car },
    { label: "Transportation", href: "/transportation", icon: Truck },
    { label: "Suprah Radar", href: "/suprah-radar", icon: Radar },
    { label: "Driver Tracker", href: "/driver-tracker", icon: User },
    { label: "SuprahPay", href: "/billing", icon: CreditCard },
    { label: "Reports", href: "/reports", icon: ClipboardList },

    // Platform / premium / account
    { label: "What's New", href: "/whats-new", icon: Megaphone },
    { label: "Repo Update", href: "/repo-updates", icon: GitCommitHorizontal },
    { label: "Subscription", href: "/subscription", icon: Crown },
    { label: "Profile", href: "/profile", icon: User },
    { label: "Settings", href: "/settings", icon: Settings },
];

// ── Native iOS app (Capacitor shell) ────────────────────────────────────────
/**
 * Bottom bar inside the native iOS app: exactly the five v1 features, with
 * Suprah Meet as the center action. The dashboard layout uses this when
 * isNativeApp — the website keeps dealershipNav untouched.
 */
export const nativeAppNav: BottomNavItem[] = [
    { label: "Dashboard", href: "/", icon: LayoutDashboard },
    { label: "Clock", href: "/crm/timeproof-clock", icon: Clock },
    { label: "Meet", href: "/crm/suprah-meet", icon: Video, isCenter: true },
    { label: "Rides", href: "/transportation", icon: Truck },
    { label: "Tracker", href: "/driver-tracker", icon: User },
];

/**
 * Module registry inside the native app: the seven v1 features plus account
 * pages — nothing outside the iOS scope.
 */
export const nativeAppModules: BottomNavItem[] = [
    { label: "Dashboard", href: "/", icon: LayoutDashboard },
    { label: "Timeproof Clock", href: "/crm/timeproof-clock", icon: Clock },
    { label: "Suprah Meet", href: "/crm/suprah-meet", icon: Video },
    { label: "Transportation", href: "/transportation", icon: Truck },
    { label: "Driver Tracker", href: "/driver-tracker", icon: User },
    { label: "Suprah Space", href: "/crm/supra-space", icon: MessageSquare },
    { label: "Notifications", href: "/crm/notifications", icon: Bell },
    { label: "Profile", href: "/profile", icon: User },
    { label: "Settings", href: "/settings", icon: Settings },
];
// ────────────────────────────────────────────────────────────────────────────

export const adminNav: BottomNavItem[] = [
    { label: "Overview", href: "/admin/dashboard", icon: LayoutDashboard },
    { label: "Dealers", href: "/admin/organizations", icon: Building2 },
    { label: "Users", href: "/admin/users", icon: Users, isCenter: true },
    { label: "Drivers", href: "/admin/drivers", icon: Truck },
    { label: "Payouts", href: "/admin/payouts", icon: CreditCard },
    { label: "Alerts", href: "/admin/notifications", icon: Bell },
];

export const driverNav: BottomNavItem[] = [
    { label: "Dashboard", href: "/driver", icon: LayoutDashboard },
    { label: "Loads", href: "/driver/loads", icon: Truck },
    // No fixed center tab: the open page's tab becomes the circle (MobileBottomNav).
    { label: "Available", href: "/driver/available-loads", icon: Package },
    { label: "Schedule", href: "/driver/schedule", icon: Calendar },
    // Messages: the driver's chats with dispatchers and customers, and channels.
    { label: "Messages", href: "/driver/channels", icon: MessageSquare },
    { label: "Profile", href: "/driver/profile", icon: User },
];

export const customerNav: BottomNavItem[] = [
    { label: "Home", href: "/customer", icon: Wrench },
    { label: "Rewards", href: "/customer/membership", icon: Crown },
    // No fixed center tab: the open page's tab becomes the circle (MobileBottomNav).
    { label: "Shop", href: "/customer/shop", icon: Car },
    { label: "Wallet", href: "/customer/payments", icon: Wallet },
    // My Shipments in Refer's place (2026-11-13); Refer & Earn stays in the menu.
    { label: "Shipments", href: "/customer/shipments", icon: Truck },
];

// Inside the iPhone app: only finished sections (Rewards, Wallet and Refer are
// still in development, see lib/customer-in-development), so finished ones
// take their place (2026-11-11).
export const customerAppNav: BottomNavItem[] = [
    { label: "Home", href: "/customer", icon: Wrench },
    { label: "Shipments", href: "/customer/shipments", icon: Truck },
    { label: "Shop", href: "/customer/shop", icon: Car },
    { label: "Wishlist", href: "/customer/saved", icon: Heart },
];

/** Native bottom bar after launch readiness: Rewards returns when membership is ready. */
export function customerAppNavFor(readyPaths?: string[] | null): BottomNavItem[] {
    if (!readyPaths?.includes("/customer/membership")) return customerAppNav;
    return [
        { label: "Home", href: "/customer", icon: Wrench },
        { label: "Rewards", href: "/customer/membership", icon: Crown },
        { label: "Shop", href: "/customer/shop", icon: Car },
        { label: "Wishlist", href: "/customer/saved", icon: Heart },
    ];
}