"use client";

import * as React from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Calendar,
  Car,
  Clock,
  Users,
  Plus,
  RefreshCw,
  ArrowLeft,
  Contact,
  TrendingUp,
  MapPin,
  Sparkles,
  ChevronRight,
  History,
  ClipboardCheck,
  UserRound,
  Tv,
} from "lucide-react";
import { AppointmentCalendar, CalendarViewMode } from "@/components/AppointmentCalendar";
import { BookedTab } from "@/components/BookedTab";
import { CreateAppointmentModal } from "@/components/CreateAppointmentModal";
import { AppointmentDetailsModal } from "@/components/AppointmentDetailsModal";
import { CrmCalendarConnect } from "@/components/CrmCalendarConnect";
import { CrmTeamCalendarStatus } from "@/components/CrmTeamCalendarStatus";
import { BookedTodayCard } from "@/components/BookedTodayCard";
import { CrmCalendarSyncButton } from "@/components/CrmCalendarSyncButton";
import { CustomerCredentialsTab } from "@/components/CustomerCredentialsTab";
import type { LeadNavParams } from "@/components/CustomerCredentialsTab";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/AuthProvider";
import {
  FullscreenProvider,
  useFullscreen,
  TabOption,
} from "@/components/FullscreenProvider";
import {
  PaneToolbar,
  MultiPaneContainer,
  FullscreenWrapper,
} from "@/components/MultiPaneLayout";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { fmtWeekdayDateMDT, fmtTimeMDT, MDT_TZ, mdtCalendarDate, mdtDayRangeUtc, mdtMonthKey, todayStrMDT } from "@/lib/timezone";
import { getAppointmentStatusStyle as getStatusStyle } from "@/lib/appointmentStatus";
import { AppointmentStatusPills, AppointmentStatusPillTab } from "@/components/appointments/atomic/AppointmentStatusPills";
import { AppointmentsLoadFailed, FollowUpPanel } from "@/components/appointments/FollowUpPanel";
import { AppointmentStaffFilter } from "@/components/appointments/AppointmentStaffFilter";
import { AppointmentCarSearch, NoCarMatches } from "@/components/appointments/AppointmentCarSearch";
import {
  NO_CAR_SEARCH,
  carChoices,
  carLine,
  carSearchResult,
  cardCars,
  isCarSearchOn,
  isOnCalendar,
  matchesCarSearch,
  nearestAppointment,
  type CarSearch,
  type CarSearchTab,
} from "@/lib/appointment-cars";
import { FOLLOW_UP_DAYS, calendarGridDays, followUpAppointments, mergeAppointments, readAppointmentList } from "@/lib/appointment-follow-up";
import {
  ALL_TIME,
  PAY_PERIOD,
  PERIOD_CHOICES,
  appointmentInPayPeriod,
  appointmentPeriodLabel,
  appointmentPeriodParams,
  duplicatesHiddenNote,
  emptyAppointmentListMeta,
  liveOpenCount,
  mergeAppointmentListMeta,
  readAppointmentListMeta,
  uniqueVisitTotal,
  type AppointmentCounts,
  type AppointmentListMeta,
  type AppointmentPeriodChoice,
} from "@/lib/appointment-pay-period";
import { customerHeadline } from "@/lib/appointment-customer";
import type { Appointment } from "@/types/appointment";
import {
  ALL_STAFF,
  MY_APPOINTMENTS,
  STAFF_FILTER_STORAGE_KEY,
  appointmentPerson,
  checkedStaffChoice,
  readAllParts,
  readAppointmentStaff,
  staffChoiceLabel,
  staffParams,
} from "@/lib/appointment-staff-filter";


const CALENDAR_VIEW_MODE_STORAGE_KEY = "crm-appointments-calendar-view-mode";

const TAB_OPTIONS: TabOption[] = [
  { id: "calendar",  label: "Calendar View",        icon: <Calendar className="h-3.5 w-3.5" /> },
  { id: "upcoming",  label: "Upcoming",             icon: <Clock    className="h-3.5 w-3.5" /> },
  { id: "follow-up", label: "Follow up",            icon: <ClipboardCheck className="h-3.5 w-3.5" /> },
  { id: "history",   label: "History",              icon: <History  className="h-3.5 w-3.5" /> },
  { id: "booked",    label: "Booked",               icon: <Users    className="h-3.5 w-3.5" /> },
  { id: "customers", label: "Customer Credentials", icon: <Contact  className="h-3.5 w-3.5" /> },
];

// The tabs that list appointments, so they can be searched by vehicle (2026-12-15).
const CAR_SEARCH_TABS = new Set<string>(["calendar", "upcoming", "follow-up", "history"] satisfies CarSearchTab[]);

// Upcoming shows this many at a time, with Show more (2026-12-14).
const UPCOMING_PAGE = 20;

function formatDateLabel(date: Date) {
  const dateStr = date.toLocaleDateString('en-US', { timeZone: MDT_TZ });
  const todayStr = new Date().toLocaleDateString('en-US', { timeZone: MDT_TZ });
  const tomorrowStr = new Date(Date.now() + 86400000).toLocaleDateString('en-US', { timeZone: MDT_TZ });
  if (dateStr === todayStr) return "Today";
  if (dateStr === tomorrowStr) return "Tomorrow";
  return fmtWeekdayDateMDT(date);
}


interface StatCardProps {
  label: string;
  value: number;
  icon: React.ReactNode;
  accentClass: string;
  iconBgClass: string;
  iconColorClass: string;
  sublabel?: string;
  loading?: boolean;
}

function StatCard({
  label,
  value,
  icon,
  accentClass,
  iconBgClass,
  iconColorClass,
  sublabel,
  loading,
}: StatCardProps) {
  return (
    <div className="group relative overflow-hidden rounded-xl border bg-card px-4 py-4 shadow-sm transition-all duration-200 hover:shadow-md hover:border-border/80">
      <div className={cn("absolute top-0 left-0 right-0 h-0.75 rounded-t-xl", accentClass)} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground [overflow-wrap:anywhere]">
            {label}
          </p>
          {loading ? (
            <div className="mt-2 h-8 w-16 animate-pulse rounded-md bg-muted" />
          ) : (
            <p className="mt-1 text-3xl font-bold tabular-nums leading-none">
              {value.toLocaleString()}
            </p>
          )}
          {sublabel && (
            <p className="mt-1 text-xs text-muted-foreground">{sublabel}</p>
          )}
        </div>
        <div
          className={cn(
            "mt-0.5 shrink-0 rounded-lg p-2 transition-colors group-hover:scale-105",
            iconBgClass
          )}
        >
          <span className={iconColorClass}>{icon}</span>
        </div>
      </div>
    </div>
  );
}


function UpcomingAppointmentCard({
  appointment,
  onClick,
  showPerson = false,
  carSearch = NO_CAR_SEARCH,
}: {
  appointment: any;
  onClick: () => void;
  /** Whose appointment it is, when the list has more than one person's (2026-12-15). */
  showPerson?: boolean;
  /** The car being searched for shows first (2026-12-15). */
  carSearch?: CarSearch;
}) {
  const start = new Date(appointment.startTime);
  const style = getStatusStyle(appointment.status);
  const person = showPerson ? appointmentPerson(appointment) : "";
  const cars = cardCars(appointment.cars, carSearch);
  // Customer, vehicle and stock number first, then the appointment's own title (2026-12-19).
  const headline = customerHeadline(appointment, cars.shown[0]);
  const headlineVin = headline ? cars.shown[0]?.vin : "";
  const listedCars = headline ? cars.shown.slice(1) : cars.shown;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => e.key === "Enter" && onClick()}
      className="group relative flex cursor-pointer gap-4 overflow-hidden rounded-xl border bg-card p-4 shadow-sm transition-all duration-200 hover:shadow-md hover:border-primary/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className={cn("absolute left-0 top-0 bottom-0 w-1 rounded-l-xl", style.bar)} />

      { }
      <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-lg bg-muted/60 px-0.5 py-2 text-center">
        <span className="text-[10px] font-bold uppercase text-muted-foreground">
          {formatDateLabel(start)}
        </span>
        <span className="mt-0.5 text-base font-bold tabular-nums leading-none">
          {fmtTimeMDT(start).split(' ')[0]}
        </span>
        <span className="text-[10px] text-muted-foreground">{fmtTimeMDT(start).split(' ')[1]}</span>
      </div>

      { }
      <div className="min-w-0 flex-1 space-y-1">
        {/* On phones the status goes on its own line, so the long first line keeps the full width. */}
        <div className="flex flex-col-reverse items-start gap-1.5 sm:flex-row sm:justify-between sm:gap-2">
          <h4 className="min-w-0 font-semibold leading-tight pr-1 [overflow-wrap:anywhere]" data-testid="appointment-headline">
            {headline || appointment.title}
          </h4>
          <Badge
            variant="outline"
            className={cn(
              "shrink-0 text-[10px] font-semibold uppercase tracking-wide border",
              style.pill
            )}
          >
            {appointment.status}
          </Badge>
        </div>

        {headline && (
          <p className="text-sm text-foreground/80 [overflow-wrap:anywhere]" data-testid="appointment-title">{appointment.title}</p>
        )}

        {appointment.description && (
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {appointment.description}
          </p>
        )}

        {(headlineVin || listedCars.length > 0) && (
          <div className="space-y-0.5 text-xs text-foreground/80" data-testid="appointment-cars">
            {headlineVin && <p>VIN ending {headlineVin.slice(-6)}</p>}
            {listedCars.map((car) => (
              <p key={car.key} className="flex min-w-0 items-start gap-1">
                <Car className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="sr-only">Vehicle: </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">{carLine(car)}</span>
              </p>
            ))}
            {cars.more > 0 && <p className="pl-4 text-muted-foreground">+{cars.more} more</p>}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {start.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: MDT_TZ })}
          </span>
          {person && (
            <span className="flex min-w-0 items-start gap-1 font-medium text-foreground/80" data-testid="appointment-person">
              <UserRound className="mt-0.5 h-3 w-3 shrink-0" />
              <span className="sr-only">With </span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{person}</span>
            </span>
          )}
          {appointment.location && (
            <span className="flex min-w-0 items-start gap-1">
              <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
              <span className="min-w-0 [overflow-wrap:anywhere]">{appointment.location}</span>
            </span>
          )}
          {appointment.entryType && (
            <Badge
              variant="secondary"
              className="h-4 px-1.5 text-[10px] font-medium capitalize"
            >
              {appointment.entryType.replace("-", " ")}
            </Badge>
          )}
        </div>
      </div>

      <ChevronRight className="mt-1 h-4 w-4 shrink-0 self-start text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-muted-foreground" />
    </div>
  );
}


interface CustomTabBarProps {
  value: string;
  onChange: (id: string) => void;
  upcomingCount: number;
  followUpCount: number;
  historyCount: number;
  bookedCount: number;
  customerCount: number;
}

function CustomTabBar({
  value,
  onChange,
  upcomingCount,
  followUpCount,
  historyCount,
  bookedCount,
  customerCount,
}: CustomTabBarProps) {
  const tabs = [
    {
      id: "calendar",
      label: "Calendar",
      icon: <Calendar className="h-3.5 w-3.5" />,
      count: null,
    },
    {
      id: "upcoming",
      label: "Upcoming",
      icon: <Clock className="h-3.5 w-3.5" />,
      count: upcomingCount > 0 ? upcomingCount : null,
    },
    {
      id: "follow-up",
      label: "Follow up",
      icon: <ClipboardCheck className="h-3.5 w-3.5" />,
      count: followUpCount > 0 ? followUpCount : null,
    },
    {
      id: "history",
      label: "History",
      icon: <History className="h-3.5 w-3.5" />,
      count: historyCount > 0 ? historyCount : null,
    },
    {
      id: "booked",
      label: "Booked",
      icon: <Users className="h-3.5 w-3.5" />,
      count: bookedCount > 0 ? bookedCount : null,
    },
    {
      id: "customers",
      label: "Credentials",
      icon: <Contact className="h-3.5 w-3.5" />,
      count: customerCount > 0 ? customerCount : null,
    },
  ];

  return (
    <div
      role="navigation"
      aria-label="Appointment views"
      className="min-w-0"
    >
      {/* Tabs wrap onto a second row on narrow screens instead of scrolling sideways (2026-12-12). */}
      <div className="flex flex-wrap gap-0.5 rounded-xl border bg-muted/50 p-1 backdrop-blur-sm">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-all duration-200 whitespace-nowrap sm:gap-2 sm:px-3.5 sm:text-sm",
              value === tab.id
                ? "bg-card text-foreground shadow-sm ring-1 ring-border/50"
                : "text-muted-foreground hover:text-foreground hover:bg-card/50"
            )}
          >
            <span
              className={cn(
                "transition-colors",
                value === tab.id ? "text-primary" : ""
              )}
            >
              {tab.icon}
            </span>
            {tab.label}
            {tab.count !== null && (
              <span
                className={cn(
                  "flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums",
                  value === tab.id
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {tab.count! > 99 ? "99+" : tab.count}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}


const CALENDAR_VIEW_OPTIONS: Array<{ id: CalendarViewMode; label: string }> = [
  { id: "month", label: "Month" },
  { id: "week", label: "Week" },
  { id: "day", label: "Day" },
  { id: "agenda", label: "Agenda" },
];

function PayPeriodSwitcher({
  value,
  onChange,
  label,
}: {
  value: AppointmentPeriodChoice;
  onChange: (choice: AppointmentPeriodChoice) => void;
  label: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div
        role="tablist"
        aria-label="Pay period"
        className="flex flex-wrap gap-0.5 rounded-lg border bg-muted/40 p-0.5"
      >
        {PERIOD_CHOICES.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={value === option.id}
            onClick={() => onChange(option.id)}
            className={cn(
              "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
              value === option.id
                ? "bg-card text-foreground shadow-sm ring-1 ring-border/50"
                : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{label}</p>
    </div>
  );
}

function PayPeriodSummary({
  counts,
}: {
  counts: AppointmentCounts | null;
}) {
  if (!counts) return null;
  const pills = [
    { key: "open", label: "Open", value: counts.open },
    { key: "completed", label: "Completed", value: counts.completed },
    { key: "cancelled", label: "Cancelled", value: counts.cancelled },
    { key: "noShow", label: "No-show", value: counts.noShow },
  ].filter((pill) => typeof pill.value === "number");
  const hidden = duplicatesHiddenNote(counts);
  if (!pills.length && !hidden) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {pills.map((pill) => (
        <span
          key={pill.key}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border/60 bg-card px-2.5 py-1 text-[11px] font-semibold tabular-nums text-foreground"
        >
          {pill.label}
          <span className="rounded-full bg-muted px-1.5 text-[10px] leading-4">{pill.value}</span>
        </span>
      ))}
      {hidden && (
        <span className="text-[11px] text-muted-foreground">{hidden}</span>
      )}
    </div>
  );
}

function CalendarViewSwitcher({
  value, onChange,
}: {
  value: CalendarViewMode;
  onChange: (mode: CalendarViewMode) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Calendar view"
      className="flex shrink-0 gap-0.5 rounded-lg border bg-muted/40 p-0.5"
    >
      {CALENDAR_VIEW_OPTIONS.map((option) => (
        <button
          key={option.id}
          type="button"
          role="tab"
          aria-selected={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
            value === option.id
              ? "bg-card text-foreground shadow-sm ring-1 ring-border/50"
              : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function AppointmentSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="relative flex gap-4 rounded-xl border bg-card p-4">
          <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-xl bg-muted animate-pulse" />
          <div className="w-16 h-14 rounded-lg bg-muted animate-pulse shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-48 rounded bg-muted animate-pulse" />
            <div className="h-3 w-32 rounded bg-muted animate-pulse" />
            <div className="h-3 w-56 rounded bg-muted animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}


function UpcomingEmpty({ onCreateAppointment, whose }: { onCreateAppointment: () => void; whose: string | null }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed bg-muted/20 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
        <Sparkles className="h-7 w-7 text-primary" />
      </div>
      <div className="space-y-1">
        <p className="text-base font-semibold">No upcoming appointments</p>
        <p className="text-sm text-muted-foreground max-w-xs [overflow-wrap:anywhere]">
          {whose
            ? `${whose} has no customer appointments coming up.`
            : "Schedule your first appointment to keep track of your customer meetings."}
        </p>
      </div>
      <Button onClick={onCreateAppointment} size="sm" className="mt-1">
        <Plus className="mr-2 h-4 w-4" />
        Create Appointment
      </Button>
    </div>
  );
}


function SectionHeader({
  title,
  subtitle,
  count,
}: {
  title: string;
  subtitle?: string;
  count?: number;
}) {
  return (
    <div className="flex items-center justify-between pb-2">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold">{title}</h2>
          {count !== undefined && count > 0 && (
            <Badge variant="secondary" className="h-5 rounded-full px-2 text-xs tabular-nums">
              {count}
            </Badge>
          )}
        </div>
        {subtitle && (
          <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

type HistoryFilter = "all" | "cancelled" | "completed" | "no-show";

function HistoryPanel({
  appointments,
  loading,
  filter,
  onFilterChange,
  counts,
  onAppointmentClick,
  showPerson,
  carSearch,
}: {
  appointments: any[];
  loading: boolean;
  filter: HistoryFilter;
  onFilterChange: (filter: HistoryFilter) => void;
  counts: { all: number; cancelled: number; completed: number; noShow: number };
  onAppointmentClick: (appointment: any) => void;
  showPerson: boolean;
  carSearch: CarSearch;
}) {
  const filters: AppointmentStatusPillTab[] = [
    { key: "all", label: "All", count: counts.all },
    { key: "cancelled", label: "Cancelled", count: counts.cancelled },
    { key: "completed", label: "Completed", count: counts.completed },
    { key: "no-show", label: "No-show", count: counts.noShow },
  ];

  return (
    <div className="space-y-3">
      <SectionHeader
        title="Appointment History"
        subtitle="Cancelled, completed, and no-show appointments"
        count={appointments.length}
      />

      <AppointmentStatusPills
        tabs={filters}
        active={filter}
        onChange={(key) => onFilterChange(key as HistoryFilter)}
      />

      {loading ? (
        <AppointmentSkeleton />
      ) : appointments.length === 0 && isCarSearchOn(carSearch) ? (
        <NoCarMatches />
      ) : appointments.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed bg-muted/20 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
            <History className="h-5 w-5 text-muted-foreground" />
          </div>
          <div>
            <p className="text-sm font-semibold">No appointments in this history view</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Cancelled, completed, or no-show appointments will appear here.
            </p>
          </div>
        </div>
      ) : (
        appointments.map((apt: any) => (
          <UpcomingAppointmentCard
            key={apt._id}
            appointment={apt}
            onClick={() => onAppointmentClick(apt)}
            showPerson={showPerson}
            carSearch={carSearch}
          />
        ))
      )}
    </div>
  );
}


function AppointmentsPageInner() {
  const router = useRouter();
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const { isFullscreen } = useFullscreen();

  const [activeTab, setActiveTab] = React.useState("upcoming");
  const [historyFilter, setHistoryFilter] = React.useState<HistoryFilter>("all");
  const [upcomingStatusFilter, setUpcomingStatusFilter] = React.useState<"all" | "scheduled" | "confirmed">("all");
  const [upcomingShown, setUpcomingShown] = React.useState(UPCOMING_PAGE);
  const [createModalOpen, setCreateModalOpen] = React.useState(false);
  const [detailsModalOpen, setDetailsModalOpen] = React.useState(false);
  const [selectedAppointment, setSelectedAppointment] = React.useState<any>(null);
  const [preselectedDate, setPreselectedDate] = React.useState<Date | undefined>();
  // Opens on today in Utah, not the computer's own date (2026-12-14).
  const [currentMonth, setCurrentMonth] = React.useState(() => mdtCalendarDate(new Date()));
  const [calendarViewMode, setCalendarViewMode] = React.useState<CalendarViewMode>(() => {
    if (typeof window === "undefined") return "month";
    const stored = window.localStorage.getItem(CALENDAR_VIEW_MODE_STORAGE_KEY);
    return stored === "week" || stored === "day" || stored === "agenda" || stored === "month" ? stored : "month";
  });
  const [periodChoice, setPeriodChoice] = React.useState<AppointmentPeriodChoice>(PAY_PERIOD);
  const choosePeriod = React.useCallback((choice: AppointmentPeriodChoice) => {
    setPeriodChoice(choice);
    setUpcomingShown(UPCOMING_PAGE);
  }, []);

  React.useEffect(() => {
    window.localStorage.setItem(CALENDAR_VIEW_MODE_STORAGE_KEY, calendarViewMode);
  }, [calendarViewMode]);

  // Whose appointments the page shows (2026-12-15); this device remembers the last choice.
  const [staffChoice, setStaffChoice] = React.useState(() => {
    if (typeof window === "undefined") return MY_APPOINTMENTS;
    return window.localStorage.getItem(STAFF_FILTER_STORAGE_KEY) || MY_APPOINTMENTS;
  });
  const chooseStaff = React.useCallback((choice: string) => {
    setStaffChoice(choice);
    setUpcomingShown(UPCOMING_PAGE);
    window.localStorage.setItem(STAFF_FILTER_STORAGE_KEY, choice);
  }, []);

  // Find by vehicle (2026-12-15): narrows the four appointment tabs and their counts.
  // The lists follow a moment behind the typing, so the box never feels slow.
  const [carSearch, setCarSearch] = React.useState<CarSearch>(NO_CAR_SEARCH);
  const listSearch = React.useDeferredValue(carSearch);
  const isSearching = isCarSearchOn(listSearch);
  const changeCarSearch = React.useCallback((search: CarSearch) => {
    setCarSearch(search);
    setUpcomingShown(UPCOMING_PAGE);
  }, []);

  const handleLeadNavigate = React.useCallback(
    (params: LeadNavParams) => {
      if (params.leadId) {
        router.push(`/crm/leads?leadId=${params.leadId}`);
      } else if (params.leadSearch) {
        router.push(`/crm/leads?leadSearch=${encodeURIComponent(params.leadSearch)}`);
      } else {
        router.push("/crm/leads");
      }
    },
    [router]
  );

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("calendar_connected") === "true") {
      window.history.replaceState({}, "", "/crm/appointments");
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["appointments"] });
      }, 1000);
    }
    if (params.get("calendar") === "connected")
      window.history.replaceState({}, "", "/crm/appointments");
    if (params.get("calendar_error"))
      window.history.replaceState({}, "", "/crm/appointments");
    const tabParam = params.get("tab");
    if (tabParam && TAB_OPTIONS.some((t) => t.id === tabParam)) setActiveTab(tabParam);
  }, [queryClient]);

  const getAuthHeaders = async () => {
    const token = await getToken();
    return { headers: { Authorization: `Bearer ${token}` } };
  };

  // ── Data queries ──────────────────────────────────────────────────────────

  const {
    data: staff = [],
    isSuccess: isStaffLoaded,
    isError: isStaffError,
    refetch: refetchStaff,
  } = useQuery({
    queryKey: ["appointment-staff"],
    queryFn: async () => {
      const headers = await getAuthHeaders();
      const response = await apiClient.get("/api/crm/calendar/appointment-staff", headers);
      return readAppointmentStaff(response.data);
    },
    staleTime: 5 * 60_000,
  });
  // Someone who left the team can't stay chosen.
  const checkedChoice = isStaffLoaded ? checkedStaffChoice(staffChoice, staff) : staffChoice;
  React.useEffect(() => {
    if (checkedChoice !== staffChoice) chooseStaff(checkedChoice);
  }, [checkedChoice, staffChoice, chooseStaff]);
  const isMine = checkedChoice === MY_APPOINTMENTS;

  // A whole team's list can be longer than one answer from the server, so it's read in parts.
  const loadAppointments = async (params: Record<string, unknown>, enough?: (items: Appointment[]) => boolean) => {
    let meta: AppointmentListMeta = emptyAppointmentListMeta();
    const result = await readAllParts<Appointment>(async (part) => {
      const headers = await getAuthHeaders();
      const response = await apiClient.get("/api/crm/calendar/appointments", {
        ...headers,
        params: { ...params, ...staffParams(checkedChoice), ...part },
      });
      meta = mergeAppointmentListMeta(meta, readAppointmentListMeta(response.data));
      return readAppointmentList<Appointment>(response.data);
    }, enough);
    return { ...result, ...meta };
  };

  // Upcoming = from the start of today, oldest first; past = before today,
  // newest first (2026-12-12). One list of the oldest 500 used to hide the
  // newest appointments once someone had more than 500.
  // These lists reload every time the page opens, so appointments booked elsewhere (for
  // example from a lead) show at once, and a failed load says so with Try again instead
  // of looking like no appointments (2026-12-14).
  const {
    data: upcomingList,
    isLoading: isGlobalLoading,
    isError: isUpcomingError,
    isFetching: isUpcomingFetching,
    refetch: refetchUpcoming,
  } = useQuery({
    queryKey: ["appointments", "global", checkedChoice, periodChoice],
    queryFn: () => loadAppointments({ ...appointmentPeriodParams(periodChoice) }),
    staleTime: 30_000,
    refetchOnMount: "always",
  });

  const {
    data: pastList,
    isLoading: isPastLoading,
    isError: isPastError,
    isFetching: isPastFetching,
    refetch: refetchPast,
  } = useQuery({
    queryKey: ["appointments", "past", checkedChoice, periodChoice],
    queryFn: () => {
      const todayStart = Date.parse(mdtDayRangeUtc(todayStrMDT()).start);
      // The latest ones, and always at least the days Follow up needs.
      const oldestNeeded = todayStart - (FOLLOW_UP_DAYS + 1) * 24 * 60 * 60 * 1000;
      return loadAppointments(
        { ...appointmentPeriodParams(periodChoice), sort: "desc" },
        periodChoice === ALL_TIME
          ? (items) => Date.parse(String(items[items.length - 1]?.startTime)) < oldestNeeded
          : undefined
      );
    },
    staleTime: 30_000,
    refetchOnMount: "always",
  });

  const inSelectedPeriod = React.useCallback(
    (appointment: { startTime?: unknown }) =>
      Boolean(upcomingList?.period || pastList?.period) || appointmentInPayPeriod(appointment.startTime, periodChoice),
    [upcomingList?.period, pastList?.period, periodChoice]
  );
  const globalAppointments = React.useMemo(
    () => (upcomingList?.items ?? []).filter(inSelectedPeriod),
    [upcomingList, inSelectedPeriod]
  );
  const allAppointments = React.useMemo(
    () => mergeAppointments(pastList?.items ?? [], upcomingList?.items ?? []).filter(inSelectedPeriod),
    [pastList, upcomingList, inSelectedPeriod]
  );
  const refetchGlobal = React.useCallback(
    () => Promise.all([refetchUpcoming(), refetchPast()]),
    [refetchUpcoming, refetchPast]
  );

  // A tab click reloads any appointment list that is no longer fresh (2026-12-14).
  const handleTabChange = React.useCallback(
    (tab: string) => {
      setActiveTab(tab);
      void queryClient.refetchQueries({ queryKey: ["appointments"], type: "active", stale: true });
    },
    [queryClient]
  );

  // The whole month grid, in Utah days (2026-12-12): the last day of the month
  // was missing, and weeks running into the next or previous month showed
  // those days empty. The week and day being viewed are always in this grid.
  const calendarRange = React.useMemo(() => {
    const { first, last } = calendarGridDays(currentMonth);
    return { first, last, startDate: mdtDayRangeUtc(first).start, endDate: mdtDayRangeUtc(last).end };
  }, [currentMonth]);

  const {
    data: calendarAppointments = [],
    isLoading: isCalendarLoading,
    isError: isCalendarError,
    isFetching: isCalendarFetching,
    refetch: refetchCalendar,
  } = useQuery({
    queryKey: ["appointments", "calendar", calendarRange.first, calendarRange.last, checkedChoice],
    queryFn: async () =>
      (await loadAppointments({ startDate: calendarRange.startDate, endDate: calendarRange.endDate })).items,
    staleTime: 60_000,
    refetchOnMount: "always",
  });

  const { data: customerBookingsCount = 0 } = useQuery({
    queryKey: ["customer-bookings-count", periodChoice],
    queryFn: async () => {
      try {
        const headers = await getAuthHeaders();
        const response = await apiClient.get(
          "/api/appointments/customer-bookings/list",
          { ...headers, params: appointmentPeriodParams(periodChoice) }
        );
        const data = response.data?.data || response.data;
        if (typeof response.data?.total === "number") return response.data.total;
        if (typeof data?.total === "number") return data.total;
        return data.appointments?.length || 0;
      } catch {
        return 0;
      }
    },
  });

  const {
    data: customerBookingHistoryAppointments = [],
    isLoading: isCustomerBookingHistoryLoading,
    isError: isCustomerBookingHistoryError,
    isFetching: isCustomerBookingHistoryFetching,
    refetch: refetchCustomerBookingHistory,
  } = useQuery({
    // The lists above leave out cancelled appointments, so History reads the
    // finished and cancelled customer appointments itself, for the same people
    // as the rest of the page (2026-12-15).
    queryKey: ["customer-bookings-history-source", checkedChoice, periodChoice],
    queryFn: async () => {
      const list = await loadAppointments({ history: "true", ...appointmentPeriodParams(periodChoice) });
      return list.period ? list.items : list.items.filter((apt) => appointmentInPayPeriod(apt.startTime, periodChoice));
    },
    staleTime: 30_000,
  });

  const { data: overviewStats } = useQuery({
    queryKey: ["appointments", "stats-overview", checkedChoice, periodChoice],
    queryFn: async () => {
      try {
        const headers = await getAuthHeaders();
        const response = await apiClient.get("/api/appointments/stats/overview", {
          ...headers,
          params: { ...appointmentPeriodParams(periodChoice), ...staffParams(checkedChoice) },
        });
        return readAppointmentListMeta(response.data);
      } catch {
        return emptyAppointmentListMeta();
      }
    },
    staleTime: 30_000,
  });

  const { data: customerCount = 0 } = useQuery({
    queryKey: ["customers-count"],
    queryFn: async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await apiClient.get("/api/customers/stats", headers);
        return res.data?.data?.total ?? 0;
      } catch {
        return 0;
      }
    },
    staleTime: 60_000,
  });

  // ── Derived data ──────────────────────────────────────────────────────────

  const overviewCounts = upcomingList?.counts ?? pastList?.counts ?? overviewStats?.counts ?? null;
  const overviewPeriod = upcomingList?.period ?? pastList?.period ?? overviewStats?.period ?? null;
  const periodLabel = appointmentPeriodLabel(periodChoice, overviewPeriod);

  const stats = React.useMemo(() => {
    const today = new Date(mdtDayRangeUtc(todayStrMDT()).start);
    const tomorrow = new Date(mdtDayRangeUtc(todayStrMDT(1)).start);
    return {
      total: uniqueVisitTotal(upcomingList?.total ?? pastList?.total, allAppointments.length),
      upcoming: globalAppointments.filter((apt: any) => {
        const start = new Date(apt.startTime);
        return (
          start >= today &&
          !["cancelled", "completed", "no-show"].includes(apt.status)
        );
      }).length,
      today: globalAppointments.filter((apt: any) => {
        const start = new Date(apt.startTime);
        return (
          start >= today &&
          start < tomorrow &&
          !["cancelled", "completed", "no-show"].includes(apt.status)
        );
      }).length,
      cancelled: allAppointments.filter(
        (apt: any) => apt.status === "cancelled"
      ).length,
      completed: allAppointments.filter(
        (apt: any) => apt.status === "completed"
      ).length,
      noShow: allAppointments.filter(
        (apt: any) => apt.status === "no-show"
      ).length,
      history: allAppointments.filter((apt: any) =>
        ["cancelled", "completed", "no-show"].includes(apt.status)
      ).length,
    };
  }, [globalAppointments, allAppointments, upcomingList, pastList]);

  const upcomingAppointments = React.useMemo(() => {
    const today = new Date(mdtDayRangeUtc(todayStrMDT()).start);
    return globalAppointments
      .filter((apt: any) => {
        const start = new Date(apt.startTime);
        return (
          start >= today &&
          !["cancelled", "completed", "no-show"].includes(apt.status) &&
          matchesCarSearch(apt.cars, listSearch)
        );
      })
      .sort(
        (a: any, b: any) =>
          new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      );
  }, [globalAppointments, listSearch]);

  const historyAppointments = React.useMemo(() => {
    const terminalStatuses = new Set(["cancelled", "completed", "no-show"]);
    const byId = new Map<string, any>();

    // Cancelled customer appointments only come with this list. Add it first,
    // then let the other lists replace duplicates.
    for (const apt of customerBookingHistoryAppointments) {
      const status = String(apt?.status || "").toLowerCase();
      const id = String(apt?._id || "");
      if (id && terminalStatuses.has(status)) {
        byId.set(id, apt);
      }
    }

    for (const apt of allAppointments) {
      const status = String(apt?.status || "").toLowerCase();
      const id = String(apt?._id || "");
      if (id && terminalStatuses.has(status)) {
        byId.set(id, apt);
      }
    }

    // History is activity-oriented: a recently cancelled/completed appointment
    // should be easy to find even when its original scheduled date is older.
    return Array.from(byId.values()).filter((apt) => matchesCarSearch(apt.cars, listSearch)).sort((a: any, b: any) => {
      const aDate = new Date(a.updatedAt || a.startTime).getTime();
      const bDate = new Date(b.updatedAt || b.startTime).getTime();
      return bDate - aDate;
    });
  }, [allAppointments, customerBookingHistoryAppointments, listSearch]);

  // Follow up (2026-12-12): ended in the last 30 days, never marked Completed or No-show.
  const [followUpNow, setFollowUpNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setFollowUpNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const followUpList = React.useMemo(
    () => followUpAppointments(allAppointments, followUpNow).filter((apt) => matchesCarSearch(apt.cars, listSearch)),
    [allAppointments, followUpNow, listSearch]
  );

  // Month view shows only that month, as before; week, day and agenda use the
  // whole grid so days in the next or previous month show their appointments.
  const calendarItems = React.useMemo(() => {
    const found = calendarAppointments.filter((apt) => matchesCarSearch(apt.cars, listSearch));
    if (calendarViewMode !== "month") return found;
    const monthKey = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, "0")}`;
    return found.filter((apt: { startTime?: string }) => Boolean(apt?.startTime) && mdtMonthKey(String(apt.startTime)) === monthKey);
  }, [calendarAppointments, calendarViewMode, currentMonth, listSearch]);

  // Year, Make and Model list only what these appointments have.
  const vehicleChoices = React.useMemo(
    () => carChoices([...allAppointments, ...customerBookingHistoryAppointments, ...calendarAppointments], carSearch),
    [allAppointments, customerBookingHistoryAppointments, calendarAppointments, carSearch]
  );

  const historyCounts = React.useMemo(() => ({
    all: historyAppointments.length,
    cancelled: historyAppointments.filter((apt: any) => apt.status === "cancelled").length,
    completed: historyAppointments.filter((apt: any) => apt.status === "completed").length,
    noShow: historyAppointments.filter((apt: any) => apt.status === "no-show").length,
  }), [historyAppointments]);

  const filteredHistoryAppointments = React.useMemo(() => {
    if (historyFilter === "all") return historyAppointments;
    return historyAppointments.filter((apt: any) => apt.status === historyFilter);
  }, [historyAppointments, historyFilter]);

  const upcomingStatusCounts = React.useMemo(() => ({
    all: upcomingAppointments.length,
    scheduled: upcomingAppointments.filter((apt: any) => apt.status === "scheduled").length,
    confirmed: upcomingAppointments.filter((apt: any) => apt.status === "confirmed").length,
  }), [upcomingAppointments]);

  const filteredUpcomingAppointments = React.useMemo(() => {
    if (upcomingStatusFilter === "all") return upcomingAppointments;
    return upcomingAppointments.filter((apt: any) => apt.status === upcomingStatusFilter);
  }, [upcomingAppointments, upcomingStatusFilter]);

  // Upcoming shows 20 at a time with Show more; it used to stop at the first 20 (2026-12-14).
  const visibleUpcoming = React.useMemo(
    () => filteredUpcomingAppointments.slice(0, upcomingShown),
    [filteredUpcomingAppointments, upcomingShown]
  );

  // What the vehicle search found, and the closest date that has a match (2026-12-15).
  const carMatches = React.useMemo(() => {
    if (!isSearching) return null;
    const dated = allAppointments.filter((apt) => matchesCarSearch(apt.cars, listSearch));
    const listed = new Set([...upcomingAppointments, ...followUpList, ...historyAppointments].map((apt) => String(apt._id)));
    const onDates = calendarItems.filter((apt) => isOnCalendar(mdtCalendarDate(new Date(apt.startTime)), calendarViewMode, currentMonth)).length;
    return {
      counts: {
        upcoming: upcomingAppointments.length,
        followUp: followUpList.length,
        history: historyAppointments.length,
        older: dated.filter((apt) => !listed.has(String(apt._id))).length,
      },
      onDates,
      nearest: onDates ? null : nearestAppointment(dated, followUpNow),
    };
  }, [isSearching, allAppointments, listSearch, upcomingAppointments, followUpList, historyAppointments, calendarItems, calendarViewMode, currentMonth, followUpNow]);

  const upcomingStatusTabs: AppointmentStatusPillTab[] = React.useMemo(() => [
    { key: "all", label: "All", count: upcomingStatusCounts.all },
    { key: "scheduled", label: "Scheduled", count: upcomingStatusCounts.scheduled },
    { key: "confirmed", label: "Confirmed", count: upcomingStatusCounts.confirmed },
  ], [upcomingStatusCounts]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleCreateAppointment = React.useCallback(() => {
    setPreselectedDate(undefined);
    setCreateModalOpen(true);
  }, []);

  const handleDateClick = React.useCallback((date?: Date) => {
    setPreselectedDate(date);
    setCreateModalOpen(true);
  }, []);

  const handleSyncComplete = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["appointments"] }),
      queryClient.invalidateQueries({ queryKey: ["customer-bookings-count"] }),
      queryClient.invalidateQueries({ queryKey: ["customer-bookings-history-source"] }),
      refetchGlobal(),
      refetchCalendar(),
    ]);
  }, [refetchGlobal, refetchCalendar, queryClient]);

  const handleAppointmentClick = React.useCallback((appointment: any) => {
    setSelectedAppointment(appointment);
    setDetailsModalOpen(true);
  }, []);

  const handleUpdateAppointment = React.useCallback(
    async (id: string, data: any) => {
      const headers = await getAuthHeaders();
      const response = await apiClient.put(`/api/crm/calendar/appointments/${id}`, data, headers);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["appointments"] }),
        queryClient.invalidateQueries({ queryKey: ["customer-bookings-count"] }),
        queryClient.invalidateQueries({ queryKey: ["customer-bookings-history-source"] }),
        refetchGlobal(),
        refetchCalendar(),
      ]);
      return response.data?.data;
    },
    [refetchGlobal, refetchCalendar, queryClient]
  );

  const handleCancelAppointment = React.useCallback(
    async (id: string, options?: { textCustomer?: boolean }) => {
      const headers = await getAuthHeaders();
      await apiClient.post(
        `/api/crm/calendar/appointments/${id}/cancel`,
        { textCustomer: options?.textCustomer === true },
        headers
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["appointments"] }),
        queryClient.invalidateQueries({ queryKey: ["customer-bookings-count"] }),
        queryClient.invalidateQueries({ queryKey: ["customer-bookings-history-source"] }),
        refetchGlobal(),
        refetchCalendar(),
      ]);
    },
    [refetchGlobal, refetchCalendar, queryClient]
  );

  const handleDeleteAppointment = React.useCallback(
    async (id: string) => {
      const headers = await getAuthHeaders();
      const deleteResponse = await apiClient.delete(`/api/crm/calendar/appointments/${id}`, headers);
      const emailNotice = deleteResponse.data?.data?.customerEmailNotice;
      if (emailNotice?.reason) {
        toast.warning(`The appointment cancellation email was not sent. ${emailNotice.reason}`);
      }

      // Unmount the details modal immediately after a successful delete so its
      // live polling hook cannot issue another request for the deleted record.
      // This happens before list refetches because those can take longer than
      // the modal lifecycle transition.
      setDetailsModalOpen(false);
      setSelectedAppointment(null);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["appointments"] }),
        queryClient.invalidateQueries({ queryKey: ["customer-bookings-count"] }),
        queryClient.invalidateQueries({ queryKey: ["customer-bookings-history-source"] }),
        refetchGlobal(),
        refetchCalendar(),
      ]);
    },
    [refetchGlobal, refetchCalendar, queryClient]
  );

  const handleCreateAppointmentSubmit = React.useCallback(
    async (data: any) => {
      const headers = await getAuthHeaders();
      await apiClient.post("/api/crm/calendar/appointments", data, headers);
      await Promise.all([
        refetchGlobal(),
        refetchCalendar(),
        queryClient.invalidateQueries({ queryKey: ["customer-bookings-count"] }),
        queryClient.invalidateQueries({ queryKey: ["customer-bookings-history-source"] }),
      ]);
    },
    [refetchGlobal, refetchCalendar, queryClient]
  );

  const handleOutcomeMarked = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["appointments"] }),
      queryClient.invalidateQueries({ queryKey: ["customer-bookings-history-source"] }),
    ]);
  }, [queryClient]);

  const renderFollowUp = React.useCallback(
    () => (
      <FollowUpPanel
        appointments={followUpList}
        loading={isGlobalLoading || isPastLoading}
        failed={isPastError || isUpcomingError}
        retrying={isPastFetching || isUpcomingFetching}
        onRetry={() => {
          // Both lists: today's ended appointments come from the upcoming one.
          void refetchGlobal();
        }}
        loadingView={<AppointmentSkeleton />}
        renderCard={(apt) => (
          <UpcomingAppointmentCard appointment={apt} onClick={() => handleAppointmentClick(apt)} showPerson={!isMine} carSearch={listSearch} />
        )}
        onMarked={handleOutcomeMarked}
        emptyView={isSearching ? <NoCarMatches /> : undefined}
      />
    ),
    [followUpList, isGlobalLoading, isPastLoading, isPastError, isUpcomingError, isPastFetching, isUpcomingFetching, refetchGlobal, handleAppointmentClick, handleOutcomeMarked, isMine, listSearch, isSearching]
  );
  const whoseAppointments = isMine ? null : checkedChoice === ALL_STAFF ? "Your team" : staffChoiceLabel(checkedChoice, staff);

  // Shared by the normal and full-screen views (2026-12-14).
  const renderUpcomingList = React.useCallback(
    () => (
      <>
        <AppointmentStatusPills
          tabs={upcomingStatusTabs}
          active={upcomingStatusFilter}
          onChange={(key) => {
            setUpcomingStatusFilter(key as typeof upcomingStatusFilter);
            setUpcomingShown(UPCOMING_PAGE);
          }}
        />
        {isGlobalLoading ? (
          <AppointmentSkeleton />
        ) : isUpcomingError ? (
          <AppointmentsLoadFailed
            message="Couldn't load the upcoming appointments."
            onRetry={() => void refetchUpcoming()}
            retrying={isUpcomingFetching}
          />
        ) : filteredUpcomingAppointments.length === 0 && isSearching ? (
          <NoCarMatches />
        ) : filteredUpcomingAppointments.length === 0 ? (
          <UpcomingEmpty onCreateAppointment={handleCreateAppointment} whose={whoseAppointments} />
        ) : (
          <>
            {visibleUpcoming.map((apt: any) => (
              <UpcomingAppointmentCard
                key={apt._id}
                appointment={apt}
                onClick={() => handleAppointmentClick(apt)}
                showPerson={!isMine}
                carSearch={listSearch}
              />
            ))}
            {filteredUpcomingAppointments.length > visibleUpcoming.length && (
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full sm:h-9 sm:w-auto"
                onClick={() => setUpcomingShown((shown) => shown + UPCOMING_PAGE)}
              >
                Show more ({filteredUpcomingAppointments.length - visibleUpcoming.length} left)
              </Button>
            )}
          </>
        )}
      </>
    ),
    [
      upcomingStatusTabs,
      upcomingStatusFilter,
      isGlobalLoading,
      isUpcomingError,
      isUpcomingFetching,
      refetchUpcoming,
      filteredUpcomingAppointments,
      visibleUpcoming,
      handleCreateAppointment,
      handleAppointmentClick,
      isMine,
      whoseAppointments,
      listSearch,
      isSearching,
    ]
  );

  const renderCalendarContent = React.useCallback(
    (loadingView: React.ReactNode) =>
      isCalendarLoading ? (
        loadingView
      ) : isCalendarError ? (
        <AppointmentsLoadFailed
          message="Couldn't load the calendar."
          onRetry={() => void refetchCalendar()}
          retrying={isCalendarFetching}
        />
      ) : (
        <AppointmentCalendar
          appointments={calendarItems}
          viewDate={currentMonth}
          onViewDateChange={setCurrentMonth}
          onCreateAppointment={handleDateClick}
          onSelectAppointment={handleAppointmentClick}
          viewMode={calendarViewMode}
          showPerson={!isMine}
        />
      ),
    [
      isCalendarLoading,
      isCalendarError,
      isCalendarFetching,
      refetchCalendar,
      calendarItems,
      currentMonth,
      handleDateClick,
      handleAppointmentClick,
      calendarViewMode,
      isMine,
    ]
  );

  // The closest date with a match, when the calendar's dates have none (2026-12-15).
  const nearestMatch = carMatches?.nearest;
  const renderCarDateLink = React.useCallback(() => {
    if (!nearestMatch || isCalendarLoading || isCalendarError) return null;
    const day = mdtCalendarDate(new Date(nearestMatch.startTime));
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-11 sm:h-8"
        data-testid="appointment-car-date"
        onClick={() => setCurrentMonth(day)}
      >
        <Calendar className="h-3.5 w-3.5" />
        Show {day.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
      </Button>
    );
  }, [nearestMatch, isCalendarLoading, isCalendarError]);

  // History is built from these lists; say so when one of them couldn't load.
  const historyLoadNote = React.useMemo(
    () =>
      (isPastError || isUpcomingError || isCustomerBookingHistoryError) && !isPastLoading && !isGlobalLoading ? (
        <AppointmentsLoadFailed
          compact
          message="Some appointments couldn't load, so History may be missing some."
          onRetry={() => {
            void refetchGlobal();
            void refetchCustomerBookingHistory();
          }}
          retrying={isPastFetching || isUpcomingFetching || isCustomerBookingHistoryFetching}
        />
      ) : null,
    [isPastError, isUpcomingError, isCustomerBookingHistoryError, isPastLoading, isGlobalLoading, refetchGlobal, refetchCustomerBookingHistory, isPastFetching, isUpcomingFetching, isCustomerBookingHistoryFetching]
  );

  // ── renderTabContent (fullscreen multi-pane mode) ─────────────────────────

  const renderTabContent = React.useCallback(
    (tabId: string) => {
      switch (tabId) {
        case "calendar":
          return (
            <div className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-end gap-2">
                {renderCarDateLink()}
                <CalendarViewSwitcher value={calendarViewMode} onChange={setCalendarViewMode} />
              </div>
              {renderCalendarContent(
                <div className="flex items-center justify-center py-8">
                  <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              )}
            </div>
          );

        case "upcoming":
          return <div className="p-4 space-y-3">{renderUpcomingList()}</div>;

        case "follow-up":
          return <div className="p-4">{renderFollowUp()}</div>;

        case "history":
          return (
            <div className="p-4 space-y-3">
              {historyLoadNote}
              <HistoryPanel
                appointments={filteredHistoryAppointments}
                loading={isGlobalLoading || isPastLoading || isCustomerBookingHistoryLoading}
                filter={historyFilter}
                onFilterChange={setHistoryFilter}
                counts={historyCounts}
                onAppointmentClick={handleAppointmentClick}
                showPerson={!isMine}
                carSearch={listSearch}
              />
            </div>
          );

        case "booked":
          return (
            <div className="p-4">
              <BookedTab period={periodChoice} />
            </div>
          );

        case "customers":
          return (
            <div className="p-4 h-full">
              <CustomerCredentialsTab onLeadNavigate={handleLeadNavigate} />
            </div>
          );

        default:
          return (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground/30 py-16">
              Unknown tab: {tabId}
            </div>
          );
      }
    },
    [
      renderCalendarContent,
      renderUpcomingList,
      renderFollowUp,
      historyLoadNote,
      isPastLoading,
      calendarViewMode,
      filteredHistoryAppointments,
      historyFilter,
      historyCounts,
      isCustomerBookingHistoryLoading,
      isGlobalLoading,
      handleAppointmentClick,
      handleLeadNavigate,
      isMine,
      listSearch,
      renderCarDateLink,
      periodChoice,
    ]
  );

  const staffFilter = (className?: string) => (
    <AppointmentStaffFilter
      value={checkedChoice}
      onChange={chooseStaff}
      staff={staff}
      loading={!isStaffLoaded && !isStaffError}
      failed={isStaffError}
      onRetry={() => void refetchStaff()}
      className={className}
    />
  );

  // The search says what it found once the lists it looks in have loaded.
  const searchTab = !isFullscreen && CAR_SEARCH_TABS.has(activeTab) ? (activeTab as CarSearchTab) : null;
  const isTabLoading = searchTab === "calendar" ? isCalendarLoading : searchTab === "upcoming" ? isGlobalLoading : false;
  const areListsLoading = isGlobalLoading || isPastLoading || isCustomerBookingHistoryLoading;
  const shownOnTab = !carMatches || !searchTab ? 0 : {
    calendar: carMatches.onDates,
    upcoming: filteredUpcomingAppointments.length,
    "follow-up": followUpList.length,
    history: filteredHistoryAppointments.length,
  }[searchTab];
  const carSearchBar = (
    <AppointmentCarSearch
      value={carSearch}
      onChange={changeCarSearch}
      choices={vehicleChoices}
      result={carMatches && !isTabLoading && (shownOnTab > 0 || !areListsLoading)
        ? carSearchResult({
            tab: searchTab,
            shown: shownOnTab,
            counts: carMatches.counts,
            canSearchTeam: isMine,
            incomplete: isUpcomingError || isPastError || isCustomerBookingHistoryError || (searchTab === "calendar" && isCalendarError),
          })
        : null}
    />
  );

  // ── Normal mode header ────────────────────────────────────────────────────

  const normalHeader = (
    <div className="overflow-x-hidden md:flex md:items-start md:justify-between md:gap-6">
      <div className="min-w-0 space-y-1">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/crm/dashboard")}
            className="h-9 w-9 shrink-0 rounded-lg border border-border/60 hover:border-primary/50 hover:bg-primary/5 p-0 transition-all"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Appointments
              </h1>
              {(isGlobalLoading || isCalendarLoading) && (
                <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Manage events, calendar, and customer records
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex w-full flex-wrap items-center gap-2 md:mt-0 md:w-auto md:justify-end md:self-start">
        <PaneToolbar tabOptions={TAB_OPTIONS} />
        <CrmCalendarSyncButton onSyncComplete={handleSyncComplete} compactOnMobile />
        <Button
          asChild
          variant="outline"
          size="sm"
          className="gap-1.5 px-3 sm:px-4"
        >
          <a href="/crm/appointments/tv" target="_blank" rel="noopener noreferrer" aria-label="Open TV board">
            <Tv className="h-4 w-4" />
            <span className="hidden sm:inline">TV Board</span>
          </a>
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={handleCreateAppointment}
          aria-label="Create appointment"
          className="bg-primary hover:bg-primary/90 gap-1.5 px-3 sm:px-4"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">New Appointment</span>
        </Button>
      </div>
    </div>
  );

  // ── Fullscreen header ─────────────────────────────────────────────────────

  const fullscreenHeader = (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-3 border-b border-border/50 bg-card shrink-0">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push("/crm/dashboard")}
          className="h-9 w-9 shrink-0 rounded-lg border border-border/50 hover:border-primary/50 hover:bg-primary/5 p-0 transition-all"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-lg sm:text-xl font-bold truncate">Appointments</h1>
      </div>
      <div className="flex items-center gap-1.5 sm:gap-2">
        <PaneToolbar tabOptions={TAB_OPTIONS} />
        <CrmCalendarSyncButton onSyncComplete={handleSyncComplete} compactOnMobile />
        <Button
          asChild
          variant="outline"
          size="sm"
          className="gap-1.5 px-3 sm:px-4"
        >
          <a href="/crm/appointments/tv" target="_blank" rel="noopener noreferrer" aria-label="Open TV board">
            <Tv className="h-4 w-4" />
            <span className="hidden sm:inline">TV Board</span>
          </a>
        </Button>
        <Button
          type="button"
          onClick={handleCreateAppointment}
          size="sm"
          aria-label="Create appointment"
          className="bg-primary hover:bg-primary/90 gap-1.5 px-3 sm:px-4"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">New Appointment</span>
        </Button>
      </div>
    </div>
  );

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <FullscreenWrapper>
        <div
          className={
            isFullscreen
              ? "flex flex-col h-full overflow-hidden"
              : "w-full space-y-6 px-4 pb-[calc(var(--mobile-bottom-nav-offset,6.25rem)+3.5rem)] pt-6 sm:px-6 md:py-6 md:pb-6"
          }
        >
          {isFullscreen ? fullscreenHeader : normalHeader}

          {isFullscreen && (
            <div className="max-h-[45dvh] shrink-0 space-y-2 overflow-y-auto border-b border-border/50 bg-card px-3 py-2 sm:px-5">
              {staffFilter()}
              <PayPeriodSwitcher value={periodChoice} onChange={choosePeriod} label={periodLabel} />
              <PayPeriodSummary counts={overviewCounts} />
              {carSearchBar}
            </div>
          )}

          {isFullscreen ? (
            <div className="flex-1 overflow-hidden">
              <MultiPaneContainer
                tabOptions={TAB_OPTIONS}
                renderTab={renderTabContent}
              />
            </div>
          ) : (
            <div className="space-y-6">
              {/* Calendar connect banner */}
              <div className="flex flex-wrap items-center gap-2">
                <CrmCalendarConnect />
                <CrmTeamCalendarStatus />
              </div>

              <BookedTodayCard />

              {staffFilter()}

              <PayPeriodSwitcher value={periodChoice} onChange={choosePeriod} label={periodLabel} />
              <PayPeriodSummary counts={overviewCounts} />

              {/* Stats grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <StatCard
                  label="Total"
                  value={stats.total}
                  icon={<Calendar className="h-4 w-4" />}
                  accentClass="bg-primary"
                  iconBgClass="bg-primary/10"
                  iconColorClass="text-primary"
                  sublabel={periodChoice === ALL_TIME ? "All appointments" : periodLabel}
                  loading={isGlobalLoading || isPastLoading}
                />
                <StatCard
                  label="Today"
                  value={stats.today}
                  icon={<Clock className="h-4 w-4" />}
                  accentClass="bg-blue-500"
                  iconBgClass="bg-blue-500/10"
                  iconColorClass="text-blue-600 dark:text-blue-400"
                  sublabel="Scheduled today"
                  loading={isGlobalLoading}
                />
                <StatCard
                  label="Upcoming"
                  value={stats.upcoming}
                  icon={<TrendingUp className="h-4 w-4" />}
                  accentClass="bg-violet-500"
                  iconBgClass="bg-violet-500/10"
                  iconColorClass="text-violet-600 dark:text-violet-400"
                  sublabel="Active pipeline"
                  loading={isGlobalLoading}
                />
                <StatCard
                  label="Cust. Bookings"
                  value={customerBookingsCount}
                  icon={<Users className="h-4 w-4" />}
                  accentClass="bg-amber-500"
                  iconBgClass="bg-amber-500/10"
                  iconColorClass="text-amber-600 dark:text-amber-400"
                  sublabel="By customers"
                />
                {/* Last card spans 2 cols on mobile so it doesn't sit alone */}
                <div className="col-span-2 sm:col-span-1">
                  <StatCard
                    label="Customers"
                    value={customerCount}
                    icon={<Contact className="h-4 w-4" />}
                    accentClass="bg-teal-500"
                    iconBgClass="bg-teal-500/10"
                    iconColorClass="text-teal-600 dark:text-teal-400"
                    sublabel="People, not leads"
                  />
                </div>
              </div>

              {/* Tab navigation */}
              <CustomTabBar
                value={activeTab}
                onChange={handleTabChange}
                upcomingCount={liveOpenCount(overviewCounts, upcomingAppointments.length)}
                followUpCount={followUpList.length}
                historyCount={historyCounts.all}
                bookedCount={customerBookingsCount}
                customerCount={customerCount}
              />

              {searchTab && carSearchBar}

              {/* Tab content */}
              <div className="min-h-0">
                {activeTab === "calendar" && (
                  <>
                    <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
                      {renderCarDateLink()}
                      <CalendarViewSwitcher value={calendarViewMode} onChange={setCalendarViewMode} />
                    </div>
                    {renderCalendarContent(
                      <div className="flex items-center justify-center py-16">
                        <div className="flex flex-col items-center gap-3 text-muted-foreground">
                          <RefreshCw className="h-8 w-8 animate-spin" />
                          <span className="text-sm">Loading calendar…</span>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {activeTab === "upcoming" && (
                  <div className="space-y-3">
                    <SectionHeader
                      title="Upcoming Appointments"
                      subtitle="Sorted by earliest date"
                      count={upcomingAppointments.length}
                    />
                    {renderUpcomingList()}
                  </div>
                )}

                {activeTab === "follow-up" && renderFollowUp()}

                {activeTab === "history" && (
                  <div className="space-y-3">
                    {historyLoadNote}
                    <HistoryPanel
                      appointments={filteredHistoryAppointments}
                      loading={isGlobalLoading || isPastLoading || isCustomerBookingHistoryLoading}
                      filter={historyFilter}
                      onFilterChange={setHistoryFilter}
                      counts={historyCounts}
                      onAppointmentClick={handleAppointmentClick}
                      showPerson={!isMine}
                      carSearch={listSearch}
                    />
                  </div>
                )}

                {activeTab === "booked" && <BookedTab period={periodChoice} />}

                {activeTab === "customers" && (
                  <CustomerCredentialsTab onLeadNavigate={handleLeadNavigate} />
                )}
              </div>
            </div>
          )}
        </div>
      </FullscreenWrapper>

      {/* ── Modals ───────────────────────────────────────────────────────── */}
      <CreateAppointmentModal
        open={createModalOpen}
        onOpenChange={(open) => {
          setCreateModalOpen(open);
          if (!open) setPreselectedDate(undefined);
        }}
        onCreateAppointment={handleCreateAppointmentSubmit}
        conversations={[]}
        preselectedDate={preselectedDate}
      />
      {selectedAppointment && (
        <AppointmentDetailsModal
          open={detailsModalOpen}
          onOpenChange={(open) => {
            setDetailsModalOpen(open);
            if (!open) setSelectedAppointment(null);
          }}
          appointment={selectedAppointment}
          onUpdate={handleUpdateAppointment}
          onDelete={handleDeleteAppointment}
          onCancel={handleCancelAppointment}
        />
      )}
    </>
  );
}

// ─── Exported page ────────────────────────────────────────────────────────────

export default function AppointmentsPage() {
  return (
    <TooltipProvider>
      <FullscreenProvider defaultTab="upcoming">
        <AppointmentsPageInner />
      </FullscreenProvider>
    </TooltipProvider>
  );
}
