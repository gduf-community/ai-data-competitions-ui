import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { createElement as h } from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import { SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime.js";

test("late award PATCH responses cannot change another editing session", async t => {
  const dom = new JSDOM("<!doctype html><body></body>", {
    url: "http://localhost/me/achievements", pretendToBeVisual: true,
  });
  const win = dom.window;
  for (const key of ["window", "document", "HTMLElement", "HTMLInputElement", "Node",
    "EventTarget", "Event", "NodeFilter", "Element", "MutationObserver", "CustomEvent", "getComputedStyle",
    "requestAnimationFrame", "cancelAnimationFrame"]) {
    globalThis[key] = win[key];
  }
  const { render, fireEvent, act } = await import("@testing-library/react");
  const { MyAwardList } = await import("@/components/profile/my-award-list");
  const awards = ["甲奖", "乙奖"].map((awardLevelText, index) => ({
    id: String(index), competitionTitle: awardLevelText, role: "owner", status: "approved",
    awardLevelText, awardLevel: "一等奖", awardScope: "省级", awardYear: 2026,
    members: [], imageUrl: "/test.png", createdAt: "2026-01-01",
  }));
  const pending = [];
  t.mock.method(globalThis, "fetch", (url, init) => {
    assert.equal(init.method, "PATCH");
    return new Promise(resolve => pending.push(resolve));
  });
  const view = render(h(AppRouterContext.Provider, { value: { refresh() {} } },
    h(SearchParamsContext.Provider, { value: new URLSearchParams() }, h(MyAwardList, { awards }))));
  t.after(() => { view.unmount(); win.close(); });
  const open = index => fireEvent.click(view.getAllByText("管理奖状")[index]);
  const save = () => fireEvent.click(view.getByText("保存获奖等级"));
  const close = () => fireEvent.click(view.getByText("完成"));
  const input = () => view.getByLabelText("显示奖项等级（选填）");
  const finish = async response => {
    assert.ok(pending.length);
    await act(async () => { pending.shift()(response); });
  };
  const error = "显示奖项等级不能超过 120 字符。";
  const rejectSave = () => finish(Response.json({ message: error }, { status: 400 }));

  open(0);
  save();
  close();
  open(1);
  assert.equal(view.getByText("保存获奖等级").disabled, false);
  await rejectSave();
  assert.equal(input().value, "乙奖");
  assert.equal(input().getAttribute("aria-invalid"), "false");
  assert.equal(view.queryByText(error), null);
  assert.equal(view.getByText("保存获奖等级").disabled, false);

  // Reopening the same award must isolate the new in-flight save too.
  save();
  fireEvent.click(view.getByText("Close"));
  open(1);
  save();
  await finish(Response.json({ changed: true }));
  assert.equal(view.getByText("保存中...").disabled, true);
  assert.ok(view.getByText(/实际修改信息后奖状将重新进入审核/));
  await rejectSave();
  assert.equal(input().getAttribute("aria-invalid"), "true");
  assert.ok(view.getByText(error));
});
