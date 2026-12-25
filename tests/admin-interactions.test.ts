import assert from "node:assert/strict";
import { after, test } from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import type { ApplicationRecord, Competition } from "@/lib/types";
import type { ApplicationDetailForReview } from "@/lib/contracts/applications";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost:3000",
  pretendToBeVisual: true,
});
const win = dom.window;
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  HTMLButtonElement: win.HTMLButtonElement,
  HTMLInputElement: win.HTMLInputElement,
  Node: win.Node,
  NodeFilter: win.NodeFilter,
  NodeIterator: win.NodeIterator,
  TreeWalker: win.TreeWalker,
  Element: win.Element,
  SVGElement: win.SVGElement,
  SVGPathElement: win.SVGPathElement,
  MutationObserver: win.MutationObserver,
  EventTarget: win.EventTarget,
  Event: win.Event,
  CustomEvent: win.CustomEvent,
  FocusEvent: win.FocusEvent,
  MouseEvent: win.MouseEvent,
  KeyboardEvent: win.KeyboardEvent,
  PointerEvent: win.PointerEvent ?? win.MouseEvent,
  getComputedStyle: win.getComputedStyle.bind(win),
  requestAnimationFrame: win.requestAnimationFrame.bind(win),
  cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
});
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: win.navigator,
});
Object.defineProperty(win, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return false; },
  }),
});
if (!win.Element.prototype.hasPointerCapture) {
  win.Element.prototype.hasPointerCapture = () => false;
  win.Element.prototype.setPointerCapture = () => {};
  win.Element.prototype.releasePointerCapture = () => {};
}
if (!win.Element.prototype.scrollIntoView) {
  win.Element.prototype.scrollIntoView = () => {};
}
const svgPrototype = win.SVGElement.prototype as unknown as {
  getTotalLength?: () => number;
  getPointAtLength?: (distance: number) => { x: number; y: number };
};
if (!svgPrototype.getTotalLength) {
  svgPrototype.getTotalLength = () => 1;
  svgPrototype.getPointAtLength = () => ({ x: 0, y: 0 });
}

const application: ApplicationRecord = {
  id: "application-1",
  competitionId: "competition-1",
  competitionTitle: "合成比赛",
  applicantName: "合成学生",
  college: "测试学院",
  major: "测试专业",
  grade: "2023级",
  submittedAt: "2026-01-01T00:00:00.000Z",
  mode: "team",
  status: "submitted",
  reviewer: "",
  note: "",
};

const detail: ApplicationDetailForReview = {
  ...application,
  selectedSubTrack: "数据挖掘",
  statement: "合成备注",
  teamName: "合成队伍",
  teamMembers: [{ name: "合成队员", college: "测试学院", major: "测试专业", grade: "2023级" }],
  advisors: [{ name: "合成老师", college: "测试学院", major: "测试专业" }],
};

const originalFetch = globalThis.fetch;
after(() => { globalThis.fetch = originalFetch; });

async function loadModules() {
  const rtl = await import("@testing-library/react");
  const dialog = await import("@/components/admin/application-review-dialog");
  return { ...rtl, ApplicationReviewDialog: dialog.ApplicationReviewDialog };
}

test("busy review trigger cannot open the dialog, then opens once busy clears", async () => {
  globalThis.fetch = (async () => new Response(JSON.stringify({ application: detail }), {
    status: 200,
    headers: { "content-type": "application/json" },
  })) as typeof fetch;
  const { ApplicationReviewDialog, cleanup, fireEvent, render, screen, waitFor } = await loadModules();
  const view = render(createElement(ApplicationReviewDialog, { application, busy: true }));
  const trigger = screen.getByRole("button", { name: /审核 合成比赛/ });
  assert.equal(trigger.getAttribute("aria-disabled"), "true");
  fireEvent.click(trigger);
  assert.equal(screen.queryByRole("dialog"), null);
  view.rerender(createElement(ApplicationReviewDialog, { application, busy: false }));
  await waitFor(() => assert.equal(trigger.getAttribute("aria-disabled"), null));
  fireEvent.click(trigger);
  await waitFor(() => assert.ok(screen.getByRole("dialog")));
  cleanup();
});

test("detail failure locks actions and retry unlocks; reopening clears stale detail", async () => {
  let call = 0;
  let resolveThird: (response: Response) => void = () => {};
  globalThis.fetch = (async () => {
    call += 1;
    if (call === 1) return new Response(JSON.stringify({ message: "合成 500" }), { status: 500 });
    if (call === 2) {
      return new Response(JSON.stringify({ application: detail }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Promise<Response>((resolve) => { resolveThird = resolve; });
  }) as typeof fetch;

  const {
    ApplicationReviewDialog,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
  } = await loadModules();
  render(createElement(ApplicationReviewDialog, { application }));
  fireEvent.click(screen.getByRole("button", { name: /审核 合成比赛/ }));
  await screen.findByText("报名详情未加载");
  assert.equal((screen.getByRole("button", { name: "审核通过" }) as HTMLButtonElement).disabled, true);
  fireEvent.click(screen.getByRole("button", { name: "重试加载详情" }));
  assert.ok(screen.getByText("正在加载报名详情，加载完成前不能执行审核。"));
  assert.equal((screen.getByRole("button", { name: "审核通过" }) as HTMLButtonElement).disabled, true);
  await screen.findByText(/团队报名，共 1 名队员/);
  assert.equal((screen.getByRole("button", { name: "审核通过" }) as HTMLButtonElement).disabled, false);

  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => assert.equal(screen.queryByRole("dialog"), null));

  fireEvent.click(screen.getByRole("button", { name: /审核 合成比赛/ }));
  await waitFor(() => assert.equal(call, 3));
  await screen.findByText("正在加载报名详情，加载完成前不能执行审核。");
  assert.equal(screen.queryByText(/团队报名，共 1 名队员/), null);
  assert.equal((screen.getByRole("button", { name: "审核通过" }) as HTMLButtonElement).disabled, true);
  resolveThird(new Response(JSON.stringify({ application: detail }), {
    status: 200,
    headers: { "content-type": "application/json" },
  }));
  await screen.findByText(/团队报名，共 1 名队员/);
  assert.equal((screen.getByRole("button", { name: "审核通过" }) as HTMLButtonElement).disabled, false);
  cleanup();
});

test("a pending review cannot be sent twice or update another dialog after unmount", async t => {
  let posts = 0, updates = 0;
  let finish!: (response: Response) => void;
  globalThis.fetch = async (_input, init) => {
    if (init?.method !== "POST") return Response.json({ application: detail });
    posts++;
    return new Promise<Response>(resolve => { finish = resolve; });
  };
  const { ApplicationReviewDialog, cleanup, fireEvent, render, screen, act } = await loadModules();
  t.after(cleanup);
  const view = render(createElement(ApplicationReviewDialog, { application, onUpdated: () => { updates++; } }));
  fireEvent.click(screen.getByRole("button", { name: /审核 合成比赛/ }));
  await screen.findByText(/团队报名，共 1 名队员/);
  const approve = screen.getByRole("button", { name: "审核通过" });
  act(() => { fireEvent.click(approve); fireEvent.click(approve); });
  assert.equal(posts, 1);
  view.unmount();
  await act(async () => finish(Response.json({ application })));
  assert.equal(updates, 0);
});

test("a refreshed competition preserves unsaved fields and a late submission cannot erase a new draft", async t => {
  const { AppRouterContext } = await import("next/dist/shared/lib/app-router-context.shared-runtime.js");
  const { ApplicationForm } = await import("@/components/competitions/application-form");
  const { cleanup, fireEvent, render, screen, act, waitFor } = await loadModules();
  const key = "application-draft:synthetic:competition-1";
  const fields = { applicantName: "合成学生", studentId: "202600001", college: "测试学院", major: "数学", grade: "2026",
    phone: "13800000000", email: "student@example.invalid" };
  win.localStorage.setItem(key, JSON.stringify(fields));
  t.after(() => { cleanup(); win.localStorage.removeItem(key); });
  let finish!: (response: Response) => void;
  let submitted: typeof fields | undefined;
  globalThis.fetch = async (_input, init) => {
    submitted = JSON.parse(String(init?.body));
    return new Promise<Response>(resolve => { finish = resolve; });
  };
  const router = { bfcacheId: "test", back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {} };
  const competition: Competition = {
    id: "competition-1", title: "合成比赛", registrationMode: "individual", category: "数学", competitionYear: 2026,
    recognition: "unlisted", status: "registration_open", department: "学院", summary: "摘要", location: "", coverLabel: "",
    description: "", officialUrl: null, wechatArticleUrl: null, ctaLabelOverride: null, ctaType: "internal_only",
    highlights: [], subTracks: [], timeline: [], relatedQuestions: [], faqs: [], attachments: [],
  };
  const form = () => createElement(AppRouterContext.Provider, { value: router }, createElement(ApplicationForm, {
    userId: "synthetic", competition: { ...competition, subTracks: [] },
  }));
  const view = render(form());
  fireEvent.change(await screen.findByDisplayValue(fields.applicantName), { target: { value: "新姓名" } });
  view.rerender(form());
  assert.ok(screen.getByDisplayValue("新姓名"));
  fireEvent.submit(view.container.querySelector("form")!);
  await waitFor(() => assert.equal(submitted?.applicantName, "新姓名"));
  view.unmount();
  win.localStorage.setItem(key, "new-draft");
  await act(async () => finish(Response.json({ application })));
  assert.equal(win.localStorage.getItem(key), "new-draft");
});

test("applications page toggles filters and falls back when export window is blocked", async () => {
  globalThis.fetch = (async () => new Response(JSON.stringify({
    applications: [application],
    total: 1,
    competitionOptions: [{ id: "competition-1", title: "合成比赛" }],
  }), {
    status: 200,
    headers: { "content-type": "application/json" },
  })) as typeof fetch;
  Object.defineProperty(win, "confirm", { configurable: true, value: () => true });
  Object.defineProperty(win, "open", { configurable: true, value: () => null });
  const { default: AdminApplicationsPage } = await import("@/app/(dashboard)/admin/applications/page");
  const { cleanup, fireEvent, render, screen } = await loadModules();
  render(createElement(AdminApplicationsPage));
  await screen.findAllByText("合成比赛");

  const toggle = screen.getByRole("button", { name: /展开筛选/ });
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  fireEvent.click(toggle);
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  assert.match(toggle.getAttribute("aria-label") ?? "", /收起筛选/);

  fireEvent.change(screen.getAllByRole("combobox")[1], { target: { value: "competition-1" } });
  fireEvent.click(screen.getByRole("button", { name: "导出 CSV" }));
  await screen.findByText("浏览器拦截了导出窗口");
  const fallback = screen.getByRole("link", { name: /重新下载/ });
  assert.match(fallback.getAttribute("href") ?? "", /\/api\/admin\/applications\/export\?/);
  cleanup();
});

test("application page changes clear selection and block stale bulk actions while loading or failed", async t => {
  let resolvePage!: (response: Response) => void;
  const writes: RequestInit[] = [];
  globalThis.fetch = async (input, init) => {
    if (init?.method === "POST") writes.push(init);
    if (String(input).includes("page=2")) return new Promise<Response>(resolve => { resolvePage = resolve; });
    return Response.json({ applications: [application], total: 100, competitionOptions: [] });
  };
  const { default: Page } = await import("@/app/(dashboard)/admin/applications/page");
  const { cleanup, fireEvent, render, screen, act } = await loadModules();
  t.after(cleanup);
  render(createElement(Page));
  await screen.findAllByText("合成比赛");
  const select = screen.getByRole("checkbox", { name: "全选当前页" });
  fireEvent.click(select);
  const bulk = screen.getAllByRole("button", { name: /^批量/ }) as HTMLButtonElement[];
  assert.equal(screen.getByRole("checkbox", { name: "全选当前页" }).getAttribute("aria-checked"), "true");
  fireEvent.click(screen.getAllByRole("button", { name: "下一页" })[0]);
  const checkBlocked = () => {
    assert.ok(bulk.every(button => button.disabled));
    const toggle = screen.getByRole("button", { name: "全选当前页" }) as HTMLButtonElement;
    assert.ok(toggle.disabled);
    fireEvent.click(toggle);
    fireEvent.click(bulk[0]);
    assert.equal(writes.length, 0);
    assert.ok(screen.getByText(/已选 0 条.*作用范围/));
  };
  checkBlocked();
  await act(async () => resolvePage(new Response(null, { status: 503 })));
  assert.ok(screen.getAllByText(/503/).length > 0);
  checkBlocked();
});

test("application bulk submission locks synchronously against a second click and blocks single review", async t => {
  const writes: RequestInit[] = [];
  let finish!: (response: Response) => void;
  globalThis.fetch = async (_input, init) => {
    if (init?.method === "POST") {
      writes.push(init);
      return new Promise<Response>(resolve => { finish = resolve; });
    }
    return Response.json({ applications: [application], total: 1, competitionOptions: [] });
  };
  Object.defineProperty(win, "prompt", { configurable: true, value: () => "合成意见" });
  const { default: Page } = await import("@/app/(dashboard)/admin/applications/page");
  const { cleanup, fireEvent, render, screen, act } = await loadModules();
  t.after(cleanup);
  render(createElement(Page));
  await screen.findAllByText("合成比赛");
  fireEvent.click(screen.getByRole("checkbox", { name: "全选当前页" }));
  const approve = screen.getByRole("button", { name: "批量通过" });
  act(() => { fireEvent.click(approve); fireEvent.click(approve); });
  assert.equal(writes.length, 1);
  assert.deepEqual(JSON.parse(String(writes[0].body)).ids, [application.id]);
  assert.ok(screen.getAllByRole("button", { name: /^批量/ }).every(button => button.hasAttribute("disabled")));
  assert.ok(screen.getAllByRole("button", { name: /审核 合成比赛/ }).every(button => button.dataset.busy === "true"));
  await act(async () => finish(Response.json({})));
  await screen.findByText(/提交结果未确认/);
  assert.equal(writes.length, 1);
});

test("a late applications response cannot replace the active filter or unlock malformed results", async t => {
  let resolveOld!: (response: Response) => void;
  globalThis.fetch = async input => String(input).includes("keyword=new")
    ? Response.json({ applications: [null], total: 1, competitionOptions: [] })
    : new Promise<Response>(resolve => { resolveOld = resolve; });
  const { default: Page } = await import("@/app/(dashboard)/admin/applications/page");
  const { cleanup, fireEvent, render, screen, act } = await loadModules();
  t.after(cleanup);
  render(createElement(Page));
  const field = screen.getByRole("textbox", { name: /按比赛|Filter by competition/ });
  fireEvent.change(field, { target: { value: "new" } });
  fireEvent.keyDown(field, { key: "Enter" });
  await screen.findAllByText(/报名列表响应不完整/);
  await act(async () => resolveOld(Response.json({ applications: [application], total: 1, competitionOptions: [] })));
  assert.equal(screen.queryByText("合成比赛"), null);
  assert.ok(screen.getByRole("button", { name: "批量通过" }).hasAttribute("disabled"));
});

test("bulk review with a lost reply clears selection, reloads once and never replays the write", async t => {
  let posts = 0, reads = 0;
  globalThis.fetch = async (_input, init) => {
    if (init?.method === "POST") {
      posts++;
      throw new TypeError("synthetic response lost");
    }
    reads++;
    return Response.json({ applications: [application], total: 1, competitionOptions: [] });
  };
  Object.defineProperty(win, "prompt", { configurable: true, value: () => "合成意见" });
  const { default: Page } = await import("@/app/(dashboard)/admin/applications/page");
  const { cleanup, fireEvent, render, screen, waitFor } = await loadModules();
  t.after(cleanup);
  render(createElement(Page));
  const selection = { name: /选择 合成比赛 \/ 合成学生$/ };
  fireEvent.click((await screen.findAllByRole("checkbox", selection))[0]);
  fireEvent.click(screen.getByRole("button", { name: "批量通过" }));
  await waitFor(() => assert.equal(reads, 2));
  await screen.findByText(/提交结果未确认/);
  const checks = await screen.findAllByRole("checkbox", selection);
  assert.ok(checks.every(check => check.getAttribute("aria-checked") === "false"));
  assert.equal(posts, 1);
});

test("bulk COMMIT_UNCERTAIN reports confirmed count and does not replay the command", async () => {
  const second = { ...application, id: "application-2", applicantName: "合成学生2" };
  let posts = 0;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "POST") {
      posts += 1;
      return new Response(JSON.stringify({ code: "COMMIT_UNCERTAIN", confirmedUpdated: 1 }), {
        status: 409,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({
      applications: [application, second],
      total: 2,
      competitionOptions: [{ id: "competition-1", title: "合成比赛" }],
    }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  Object.defineProperty(win, "prompt", { configurable: true, value: () => "合成批量意见" });
  const { default: AdminApplicationsPage } = await import("@/app/(dashboard)/admin/applications/page");
  const { cleanup, fireEvent, render, screen, waitFor } = await loadModules();
  render(createElement(AdminApplicationsPage));
  await screen.findAllByText(/合成学生/);
  fireEvent.click(screen.getAllByRole("checkbox", { name: /选择 合成比赛 \/ 合成学生$/ })[0]);
  fireEvent.click(screen.getAllByRole("checkbox", { name: /选择 合成比赛 \/ 合成学生2$/ })[0]);
  await waitFor(() => assert.equal((screen.getByRole("button", { name: "批量通过" }) as HTMLButtonElement).disabled, false));
  fireEvent.click(screen.getByRole("button", { name: "批量通过" }));
  await screen.findByText(/提交结果未确认：已确认更新 1 条/);
  assert.equal(posts, 1);
  await waitFor(() => assert.ok(screen.queryAllByRole("checkbox", { name: /选择 合成比赛 \/ 合成学生$/ }).length > 0));
  const cleared = screen.queryAllByRole("checkbox", { name: /选择 合成比赛 \/ 合成学生$/ });
  assert.equal(cleared.every((element) => element.getAttribute("aria-checked") === "false"), true);
  cleanup();
});
