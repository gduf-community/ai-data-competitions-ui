import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import type { SituationAccessLogView, SituationMapPointView } from "@/lib/security/types";

type Element = { type: unknown; props: { children?: unknown; [key: string]: unknown }; key?: string };
const jsx = (type: unknown, props: Element["props"], key?: string) => ({ type, props, key });
const turn = () => new Promise(resolve => setImmediate(resolve));

test("unsupported security suggestions and invalid states cannot expose execute or rollback controls", () => {
  const h = hooks(), exported: Record<string, unknown> = {};
  const items = [
    { id: "unsupported", actionType: "block_ip", status: "pending" },
    { id: "pending", actionType: "allow_ip", status: "pending" },
    { id: "success", actionType: "allow_ip", status: "success" },
    { id: "failed", actionType: "allow_ip", status: "failed" },
  ].map(item => ({ ...item, targetType: "ip", targetValue: "192.0.2.162/32", reason: "合成复核", createdAt: "2026-12-09T00:00:00Z", expiresAt: null }));
  const state = h.react.useState;
  h.react.useState = (initial: unknown) => state(initial && typeof initial === "object" && "items" in initial ? { items, total: items.length } : initial);
  const code = ts.transpileModule(readFileSync("src/components/security/security-action-table.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { exports: exported, URLSearchParams,
    require(name: string) {
      if (name === "react") return h.react;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
      if (name === "@/lib/i18n/client") return { useI18nText: () => ({ tt: (value: string) => value }) };
      if (name === "@/lib/security/client-security-event") return { hasSensitiveDebugDetected: () => false, getSensitiveDebugDetectedAt: () => null };
      if (name === "@/lib/security/security-display") return new Proxy({}, { get: () => (value: string) => value });
      if (name === "./security-situation-presentation") return { formatDateTime: (value: string) => value, buildCountLabel: () => "合成数量" };
      return new Proxy({}, { get: (_value, property) => String(property) });
    },
  });
  const Table = exported.SecurityActionTable as () => Element;
  const rows = new Map<string, Element>();
  const walk = (value: unknown, callback: (element: Element) => void) => {
    if (Array.isArray(value)) { value.forEach(item => walk(item, callback)); return; }
    if (!value || typeof value !== "object" || !("props" in value)) return;
    const element = value as Element; callback(element); walk(element.props.children, callback);
  };
  walk(Table(), element => { if (element.key && items.some(item => item.id === element.key)) rows.set(element.key, element); });
  for (const item of items) {
    const buttons: Element[] = [];
    walk(rows.get(item.id), element => { if (element.type === "Button" && typeof element.props.disabled === "boolean") buttons.push(element); });
    assert.equal(buttons.length, 2);
    assert.deepEqual(buttons.map(button => button.props.disabled), [item.id !== "pending", item.id !== "success"]);
  }
});

test("whitelist form submits an allow proposal and never adds an unapproved whitelist entry", async () => {
  const h = hooks(), exported: Record<string, unknown> = {}, messages: string[] = [];
  let whitelistWrites = 0, submissions = 0;
  const code = ts.transpileModule(readFileSync("src/components/security/security-situation-controls.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { exports: exported,
    require(name: string) {
      if (name === "react") return h.react;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
      if (name === "@/lib/i18n/toast") return { toast: { success: (message: string) => messages.push(message), error: (message: string) => messages.push(message) } };
      if (name === "@/lib/security/csrf-client") return { fetchWithCsrf: async (url: string, init: {body:string}) => {
        submissions++; assert.equal(url, "/api/admin/security/actions");
        const body = JSON.parse(init.body);
        assert.equal(body.actionType, "allow_ip"); assert.equal(body.targetValue, "192.0.2.162"); assert.equal(body.ttlSeconds, 86400);
        return { ok: true, json: async () => ({ action: { id: "synthetic", status: "pending" } }) };
      } };
      return new Proxy({}, { get: () => () => undefined });
    },
  });
  const controls = exported.useSituationControls as (data: object) => { setForm: (value: object) => void; addWhitelist: () => Promise<void> };
  const data = { policy: null, setPolicy() {}, whitelist: [], setWhitelist() { whitelistWrites++; } };
  controls(data).setForm({ ipCidr: "192.0.2.162", remark: "合成申请", expiresAt: "" });
  h.reset(); await controls(data).addWhitelist();
  assert.equal(submissions, 1); assert.equal(whitelistWrites, 0);
  assert.ok(messages.some(message => message.includes("另一位安全管理员")));
});
function hooks(desktop = false) {
  const states: unknown[] = [], refs: Array<{ current: unknown }> = [];
  const memos: Array<{ deps: unknown[]; value: unknown }> = [];
  const effects: Array<{ deps: unknown[]; cleanup?: () => void }> = [];
  const pending: Array<() => void> = [];
  let s = 0, r = 0, m = 0, e = 0;
  const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
  const react = {
    memo: (value: unknown) => value,
    useState(initial: unknown) {
      const index = s++; if (!(index in states)) states[index] = initial;
      return [states[index], (value: unknown) => { states[index] = typeof value === "function" ? value(states[index]) : value; }];
    },
    useRef(initial: unknown) { const index = r++; return refs[index] ??= { current: initial }; },
    useMemo(callback: () => unknown, deps: unknown[]) {
      const index = m++; if (!memos[index] || !same(memos[index].deps, deps)) memos[index] = { deps, value: callback() };
      return memos[index].value;
    },
    useCallback(callback: unknown, deps: unknown[]) { return react.useMemo(() => callback, deps); },
    useEffect(callback: () => void | (() => void), deps: unknown[]) {
      const index = e++, previous = effects[index];
      if (!previous || !same(previous.deps, deps)) pending.push(() => { previous?.cleanup?.(); effects[index] = { deps, cleanup: callback() || undefined }; });
    },
    useSyncExternalStore: () => desktop,
  };
  return { react, reset() { s = r = m = e = 0; }, commit() { if (refs[0]) refs[0].current = {}; pending.splice(0).forEach(effect => effect()); }, cleanup() { effects.forEach(effect => effect.cleanup?.()); } };
}

test("map retains one mounted chart across data/callback/scope changes and disposes on unmount", async () => {
  const h = hooks(); let initialized = 0, disposed = 0, unavailable = 0;
  const options: Array<{ geo?: unknown; series?: unknown }> = [];
  const chart = { setOption(value: typeof options[number]) { options.push(value); }, resize() {}, dispose() { disposed++; } };
  const map = { getMap: () => ({}), getInstanceByDom: () => undefined, init() { initialized++; return chart; } };
  const exported: Record<string, unknown> = {};
  const source = readFileSync("src/components/security/security-attack-map.tsx", "utf8") + "\nexport { AttackMapCanvas };";
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports: exported, window: { addEventListener() {}, removeEventListener() {} },
    require(name: string) {
      if (name === "react") return h.react;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
      if (name === "./map-echarts") return map;
      if (name === "@/lib/security/security-ui-monitor") return { getFriendlyUiMessage: (value: string) => value, reportSecurityUiIssue: async () => {} };
      return {};
    },
  });
  const Canvas = exported.AttackMapCanvas as (props: { points: SituationMapPointView[]; scope: string; onWorldUnavailable: () => void }) => Element;
  const render = (scope: string, points: SituationMapPointView[] = []) => { h.reset(); const value = Canvas({ scope, points, onWorldUnavailable: () => { unavailable++; } }); h.commit(); return value; };
  render("china"); await turn(); render("china"); await turn(); render("china"); await turn();
  assert.equal(initialized, 1); assert.equal(disposed, 0);
  const fullOptions = options.filter(option => option.geo).length;
  const stableCallback = () => { unavailable++; };
  const update = (points: SituationMapPointView[], scope = "china") => { h.reset(); Canvas({ points, scope, onWorldUnavailable: stableCallback }); h.commit(); };
  update([]); await turn(); // Stabilize the callback as the parent now does.
  const fullAfterCallback = options.filter(option => option.geo).length;
  for (let index = 0; index < 50; index++) { update([]); await turn(); }
  assert.equal(initialized, 1); assert.equal(disposed, 0);
  assert.equal(options.filter(option => option.geo).length, fullAfterCallback, "point updates must preserve geo/zoom state");
  update([], "world"); await turn(); assert.equal(initialized, 1);
  assert.ok(options.filter(option => option.geo).length > fullOptions);
  assert.equal(unavailable, 0); h.cleanup(); assert.equal(disposed, 1);
});

test("live log renders only the visible rows of the current responsive layout", () => {
  for (const desktop of [false, true]) {
    const h = hooks(desktop), exported: Record<string, unknown> = {};
    const events: SituationAccessLogView[] = Array.from({ length: 200 }, (_, index) => ({ id: index + 1, ip: "synthetic", maskedIp: "synthetic",
      country: null, province: null, city: null, isp: null, path: "/synthetic", method: "GET", isBlocked: false, isGuangdong: false,
      isWhitelisted: false, riskLevel: "low", reason: null, createdAt: "2026-12-04T00:00:00Z" }));
    const code = ts.transpileModule(readFileSync("src/components/security/security-situation-dashboard.tsx", "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    vm.runInNewContext(code, { exports: exported, URLSearchParams,
      require(name: string) {
        if (name === "react") return h.react;
        if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
        if (name === "./use-situation-data") return { useSituationData: () => ({ loading: false, overview: null, mapData: null, events, reload() {} }) };
        if (name === "./security-situation-controls") return { useSituationControls: () => ({ fillWhitelistForm() {} }) };
        if (name === "./security-situation-presentation") return { calculateSituationMetrics: () => ({}), formatDateTime: (value: string) => value, formatRegion: () => "synthetic", buildActionLink: () => "/synthetic", riskVariant: () => "outline", statusBadgeVariant: () => "outline", riskLabelMap: { low: "低" } };
        if (name === "@/lib/search") return { parseSearchQuery: () => ({ q: "" }) };
        if (name === "@/lib/security/security-display") return { getSituationReasonLabel: () => "无", getSituationRiskLevelLabel: () => "低" };
        return new Proxy({}, { get: (_value, property) => String(property) });
      },
    });
    const Dashboard = exported.SecuritySituationDashboard as (props: object) => Element;
    h.reset(); let tree = Dashboard({});
    const rows: Element[] = [];
    let scroll: ((event: { currentTarget: { scrollTop: number } }) => void) | undefined;
    const walk = (value: unknown) => {
      if (Array.isArray(value)) { value.forEach(walk); return; }
      if (!value || typeof value !== "object" || !("props" in value)) return;
      const element = value as Element;
      if (element.key !== undefined && typeof element.props.onClick === "function") rows.push(element);
      if (typeof element.props.onScroll === "function") scroll = element.props.onScroll as typeof scroll;
      walk(element.props.children);
    };
    walk(tree);
    assert.equal(rows.length, desktop ? 10 : 5);
    assert.ok(rows.every(row => row.type === (desktop ? "TableRow" : "div")));
    assert.ok(scroll);
    scroll({ currentTarget: { scrollTop: 100000 } });
    rows.length = 0;
    h.reset(); tree = Dashboard({}); walk(tree);
    assert.ok(rows.some(row => String(row.key) === "200"), "the last retained event must remain reachable by scrolling");
  }
});
