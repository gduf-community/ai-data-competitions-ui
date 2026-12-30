import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";

import { candidatePointer, editStudents, reviewAwards, rowCommand } from "@/lib/official-awards/resolution-commands";
import { awardBatchPreview, awardImportHint, type AwardBatch, type ImportRow } from "@/lib/official-awards/resolution-contract";
import { loadBatch, refreshRow } from "@/lib/official-awards/resolution-http";

const uuid = (n: number) => `daa74377-2f8c-4213-8200-${String(n).padStart(12, "0")}`;
const pointer = { registrationId: uuid(1), revisionNo: 3, memberPosition: 0, memberKind: "applicant", historical: false } as const;
const teacher = { decision: "choose_candidate", candidate: { ...pointer, memberKind: "team_member", memberPosition: 2 } } as const;
const manual = { decision: "manual", displayName: "合成老师" } as const;
function row(rowNo: number): ImportRow {
  const fields = { officialName: "合成同名", studentNoMasked: "20****02", awardKind: "team" as const, levelRaw: "一等奖", subTrack: "甲赛道", groupKey: "A" };
  return {
    rowNo, rowId: uuid(rowNo + 10), version: 2, rowStatus: "ready", groupKey: "A",
    fields, originalFields: fields, errors: [], warnings: [], advisorSelections: [teacher, manual],
    recipientSelections: [{ recipientIndex: 0, sourceRecipientIndex: 0, verificationMethod: null,
      selectedCandidate: { ...pointer, memberPosition: rowNo - 1, memberKind: rowNo === 1 ? "applicant" : "team_member" } }],
  };
}
function batch(rows: ImportRow[]): AwardBatch {
  return { batchId: uuid(5), version: 3, competitionId: uuid(6), sourceKind: "paste", sourceLabel: "合成公示",
    rowLayout: "member_per_row", status: "draft", counts: { total: rows.length }, rows, nextCursor: null, duplicateBatchIds: [] };
}

test("preview preserves official fields, strips accidental raw identifiers and restores individual selections", () => {
  const source = row(1);
  const value = awardBatchPreview.parse(batch([{ ...source, fields: { ...source.fields, ...{ studentNo: "fake-number" }, college: "合成学院" } }]));
  assert.doesNotMatch(JSON.stringify(value), /fake-number/);
  assert.equal(value.rows[0].originalFields?.college, undefined);
  assert.equal(editStudents(value.rows[0])[0].college, "合成学院");
  assert.equal(awardImportHint("DEFAULT_CONFLICT_awardYear"), "获奖年份与默认值冲突");
  assert.equal(awardImportHint("INVALID_RECIPIENTS"), "获奖成员格式错误");
});

test("manual identity remains unresolved, manual additions and original student indexes survive reordering", () => {
  const source = row(1);
  const student = editStudents(source)[0];
  const extra = { officialName: "合成新人", sourceRecipientIndex: null, choice: "manual" as const };
  const unselected = { ...student, choice: undefined };
  assert.throws(() => rowCommand(source, "resolve", "核对", source.fields, [unselected], []), /选择/);
  assert.throws(() => rowCommand(source, "resolve", "核对", source.fields, [student], undefined), /老师/);
  assert.throws(() => rowCommand(source, "resolve", "核对", source.fields, [student, student], []), /原始学生/);
  const command = JSON.parse(JSON.stringify(rowCommand(source, "resolve", "核对", source.fields, [extra, student], [])));
  assert.equal(command.expectedVersion, 2);
  assert.deepEqual(command.advisors, []);
  assert.equal(command.recipients[1].sourceRecipientIndex, 0);
  assert.deepEqual(command.recipients[0], { decision: "manual", recipientIndex: 0, sourceRecipientIndex: null });
  assert.doesNotMatch(JSON.stringify(command), /Masked|\*\*\*\*/);
  const pending = rowCommand(source, "students", "先保存", source.fields, [student], [teacher]);
  assert.ok("fields" in pending);
  assert.deepEqual(pending.fields.advisorNames, []);
  assert.equal(pending.advisors, undefined);
  assert.deepEqual(rowCommand(source, "ignore", "重复来源", source.fields, [unselected], undefined),
    { decision: "ignore", expectedVersion: 2, note: "重复来源" });
});

test("verification is explicit, candidate and teacher must belong to the same snapshot", () => {
  const source = row(1);
  const student = editStudents(source)[0];
  const account = { method: "account" as const, reason: "人工核验账号" };
  const data = { ...pointer, name: "合成队长", studentNoMasked: "20****02", conflicts: [] };
  assert.deepEqual(candidatePointer(data), pointer);
  const save = (value: typeof student) => rowCommand(source, "resolve", "核对", source.fields, [value], [teacher]);
  const command = save({ ...student, verification: account });
  assert.ok("recipients" in command);
  assert.deepEqual(command.recipients[0].verification, account);
  assert.throws(() => save({ ...student, choice: "manual", verification: account }), /申请人/);
  assert.throws(() => save({ ...student, choice: { ...pointer, historical: true } }), /历史报名/);
  assert.throws(() => save({ ...student, choice: { ...pointer, revisionNo: 4 } }), /同一报名/);
  assert.throws(() => save({ ...student, verification: { method: "student_no", reason: "已核验" } }), /学校代码/);
  assert.throws(() => save({ ...student, studentNo: "20****02" }), /掩码学号/);
});

test("manual additions keep masked numbers across teacher-only saves and require reentry when replacing members", () => {
  const source = row(1);
  source.recipientSelections = [{ recipientIndex: 0, sourceRecipientIndex: null, selectedCandidate: null, verificationMethod: null }];
  const [student] = editStudents(source);
  const save = (value: typeof student) => rowCommand(source, "resolve", "老师核对", source.fields, [value], [manual]);
  const unchanged = save(student);
  assert.ok("fields" in unchanged);
  assert.equal(unchanged.fields.recipients, undefined);
  const edited = { ...student, college: "合成新学院" };
  assert.throws(() => save(edited), /完整学号/);
  const clear = save({ ...edited, studentNo: "" });
  assert.ok("fields" in clear);
  assert.equal(clear.fields.recipients?.[0].studentNo, "");
});

test("team commit requires an entire nonignored group and refuses duplicates or mixed tracks and revisions", () => {
  const first = row(1), second = row(2);
  const ids = [first.rowId, second.rowId];
  const prepare = (other: ImportRow) => reviewAwards(batch([first, other]), ids);
  assert.throws(() => reviewAwards(batch([first, second]), [ids[0]]), /全部有效行/);
  assert.throws(() => prepare({ ...second, rowStatus: "confirmed" }), /尚未核实/);
  assert.throws(() => prepare({ ...second, groupKey: null }), /组号/);
  assert.throws(() => prepare({ ...second, fields: { ...second.fields, subTrack: "乙赛道" } }), /字段不一致/);
  assert.throws(() => prepare({ ...second, recipientSelections: first.recipientSelections }), /重复选择/);
  const revisions = second.recipientSelections!.map(v => ({ ...v, selectedCandidate: { ...v.selectedCandidate!, revisionNo: 4 } }));
  assert.throws(() => prepare({ ...second, recipientSelections: revisions }), /不同版本/);
  const review = reviewAwards(batch([first, second, { ...row(3), rowStatus: "ignored" }]), ids, "  独立奖项 ");
  assert.equal(review.memberCount, 2);
  assert.equal(review.advisorCount, 3); // 两位手工同名老师分别计入，来自同一报名位置的老师只计一次。
  assert.equal(review.body.expectedBatchVersion, 3);
  assert.deepEqual(review.body.grouping, [{ rowIds: ids, levelRaw: "一等奖", kind: "team" }]);
  assert.equal(review.body.independentReason, "独立奖项");
  assert.equal(reviewAwards({ ...batch([first, second]), rowLayout: "award_per_row" }, ids).body.grouping.length, 2);
});

test("paginated drafts reject mixed versions, missing rows, and stale single-row readback", async t => {
  const first = row(1), second = row(100);
  const source = batch([first, second]);
  const responses = [{ ...source, rows: [first], nextCursor: 1 }, { ...source, rows: [second] }];
  const sent: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    sent.push(url); assert.equal(init.cache, "no-store");
    return Response.json(responses[sent.length % 2 ? 0 : 1]);
  });
  const loaded = await loadBatch(source.batchId);
  assert.equal(loaded.rows.length, 2);
  assert.match(sent[1], /cursor=1&limit=100/);
  responses[1].version++;
  await assert.rejects(loadBatch(source.batchId), { status: 409 });
  responses[1].version--;
  responses[1].rows = [first];
  await assert.rejects(loadBatch(source.batchId), /分页不完整/);
  await assert.rejects(refreshRow(source, first, 3), { status: 409 });
});

test("workbench keeps edits on failure and 409, retries an uncertain commit with the same key and blocks double submits", async t => {
  const { window } = new JSDOM("<!doctype html><body></body>", { url: "http://localhost:3000", pretendToBeVisual: true });
  const { document, HTMLElement, HTMLInputElement, NodeFilter, Node, Element, MutationObserver, CustomEvent } = window;
  Object.assign(globalThis, {
    window, self: window, document, HTMLElement, HTMLInputElement, NodeFilter, Node, Element, MutationObserver, CustomEvent,
    EventTarget: window.EventTarget, Event: window.Event, NodeIterator: window.NodeIterator, TreeWalker: window.TreeWalker,
    getComputedStyle: window.getComputedStyle.bind(window), requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  });
  Object.assign(window, { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
  Object.assign(window.SVGElement.prototype, { getTotalLength: () => 1, getPointAtLength: () => ({ x: 0, y: 0 }) });
  const { render, fireEvent, act } = await import("@testing-library/react");
  const { ResolutionWorkbench } = await import("@/components/admin/official-awards/resolution-workbench");
  const draft = batch([row(1)]);
  const first = draft.rows[0];
  let patches = 0, complete: (response: Response) => void;
  const keys: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url.includes("/candidates")) {
      const candidate = { ...pointer, name: "合成同名", college: "甲学院", studentNoMasked: "20****02", conflicts: [] };
      return Response.json({ rowId: first.rowId, rowVersion: first.version, batchVersion: draft.version, rowStatus: "ambiguous",
        ...first.recipientSelections![0], official: first.fields, corrected: first.fields,
        candidates: [candidate, { ...candidate, registrationId: uuid(18), college: "乙学院", conflicts: ["SCHOOL_CONFLICT"] }],
        advisorCandidates: [], advisorSelections: first.advisorSelections });
    }
    if (init.method === "PATCH") {
      patches++;
      if (patches === 1) throw new TypeError("offline");
      first.version++; first.fields.teamName = "合成新团队"; draft.version++;
      return Response.json({ code: "ROW_VERSION_CONFLICT", message: "行已改变" }, { status: 409 });
    }
    if (init.method === "POST") {
      keys.push(new Headers(init.headers).get("Idempotency-Key")!);
      if (keys.length === 1) throw new TypeError("offline");
      return new Promise<Response>(resolve => { complete = resolve; });
    }
    return Response.json(draft);
  });
  const view = render(createElement(ResolutionWorkbench, { batchId: draft.batchId }));
  t.after(() => { view.unmount(); window.close(); });
  const click = (name: string) => fireEvent.click(view.getByRole("button", { name }));
  fireEvent.click(await view.findByRole("button", { name: "核对第 1 行" }));
  await view.findByText("同名歧义 · 2 位候选");
  assert.equal((view.getByText("选择此人") as HTMLButtonElement).disabled, true);
  const college = view.getByLabelText("学生学院") as HTMLInputElement;
  fireEvent.change(college, { target: { value: "未保存学院" } });
  fireEvent.change(view.getByLabelText("核对说明（必填）"), { target: { value: "合成依据" } });
  click("保存整行核对结果");
  await view.findByText(/网络异常/);
  assert.equal(college.value, "未保存学院");
  click("保存整行核对结果");
  await view.findByText(/合成新团队/);
  assert.equal((view.getByLabelText("学生学院") as HTMLInputElement).value, "未保存学院");
  click("放弃未保存输入，按新版本重新核对");
  assert.equal((view.getByLabelText("团队") as HTMLInputElement).value, "合成新团队");
  click("放弃本次编辑并返回");
  fireEvent.click(view.getByLabelText("选择第 1 行"));
  click("核对所选奖项");
  assert.equal(keys.length, 0);
  click("确认写入正式名单");
  await view.findByText(/网络异常/);
  click("核对所选奖项");
  click("确认写入正式名单");
  assert.equal((view.getByRole("button", { name: "确认写入正式名单" }) as HTMLButtonElement).disabled, true);
  assert.equal(keys.length, 2);
  assert.ok(keys[0] && keys[0] === keys[1]);
  first.rowStatus = "confirmed";
  await act(async () => complete(Response.json({ createdAwardIds: [uuid(21)], skippedRows: [], batchVersion: 5, remainingUnresolved: 0 })));
  await view.findByText(/已写入 1 项奖/);
  assert.equal(view.queryByRole("button", { name: "核对第 1 行" }), null);
});
