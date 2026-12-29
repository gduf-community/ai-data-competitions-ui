import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";

import { readReportAttachment, ReportExport } from "@/components/admin/official-awards/report-export";
import { ReportGroups, ReportRows } from "@/components/admin/official-awards/report-view";
import {
  groupHref, parseAwardReport, parseReportQuery, reportSearch, type ReportDetails, type ReportSummary,
} from "@/lib/official-awards/report-query";

const uuid = (n: number) => `aaaaaaaa-aaaa-4aaa-baaa-${String(n).padStart(12, "0")}`;
const datasetVersion = "a".repeat(32);
const base = { page: 1, pageSize: 50, datasetVersion };
const one = { awardCount: 1, memberCount: 1, verifiedPersonCount: 1, unverifiedMemberCount: 0 };
const people: ReportSummary = {
  ...base, dimension: "person", total: 3,
  totals: { awardCount: 1, memberCount: 3, verifiedPersonCount: 2, unverifiedMemberCount: 1 },
  items: [
    { ...one, key: [uuid(1)], label: "同名甲" },
    { ...one, key: [uuid(2)], label: "同名甲" },
    { ...one, key: [null], label: "未知", verifiedPersonCount: 0, unverifiedMemberCount: 1 },
  ],
};
const details: ReportDetails = {
  ...base, personId: uuid(1), total: 2, totals: { ...one, awardCount: 2, memberCount: 2 },
  items: [1, 2].map(n => ({
    awardId: uuid(n + 10), competitionId: uuid(n + 20), competitionTitle: "合成赛事" + n, version: n,
    awardYear: 2025 + n, awardDate: null, subTrack: "合成赛道", awardKind: "team", teamName: "合成团队",
    awardTitle: "实践奖", levelCode: "first", memberId: uuid(n + 30), displayName: "同名甲",
    college: "合成学院" + n, major: "同名专业", grade: null,
  })),
};

test("report URLs preserve allowed filters, reject identity selectors and never paginate downloads", () => {
  assert.equal(parseReportQuery("summary", "")?.dimension, "college");
  for (const invalid of ["userId=" + uuid(1), "personId=" + uuid(1), "q=a&q=b", "page=0", "pageSize=101",
    "awardYear=1949", "awardYear=2201", "q=" + "测".repeat(101), "levelCode=gold", "dimension=year", "format=csv"]) {
    assert.equal(parseReportQuery("me", invalid), null);
  }
  const query = parseReportQuery("summary", `dimension=major&competitionId=${uuid(1)}&q=%25%26&awardYear=2026&levelCode=unclassified&subTrack=甲&grade=unknown&page=2&pageSize=10`)!;
  assert.deepEqual(parseReportQuery("summary", reportSearch(query)), query);
  const params = new URLSearchParams(reportSearch(query, { format: "xlsx", datasetVersion }));
  assert.deepEqual(Object.fromEntries(params), {
    dimension: "major", competitionId: uuid(1), q: "%&", awardYear: "2026", levelCode: "unclassified",
    subTrack: "甲", grade: "unknown", expectedVersion: datasetVersion, format: "xlsx",
  });
});

test("cross-college team totals remain server totals, major links retain both keys and unknown groups", () => {
  const query = parseReportQuery("summary", "dimension=major&grade=unknown")!;
  const raw = { ...people, dimension: "major", items: ["学院甲", "学院乙", null].map(college => ({
    ...one, key: [college, "同名专业"], label: (college ?? "未知") + " / 同名专业",
  })) };
  const data = parseAwardReport(raw, { kind: "summary" }, query);
  assert.equal(data.totals.awardCount, 1);
  assert.equal(data.items.length, 3);
  for (const row of raw.items) {
    const url = new URL(groupHref({ ...query, page: 3 }, row)!, "https://example.test");
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      dimension: "person", college: row.key[0] ?? "unknown", major: "同名专业", grade: "unknown",
    });
  }
  assert.throws(() => parseAwardReport(people, { kind: "summary" }, query));
  assert.throws(() => parseAwardReport({ ...raw, total: 4 }, { kind: "summary" }, query));
});

test("names do not merge people or grant a link to an unverified identity", () => {
  const query = parseReportQuery("summary", "dimension=person&levelCode=first")!;
  const data = parseAwardReport(people, { kind: "summary" }, query);
  assert.ok("dimension" in data);
  const html = renderToStaticMarkup(h(ReportGroups, { data, query }));
  for (const id of [uuid(1), uuid(2)]) assert.ok(html.includes("/persons/" + id + "?levelCode=first"));
  assert.equal(html.match(/\/persons\//g)?.length, 2);
  assert.match(html, /未知身份/);
  assert.equal(groupHref(query, people.items[2]), null);
  for (const key of [[null, null], ["同名甲"], [uuid(3)]]) {
    const invalid = { ...people, total: 1, items: [{ ...people.items[2], key }] };
    assert.throws(() => parseAwardReport(invalid, { kind: "summary" }, query));
  }
});

test("one verified person keeps each competition snapshot, own records never expose admin links", () => {
  const query = parseReportQuery("person", "")!;
  const target = { kind: "person", personId: uuid(1) } as const;
  const data = parseAwardReport(details, target, query);
  assert.ok("personId" in data);
  assert.equal(data.totals.verifiedPersonCount, 1);
  const admin = renderToStaticMarkup(h(ReportRows, { data, personal: false, query }));
  const mine = renderToStaticMarkup(h(ReportRows, { data, personal: true, query }));
  for (const row of data.items) {
    assert.ok(admin.includes(`/competitions/${row.competitionId}?q=${row.awardId}`));
    assert.ok(mine.includes(row.college!));
    assert.ok(mine.includes("/me/official-awards?competitionId=" + row.competitionId));
  }
  assert.doesNotMatch(mine, /\/admin|personId|userId/);
  assert.throws(() => parseAwardReport(details, { ...target, personId: uuid(2) }, query));
  assert.throws(() => parseAwardReport(details, target, { ...query, competitionId: uuid(21) }));
  assert.throws(() => parseAwardReport({ ...details, personId: null }, { kind: "me" }, query));
  assert.throws(() => parseAwardReport({ ...details, totals: { ...details.totals, verifiedPersonCount: 2 } }, { kind: "me" }, query));
  assert.throws(() => parseAwardReport({ ...details, totals: { ...details.totals, unverifiedMemberCount: 1 } }, target, query));
  const empty = { ...details, personId: null, total: 0, items: [], totals: { ...one, awardCount: 0, memberCount: 0, verifiedPersonCount: 0 } };
  assert.deepEqual(parseAwardReport(empty, { kind: "me" }, query), empty);
  const updated = { ...details, total: 1, totals: one, datasetVersion: "b".repeat(32), items: [{ ...details.items[0], major: "更正后的专业" }] };
  const refreshed = parseAwardReport(updated, target, query);
  assert.ok("personId" in refreshed);
  const html = renderToStaticMarkup(h(ReportRows, { data: refreshed, personal: false, query }));
  assert.match(html, /更正后的专业/);
  assert.doesNotMatch(html, /合成赛事2/);
});

test("binary downloads require matching version, filename, MIME and file signature", async () => {
  for (const format of ["csv", "xlsx"] as const) {
    const filename = "official-awards-me." + format;
    const headers = {
      "content-type": format === "csv" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": "attachment; filename=" + filename, "x-award-dataset-version": datasetVersion,
    };
    const bytes = format === "csv" ? new TextEncoder().encode("\ufeff合成") : Uint8Array.of(0x50, 0x4b, 3, 4);
    const blob = await readReportAttachment(new Response(bytes, { headers }), filename, format, datasetVersion);
    assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
    for (const invalid of [{ "content-type": "text/html" }, { "content-disposition": "inline" }, { "x-award-dataset-version": "b".repeat(32) }]) {
      await assert.rejects(readReportAttachment(new Response(bytes, { headers: { ...headers, ...invalid } }), filename, format, datasetVersion));
    }
    await assert.rejects(readReportAttachment(new Response("error", { headers }), filename, format, datasetVersion));
  }
});

test("cancel drops late files and version conflicts block retries until refresh", async t => {
  const dom = new JSDOM("<!doctype html><body></body>");
  const { window } = dom;
  Object.assign(globalThis, { window, document: window.document, cancelAnimationFrame() {} });
  Object.assign(window, { confirm: () => true, matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
  Object.assign(window.SVGElement.prototype, { getTotalLength: () => 1, getPointAtLength: () => ({ x: 0, y: 0 }) });
  const { render, fireEvent, act } = await import("@testing-library/react");
  const requests: { signal: AbortSignal; url: string; respond: (response: Response) => void }[] = [];
  t.mock.method(globalThis, "fetch", (url: string, init: RequestInit) => new Promise<Response>(respond => {
    requests.push({ signal: init.signal!, url, respond });
  }));
  const download = t.mock.method(window.HTMLAnchorElement.prototype, "click", () => {});
  const reload = t.mock.fn();
  const view = render(h(ReportExport, { data: details, query: parseReportQuery("me", "page=2&q=abc")!, reload }));
  t.after(() => { view.unmount(); window.close(); });
  const csv = view.getByText("导出 CSV") as HTMLButtonElement;
  fireEvent.click(csv);
  assert.equal(requests[0].url, "/api/me/official-awards/export?q=abc&format=csv&expectedVersion=" + datasetVersion);
  fireEvent.click(view.getByText("取消导出"));
  assert.equal(requests[0].signal.aborted, true);
  fireEvent.click(csv);
  await act(async () => requests[0].respond(new Response("\ufeff合成", { headers: {
    "content-type": "text/csv", "content-disposition": "attachment; filename=official-awards-me.csv", "x-award-dataset-version": datasetVersion,
  } })));
  assert.equal(download.mock.callCount(), 0);
  assert.equal(csv.disabled, true);
  await act(async () => requests[1].respond(new Response(null, { status: 409 })));
  assert.equal(csv.disabled, true);
  fireEvent.click(view.getByText("刷新数据"));
  assert.equal(reload.mock.callCount(), 1);
});
