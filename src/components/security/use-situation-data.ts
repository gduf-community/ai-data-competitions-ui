"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  SituationOverviewView,
  SituationMapView,
  SituationAccessLogView,
  SituationAccessPolicyView,
  SituationWhitelistEntryView,
} from "@/lib/security/types";
import { requestJSON, isAbortError } from "@/lib/http-client";
import { toast } from "@/lib/i18n/toast";
import {
  getFriendlyUiMessage,
  reportSecurityUiIssue,
} from "@/lib/security/security-ui-monitor";

// Read lifecycle only; policy/whitelist mutations remain in the controls module.
export function useSituationData() {
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<SituationOverviewView | null>(null);
  const [mapData, setMapData] = useState<SituationMapView | null>(null);
  const [events, setEvents] = useState<SituationAccessLogView[]>([]);
  const [policy, setPolicy] = useState<SituationAccessPolicyView | null>(null);
  const [whitelist, setWhitelist] = useState<SituationWhitelistEntryView[]>([]);

  const request = useRef<{
    load: { phase: "reading"; controller: AbortController; live: SituationAccessLogView[] }
      | { phase: "settled"; controller: AbortController } | null;
    poll: AbortController | null;
  }>({ load: null, poll: null });
  const loadCoreData = useCallback(async () => {
    const state = request.current;
    state.load?.controller.abort();
    state.poll?.abort();
    const load: Extract<NonNullable<typeof state.load>, { phase: "reading" }> = {
      phase: "reading", controller: new AbortController(), live: [],
    };
    state.load = load;
    const { controller } = load;
    setLoading(true);
    try {
      const [nextOverview, nextMap, nextEvents, nextPolicy, nextWhitelist] =
        await Promise.all([
          requestJSON<SituationOverviewView>(
            "/api/admin/security/situation/overview",
            { cache: "no-store", signal: controller.signal },
          ),
          requestJSON<SituationMapView>("/api/admin/security/situation/map", {
            cache: "no-store",
            signal: controller.signal,
          }),
          requestJSON<{ items: SituationAccessLogView[] }>(
            "/api/admin/security/situation/events?page_size=120",
            { cache: "no-store", signal: controller.signal },
          ),
          requestJSON<{ policy: SituationAccessPolicyView }>(
            "/api/admin/security/access-policy",
            { cache: "no-store", signal: controller.signal },
          ),
          requestJSON<{ items: SituationWhitelistEntryView[] }>(
            "/api/admin/security/ip-whitelist",
            { cache: "no-store", signal: controller.signal },
          ),
        ]);
      if (state.load !== load || controller.signal.aborted) return;
      setOverview(nextOverview);
      setMapData(nextMap);
      // Preserve the existing no-deduplication live semantics without overwriting newer arrivals.
      setEvents(
        load.live.length
          ? [...load.live, ...nextEvents.items].slice(0, 200)
          : nextEvents.items,
      );
      setPolicy(nextPolicy.policy);
      setWhitelist(nextWhitelist.items);
    } finally {
      if (state.load === load && !controller.signal.aborted) {
        state.load = { phase: "settled", controller };
        setLoading(false);
      }
    }
  }, []);
  const reportFailure = useCallback((error: unknown, initial: boolean) => {
    if (isAbortError(error)) return;
    toast.error(
      getFriendlyUiMessage(initial ? "读取态势感知页面" : "刷新态势数据"),
    );
    void reportSecurityUiIssue({
      eventType: initial
        ? "security.ui.load_failed"
        : "security.ui.action_failed",
      summary: initial ? "初始化态势感知页面失败" : "刷新态势感知数据失败",
      metadata: {
        module: "security_situation_dashboard",
        detail: error instanceof Error ? error.message : "unknown",
      },
    });
  }, []);
  const reload = async () => {
    try {
      await loadCoreData();
    } catch (error) {
      reportFailure(error, false);
    }
  };
  useEffect(() => {
    const state = request.current;
    const initial = setTimeout(() => { void loadCoreData().catch((error) => reportFailure(error, true)); }, 0);
    let closed = false;
    const source = new EventSource("/api/admin/security/situation/live");
    source.addEventListener("access", (event) => {
      if (closed) return;
      try {
        const parsed = JSON.parse(
          (event as MessageEvent).data,
        ) as SituationAccessLogView;
        if (state.load?.phase === "reading") state.load.live = [parsed, ...state.load.live].slice(0, 200);
        setEvents((previous) => [parsed, ...previous].slice(0, 200));
      } catch {
        /* Keep the existing malformed-event behavior. */
      }
    });
    // Keep native reconnection after the API's bounded connection lifetime.
    // A subsequent 401/403 stops EventSource; unmount cleanup still closes it.
    const timer = setInterval(() => {
      if (state.load?.phase === "reading") return;
      state.poll?.abort();
      const controller = new AbortController();
      state.poll = controller;
      void requestJSON<SituationOverviewView>(
        "/api/admin/security/situation/overview",
        { cache: "no-store", signal: controller.signal },
      )
        .then((payload) => {
          if (!closed && state.poll === controller && !controller.signal.aborted)
            setOverview(payload);
        })
        .catch(() => {});
    }, 15_000);
    return () => {
      closed = true;
      state.load?.controller.abort();
      state.poll?.abort();
      source.close();
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [loadCoreData, reportFailure]);
  return {
    loading,
    overview,
    mapData,
    events,
    policy,
    setPolicy,
    whitelist,
    setWhitelist,
    reload,
  };
}
