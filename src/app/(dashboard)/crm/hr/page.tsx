"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { goBackOr } from "@/lib/navigation";
import {
  Loader2,
  ArrowLeft,
  Users,
  ShieldCheck,
  ChevronRight,
  Lock,
  HeartHandshake,
  Gift,
  CalendarDays,
  UserMinus,
  UserCheck,
  Zap,
  CheckCircle2,
  Building2,
  RotateCcw,
  Search,
  X,
  FileText,
  CalendarClock,
  CalendarOff,
} from "lucide-react";
import { DocumentsTab } from "@/components/crm/hr-documents/DocumentsTab";
import { OnboardingChecklistPanel } from "@/components/crm/hr-documents/OnboardingChecklistPanel";
import { canManageDocuments } from "@/lib/employee-documents";
import { ShiftsScheduleTab } from "@/components/crm/hr-shifts/ShiftsScheduleTab";
import { TimeOffQueueTab } from "@/components/crm/hr-shifts/TimeOffQueueTab";
import { MyTimeOffRequests } from "@/components/hr/MyTimeOffRequests";
import { canManageHr } from "@/lib/hr-shifts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { AxiosRequestConfig } from "axios";
import { apiClient } from "@/lib/api-client";
import { OffboardModal, type OffboardUser } from "@/components/crm/OffboardModal";

// This page authenticates with the standalone CRM token (crm_token in localStorage), not the
// main app's window.__AUTH_TOKEN__. Without _skipAuthRefresh, a 401 here makes api-client's
// interceptor try to refresh the MAIN app's session and retry with that (wrong) token — which
// then 401s again, and on the retry api-client treats it as a real auth failure and force-logs
// the user out of the main app, even though the actual problem was just the CRM token. That's
// what was making Onboarding/Offboarding look permanently stuck: the request never settles
// cleanly, it gets tangled in an unrelated refresh/retry loop. Same fix already used in
// timeproof-clock/page.tsx and supra-space/page.tsx for the same reason.
function crmAuthConfig(token: string): AxiosRequestConfig & { _skipAuthRefresh?: boolean } {
  return { headers: { Authorization: `Bearer ${token}` }, _skipAuthRefresh: true };
}


interface CrmUserData {
  _id: string;
  fullName: string;
  username: string;
  email: string;
  avatar?: string;
  role: string;
  department?: string;
  payrollAccess?: boolean;
}

interface MilestoneEntry {
  _id: string;
  fullName: string;
  username: string;
  avatar?: string;
  role: string;
  date: string;
  daysUntil: number;
  type: "birthday" | "anniversary";
  yearsCount?: number;
  gender?: string | null;
}

interface ActiveEmployee {
  _id: string;
  fullName: string;
  username: string;
  email: string;
  avatar?: string;
  role: string;
  isActive: boolean;
  hireDate?: string;
  birthday?: string;
  createdAt: string;
}

interface OffboardedEmployee {
  _id: string;
  fullName: string;
  username: string;
  email: string;
  avatar?: string;
  role: string;
  offboardedAt?: string;
}

type Tab = "milestones" | "onboarding" | "offboarding" | "documents" | "shifts" | "time-off";


function ini(n: string) {

  return n
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",

  });
}

function roleColor(role: string) {
  if (role === "admin") return "bg-violet-500";
  if (role === "manager") return "bg-blue-500";
  return "bg-emerald-600";
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]);
}

function greeting(entry: MilestoneEntry): string {
  const firstName = entry.fullName.split(" ")[0];
  if (entry.type === "birthday") {
    return `Happy Birthday, ${firstName}!`;
  }
  if (entry.yearsCount) {
    return `Congratulations, ${firstName}! Happy ${ordinal(entry.yearsCount)} Work Anniversary!`;
  }
  return `Congratulations, ${firstName}! Happy Work Anniversary!`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function MilestonesTab({ token, isAdmin }: { token: string; isAdmin: boolean }) {
  const [entries, setEntries] = React.useState<MilestoneEntry[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [triggering, setTriggering] = React.useState(false);
  const [triggerStatus, setTriggerStatus] = React.useState<"idle" | "ok" | "none" | "err">("idle");
  const [triggerCount, setTriggerCount] = React.useState(0);

  const handleTrigger = async () => {
    setTriggering(true);
    setTriggerStatus("idle");
    try {
      const res = await apiClient.post(
        "/api/crm/hr/milestones/trigger",
        {},
        crmAuthConfig(token),
      );
      const count: number = res.data?.data?.announcementsSent ?? 0;
      setTriggerCount(count);
      setTriggerStatus(count > 0 ? "ok" : "none");
      setTimeout(() => setTriggerStatus("idle"), 6000);
    } catch {
      setTriggerStatus("err");
      setTimeout(() => setTriggerStatus("idle"), 6000);
    } finally {
      setTriggering(false);
    }
  };

  React.useEffect(() => {
    if (!token) return;
    setLoading(true);
    apiClient
      .get("/api/crm/hr/milestones?window=30", crmAuthConfig(token))

      .then((res) => {
        const data = res.data?.data || res.data;
        // API returns { birthdays: [...], anniversaries: [...] } — merge them
        const combined: MilestoneEntry[] = [
          ...(Array.isArray(data?.birthdays) ? data.birthdays : []),
          ...(Array.isArray(data?.anniversaries) ? data.anniversaries : []),
        ];
        combined.sort((a, b) => a.daysUntil - b.daysUntil);
        setEntries(combined);
      })
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/30" />
      </div>

    );
  }

  if (entries.length === 0) {
    return (
      <div>
        {isAdmin && (
          <div className="flex items-center justify-between px-5 py-3 border-b border-border/20 bg-muted/5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70">
              Upcoming Milestones
            </p>
            <button
              onClick={handleTrigger}
              disabled={triggering}
              className={`flex items-center gap-1.5 h-7 xl:h-8 px-3 xl:px-4 rounded-lg text-[11px] xl:text-xs font-semibold transition-colors border
                ${triggerStatus === "ok"
                  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                  : triggerStatus === "none"
                    ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
                    : triggerStatus === "err"
                      ? "bg-red-500/10 text-red-500 border-red-500/20"
                      : "bg-muted/30 text-muted-foreground/60 border-border/30 hover:bg-emerald-500/10 hover:text-emerald-600 hover:border-emerald-500/20"
                } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {triggering ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : triggerStatus === "ok" ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <Zap className="h-3 w-3" />
              )}
              {triggering
                ? "Running…"
                : triggerStatus === "ok"
                  ? `${triggerCount} announcement${triggerCount !== 1 ? "s" : ""} sent!`
                  : triggerStatus === "none"
                    ? "No milestones today"
                    : triggerStatus === "err"
                      ? "Failed — try again"
                      : "Run Announcements Now"}
            </button>
          </div>
        )}
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="h-14 w-14 rounded-2xl bg-muted/30 flex items-center justify-center mb-3">
            <Gift className="h-6 w-6 text-muted-foreground/40" />
          </div>
          <p className="text-sm font-semibold text-muted-foreground/80">
            No upcoming milestones
          </p>
          <p className="text-xs text-muted-foreground/60 mt-1 max-w-xs">
            Birthdays and work anniversaries in the next 30 days will appear here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {isAdmin && (
        <div className="flex items-center justify-between px-5 xl:px-8 py-3 xl:py-4 border-b border-border/20 bg-muted/5">
          <p className="text-[10px] xl:text-xs font-bold uppercase tracking-widest text-muted-foreground/40">
            Upcoming Milestones
          </p>
          <button
            onClick={handleTrigger}
            disabled={triggering}
            className={`flex items-center gap-1.5 h-7 xl:h-8 px-3 xl:px-4 rounded-lg text-[11px] xl:text-xs font-semibold transition-colors border
              ${triggerStatus === "ok"
                ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                : triggerStatus === "err"
                  ? "bg-red-500/10 text-red-500 border-red-500/20"
                  : "bg-muted/30 text-muted-foreground/60 border-border/30 hover:bg-emerald-500/10 hover:text-emerald-600 hover:border-emerald-500/20"
              } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {triggering ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : triggerStatus === "ok" ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <Zap className="h-3 w-3" />
            )}
            {triggering ? "Running…" : triggerStatus === "ok" ? "Announcements sent!" : triggerStatus === "err" ? "Failed — try again" : "Run Announcements Now"}
          </button>
        </div>
      )}
      <div className="divide-y divide-border/20">
        {entries.map((entry) => (
          <div key={`${entry._id}-${entry.type}`} className="flex flex-wrap items-start gap-3 sm:gap-4 px-4 sm:px-5 xl:px-8 py-4 xl:py-5">
            <Avatar className="h-9 w-9 xl:h-11 xl:w-11 shrink-0">
              <AvatarImage src={entry.avatar} />
              <AvatarFallback className={`text-[10px] xl:text-xs font-bold text-white ${roleColor(entry.role)}`}>
                {ini(entry.fullName)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0 basis-50">
              <p className="text-xs text-muted-foreground/80 truncate">{entry.fullName}</p>
              {entry.daysUntil === 0 ? (
                <p className={`text-sm xl:text-base font-bold line-clamp-2 mt-0.5 ${entry.type === "birthday" ? "text-pink-500" : "text-amber-500"}`}>
                  {greeting(entry)}
                </p>
              ) : (
                <p className={`text-sm xl:text-base font-semibold line-clamp-2 mt-0.5 ${entry.type === "birthday" ? "text-pink-500" : "text-amber-500"}`}>
                  {`In ${entry.daysUntil} day${entry.daysUntil !== 1 ? "s" : ""}, ${entry.fullName.split(" ")[0]} will celebrate ${entry.type === "birthday"
                    ? `${entry.gender === "male" ? "his" : entry.gender === "female" ? "her" : "his/her"} birthday!`
                    : `${entry.gender === "male" ? "his" : entry.gender === "female" ? "her" : "his/her"} ${entry.yearsCount ? `${ordinal(entry.yearsCount)}-year ` : ""}work anniversary!`
                    }`}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground/60 mt-0.5">
                {entry.type === "birthday" ? "Birthday" : `${entry.yearsCount ? `${entry.yearsCount}-year ` : ""}Work Anniversary`}
                {" · "}{formatDate(entry.date)}
              </p>
            </div>
            <div className="shrink-0 flex items-center gap-2">
              <Badge
                variant="outline"
                className={`text-[11px] xl:text-xs h-6 xl:h-7 px-2.5 xl:px-3 rounded-full font-bold ${entry.type === "birthday"
                  ? "bg-pink-500/10 text-pink-600 border-pink-500/20"
                  : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                  }`}
              >
                {entry.type === "birthday" ? "🎂" : "🎉"}{" "}
                {entry.daysUntil === 0 ? "Today!" : `in ${entry.daysUntil}d`}
              </Badge>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function OnboardingTab({ token }: { token: string }) {
  const [employees, setEmployees] = React.useState<ActiveEmployee[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!token) return;
    setLoading(true);
    apiClient
      .get(
        "/api/crm/users?limit=100&sortBy=hireDate&sortOrder=desc&status=active",
        crmAuthConfig(token),
      )
      .then((res) => {

        const data = res.data?.data || res.data;
        setEmployees(data?.users || []);
      })
      .catch(() => setEmployees([]))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/30" />
      </div>

    );
  }

  if (employees.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="h-14 w-14 rounded-2xl bg-muted/30 flex items-center justify-center mb-3">
          <UserCheck className="h-6 w-6 text-muted-foreground/40" />
        </div>
        <p className="text-sm font-semibold text-muted-foreground/80">No active employees</p>
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const filteredEmployees = q
    ? employees.filter((e) => e.fullName.toLowerCase().includes(q) || e.email.toLowerCase().includes(q))
    : employees;

  return (
    <div>
      <div className="px-5 xl:px-8 py-3 border-b border-border/20">
        <div className="relative max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or email..."
            className="h-9 pl-8 pr-7 w-full rounded-xl border border-border bg-muted/30 text-foreground/80 text-[11px] font-bold placeholder:text-muted-foreground placeholder:font-medium focus:outline-none focus:border-ring/50"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 rounded-full bg-muted hover:bg-muted-foreground/20 flex items-center justify-center text-muted-foreground"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      </div>
      {filteredEmployees.length === 0 ? (
        <div className="px-5 py-6 text-xs text-muted-foreground/60 text-center">No employees match &quot;{search}&quot;.</div>
      ) : (
      <div className="divide-y divide-border/20">
      {filteredEmployees.map((emp) => (
        <div key={emp._id} className="px-5 xl:px-8 py-4 xl:py-5">
          <button
            type="button"
            className="flex w-full items-center gap-4 text-left"
            onClick={() => setSelectedId((current) => (current === emp._id ? null : emp._id))}
          >
            <Avatar className="h-9 w-9 xl:h-11 xl:w-11 shrink-0">
              <AvatarImage src={emp.avatar} />
              <AvatarFallback className={`text-[10px] xl:text-xs font-bold text-white ${roleColor(emp.role)}`}>
                {ini(emp.fullName)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate">{emp.fullName}</p>
              <p className="text-[11px] text-muted-foreground/60 mt-0.5 truncate">{emp.email}</p>
            </div>
            <div className="shrink-0 min-w-28 text-right space-y-1.5">
              {emp.hireDate ? (
                <p className="text-xs text-muted-foreground/70">
                  Hired {formatDate(emp.hireDate)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground/50 italic">No hire date set</p>
              )}
              {emp.birthday && (
                <p className="text-[11px] text-pink-500/80">
                  🎂 {formatDate(emp.birthday)}
                </p>
              )}
            </div>
          </button>
          {selectedId === emp._id && (
            <div className="mt-3">
              <OnboardingChecklistPanel token={token} employeeId={emp._id} employeeName={emp.fullName} />
            </div>
          )}
        </div>
      ))}
      </div>
      )}
    </div>
  );
}

function OffboardingTab({
  token,
  isAdmin,
  authChecked,
}: {
  token: string;
  isAdmin: boolean;
  authChecked: boolean;
}) {
  const [active, setActive] = React.useState<ActiveEmployee[]>([]);
  const [offboarded, setOffboarded] = React.useState<OffboardedEmployee[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [offboardTarget, setOffboardTarget] = React.useState<OffboardUser | null>(null);
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [undoingId, setUndoingId] = React.useState<string | null>(null);
  const [undoError, setUndoError] = React.useState("");
  const [search, setSearch] = React.useState("");

  const handleUndoOffboard = async (emp: OffboardedEmployee) => {
    setUndoingId(emp._id);
    setUndoError("");
    try {
      await apiClient.post(`/api/crm/users/${emp._id}/undo-offboard`, {}, crmAuthConfig(token));
      setRefreshKey((k) => k + 1);
    } catch {
      setUndoError(`Failed to undo offboard for ${emp.fullName}.`);
    } finally {
      setUndoingId(null);
    }
  };

  React.useEffect(() => {
    if (!token) return;
    setLoading(true);

    let settled = 0;
    const done = () => { if (++settled === 2) setLoading(false); };

    apiClient
      .get("/api/crm/users?limit=50&status=active", crmAuthConfig(token))
      .then((res) => {
        const data = res.data?.data || res.data;
        setActive(data?.users || []);
      })
      .catch(() => setActive([]))
      .finally(done);

    apiClient
      .get("/api/crm/hr/offboarded", crmAuthConfig(token))
      .then((res) => {
        const data = res.data?.data || res.data;
        setOffboarded(data?.users || []);
      })
      .catch(() => setOffboarded([]))
      .finally(done);
  }, [token, refreshKey]);

  // Wait for the (now-parallel) /api/crm/me role check before deciding whether to show the
  // Restricted view — otherwise an admin whose role hasn't resolved yet would briefly flash
  // "Restricted" before flipping to the real content a moment later.
  if (!authChecked) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/30" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center px-6">
        <div className="h-14 w-14 rounded-2xl bg-muted/30 flex items-center justify-center mb-3">
          <Lock className="h-6 w-6 text-muted-foreground/40" />
        </div>
        <p className="text-sm font-semibold text-muted-foreground/80">Restricted</p>
        <p className="text-xs text-muted-foreground/60 mt-1 max-w-xs">
          Only admins can manage offboarding.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/30" />
      </div>

    );
  }

  const q = search.trim().toLowerCase();
  const filteredActive = q
    ? active.filter((e) => e.fullName.toLowerCase().includes(q) || e.email.toLowerCase().includes(q))
    : active;
  const filteredOffboarded = q
    ? offboarded.filter((e) => e.fullName.toLowerCase().includes(q) || e.email.toLowerCase().includes(q))
    : offboarded;

  return (
    <>

      <div className="px-5 xl:px-8 py-3 border-b border-border/20">
        <div className="relative max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or email..."
            className="h-9 pl-8 pr-7 w-full rounded-xl border border-border bg-muted/30 text-foreground/80 text-[11px] font-bold placeholder:text-muted-foreground placeholder:font-medium focus:outline-none focus:border-ring/50"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 rounded-full bg-muted hover:bg-muted-foreground/20 flex items-center justify-center text-muted-foreground"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      </div>

      {/* Active employees — can be offboarded */}
      <div className="px-5 py-3 border-b border-border/20">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70">
          Active Employees ({filteredActive.length})
        </p>
      </div>
      {filteredActive.length === 0 ? (
        <div className="px-5 py-6 text-xs text-muted-foreground/60 text-center">
          {q ? `No active employees match "${search}".` : "No active employees."}
        </div>
      ) : (
        <div className="divide-y divide-border/20">
          {filteredActive.map((emp) => (
            <div key={emp._id} className="flex items-center gap-4 px-5 xl:px-8 py-4 xl:py-5">
              <Avatar className="h-8 w-8 xl:h-10 xl:w-10 shrink-0">
                <AvatarImage src={emp.avatar} />
                <AvatarFallback className={`text-[9px] xl:text-[10px] font-bold text-white ${roleColor(emp.role)}`}>
                  {ini(emp.fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold truncate">{emp.fullName}</p>
                <p className="text-[11px] text-muted-foreground/60 truncate">{emp.email}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setOffboardTarget({ _id: emp._id, fullName: emp.fullName, email: emp.email, username: emp.username, role: emp.role, avatar: emp.avatar })}
                className="h-8 xl:h-9 shrink-0 rounded-lg text-[11px] xl:text-xs font-semibold border-amber-500/20 text-amber-600 hover:bg-amber-500/10 gap-1.5"
              >
                <UserMinus className="h-3 w-3" />
                Offboard
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Already offboarded */}
      <div className="px-5 py-3 border-y border-border/20 mt-2">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70">
          Offboarded ({filteredOffboarded.length})
        </p>
      </div>
      {undoError && (
        <div className="px-5 py-2 text-xs text-rose-500 bg-rose-500/5">{undoError}</div>
      )}
      {filteredOffboarded.length === 0 ? (
        <div className="px-5 py-6 text-xs text-muted-foreground/60 text-center">
          {q ? `No offboarded employees match "${search}".` : "No offboarded employees."}
        </div>
      ) : (
        <div className="divide-y divide-border/20">
          {filteredOffboarded.map((emp) => (
            <div key={emp._id} className="flex items-center gap-4 px-5 xl:px-8 py-4 xl:py-5 opacity-60">
              <Avatar className="h-8 w-8 xl:h-10 xl:w-10 shrink-0">
                <AvatarImage src={emp.avatar} />
                <AvatarFallback className="text-[9px] xl:text-[10px] font-bold text-white bg-muted-foreground/40">
                  {ini(emp.fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold truncate">{emp.fullName}</p>
                <p className="text-[11px] text-muted-foreground/60 truncate">{emp.email}</p>
              </div>
              {emp.offboardedAt && (
                <p className="text-xs text-muted-foreground/60 shrink-0 min-w-24 text-right hidden sm:block">
                  {formatDate(emp.offboardedAt)}
                </p>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={undoingId === emp._id}
                onClick={() => handleUndoOffboard(emp)}
                className="h-8 xl:h-9 shrink-0 rounded-lg text-[11px] xl:text-xs font-semibold border-emerald-500/20 text-emerald-600 hover:bg-emerald-500/10 gap-1.5"
              >
                {undoingId === emp._id ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RotateCcw className="h-3 w-3" />
                )}
                <span className="hidden sm:inline">Undo Offboard</span>
              </Button>
            </div>
          ))}
        </div>
      )}

      <OffboardModal
        open={!!offboardTarget}
        onClose={() => setOffboardTarget(null)}
        token={token}
        user={offboardTarget}
        onOffboarded={() => {

          setOffboardTarget(null);
          setRefreshKey((k) => k + 1);
        }}
      />
    </>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────


function readTab(value: string | null): Tab {
  return value === "onboarding" ||
    value === "offboarding" ||
    value === "documents" ||
    value === "shifts" ||
    value === "time-off"
    ? value
    : "milestones";
}

export default function TeamEngagementPage() {
  return (
    <React.Suspense fallback={<div className="min-h-screen w-full bg-background" />}>
      <TeamEngagementView />
    </React.Suspense>
  );
}

function TeamEngagementView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = React.useState<CrmUserData | null>(null);
  // Read synchronously on first render instead of waiting for the /api/crm/me round trip to
  // resolve before handing it to the tabs below — the token is already sitting in
  // localStorage, so there's no real reason the milestones/onboarding/offboarding fetches
  // need to wait in line behind the auth check. They now fire in parallel instead of back
  // to back, which is what was actually causing the sluggish-feeling open on this module.
  const [token] = React.useState(() =>
    typeof window !== "undefined" ? localStorage.getItem("crm_token") ?? "" : "",
  );
  const [authChecked, setAuthChecked] = React.useState(false);
  const activeTab = readTab(searchParams.get("tab"));
  const setActiveTab = React.useCallback((tab: Tab) => {
    const next = new URLSearchParams(searchParams.toString());
    if (tab === "milestones") next.delete("tab");
    else next.set("tab", tab);
    const query = next.toString();
    window.history.replaceState(null, "", query ? `/crm/hr?${query}` : "/crm/hr");
  }, [searchParams]);

  React.useEffect(() => {
    if (!token) {
      router.replace("/crm");
      return;
    }
    apiClient
      .get("/api/crm/me", crmAuthConfig(token))
      .then((res) => {
        const data = res.data?.data || res.data;
        setUser(data);
      })
      .catch(() => {
        localStorage.removeItem("crm_token");
        localStorage.removeItem("crm_user");
        router.replace("/crm");
      })
      .finally(() => setAuthChecked(true));
  }, [router, token]);

  const isAdmin = user?.role === "admin";
  const isHrManager = canManageHr(user?.role);
  const canManageDocs = canManageDocuments(user?.role);

  if (!token) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
          </div>

          <p className="text-xs text-muted-foreground/70 tracking-widest uppercase">
            Loading
          </p>
        </div>
      </div>
    );
  }

  const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: "milestones", label: "Milestones", icon: Gift },
    { id: "onboarding", label: "Onboarding", icon: CalendarDays },
    { id: "offboarding", label: "Offboarding", icon: UserMinus },
    { id: "shifts", label: "Shifts & Schedule", icon: CalendarClock },
    { id: "time-off", label: "Time-Off Requests", icon: CalendarOff },
    ...(canManageDocs ? [{ id: "documents" as const, label: "Documents", icon: FileText }] : []),
  ];

  return (
    <div className="min-h-screen w-full bg-background">
      {/* ── Page Content ── */}
      <main className="max-w-screen-2xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Page header */}
        <div className="flex items-center gap-3 sm:gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => goBackOr(router, "/crm/dashboard")}
            aria-label="Back"
            className="h-9 w-9 p-0 rounded-xl border border-border/40 hover:bg-muted/50 shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate">Team Engagement</h1>
            <p className="text-xs text-muted-foreground/70 mt-0.5 truncate">
              Milestones, shifts, time off, onboarding, offboarding &amp; documents
            </p>
          </div>
          {user && (
            <Badge
              variant="outline"
              className="text-[10px] h-5 px-2 rounded-full capitalize font-semibold ml-auto hidden sm:inline-flex shrink-0"
            >
              {user.role}
            </Badge>
          )}
        </div>

        {/* Layout: sidebar + content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ─── Sidebar nav ─── */}
          <div className={`lg:col-span-3 ${activeTab === "shifts" ? "lg:hidden" : ""}`}>
            <div className="rounded-2xl border border-border/40 bg-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border/30">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70">
                  Navigation
                </p>
              </div>
              <div className="p-2 space-y-1">
                <button
                  onClick={() => router.push("/crm/settings")}
                  className="w-full flex items-center justify-between gap-2.5 rounded-xl px-3 h-9 text-xs font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="h-3.5 w-3.5" />
                    User Management
                  </div>
                  <ChevronRight className="h-3 w-3 text-muted-foreground/40" />
                </button>
                <button
                  onClick={() => router.push("/crm/settings/departments")}
                  className="w-full flex items-center justify-between gap-2.5 rounded-xl px-3 h-9 text-xs font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <Building2 className="h-3.5 w-3.5" />
                    Departments
                  </div>
                  <ChevronRight className="h-3 w-3 text-muted-foreground/40" />
                </button>
                <button
                  onClick={() => router.push("/crm/settings/integrations")}
                  className="w-full flex items-center justify-between gap-2.5 rounded-xl px-3 h-9 text-xs font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <Lock className="h-3.5 w-3.5" />
                    Lead Integrations
                  </div>
                  <ChevronRight className="h-3 w-3 text-muted-foreground/40" />
                </button>
                <button
                  onClick={() => router.push("/crm/time-off")}
                  className="w-full flex items-center justify-between gap-2.5 rounded-xl px-3 h-9 text-xs font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <CalendarOff className="h-3.5 w-3.5" />
                    Time Off
                  </div>
                  <ChevronRight className="h-3 w-3 text-muted-foreground/40" />
                </button>
                <button
                  onClick={() => router.push("/crm/my-documents")}
                  className="w-full flex items-center justify-between gap-2.5 rounded-xl px-3 h-9 text-xs font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="h-3.5 w-3.5" />
                    My Documents
                  </div>
                  <ChevronRight className="h-3 w-3 text-muted-foreground/40" />
                </button>
                <button
                  onClick={() => router.push("/crm/hr")}
                  className="w-full flex items-center justify-between gap-2.5 rounded-xl px-3 h-9 text-xs font-semibold bg-emerald-500/10 text-emerald-600"
                >
                  <div className="flex items-center gap-2.5">
                    <HeartHandshake className="h-3.5 w-3.5" />
                    Team Engagement
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="h-3 w-3 text-emerald-500/40" />
                    <ChevronRight className="h-3 w-3 text-emerald-500/40" />
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* ─── Main panel ─── */}
          <div className={`${activeTab === "shifts" ? "lg:col-span-12" : "lg:col-span-9"} space-y-4`}>

            <div className="rounded-2xl border border-border/40 bg-card overflow-hidden">
              {/* Card header */}
              <div className="flex items-center gap-3 xl:gap-4 px-5 xl:px-8 py-4 xl:py-5 border-b border-border/30">
                <div className="h-8 w-8 xl:h-10 xl:w-10 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0">
                  <HeartHandshake className="h-4 w-4 xl:h-5 xl:w-5 text-emerald-500" />
                </div>
                <div>
                  <p className="text-sm font-bold">Team Engagement</p>
                  <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                    Milestones, shifts, time off, onboarding, offboarding, and employee documents.
                  </p>
                </div>
              </div>

              {/* Tab switcher */}
              <div
                className="flex border-b border-border/30 px-3 xl:px-5 overflow-x-auto"
                style={{ scrollbarWidth: "none" } as React.CSSProperties}
              >
                {TABS.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex shrink-0 items-center gap-2 px-3.5 sm:px-4 py-3 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${activeTab === tab.id
                        ? "border-emerald-500 text-emerald-600"
                        : "border-transparent text-muted-foreground/80 hover:text-foreground"
                      }`}
                  >
                    <tab.icon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Tab content */}
              {activeTab === "milestones" && <MilestonesTab token={token} isAdmin={isAdmin} />}
              {activeTab === "onboarding" && <OnboardingTab token={token} />}
              {activeTab === "offboarding" && (
                <OffboardingTab token={token} isAdmin={isAdmin} authChecked={authChecked} />
              )}
              {activeTab === "shifts" && <ShiftsScheduleTab token={token} canManage={isHrManager} />}
              {activeTab === "time-off" && (isHrManager || !authChecked) && <TimeOffQueueTab token={token} />}
              {activeTab === "time-off" && authChecked && !isHrManager && (
                <div className="p-4 sm:p-5">
                  <MyTimeOffRequests token={token} />
                </div>
              )}
              {activeTab === "documents" && canManageDocs && (
                <DocumentsTab
                  token={token}
                  viewerRole={user?.role}
                  viewerDepartment={user?.department}
                  viewerPayrollAccess={user?.payrollAccess}
                  viewerName={user?.fullName}
                  viewerId={user?._id}
                />
              )}
              {activeTab === "documents" && !canManageDocs && authChecked && (
                <div className="px-5 py-10 text-center text-xs text-muted-foreground">
                  Document management is available to managers and admins.
                </div>
              )}
            </div>

            {/* Info note */}
            <div className="rounded-2xl border border-border/30 bg-muted/1.5 px-5 xl:px-8 py-4 xl:py-5">
              <div className="flex items-start gap-3 xl:gap-4">
                <HeartHandshake className="h-4 w-4 xl:h-5 xl:w-5 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-muted-foreground/80">
                    Automated announcements
                  </p>
                  <p className="text-[11px] text-muted-foreground/60 mt-0.5 leading-relaxed">
                    Birthdays and work anniversaries are automatically announced
                    in the team Feed and the General channel in Suprah Space
                    every morning at 8:00 AM.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>

  );
}
