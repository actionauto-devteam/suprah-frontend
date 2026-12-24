"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppointmentTvBoard } from "@/components/appointments/AppointmentTvBoard";
import { useAppointmentLocations } from "@/hooks/useAppointmentLocations";
import { apiClient } from "@/lib/api-client";
import { readAppointmentList } from "@/lib/appointment-follow-up";
import { ALL_STAFF, readAllParts, staffParams } from "@/lib/appointment-staff-filter";
import {
  TV_PIPELINE_DEMO_SLA,
  TV_PIPELINE_DEMO_STORES,
  buildTvPipelineSnapshot,
  sampleTvPipelineDeals,
  sanitizeTvPipelineDeals,
  shouldShowTvPipelineStrip,
  type TvPipelineDeal,
  type TvPipelineLoadState,
  type TvPipelineStore,
} from "@/lib/appointment-tv-pipeline";
import { dealDeskApi } from "@/lib/deal-desk/api";
import { setDealDeskTokenGetter } from "@/lib/deal-desk/http";
import type { CrmLocationList } from "@/lib/crmLocations";
import {
  TV_ALL_LOCATIONS,
  TV_CLOCK_MS,
  TV_MUSIC_STORAGE_KEY,
  TV_NAMES_STORAGE_KEY,
  TV_REFRESH_MS,
  bucketTvAppointments,
  isTvToday,
  mergeTvAppointments,
  normalizeTvLocation,
  resolveTvMusicOpen,
  resolveTvNamesMode,
  type TvNamesMode,
  sampleBusyTvAppointments,
  sampleShowroomTvAppointments,
  sampleTvAppointments,
  tvBoardHref,
  tvClockParts,
  tvLocationChoices,
  tvTodayRange,
  type TvAppointment,
} from "@/lib/appointment-tv-board";
import { toast } from "sonner";
import { useAuth } from "@/providers/AuthProvider";
import type { Appointment } from "@/types/appointment";

export default function AppointmentsTvPage() {
  return (
    <React.Suspense fallback={<div className="min-h-dvh bg-[#070b12]" />}>
      <AppointmentsTvPageInner />
    </React.Suspense>
  );
}

function AppointmentsTvPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const demoParam = searchParams.get("demo");
  const demo = demoParam === "1" || demoParam === "busy" || demoParam === "showroom";
  const busyDemo = demoParam === "busy";
  const showroomDemo = demoParam === "showroom";
  const location = normalizeTvLocation(searchParams.get("location"));
  const musicQuery = searchParams.get("music");
  const namesQuery = searchParams.get("names");
  const { data: locations } = useAppointmentLocations(!demo && Boolean(isSignedIn));
  const stores = React.useMemo(() => locations?.stores ?? [], [locations?.stores]);

  const [now, setNow] = React.useState(() => Date.now());
  const [appointments, setAppointments] = React.useState<TvAppointment[]>([]);
  const [lastUpdated, setLastUpdated] = React.useState<Date | null>(null);
  const [stale, setStale] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const appointmentsRef = React.useRef<TvAppointment[]>([]);
  const [musicOpen, setMusicOpen] = React.useState(false);
  const [namesMode, setNamesMode] = React.useState<TvNamesMode>("short");
  const [pipelineDeals, setPipelineDeals] = React.useState<TvPipelineDeal[]>([]);
  const [pipelineSla, setPipelineSla] = React.useState<Record<string, number> | undefined>(undefined);
  const [pipelineStores, setPipelineStores] = React.useState<TvPipelineStore[]>([]);
  const [pipelineState, setPipelineState] = React.useState<TvPipelineLoadState>("idle");

  React.useEffect(() => {
    document.documentElement.classList.add("dark");
    toast.dismiss();
    const timer = window.setInterval(() => setNow(Date.now()), TV_CLOCK_MS);
    return () => window.clearInterval(timer);
  }, []);

  React.useEffect(() => {
    setDealDeskTokenGetter(() => getToken());
    return () => setDealDeskTokenGetter(null);
  }, [getToken]);

  React.useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(TV_MUSIC_STORAGE_KEY);
    } catch {
      stored = null;
    }
    const open = resolveTvMusicOpen(musicQuery, stored);
    setMusicOpen(open);
    if (musicQuery !== null) {
      try {
        window.localStorage.setItem(TV_MUSIC_STORAGE_KEY, open ? "1" : "0");
      } catch {
        /* storage unavailable */
      }
    }
  }, [musicQuery]);

  React.useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(TV_NAMES_STORAGE_KEY);
    } catch {
      stored = null;
    }
    const mode = resolveTvNamesMode(namesQuery, stored);
    setNamesMode(mode);
    if (namesQuery !== null) {
      try {
        window.localStorage.setItem(TV_NAMES_STORAGE_KEY, mode);
      } catch {
        /* storage unavailable */
      }
    }
  }, [namesQuery]);

  React.useEffect(() => {
    if (namesMode !== "full" || namesQuery === "full") return;
    const extra: Record<string, string> = { music: musicOpen ? "1" : "0", names: "full" };
    if (demo) extra.demo = busyDemo ? "busy" : showroomDemo ? "showroom" : "1";
    router.replace(tvBoardHref(location, extra));
  }, [busyDemo, demo, location, musicOpen, namesMode, namesQuery, router, showroomDemo]);

  const loadPipeline = React.useCallback(async () => {
    if (demo) {
      setPipelineDeals(sampleTvPipelineDeals(Date.now()));
      setPipelineSla(TV_PIPELINE_DEMO_SLA);
      setPipelineStores(TV_PIPELINE_DEMO_STORES);
      setPipelineState("ready");
      return;
    }
    if (!isSignedIn) {
      setPipelineState("hidden");
      return;
    }

    try {
      const token = await getToken();
      const [boot, list, locations] = await Promise.all([
        dealDeskApi.bootstrap(),
        dealDeskApi.listDeals({ scope: "open", limit: 500 }),
        apiClient
          .get("/api/crm/locations", {
            headers: { Authorization: `Bearer ${token}` },
            params: { status: "active" },
          })
          .then((response) => (response.data?.data || response.data) as CrmLocationList)
          .catch(() => null),
      ]);
      setPipelineDeals(sanitizeTvPipelineDeals(list.deals));
      setPipelineSla(boot?.settings?.sla);
      setPipelineStores(
        (locations?.locations ?? []).map((store) => ({
          code: store.code,
          name: store.name,
          stockPrefixes: store.stockPrefixes,
        })),
      );
      setPipelineState("ready");
    } catch {
      setPipelineDeals([]);
      setPipelineSla(undefined);
      setPipelineStores([]);
      setPipelineState("hidden");
    }
  }, [demo, getToken, isSignedIn]);

  const loadAppointments = React.useCallback(async () => {
    if (demo) {
      const sample = busyDemo
        ? sampleBusyTvAppointments(Date.now())
        : showroomDemo
          ? sampleShowroomTvAppointments(Date.now())
          : sampleTvAppointments(Date.now());
      appointmentsRef.current = sample;
      setAppointments(sample);
      setLastUpdated(new Date());
      setStale(false);
      setLoading(false);
      return;
    }
    if (!isSignedIn) return;

    const fetchList = async (params: Record<string, unknown>) => {
      const token = await getToken();
      return readAllParts<Appointment>(async (part) => {
        const response = await apiClient.get("/api/crm/calendar/appointments", {
          headers: { Authorization: `Bearer ${token}` },
          params: { ...params, ...part },
        });
        return readAppointmentList<Appointment>(response.data);
      });
    };

    try {
      const range = tvTodayRange();
      let today;
      let history;
      try {
        [today, history] = await Promise.all([
          fetchList({ startDate: range.start, endDate: range.end, ...staffParams(ALL_STAFF) }),
          fetchList({ history: "true", ...staffParams(ALL_STAFF) }),
        ]);
      } catch {
        [today, history] = await Promise.all([
          fetchList({ startDate: range.start, endDate: range.end }),
          fetchList({ history: "true" }),
        ]);
      }
      const merged = mergeTvAppointments(today.items, history.items).filter((appointment) =>
        isTvToday(appointment.startTime),
      );
      appointmentsRef.current = merged;
      setAppointments(merged);
      setLastUpdated(new Date());
      setStale(false);
    } catch {
      if (appointmentsRef.current.length > 0) setStale(true);
    } finally {
      setLoading(false);
    }
  }, [busyDemo, demo, getToken, isSignedIn, showroomDemo]);

  React.useEffect(() => {
    if (!demo && isLoaded && !isSignedIn) return;
    void loadAppointments();
    void loadPipeline();
    const timer = window.setInterval(() => {
      void loadAppointments();
      void loadPipeline();
    }, TV_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [demo, isLoaded, isSignedIn, loadAppointments, loadPipeline]);

  const buckets = React.useMemo(
    () => bucketTvAppointments(appointments, now, stores, location),
    [appointments, now, stores, location],
  );
  const choices = React.useMemo(
    () => tvLocationChoices(appointments, stores),
    [appointments, stores],
  );
  const pipeline = React.useMemo(() => {
    if (!shouldShowTvPipelineStrip({ loadState: pipelineState, location, deals: pipelineDeals, stores: pipelineStores })) {
      return null;
    }
    return buildTvPipelineSnapshot({
      buckets,
      nowMs: now,
      deals: pipelineDeals,
      sla: pipelineSla,
      location,
      stores: pipelineStores,
    });
  }, [buckets, location, now, pipelineDeals, pipelineSla, pipelineState, pipelineStores]);

  const boardQuery = (nextMusic = musicOpen, nextNames = namesMode) => {
    const extra: Record<string, string> = {};
    if (demo) extra.demo = busyDemo ? "busy" : showroomDemo ? "showroom" : "1";
    extra.music = nextMusic ? "1" : "0";
    if (nextNames === "full") extra.names = "full";
    return extra;
  };

  const changeLocation = (next: string) => {
    router.replace(tvBoardHref(next, boardQuery()));
  };

  const toggleMusic = () => {
    const next = !musicOpen;
    setMusicOpen(next);
    try {
      window.localStorage.setItem(TV_MUSIC_STORAGE_KEY, next ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
    router.replace(tvBoardHref(location, boardQuery(next)));
  };

  const toggleNames = () => {
    const next: TvNamesMode = namesMode === "full" ? "short" : "full";
    setNamesMode(next);
    try {
      window.localStorage.setItem(TV_NAMES_STORAGE_KEY, next);
    } catch {
      /* storage unavailable */
    }
    router.replace(tvBoardHref(location, boardQuery(musicOpen, next)));
  };

  if (loading && appointments.length === 0) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#070b12] text-white">
        <p className="text-2xl font-semibold">Loading today&apos;s appointments…</p>
      </div>
    );
  }

  if (!demo && isLoaded && !isSignedIn) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#070b12] px-6 text-center text-white">
        <div>
          <p className="text-3xl font-semibold">Sign in to show today&apos;s appointments</p>
          <p className="mt-3 text-lg text-white/60">This TV board uses the same staff session as Appointments.</p>
          <a
            href={`/sign-in?redirect=${encodeURIComponent("/crm/appointments/tv" + (location !== "all" ? `?location=${location}` : ""))}`}
            className="mt-6 inline-flex rounded-full bg-white px-5 py-2.5 text-base font-semibold text-black"
          >
            Sign in
          </a>
        </div>
      </div>
    );
  }

  return (
    <AppointmentTvBoard
      buckets={buckets}
      location={location === TV_ALL_LOCATIONS ? TV_ALL_LOCATIONS : location}
      locations={choices}
      clock={tvClockParts(now)}
      nowMs={now}
      lastUpdated={lastUpdated}
      stale={stale}
      loading={loading}
      demo={demo}
      showLocation={location === TV_ALL_LOCATIONS}
      musicOpen={musicOpen}
      namesMode={namesMode}
      pipeline={pipeline}
      onLocationChange={changeLocation}
      onMusicToggle={toggleMusic}
      onNamesToggle={toggleNames}
    />
  );
}
