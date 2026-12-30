import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { JSDOM } from "jsdom";
import { createElement as h } from "react";

let render, fireEvent, waitFor, act, HallOfFameEditDialog, HallOfFamePromoteDialog;

before(async () => {
  const dom = new JSDOM("<!doctype html><body></body>", {
    url: "http://localhost/admin/hall-of-fame", pretendToBeVisual: true,
  });
  const win = dom.window;
  // JSDOM lacks the SVG path measurements used by the submit button spinner.
  win.SVGElement.prototype.getTotalLength = () => 1;
  win.SVGElement.prototype.getPointAtLength = x => ({ x, y: 0 });
  for (const key of ["window", "document", "HTMLElement", "HTMLInputElement", "Node",
    "EventTarget", "Event", "NodeFilter", "Element", "MutationObserver", "CustomEvent", "getComputedStyle",
    "requestAnimationFrame", "cancelAnimationFrame"]) {
    globalThis[key] = win[key];
  }
  after(() => win.close());
  ({ render, fireEvent, waitFor, act } = await import("@testing-library/react"));
  ({ HallOfFameEditDialog } = await import("@/components/admin/hall-of-fame-edit-dialog"));
  ({ HallOfFamePromoteDialog } = await import("@/components/admin/hall-of-fame-promote-dialog"));
});

test("a concurrent level change requires a new choice before submitting the preserved draft", async t => {
  const entry = { id: "member", userName: "合成成员", level: 3, status: "invited", revision: 0 };
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "/api/admin/hall-of-fame/member/milestones");
    assert.equal(init.method, "POST");
    requests.push(JSON.parse(init.body));
    return requests.length === 1
      ? Response.json({ message: "资料已更新" }, { status: 409 })
      : Response.json({ data: {} }, { status: 201 });
  });
  const saved = t.mock.fn();
  const view = render(h(HallOfFamePromoteDialog, {
    open: true, entry, onOpenChange() {}, onPromoted: saved,
    onRefreshEntry: async () => ({ ...entry, level: 2, revision: 1 }),
  }));
  t.after(() => view.unmount());
  const target = view.getByLabelText("目标等级");
  const reason = view.getByLabelText("等级调整原因");
  const submit = view.getByRole("button", { name: "确认提交" });
  fireEvent.change(target, { target: { value: "2" } });
  fireEvent.change(reason, { target: { value: "合成竞赛记录" } });
  fireEvent.click(submit);
  fireEvent.click(await view.findByText("读取最新版本并核对"));
  await waitFor(() => assert.equal(target.value, ""));
  assert.equal(reason.value, "合成竞赛记录");
  assert.equal(submit.disabled, true);
  assert.equal(requests.length, 1);
  fireEvent.change(target, { target: { value: "1" } });
  fireEvent.click(submit);
  await waitFor(() => assert.equal(saved.mock.callCount(), 1));
  assert.deepEqual(requests.map(r => [r.fromLevel, r.toLevel, r.expectedRevision]), [[3, 2, 0], [2, 1, 1]]);
});

const original = {
  id: "member", userName: "合成成员", level: 3, status: "invited", revision: 0,
  memberStatus: "serving", displayOrder: 0, tag: "", bio: "",
};

test("the private note field explains when the public biography is hidden", t => {
  const view = render(h(HallOfFameEditDialog, {
    open: true, entry: original, onOpenChange() {}, onSaved() {},
  }));
  t.after(() => view.unmount());
  const field = view.getByLabelText("管理员备注（内部）");
  const hint = field.ownerDocument.getElementById(field.getAttribute("aria-describedby"));
  assert.match(hint.textContent, /公开页面和搜索会隐藏简介/);
});

async function openConflictedEdit(t, latest) {
  const promote = t.mock.fn();
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "/api/admin/hall-of-fame/member");
    assert.equal(init.method, "PUT");
    assert.equal(JSON.parse(init.body).expectedRevision, 0);
    return Response.json({ message: "资料已更新" }, { status: 409 });
  });
  const view = render(h(HallOfFameEditDialog, {
    open: true, entry: original, onOpenChange() {}, onSaved() {},
    onRefreshEntry: async () => latest, onOpenPromote: promote,
  }));
  t.after(() => view.unmount());
  fireEvent.change(view.getByLabelText("展示姓名"), { target: { value: "草稿姓名" } });
  fireEvent.click(view.getByText("保存修改"));
  fireEvent.click(await view.findByText("读取最新版本"));
  await view.findByText("用服务端最新值重置表单");
  return { view, promote };
}

for (const keepDraft of [false, true]) {
  const action = keepDraft ? "采用新版本号并保留当前草稿" : "用服务端最新值重置表单";

  test(`409 withdrawal removes the level action (keep draft: ${keepDraft})`, async t => {
    const { view, promote } = await openConflictedEdit(t, { ...original, status: "hidden", revision: 1 });
    assert.equal(view.getByRole("button", { name: "调整等级" }).disabled, true);
    fireEvent.click(view.getByText(action));
    assert.equal(view.getByLabelText("邀请 / 展示状态").value, keepDraft ? "invited" : "hidden");
    assert.equal(view.queryAllByRole("button", { name: /调整等级|前往定级/ }).length, 0);
    assert.equal(promote.mock.callCount(), 0);
  });

  test(`level handoff uses the adopted server snapshot (keep draft: ${keepDraft})`, async t => {
    const latest = { ...original, level: 2, revision: 4, displayName: "服务端姓名" };
    const { view, promote } = await openConflictedEdit(t, latest);
    fireEvent.click(view.getByText(action));
    assert.equal(view.getByLabelText("展示姓名").value, keepDraft ? "草稿姓名" : latest.displayName);
    assert.match(view.getByText("当前等级：").parentElement.textContent, /地英.*rev\.4/);
    fireEvent.click(view.getByRole("button", { name: "调整等级" }));
    assert.deepEqual(promote.mock.calls[0].arguments, [latest]);
  });
}

test("a pending level write cannot dismiss the dialog until it succeeds", async t => {
  let finish;
  t.mock.method(globalThis, "fetch", () => new Promise(resolve => { finish = resolve; }));
  const change = t.mock.fn();
  const view = render(h(HallOfFamePromoteDialog, {
    open: true, entry: original, onOpenChange: change, onPromoted() {},
  }));
  t.after(() => view.unmount());
  fireEvent.change(view.getByLabelText("等级调整原因"), { target: { value: "合成记录" } });
  fireEvent.click(view.getByText("确认提交"));
  fireEvent.keyDown(document, { key: "Escape" });
  assert.equal(change.mock.callCount(), 0);
  assert.equal(view.queryByRole("button", { name: "Close" }), null);
  assert.equal(view.getByText("取消").disabled, true);
  await act(async () => finish(Response.json({ data: {} }, { status: 201 })));
  assert.deepEqual(change.mock.calls.map(call => call.arguments), [[false]]);
});
