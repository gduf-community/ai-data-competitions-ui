// Exercise the shipped components/effects with isolated HTTP. These tests cover
// request ownership and identity changes, without measuring browser timing.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useLegacyTable, getCoreRowModel, getFilteredRowModel, getSortedRowModel, getPaginationRowModel } from "@tanstack/react-table/legacy";
import ts from "typescript";
import * as adminApplications from "../src/lib/admin-applications.ts";

const require = createRequire(import.meta.url);
const turn = () => new Promise(resolve => setImmediate(resolve));

test("installed table compatibility API preserves local filtering and paging and server-owned pages", () => {
  let snapshot;
  function Table({ manual }) {
    const table = useLegacyTable({
      data: manual ? [{ name: "Zulu" }, { name: "Alpha" }] : [{ name: "Bravo" }, { name: "Alpha" }, { name: "Almond" }, { name: "Zulu" }],
      columns: [{ accessorKey: "name", header: "Name" }],
      state: { sorting: [{ id: "name", desc: false }], globalFilter: "Al", pagination: { pageIndex: 1, pageSize: 1 } },
      ...(manual ? { manualPagination: true, manualFiltering: true, manualSorting: true, rowCount: 50 } : {}),
      getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(),
      getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(),
    });
    snapshot = { rows: table.getRowModel().rows.map(row => row.original.name), total: table.getFilteredRowModel().rows.length, pages: table.getPageCount() };
    return null;
  }
  renderToStaticMarkup(React.createElement(Table, { manual: false }));
  assert.deepEqual(snapshot, { rows: ["Alpha"], total: 2, pages: 2 });
  renderToStaticMarkup(React.createElement(Table, { manual: true }));
  assert.deepEqual(snapshot, { rows: ["Zulu", "Alpha"], total: 2, pages: 50 });
});

function analytics() {
  let session = { status: "ready", user: { id: "user-a", roles: ["competition_admin"], scopedCompetitionIds: ["competition-a"] } };
  const slots = [], effects = [], pending = [], requests = [];
  let cursor = 0, tree;
  const same = (left, right) => left && right && left.length === right.length && left.every((value, index) => Object.is(value, right[index]));
  const react = {
    createContext: React.createContext,
    useState(initial) {
      const slot = cursor++;
      if (!(slot in slots)) slots[slot] = typeof initial === "function" ? initial() : initial;
      return [slots[slot], value => { slots[slot] = typeof value === "function" ? value(slots[slot]) : value; }];
    },
    useRef(initial) { const slot = cursor++; return slots[slot] ??= { current: initial }; },
    useCallback(callback, dependencies) {
      const slot = cursor++;
      if (!slots[slot] || !same(slots[slot].dependencies, dependencies)) slots[slot] = { callback, dependencies };
      return slots[slot].callback;
    },
    useEffect(callback, dependencies) {
      const slot = cursor++;
      if (!effects[slot] || !same(effects[slot].dependencies, dependencies)) pending.push(() => {
        effects[slot]?.cleanup?.(); effects[slot] = { dependencies, cleanup: callback() };
      });
    },
  };
  const empty = () => null;
  const visuals = new Proxy({}, { get: (_, key) => key === "__esModule" ? true : empty });
  const mod = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(new URL("../src/components/admin/analytics-dashboard-view.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, {
    module: mod, exports: mod.exports, AbortController,
    fetch(path, options) {
      let resolve; const result = new Promise(done => { resolve = done; });
      requests.push({ path, options, resolve }); return result;
    },
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return require(name);
      if (name === "@/components/notifications/notice-popup") return { usePortalSession: () => session };
      if (name === "@/lib/i18n/toast") return { toast: { error() {} } };
      if (name === "@/lib/security/security-ui-monitor") return { getFriendlyUiMessage: () => "读取失败", reportSecurityUiIssue: async () => {} };
      return visuals;
    },
  });
  return {
    requests,
    session(value) { session = value; },
    render() {
      cursor = 0; tree = mod.exports.AdminAnalyticsDataProvider({ children: null });
      while (pending.length) pending.shift()();
      return tree.props.value;
    },
    unmount() { for (const effect of effects) effect?.cleanup?.(); },
    respond(index, payload, status = 200) { requests[index].resolve(new Response(JSON.stringify(payload), { status })); },
  };
}

test("analytics tabs reuse one scoped snapshot after each fresh identity confirmation", async () => {
  const app = analytics();
  assert.equal(app.render().payload, null); assert.equal(app.requests.length, 1);
  app.respond(0, { generatedAt: "2026-12-04", scope: "competition_scoped" }); await turn();
  assert.equal(app.render().payload.scope, "competition_scoped");
  for (let tab = 0; tab < 6; tab++) {
    app.session({ status: "loading", user: null }); assert.equal(app.render().payload, null);
    app.session({ status: "ready", user: { id: "user-a", roles: ["competition_admin"], scopedCompetitionIds: ["competition-a"] } });
    assert.equal(app.render().payload.scope, "competition_scoped");
  }
  assert.equal(app.requests.length, 1); app.unmount();
});

test("analytics scope and user changes abort late reads and never display another identity's snapshot", async () => {
  const app = analytics(); app.render();
  app.session({ status: "ready", user: { id: "user-a", roles: ["competition_admin"], scopedCompetitionIds: ["competition-b"] } });
  assert.equal(app.render().payload, null); assert.equal(app.requests[0].options.signal.aborted, true);
  app.session({ status: "ready", user: { id: "user-b", roles: ["super_admin"], scopedCompetitionIds: [] } });
  assert.equal(app.render().payload, null); assert.equal(app.requests[1].options.signal.aborted, true);
  app.respond(0, { scope: "old-a" }); app.respond(1, { scope: "old-b" }); await turn();
  assert.equal(app.render().payload, null);
  app.respond(2, { scope: "current-user" }); await turn(); assert.equal(app.render().payload.scope, "current-user");
  app.session({ status: "ready", user: null }); assert.equal(app.render().payload, null);
  app.unmount();
});

test("analytics refresh failures show an error and unmount cancels an in-flight refresh", async () => {
  const app = analytics(); app.render(); app.respond(0, { scope: "current" }); await turn();
  const current = app.render(); const refresh = current.refreshAnalytics();
  app.respond(1, { message: "Forbidden." }, 403); await refresh;
  assert.equal(app.render().error, "读取失败");
  const pending = app.render().refreshAnalytics(); app.unmount();
  assert.equal(app.requests[2].options.signal.aborted, true);
  app.respond(2, { scope: "late" }); await pending;
});

function applications() {
  const slots = [], effects = [], pending = [], requests = [], writes = [];
  let cursor = 0;
  const same = (left, right) => left && right && left.length === right.length && left.every((value, index) => Object.is(value, right[index]));
  const react = {
    useState(initial) {
      const slot = cursor++;
      if (!(slot in slots)) slots[slot] = typeof initial === "function" ? initial() : initial;
      return [slots[slot], value => { slots[slot] = typeof value === "function" ? value(slots[slot]) : value; }];
    },
    useRef(initial) { const slot = cursor++; return slots[slot] ??= { current: initial }; },
    useCallback(callback, dependencies) { return this.useMemo(() => callback, dependencies); },
    useMemo(callback, dependencies) {
      const slot = cursor++;
      if (!slots[slot] || !same(slots[slot].dependencies, dependencies)) slots[slot] = { value: callback(), dependencies };
      return slots[slot].value;
    },
    useEffect(callback, dependencies) {
      const slot = cursor++;
      if (!effects[slot] || !same(effects[slot].dependencies, dependencies)) pending.push(() => {
        effects[slot]?.cleanup?.(); effects[slot] = { dependencies, cleanup: callback() };
      });
    },
  };
  // TypeScript's transpilation calls hooks as standalone functions.
  react.useCallback = (callback, dependencies) => react.useMemo(() => callback, dependencies);
  const Table = () => null, Button = () => null;
  const visuals = new Proxy({}, { get: (_, key) => key === "__esModule" ? true : () => null });
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(new URL("../src/app/(dashboard)/admin/applications/page.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, {
    module: mod, exports: mod.exports, AbortController, URLSearchParams,
    fetch(path, options) { let resolve; const result = new Promise(done => { resolve = done; }); requests.push({ path, options, resolve }); return result; },
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return require(name);
      if (name === "@/lib/search-input") return { createSearchSubmission: commit => ({ change: commit, submit() {}, cancel() {}, compositionStart() {}, compositionEnd: commit }) };
      if (name === "@/lib/i18n/client") return { useI18nText: () => ({ tt: value => value }), promptI18n: () => "合成审核", confirmI18n: () => true };
      if (name === "@/lib/i18n/toast") return { toast: { error() {}, success() {} } };
      if (name === "@/lib/security/csrf-client") return { fetchWithCsrf: (...args) => { writes.push(args); return new Promise(() => {}); } };
      if (name === "@/lib/admin-applications") return adminApplications;
      if (name === "@/components/admin/admin-data-table") return { AdminDataTable: Table };
      if (name === "@/components/ui/button") return { Button };
      return visuals;
    },
  });
  const find = (node, type, output = []) => {
    if (Array.isArray(node)) { for (const child of node) find(child, type, output); }
    else if (React.isValidElement(node)) { if (node.type === type) output.push(node); find(node.props.children, type, output); }
    return output;
  };
  return { requests, writes,
    render() {
      cursor = 0; const tree = mod.exports.default(); while (pending.length) pending.shift()();
      return { table: find(tree, Table)[0].props, bulk: find(tree, Button).filter(node => String(node.props.children).startsWith("批量")) };
    },
    respond(index, applications, status = 200) { requests[index].resolve(new Response(JSON.stringify({ applications, total: 100, competitionOptions: [] }), { status })); },
    unmount() { for (const effect of effects) effect?.cleanup?.(); },
  };
}

test("application page changes clear selection and block stale bulk actions while loading or failed", async () => {
  const app = applications(); app.render();
  app.respond(0, [{ id: "old-page", competitionId: "competition-a" }]); await turn();
  let screen = app.render();
  screen.table.columns[0].header().props.onCheckedChange(true);
  assert.equal(app.render().table.columns[0].header().props.checked, true);
  screen.table.onPaginationChange({ pageIndex: 1, pageSize: 50 });
  screen = app.render();
  const checkbox = screen.table.columns[0].header();
  assert.equal(checkbox.props.checked, false); assert.equal(checkbox.props.disabled, true);
  assert.ok(screen.bulk.every(button => button.props.disabled));
  // Even if an obsolete event callback is dispatched, its loading guard holds.
  checkbox.props.onCheckedChange(true); screen.bulk[0].props.onClick();
  assert.equal(app.writes.length, 0);
  app.respond(1, [], 503); await turn(); screen = app.render();
  assert.ok(screen.table.error); assert.ok(screen.bulk.every(button => button.props.disabled));
  assert.equal(screen.table.columns[0].header().props.disabled, true);
  app.unmount();
});

test("application bulk submission locks synchronously against a second click", async () => {
  const app = applications(); app.render();
  app.respond(0, [{ id: "current-page", competitionId: "competition-a" }]); await turn();
  app.render().table.columns[0].header().props.onCheckedChange(true);
  const screen = app.render(); screen.bulk[0].props.onClick(); screen.bulk[0].props.onClick();
  assert.equal(app.writes.length, 1);
  assert.equal(JSON.parse(app.writes[0][1].body).ids[0], "current-page");
  assert.ok(app.render().bulk.every(button => button.props.disabled)); app.unmount();
});

function invite() {
  const slots = [], effects = [], pending = [], requests = [], sent = [], timers = new Map();
  let cursor = 0, timerId = 0, open = true;
  const same = (left, right) => left && right && left.length === right.length && left.every((value, index) => Object.is(value, right[index]));
  const react = {
    useState(initial) {
      const slot = cursor++; if (!(slot in slots)) slots[slot] = typeof initial === "function" ? initial() : initial;
      return [slots[slot], value => { slots[slot] = typeof value === "function" ? value(slots[slot]) : value; }];
    },
    useEffect(callback, dependencies) {
      const slot = cursor++;
      if (!effects[slot] || !same(effects[slot].dependencies, dependencies)) pending.push(() => {
        effects[slot]?.cleanup?.(); effects[slot] = { dependencies, cleanup: callback() };
      });
    },
  };
  const Input = () => null, Button = () => null, Select = () => null, Dialog = () => null;
  const visuals = new Proxy({}, { get: (_, key) => key === "__esModule" ? true : () => null });
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(new URL("../src/components/admin/experience-invite-dialog.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, {
    module: mod, exports: mod.exports, AbortController, URLSearchParams,
    window: { setTimeout(callback) { const id = ++timerId; timers.set(id, callback); return id; }, clearTimeout(id) { timers.delete(id); } },
    fetch(path, options) {
      if (path.startsWith("/api/admin/competitions")) {
        assert.match(path, /projection=options/);
        return Promise.resolve(new Response(JSON.stringify({ competitions: [{ id: "competition-a", title: "合成比赛" }] })));
      }
      let resolve; const promise = new Promise(done => { resolve = done; }); requests.push({ path, options, resolve }); return promise;
    },
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return require(name);
      if (name === "@/components/ui/input") return { Input };
      if (name === "@/components/ui/button") return { Button };
      if (name === "@/components/ui/select") return { ...visuals, Select };
      if (name === "@/components/ui/dialog") return { ...visuals, Dialog };
      if (name === "@/lib/utils") return { cn: value => value };
      return visuals;
    },
  });
  const find = (node, type, output = []) => {
    if (Array.isArray(node)) { for (const child of node) find(child, type, output); }
    else if (React.isValidElement(node)) { if (node.type === type) output.push(node); find(node.props.children, type, output); }
    return output;
  };
  return { requests, sent,
    render() {
      cursor = 0;
      const tree = mod.exports.ExperienceInviteDialog({ open, onOpenChange: value => { open = value; }, onInvite: async value => { sent.push(value); } });
      while (pending.length) pending.shift()();
      const buttons = find(tree, Button);
      return { query: find(tree, Input).find(node => node.props.placeholder?.includes("学生姓名"))?.props,
        previous: buttons.find(node => node.props.children === "上一页")?.props,
        next: buttons.find(node => node.props.children === "下一页")?.props,
        send: buttons.find(node => node.props.children === "发送邀请")?.props,
        rows: find(tree, "button"), competition: find(tree, Select)[0]?.props,
        dialog: tree.props,
      };
    },
    flush() { for (const [id, callback] of timers) { timers.delete(id); callback(); } },
    respond(index, users, total = 21) { requests[index].resolve(new Response(JSON.stringify({ users, total, page: index + 1, pageSize: 20 }))); },
    reopen() { open = true; },
    unmount() { for (const effect of effects) effect?.cleanup?.(); },
  };
}
const sameNameUsers = Array.from({ length: 21 }, (_, index) => ({ id: `user-${index + 1}`, name: "同名学生", college: `合成学院${index + 1}`, email: "st***@example.invalid", status: "active" }));

test("experience invitation can select and submit the 21st same-name user from page two", async () => {
  const app = invite(); app.render(); await turn();
  app.render().query.onChange({ target: { value: "同名" } }); app.render(); app.flush();
  assert.equal(new URL(app.requests[0].path, "http://localhost").searchParams.get("page"), "1");
  app.respond(0, sameNameUsers.slice(0, 20)); await turn();
  const first = app.render(); assert.equal(first.rows.length, 20); assert.equal(first.next.disabled, false);
  first.next.onClick(); app.render(); app.flush();
  assert.equal(new URL(app.requests[1].path, "http://localhost").searchParams.get("page"), "2");
  app.respond(1, sameNameUsers.slice(20)); await turn();
  const second = app.render(); assert.equal(second.rows.length, 1); assert.equal(second.rows[0].key, "user-21");
  second.rows[0].props.onClick(); app.render().competition.onValueChange("competition-a");
  await app.render().send.onClick(); assert.equal(app.sent[0].userId, "user-21"); app.unmount();
});

test("experience invitation resets page on query changes and close, and ignores cancelled results", async () => {
  const app = invite(); app.render(); await turn();
  app.render().query.onChange({ target: { value: "同名" } }); app.render(); app.flush();
  app.respond(0, sameNameUsers.slice(0, 20)); await turn();
  app.render().next.onClick(); app.render(); app.flush();
  app.render().query.onChange({ target: { value: "新词" } }); app.render(); app.flush();
  assert.equal(app.requests[1].options.signal.aborted, true);
  assert.equal(new URL(app.requests[2].path, "http://localhost").searchParams.get("page"), "1");
  app.respond(1, sameNameUsers.slice(20)); app.respond(2, []); await turn(); assert.equal(app.render().rows.length, 0);
  app.render().dialog.onOpenChange(false); app.render(); app.reopen(); app.render();
  app.render().query.onChange({ target: { value: "重新搜索" } }); app.render(); app.flush();
  assert.equal(new URL(app.requests[3].path, "http://localhost").searchParams.get("page"), "1"); app.unmount();
});

test("experience invitation unmount aborts its active user page request", async () => {
  const app = invite(); app.render(); await turn();
  app.render().query.onChange({ target: { value: "同名" } }); app.render(); app.flush();
  assert.equal(app.requests[0].options.signal.aborted, false); app.unmount();
  assert.equal(app.requests[0].options.signal.aborted, true);
  app.respond(0, sameNameUsers.slice(0, 20)); await turn();
});
