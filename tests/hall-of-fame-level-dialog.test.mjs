import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { createElement as h } from "react";

test("a concurrent level change requires a new choice before submitting the preserved draft", async t => {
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
  const { render, fireEvent, waitFor } = await import("@testing-library/react");
  const { HallOfFamePromoteDialog } = await import("@/components/admin/hall-of-fame-promote-dialog");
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
  t.after(() => { view.unmount(); win.close(); });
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
