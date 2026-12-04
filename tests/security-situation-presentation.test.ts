import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { calculateSituationMetrics } from "@/components/security/security-situation-presentation";
import { isAbortError } from "@/lib/http-client";
import type { SituationAccessLogView, SituationMapView, SituationOverviewView } from "@/lib/security/types";

const empty: SituationOverviewView = {
  today: { total: 0, guangdong: 0, blocked: 0, whitelist: 0 },
  windows: { fiveMinutes: { total: 0, blocked: 0 }, oneHour: { total: 0, blocked: 0 }, twentyFourHours: { total: 0, blocked: 0 } },
  trends: { fiveMinutes: [], oneHour: [], twentyFourHours: [] },
  topProvinces: [], riskDistribution: [],
};
test("situation presentation retains zero denominator and missing payload behavior", () => {
  const map: SituationMapView = { points: [], stats: { total: 0, blocked: 0, whitelist: 0, guangdong: 0 } };
  const result = calculateSituationMetrics(empty, map);
  assert.deepEqual(result, calculateSituationMetrics(null, null));
  assert.ok(Object.values(result).every(value => value === 0));
});
test("situation presentation uses API event totals even when locations are merged", () => {
  const overview: SituationOverviewView = {
    ...empty, today: { total: 2, guangdong: 2, blocked: 1, whitelist: 1 },
    windows: { ...empty.windows, twentyFourHours: { total: 3, blocked: 1 } },
    riskDistribution: [{ riskLevel: "high", count: 1 }, { riskLevel: "critical", count: 1 }, { riskLevel: "low", count: 1 }],
  };
  const map: SituationMapView = { points: [], stats: { total: 3, blocked: 1, whitelist: 2, guangdong: 3 } };
  const { blockedRate24h, ...metrics } = calculateSituationMetrics(overview, map);
  assert.ok(Math.abs(blockedRate24h - 100 / 3) < 1e-12);
  assert.deepEqual(metrics, {
    todayTotal: 2, todayBlocked: 1, total24h: 3, blocked24h: 1,
    guangdongRatio: 100, highRiskCount: 2,
  });
});

const turn = () => new Promise(resolve => setImmediate(resolve));
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (reason: Error) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}
const access = (id: number): SituationAccessLogView => ({
  id, ip: "127.0.0.1", maskedIp: "127.0.*.*", country: null, province: null,
  city: null, isp: null, path: "/synthetic", method: "GET", isGuangdong: false,
  isWhitelisted: false, isBlocked: false, riskLevel: "low", reason: null,
  createdAt: "2026-12-01T00:00:00Z",
});

// The browser's EventSource reconnect algorithm remains a separate acceptance item.
function situation() {
  const states: unknown[] = [], refs: Array<{ current: unknown }> = [];
  const callbacks: Array<{ dependencies: readonly unknown[]; value: unknown }> = [];
  const effects: Array<{ dependencies: readonly unknown[]; callback: () => void | (() => void); cleanup?: () => void }> = [];
  const pendingEffects: Array<() => void> = [];
  let stateIndex = 0, refIndex = 0, callbackIndex = 0, effectIndex = 0, writes = 0, timerId = 0;
  const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
  const timeouts = new Map<number, () => void>(), intervals = new Map<number, () => void>();
  const requests: Array<{ url: string; signal: AbortSignal; response: ReturnType<typeof deferred<unknown>> }> = [];
  const messages: string[] = [], reports: Array<{ eventType: string }> = [];
  const sources: Source[] = [];
  let hidden = false;
  const visibility = new Set<() => void>();
  const delays: number[] = [];
  class Source {
    closed = false;
    listeners = new Map<string, (event: { data: string }) => void>();
    constructor(public url: string) { sources.push(this); }
    addEventListener(name: string, callback: (event: { data: string }) => void) { this.listeners.set(name, callback); }
    emit(name: string, data = "") { this.listeners.get(name)?.({ data }); }
    close() { this.closed = true; }
  }
  const react = {
    useState<T>(initial: T) {
      const index = stateIndex++;
      if (!(index in states)) states[index] = initial;
      return [states[index] as T, (value: T | ((previous: T) => T)) => {
        writes++;
        states[index] = typeof value === "function" ? (value as (previous: T) => T)(states[index] as T) : value;
      }] as const;
    },
    useRef<T>(initial: T) { const index = refIndex++; return (refs[index] ??= { current: initial }) as { current: T }; },
    useCallback<T>(callback: T, dependencies: readonly unknown[]) {
      const index = callbackIndex++, previous = callbacks[index];
      if (!previous || !same(previous.dependencies, dependencies)) callbacks[index] = { dependencies, value: callback };
      return callbacks[index].value as T;
    },
    useEffect(callback: () => void | (() => void), dependencies: readonly unknown[]) {
      const index = effectIndex++, previous = effects[index];
      if (previous && same(previous.dependencies, dependencies)) return;
      pendingEffects.push(() => { previous?.cleanup?.(); effects[index] = { dependencies, callback, cleanup: callback() || undefined }; });
    },
  };
  const exports: Record<string, unknown> = {};
  const code = ts.transpileModule(readFileSync("src/components/security/use-situation-data.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { exports, AbortController, Error, EventSource: Source,
    document: { get hidden() { return hidden; }, addEventListener(_event: string, callback: () => void) { visibility.add(callback); }, removeEventListener(_event: string, callback: () => void) { visibility.delete(callback); } },
    setTimeout(callback: () => void, milliseconds: number) { delays.push(milliseconds); timeouts.set(++timerId, callback); return timerId; },
    clearTimeout(id: number) { timeouts.delete(id); },
    setInterval(callback: () => void, milliseconds: number) { assert.equal(milliseconds, 15_000); intervals.set(++timerId, callback); return timerId; },
    clearInterval(id: number) { intervals.delete(id); },
    require(name: string) {
      if (name === "react") return react;
      if (name === "@/lib/http-client") return { isAbortError, requestJSON(url: string, options: { signal: AbortSignal; cache: string }) {
        assert.equal(options.cache, "no-store");
        const response = deferred<unknown>(); requests.push({ url, signal: options.signal, response }); return response.promise;
      } };
      if (name === "@/lib/i18n/toast") return { toast: { error: (message: string) => messages.push(message) } };
      if (name === "@/lib/security/security-ui-monitor") return {
        getFriendlyUiMessage: (value: string) => value,
        reportSecurityUiIssue: async (value: { eventType: string }) => { reports.push(value); },
      };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  const hook = exports.useSituationData as typeof import("../src/components/security/use-situation-data").useSituationData;
  return {
    render() {
      stateIndex = refIndex = callbackIndex = effectIndex = 0;
      const value = hook(); pendingEffects.splice(0).forEach(effect => effect()); return value;
    },
    initial() { for (const [id, callback] of timeouts) { timeouts.delete(id); callback(); } },
    poll() { [...intervals.values()].forEach(callback => callback()); },
    restartEffects() { effects.forEach(effect => { effect.cleanup?.(); effect.cleanup = effect.callback() || undefined; }); },
    unmount() { effects.forEach(effect => effect.cleanup?.()); },
    timers: () => timeouts.size + intervals.size,
    writes: () => writes,
    visibility(value: boolean) { hidden = value; visibility.forEach(callback => callback()); },
    delays,
    requests, sources, messages, reports,
  };
}
function fullResponse(harness: ReturnType<typeof situation>, start: number, total: number, events = [access(total)]) {
  const responses = [
    { ...empty, today: { ...empty.today, total } },
    { points: [], stats: { total, blocked: 0, whitelist: 0, guangdong: 0 } },
    { items: events },
    { policy: { id: total } },
    { items: [{ id: total }] },
  ];
  assert.equal(harness.requests.slice(start, start + 5).length, 5);
  responses.forEach((value, index) => harness.requests[start + index].response.resolve(value));
}

test("situation reads commit five resources together and retain old data when refresh fails", async () => {
  const h = situation(); h.render(); h.initial();
  h.requests[0].response.resolve({ ...empty, today: { ...empty.today, total: 1 } });
  await turn();
  assert.equal(h.render().overview, null); assert.equal(h.render().loading, true);
  fullResponse(h, 0, 1); await turn();
  assert.equal(h.render().overview?.today.total, 1); assert.equal(h.render().loading, false);
  const previous = h.render(), pending = previous.reload();
  h.sources[0].emit("access", JSON.stringify(access(99)));
  h.requests[5].response.resolve({ ...empty, today: { ...empty.today, total: 2 } });
  h.requests[6].response.reject(new Error("synthetic map failure"));
  await pending;
  h.initial(); // The live batch is displayed at its next 250 ms flush.
  const current = h.render();
  assert.equal(current.overview, previous.overview); assert.equal(current.mapData, previous.mapData);
  assert.deepEqual(Array.from(current.events, row => row.id), [99, 1]); assert.equal(current.policy, previous.policy);
  assert.equal(current.whitelist, previous.whitelist); assert.equal(current.loading, false);
  assert.deepEqual(h.messages, ["刷新态势数据"]);
  assert.equal(h.reports[0].eventType, "security.ui.action_failed"); h.unmount();
});

test("situation initial failures report once and cancellation remains silent", async () => {
  for (const aborted of [false, true]) {
    const h = situation(); h.render(); h.initial();
    const error = new Error("synthetic failure"); if (aborted) error.name = "AbortError";
    h.requests[0].response.reject(error); await turn();
    assert.equal(h.render().loading, false);
    assert.deepEqual(h.messages, aborted ? [] : ["读取态势感知页面"]);
    assert.deepEqual(h.reports.map(row => row.eventType), aborted ? [] : ["security.ui.load_failed"]); h.unmount();
  }
});

test("situation replacement reload ignores old success and old finally even when transport ignores abort", async () => {
  const h = situation(); h.render(); h.initial();
  const newer = h.render().reload();
  assert.ok(h.requests.slice(0, 5).every(request => request.signal.aborted));
  fullResponse(h, 0, 1); await turn();
  assert.equal(h.render().overview, null); assert.equal(h.render().loading, true);
  fullResponse(h, 5, 2); await newer;
  assert.equal(h.render().overview?.today.total, 2);
  assert.deepEqual(Array.from(h.render().events, row => row.id), [2]); h.unmount();
});

test("situation retains live arrivals during reads without deduplication and caps merged events at 200", async () => {
  const h = situation(); h.render(); h.initial();
  h.sources[0].emit("access", JSON.stringify(access(1)));
  h.sources[0].emit("access", JSON.stringify(access(1)));
  fullResponse(h, 0, 1); await turn();
  assert.deepEqual(Array.from(h.render().events, row => row.id), [1, 1, 1]);
  const next = h.render().reload();
  for (let id = 2; id <= 211; id++) h.sources[0].emit("access", JSON.stringify(access(id)));
  h.sources[0].emit("access", "invalid JSON");
  fullResponse(h, 5, 2); await next;
  assert.deepEqual(Array.from(h.render().events, row => row.id), Array.from({ length: 200 }, (_, index) => 211 - index)); h.unmount();
});

test("situation overview polls cannot overtake newer polls or a full reload", async () => {
  const h = situation(); h.render(); h.initial(); fullResponse(h, 0, 1); await turn();
  h.poll(); h.poll();
  assert.equal(h.requests[5].signal.aborted, true);
  h.requests[5].response.resolve({ ...empty, today: { ...empty.today, total: 2 } }); await turn();
  assert.equal(h.render().overview?.today.total, 1);
  h.requests[6].response.resolve({ ...empty, today: { ...empty.today, total: 3 } }); await turn();
  assert.equal(h.render().overview?.today.total, 3);
  h.poll(); const next = h.render().reload();
  assert.equal(h.requests[7].signal.aborted, true);
  h.poll(); assert.equal(h.requests.length, 13, "polling pauses during the five-resource read");
  fullResponse(h, 8, 4); await next;
  h.requests[7].response.resolve({ ...empty, today: { ...empty.today, total: 5 } }); await turn();
  assert.equal(h.render().overview?.today.total, 4); h.unmount();
});

test("situation cleanup cancels read and poll ownership, timers and late updates", async () => {
  for (const pendingPoll of [false, true]) {
    const h = situation(); h.render(); h.initial();
    if (pendingPoll) { fullResponse(h, 0, 1); await turn(); h.poll(); }
    h.unmount(); const writes = h.writes();
    assert.equal(h.sources[0].closed, true); assert.equal(h.timers(), 0);
    const active = h.requests.slice(pendingPoll ? 5 : 0);
    assert.ok(active.every(request => request.signal.aborted));
    if (pendingPoll) h.requests[5].response.resolve(empty); else fullResponse(h, 0, 2);
    h.sources[0].emit("access", JSON.stringify(access(3))); await turn();
    assert.equal(h.writes(), writes);
  }
});

test("situation stream errors preserve native EventSource reconnect until unmount", () => {
  const h = situation(); h.render();
  assert.equal(h.sources[0].url, "/api/admin/security/situation/live");
  h.sources[0].emit("error");
  assert.equal(h.sources[0].closed, false); assert.equal(h.sources.length, 1);
  h.unmount(); assert.equal(h.sources[0].closed, true); assert.equal(h.timers(), 0);
});

test("situation effect restart rejects previous load and poll owners while preserving the new stream", async () => {
  for (const pendingPoll of [false, true]) {
    const h = situation(); h.render(); h.initial();
    if (pendingPoll) { fullResponse(h, 0, 1); await turn(); h.poll(); }
    const oldRequest = h.requests.length - 1;
    h.restartEffects(); h.initial();
    const newStart = pendingPoll ? 6 : 5;
    assert.equal(h.requests[oldRequest].signal.aborted, true);
    assert.equal(h.sources[0].closed, true); assert.equal(h.sources[1].closed, false);
    fullResponse(h, newStart, 2); await turn();
    if (pendingPoll) h.requests[5].response.resolve({ ...empty, today: { ...empty.today, total: 3 } });
    else fullResponse(h, 0, 3);
    h.sources[0].emit("access", JSON.stringify(access(4))); await turn();
    assert.equal(h.render().overview?.today.total, 2);
    assert.deepEqual(Array.from(h.render().events, row => row.id), [2]);
    assert.equal(h.render().loading, false); assert.equal(h.timers(), 1); h.unmount();
  }
});

test("situation failed reads retain cancellation ownership until replacement or unmount", async () => {
  for (const replace of [false, true]) {
    const h = situation(); h.render(); h.initial();
    h.requests[0].response.reject(new Error("synthetic first-resource failure")); await turn();
    assert.equal(h.render().loading, false);
    if (replace) void h.render().reload(); else h.unmount();
    assert.ok(h.requests.slice(0, 5).every(request => request.signal.aborted), "unsettled siblings from a failed read must still be cancellable");
    if (replace) h.unmount();
  }
});

test("situation burst commits once per flush, keeps the latest 200 and pauses hidden polling", async () => {
  const h = situation(); h.render(); h.initial(); fullResponse(h, 0, 1); await turn();
  const before = h.writes();
  for (let id = 2; id <= 301; id++) h.sources[0].emit("access", JSON.stringify(access(id)));
  assert.equal(h.writes(), before, "individual messages must not commit React state");
  assert.equal(h.delays.at(-1), 250);
  h.initial();
  assert.equal(h.writes(), before + 1);
  assert.deepEqual(Array.from(h.render().events, row => row.id), Array.from({ length: 200 }, (_, index) => 301 - index));
  h.visibility(true); h.poll(); assert.equal(h.requests.length, 5);
  h.sources[0].emit("access", JSON.stringify(access(302)));
  assert.equal(h.delays.at(-1), 1000);
  h.visibility(false);
  assert.equal(h.render().events[0].id, 302);
  assert.equal(h.requests.length, 10, "foreground resumes with a complete snapshot");
  h.unmount(); assert.equal(h.timers(), 0);
});
