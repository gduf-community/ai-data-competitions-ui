import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { createElement as h } from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import { HttpRequestError } from "@/lib/http-client";
import {
  initialImport, importRequest, importErrorMessage, newManualRow, newRecipient, previewSchema, savedBatchPath,
} from "@/lib/official-awards/import-form";

const competitionId = "13855c88-fade-4d66-8277-77f1f29bb18f";
const batchId = "8ca68bad-301a-4093-8686-c65c582ff592";
const start = sourceKind => ({ ...initialImport(competitionId), sourceKind, sourceLabel: "模拟名单" });
const file = (name, data = "synthetic", type = "text/csv") => new File([data], name, { type });
const preview = {
  sheets: [], sheet: null, columns: ["姓名"], columnMapping: [{ column: 0, field: "official_name" }],
  rows: [], total: 1, nextCursor: null, duplicateBatchIds: [],
};

test("Chinese CSV preserves the upload, delimiter, zero-based mappings, defaults and explicit conflict choices", () => {
  const source = file("名单.csv", "\uFEFF姓名,获奖年度,备注\r\n示例甲,2023,合成");
  const form = {
    ...start("csv"), file: source, encoding: "gb18030", delimiter: "\t", headerRow: "2",
    mapping: ["official_name", "award_year", ""], text: "stale", sheet: "stale",
    defaults: { ...initialImport("").defaults, awardYear: "2026", levelCode: "other" },
    conflictRules: { award_year: "default", sub_track: "column" },
  };
  const { body } = importRequest(form);
  assert.deepEqual([...body.keys()], ["metadata", "file"]);
  assert.equal(body.get("file"), source);
  assert.deepEqual(JSON.parse(body.get("metadata")), {
    competitionId, sourceLabel: "模拟名单", sourceKind: "csv", rowLayout: "award_per_row",
    encoding: "gb18030", delimiter: "\t", hasHeader: true, headerRow: 2,
    columnMapping: [{ column: 0, field: "official_name" }, { column: 1, field: "award_year" }],
    defaults: { awardYear: 2026, levelCode: "other" }, conflictRules: { award_year: "default" },
  });
  assert.equal("columnMapping" in JSON.parse(importRequest(form, true).body.get("metadata")), false);
});

test("TSV and name-only drafts retain source evidence without guessing a team, kind or grade", () => {
  const form = { ...start("paste"), text: "示例甲、示例乙\n示例丙", hasHeader: false, mapping: ["official_name"], rowLayout: "member_per_row" };
  assert.deepEqual(importRequest(form).json, {
    competitionId, sourceLabel: "模拟名单", sourceKind: "paste", rowLayout: "member_per_row",
    hasHeader: false, text: form.text, columnMapping: [{ column: 0, field: "official_name" }], defaults: {}, conflictRules: {},
  });
  assert.throws(() => importRequest({ ...form, mapping: ["official_name", "official_name"] }), /只能映射一次/);
  assert.throws(() => importRequest({ ...form, mapping: ["group_key", "recipients"] }), /不能映射/);
  assert.throws(() => importRequest({ ...form, mapping: ["student_no"] }), /姓名列/);
  assert.equal(importRequest({ ...form, text: "示例甲\t甲组", mapping: ["official_name", "group_key"] }).json.columnMapping[1].field, "group_key");
});

test("manual teams require explicit recipients, support multiple advisors and cannot silently lose members", () => {
  const row = { ...newManualRow(), awardKind: "team", teamName: "示例队", advisorNames: ["老师甲", "老师乙"],
    recipients: [{ ...newRecipient(), officialName: "甲", studentNo: "0001" }, { ...newRecipient(), officialName: "乙", grade: "2024级" }] };
  const form = { ...start("manual"), rows: [row], text: "stale" };
  assert.deepEqual(importRequest(form).json.rows, [{
    awardKind: "team", teamName: "示例队", advisorNames: row.advisorNames,
    recipients: [{ officialName: "甲", studentNo: "0001" }, { officialName: "乙", grade: "2024级" }],
  }]);
  assert.equal("text" in importRequest(form).json, false);
  assert.throws(() => importRequest({ ...form, rowLayout: "member_per_row" }), /只能包含一人/);
  assert.throws(() => importRequest({ ...form, rows: Array(1001).fill(row) }), /1000/);
  const only = { ...row, recipients: row.recipients.slice(0, 1), groupKey: "一组" };
  const fields = importRequest({ ...form, rows: [only], rowLayout: "member_per_row" }).json.rows[0];
  assert.equal(fields.groupKey, "一组");
  assert.equal(fields.officialName, "甲");
  assert.equal("recipients" in fields, false);
});

test("reference files require transcription, uploads and metadata enforce separate size limits", () => {
  const form = { ...start("reference"), file: file("名单.pdf", "%PDF-1.7", "application/pdf"), mapping: ["official_name"] };
  assert.throws(() => importRequest(form), /人工转录/);
  form.text = "合成示例";
  assert.equal(JSON.parse(importRequest(form).body.get("metadata")).text, "合成示例");
  assert.throws(() => importRequest({ ...form, file: file("名单.xls") }), /文件类型/);
  assert.throws(() => importRequest({ ...form, file: file("名单.pdf", new Uint8Array(5 * 1024 * 1024 + 1)) }), /5 MiB/);
  assert.throws(() => importRequest({ ...form, text: "中".repeat(12000) }), /32 KiB/);
  assert.throws(() => importRequest({ ...start("paste"), text: "中".repeat(2_000_000), mapping: ["official_name"] }), /正文超出/);
});

test("preview strips plaintext identifiers, errors never echo source and navigation validates scope", () => {
  const fields = { officialName: "甲", studentNo: "secret", studentNoMasked: "**01", recipients: [{ officialName: "乙", studentNo: "secret" }] };
  const result = previewSchema.parse({ ...preview, rows: [{ rowNo: 2, fields, errors: [], warnings: [] }] });
  assert.equal(JSON.stringify(result).includes("secret"), false);
  assert.equal(result.rows[0].fields.studentNoMasked, "**01");
  for (const status of [401, 403, 409, 413, 422, 429, 503]) {
    const message = importErrorMessage(new HttpRequestError("secret", status, { message: "secret" }));
    assert.doesNotMatch(message, /secret|无法核实请求结果/);
  }
  assert.throws(() => savedBatchPath({ competitionId, batchId: "../forbidden" }, competitionId));
  assert.throws(() => savedBatchPath({ competitionId, batchId }, batchId), /赛事不一致/);
});

async function mountWizard(t, withSession = false) {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/admin/official-awards/import", pretendToBeVisual: true });
  const win = dom.window;
  win.SVGElement.prototype.getTotalLength = () => 1;
  win.SVGElement.prototype.getPointAtLength = () => ({ x: 0, y: 0 });
  for (const property of ["window", "self", "document", "HTMLElement", "HTMLInputElement", "Node", "EventTarget", "Event", "Element",
    "MutationObserver", "CustomEvent", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"]) globalThis[property] = win[property];
  document.cookie = "competition_csrf_token=test-csrf";
  const { render, fireEvent, act } = await import("@testing-library/react");
  const { OfficialAwardImportWizard } = await import("@/components/admin/official-awards/import-wizard");
  const pending = [], requests = [], paths = [];
  t.mock.method(globalThis, "fetch", (url, init) => {
    requests.push({ url, init });
    return new Promise(resolve => pending.push(resolve));
  });
  const wizard = h(OfficialAwardImportWizard, { initialCompetitionId: competitionId, competitions: [{ id: competitionId, title: "合成赛事" }] });
  const { PortalSessionProvider } = await import("@/contexts/portal-session");
  const { AwardSession } = await import("@/components/admin/official-awards/award-session");
  const view = render(h(AppRouterContext.Provider, { value: { replace: path => paths.push(path) } },
    withSession ? h(PortalSessionProvider, null, h(AwardSession, {
      ownerId: "first", competitionIds: [competitionId], canManage: true,
    }, wizard)) : wizard));
  t.after(() => { view.unmount(); win.close(); });
  const click = label => fireEvent.click(view.getByRole("button", { name: label }));
  const fill = (label, value) => fireEvent.change(view.getByLabelText(label), { target: { value } });
  const finish = async (value, status = 200) => {
    assert.ok(pending.length);
    await act(async () => { pending.shift()(Response.json(value, { status })); });
  };
  return { fireEvent, view, click, fill, finish, pending, requests, paths };
}

test("wizard selects a sheet, pages redacted rows, retries the same write, invalidates on edit and follows the saved batch", async t => {
  const { fireEvent, view, click, fill, finish, pending, requests, paths } = await mountWizard(t);
  const sheets = ["校赛", "省赛"];
  fill("来源说明", "模拟通知");
  fill("导入方式", "xlsx");
  const workbook = file("示例.xlsx", "synthetic", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  fireEvent.change(view.getByLabelText(/XLSX 工作簿，最大/), { target: { files: [workbook] } });
  click("下一步");
  assert.equal(requests[0].url, "/api/admin/official-awards/imports/preview?competitionId=" + competitionId);
  assert.equal(requests[0].init.headers.get("x-csrf-token"), "test-csrf");
  assert.equal(requests[0].init.headers.has("content-type"), false);
  assert.equal(requests[0].init.headers.has("idempotency-key"), false);
  await finish({ ...preview, sheets, columns: [], columnMapping: [], total: 0 });
  fill("工作表", sheets[1]);
  click("下一步");
  assert.equal(JSON.parse(requests.at(-1).init.body.get("metadata")).sheet, sheets[1]);
  const page = { ...preview, sheet: sheets[1], sheets, total: 101 };
  await finish(page);
  click("预览名单");
  const row = { rowNo: 106, fields: { officialName: "示例甲", studentNoMasked: "***1" }, errors: [], warnings: ["DUPLICATE_ROW"] };
  const first = { ...page, rows: [row], nextCursor: 106, duplicateBatchIds: [batchId] };
  await finish(first);
  assert.ok(view.getByText(/可能重复的行/));
  assert.ok(view.getByText(/查看重复批次/));
  click("下一页");
  assert.match(requests.at(-1).url, /&cursor=106$/);
  await finish({ ...page, rows: [{ ...row, rowNo: 108, errors: ["INVALID_AWARD_YEAR"] }] });
  assert.ok(view.getByText(/获奖年份格式错误/));
  click("上一页");
  assert.doesNotMatch(requests.at(-1).url, /cursor=/);
  await finish(first);
  click("保存草稿");
  fireEvent.submit(view.container.querySelector("form"));
  assert.equal(pending.length, 1);
  const write = requests.at(-1);
  const key = write.init.headers.get("idempotency-key");
  assert.match(key, /^[a-f0-9-]{36}$/);
  assert.equal(write.url, "/api/admin/official-awards/imports?competitionId=" + competitionId);
  await finish({ code: "UNAVAILABLE" }, 503);
  assert.ok(view.getByRole("alert").textContent.includes("暂不可用"));
  click("保存草稿");
  assert.equal(requests.at(-1).init.headers.get("idempotency-key"), key);
  await finish({}, 409);
  click("上一步");
  fill("默认获奖年份", "2026");
  assert.equal(view.queryByRole("button", { name: "保存草稿" }), null);
  click("预览名单");
  await finish(first);
  click("保存草稿");
  assert.notEqual(requests.at(-1).init.headers.get("idempotency-key"), key);
  assert.equal(requests.at(-1).init.body.get("file"), workbook);
  assert.equal(JSON.parse(requests.at(-1).init.body.get("metadata")).defaults.awardYear, 2026);
  await finish({ competitionId, batchId }, 201);
  assert.deepEqual(paths, ["/admin/official-awards/imports/" + batchId]);
  assert.equal(window.localStorage.length, 0);
  assert.equal(window.sessionStorage.length, 0);
});

test("manual team edits retain both members and a late write cannot redirect an unmounted wizard", async t => {
  const { fireEvent, view, click, fill, finish, requests, paths } = await mountWizard(t);
  fill("来源说明", "模拟手工名单");
  fill("导入方式", "manual");
  fill("奖项类型", "team");
  fill("姓名", "示例甲");
  click("添加成员");
  fireEvent.change(view.getAllByLabelText("姓名")[1], { target: { value: "示例乙" } });
  click("添加成员");
  click("移除成员 3");
  click("添加指导老师");
  fill("指导老师 1", "合成老师甲");
  click("添加指导老师");
  click("移除老师 2");
  click("下一步");
  click("预览名单");
  const [fields] = JSON.parse(requests[0].init.body).rows;
  assert.deepEqual(fields, {
    awardKind: "team", recipients: [{ officialName: "示例甲" }, { officialName: "示例乙" }], advisorNames: ["合成老师甲"],
  });
  await finish({ ...preview, columns: [], columnMapping: [], rows: [{ rowNo: 1, fields, errors: [], warnings: [] }] });
  click("保存草稿");
  view.unmount();
  assert.ok(requests.at(-1).init.signal.aborted);
  await finish({ competitionId, batchId }, 201);
  assert.deepEqual(paths, []);
});

for (const change of ["account", "scope", "read-only"]) {
  test("award workspace preserves same-account input and clears it after a change of " + change, async t => {
    const { view, fill, finish, fireEvent } = await mountWizard(t, true);
    const capabilities = { canReadOfficialAwards: true, canManageOfficialAwards: true, officialAwardsCompetitionIds: [competitionId] };
    const user = { id: "first", capabilities };
    await finish({ user });
    fill("来源说明", "合成名单");
    fireEvent.focus(window);
    assert.ok(view.queryByText("正在确认账号…"));
    await finish({ user });
    assert.equal(view.getByLabelText("来源说明").value, "合成名单");
    fireEvent.focus(window);
    if (change === "account") user.id = "second";
    if (change === "scope") capabilities.officialAwardsCompetitionIds = [batchId];
    if (change === "read-only") capabilities.canManageOfficialAwards = false;
    await finish({ user });
    assert.equal(view.queryByDisplayValue("合成名单"), null);
    assert.match(view.getByRole("alert").textContent, /重新加载/);
  });
}
