import assert from "node:assert/strict";
import { after, test } from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { type LegacyColumnDef as ColumnDef } from "@tanstack/react-table/legacy";

import { formatNoticeDate } from "../src/lib/notice-format";
import {
  formatNoticeLastOperator,
  type NoticeLastOperator,
} from "../src/lib/admin-notice-operator";
import { createNoticeLastOperatorColumn } from "../src/components/admin/notice-last-operator-column";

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

after(() => {
  dom.window.close();
});

test("formatNoticeLastOperator displays user names and trims surrounding spaces", () => {
  assert.equal(
    formatNoticeLastOperator({ id: "u-1", name: "  张老师  ", kind: "user" }),
    "张老师",
  );
  assert.equal(
    formatNoticeLastOperator({ id: "u-2", name: "很长的学院管理员姓名测试字符" }),
    "很长的学院管理员姓名测试字符",
  );
});

test("formatNoticeLastOperator renders system and unknown fallbacks accurately", () => {
  assert.equal(
    formatNoticeLastOperator({ id: null, name: "系统", kind: "system" }),
    "系统",
  );
  assert.equal(
    formatNoticeLastOperator({ id: null, name: "忽略任意文本", kind: "system" }),
    "系统",
  );
  assert.equal(
    formatNoticeLastOperator({ id: null, name: "未知", kind: "unknown" }),
    "未知",
  );
  assert.equal(formatNoticeLastOperator(null), "未知");
  assert.equal(formatNoticeLastOperator(undefined), "未知");
  assert.equal(
    formatNoticeLastOperator({ id: "u-3", name: "   ", kind: "user" }),
    "未知",
  );
});

test("AdminDataTable renders shared notice lastOperator column across user/system/unknown rows and pagination without leaking email", async () => {
  const { render, fireEvent, cleanup } = await import("@testing-library/react");
  const { AdminDataTable } = await import("../src/components/admin/admin-data-table");

  interface RowItem {
    id: string;
    title: string;
    updatedAt: string;
    lastOperator?: (NoticeLastOperator & { email?: string }) | null;
  }

  const syntheticEmail = "admin-leak-check@example.test";
  const rows: RowItem[] = [
    {
      id: "n-1",
      title: "初赛通知",
      updatedAt: "2026-12-20T08:30:00.000Z",
      lastOperator: {
        id: "u-1",
        name: "很长的学院管理员姓名测试字符",
        kind: "user",
        email: syntheticEmail,
      },
    },
    {
      id: "n-2",
      title: "系统自动归档通知",
      updatedAt: "2026-12-19T08:30:00.000Z",
      lastOperator: { id: null, name: "系统", kind: "system" },
    },
    {
      id: "n-3",
      title: "历史遗留通知",
      updatedAt: "2026-12-18T08:30:00.000Z",
      lastOperator: null,
    },
  ];

  const columns: ColumnDef<RowItem>[] = [
    { accessorKey: "title", header: "通知标题" },
    createNoticeLastOperatorColumn<RowItem>(),
    {
      accessorKey: "updatedAt",
      header: "更新时间",
      cell: ({ row }) => formatNoticeDate(row.original.updatedAt),
    },
  ];

  const view = render(
    createElement(AdminDataTable<RowItem>, {
      data: rows,
      columns,
      pageSize: 2,
      getRowId: (item) => item.id,
      searchPlaceholder: "搜索通知",
    }),
  );

  try {
    assert.ok(view.getByText("操作人"));
    const longOperator = view.getByTitle("很长的学院管理员姓名测试字符");
    assert.equal(longOperator.textContent, "很长的学院管理员姓名测试字符");
    // While page 1 with the synthetic email operator is visible, verify name renders and email never leaks.
    assert.equal(view.container.textContent?.includes(syntheticEmail), false);
    assert.equal(view.container.textContent?.includes("@"), false);
    assert.ok(view.getByTitle("系统"));
    assert.equal(view.queryByText("历史遗留通知"), null);

    // Move to page 2 and verify unknown fallback renders stably.
    const nextButton = view.getByRole("button", { name: "下一页" });
    fireEvent.click(nextButton);
    assert.ok(view.getByText("历史遗留通知"));
    assert.equal(view.getByTitle("未知").textContent, "未知");
  } finally {
    cleanup();
  }
});
