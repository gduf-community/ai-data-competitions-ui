import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LifecycleTable } from "../src/components/admin/participation-shared";
import { GroupTable } from "../src/components/admin/participation-distribution";
import { permittedBrowserRequest } from "../src/lib/web-transport";
import { pairKey, visibleNetworkPairs, competitionSelection, rosterQuery, groupLabel, participantDrilldown, trendObservation, analyticsDateInput, analyticsDuration, analyticsErrorMessage, analyticsNumber, analyticsRate, participationQuery, participationTab } from "../src/lib/admin/participation-query";

const base = "/api/admin/analytics/competitions";
const competition = base + "/00000000-0000-4000-8000-000000000154";
const reads = [base, "/api/admin/analytics/relations", "/api/admin/analytics/compare", competition + "/participants", competition + "/distribution", competition + "/trend", competition + "/overview"];
const writes = ["query", "detail", "export"].map(action => competition + "/participants/" + action);
writes.push("/api/admin/analytics/relations/participants");

test("participation endpoints require trusted transport, exact paths and declared methods", () => {
  const web = new URL("https://example.invalid");
  for (const path of [...reads, ...writes, competition + "/overview/extra", base + "/name/overview", "/api/admin/analytics/sql/run"]) {
    for (const business of [false, true]) for (const method of ["GET", "HEAD", "POST", "PATCH", "DELETE"]) {
      const config = { business, web, api: new URL("http://127.0.0.1:3001"), serviceToken: "a".repeat(64), clientIpHeader: undefined };
      const request = new Request(web.origin + path, { method, headers: { host: web.host, origin: web.origin } });
      assert.equal(permittedBrowserRequest(request, config), business && (reads.includes(path) ? ["GET", "HEAD"].includes(method) : writes.includes(path) && method === "POST"), method + " " + path);
      if (method === "POST") {
        request.headers.set("origin", "https://other.invalid");
        assert.equal(permittedBrowserRequest(request, config), false);
      }
    }
  }
});

test("list-only filters and private search values never become shared competition filters", () => {
  const raw = new URLSearchParams("name=Synthetic&userId=1&participantId=2&q=math&page=2&registrationStatus=approved&competitionStatus=finished");
  assert.equal(participationQuery(raw).toString(), "registrationStatus=approved&countingBasis=current-effective");
  assert.equal(participationQuery(raw, true).get("page"), "2");
  assert.equal(participationQuery(raw, true).has("name"), false);
  assert.equal(participationTab("risk"), "overview");
});

test("Shanghai filters survive navigation without an eight-hour shift and missing values never render as zero", () => {
  assert.equal(analyticsDateInput("2026-12-01T16:00:00Z"), "2026-12-02T00:00");
  assert.equal(analyticsDateInput("invalid"), "");
  assert.equal(analyticsDuration(null, null), "周期未知");
  assert.equal(analyticsDuration("2026-01-01", "2026-01-03"), "2 天");
  assert.equal(analyticsRate(null), "不适用");
  assert.equal(analyticsRate(0), "0.0%");
  assert.equal(analyticsNumber(null), "未知");
  assert.equal(analyticsNumber(0), "0");
  assert.equal(new Set([400, 401, 403, 409, 413, 429, 503].map(analyticsErrorMessage)).size, 7);
});

test("trend distinguishes incomplete from zero and drills into exact first-time boundaries without copying private keys", () => {
  assert.equal(trendObservation({ value: 0, status: "complete" }), "0 人");
  assert.match(trendObservation({ value: 0, status: "incomplete" }), /观察未完成/);
  assert.equal(trendObservation({ value: null, status: "unavailable" }), "不可计算");
  const drill = new URLSearchParams(participantDrilldown(new URLSearchParams("episodeId=a&name=hidden"), {
    firstFrom: "2026-12-01T16:00:00Z", firstTo: "2026-12-02T16:00:00Z", countingBasis: "ever-submitted", participantId: "hidden",
  }, "opaque-snapshot"));
  assert.equal(drill.get("firstTo"), "2026-12-02T16:00:00Z");
  assert.equal(drill.get("episodeId"), "a");
  assert.equal(drill.get("countingBasis"), "ever-submitted");
  assert.equal(drill.get("snapshotToken"), "opaque-snapshot");
  assert.equal(drill.toString().includes("hidden"), false);
});

test("composition and platform-rate drilldowns keep unknown cells and distinct grouping sources", () => {
  const filters = { grade: "unknown", major: "数学" };
  const composition = new URLSearchParams(participantDrilldown(new URLSearchParams(), filters, "sample"));
  const population = new URLSearchParams(participantDrilldown(new URLSearchParams(), { ...filters, populationGroup: "true" }, "sample"));
  assert.equal(groupLabel(composition.get("grade")), "未知");
  assert.equal(composition.has("populationGroup"), false);
  assert.equal(population.get("populationGroup"), "true");
  assert.equal(population.get("major"), "数学");
  assert.equal(rosterQuery(population).get("major"), "数学");
  assert.equal(participationQuery(population).has("major"), false);
  assert.equal(participationQuery(population).has("grade"), false);
  assert.equal(participationQuery(population).has("populationGroup"), false);
  assert.equal(population.get("snapshotToken"), composition.get("snapshotToken"));
});

test("roster keeps first-submission drilldown bounds and excludes name, opaque IDs and cursors from navigable state", () => {
  const query = rosterQuery(new URLSearchParams("firstFrom=a&firstTo=b&snapshotToken=c&populationGroup=true&name=secret&participantId=secret&cursor=secret&asOf=old"));
  assert.equal(query.get("firstFrom"), "a");
  assert.equal(query.get("firstTo"), "b");
  assert.equal(query.get("populationGroup"), "true");
  assert.equal(query.get("snapshotToken"), "c");
  assert.equal(query.toString().includes("secret"), false);
  assert.equal(query.has("asOf"), false);
});

test("cross-competition selection validates all IDs, rejects duplicated or oversized inputs and omits private URL fields", () => {
  const a = "00000000-0000-4000-8000-000000000154";
  const b = "00000000-0000-4000-8000-000000000155";
  const selection = (ids: string[], max = 10) => competitionSelection(new URLSearchParams({ ids: ids.join(","), name: "secret", countingBasis: "approved" }), max);
  assert.equal(selection([a]).ready, false);
  assert.equal(selection([a, a]).ready, false);
  assert.equal(selection([a, "wrong"]).ready, false);
  assert.equal(selection([a, b], 1).ready, false);
  const valid = selection([a, b]);
  assert.equal(valid.ready, true);
  assert.equal(valid.query.get("countingBasis"), "approved");
  assert.equal(valid.query.has("name"), false);
});

test("symmetric relation lookup preserves empty unions and display thresholds never mutate matrix or diagonal values", () => {
  const pair = { leftId: "a", rightId: "b", intersection: 2, union: 3, jaccard: 2/3, canReadParticipants: false };
  const input = [pair, { ...pair, leftId: "b", intersection: 3, jaccard: 1 },
    { ...pair, leftId: "c", rightId: "d", intersection: 0, union: 0, jaccard: null }];
  assert.equal(pairKey("a", "b"), pairKey("b", "a"));
  assert.deepEqual(visibleNetworkPairs(input, 2), [pair]);
  assert.deepEqual(visibleNetworkPairs(input, 3), []);
  assert.equal(input[1].jaccard, 1);
  assert.equal(input[2].jaccard, null);
  assert.equal(analyticsRate(input[2].jaccard), "不适用");
  assert.equal(input.length, 3);
});

test("group distribution keeps a single scroll container, sticky headers and scoped cells", () => {
  const html = renderToStaticMarkup(createElement(GroupTable, {
    title: "年级 × 专业", joint: true, rates: true,
    rows: [{ grade: "2026", major: "统计学", count: 0, share: null, rateNumerator: 0, populationCount: 0, platformParticipationRate: null }],
  }));
  assert.equal((html.match(/data-slot="table-container"/g) ?? []).length, 1);
  assert.match(html, /<div[^>]*max-h-96[^>]*overflow-auto[^>]*><table/);
  assert.match(html, /<thead[^>]*sticky top-0/);
  assert.match(html, /<th\b[^>]*scope="col"[^>]*>专业/);
  assert.match(html, /<th\b[^>]*scope="row"[^>]*>2026/);
  assert.match(html, /统计学/);
  assert.match(html, /不适用/);
  assert.doesNotMatch(html, /href=/);
});

test("lifecycle tables distinguish a hidden fraction from a visible but unavailable value", () => {
  const rows = [{ tau: 0.5, count: 3, fraction: null }];
  const render = (fractionLabel?: string) => renderToStaticMarkup(createElement(LifecycleTable, {
    caption: "合成比赛的已观察进度", rows, fractionLabel,
  }));
  const single = render();
  assert.match(single, /<th[^>]+scope="row"[^>]*>50\.0%<\/th>/);
  assert.doesNotMatch(single, /最终比例|不适用/);
  assert.equal((single.match(/<td\b/g) ?? []).length, 1);
  const comparison = render("最终比例 F");
  assert.match(comparison, /最终比例 F/);
  assert.match(comparison, /不适用/);
  assert.equal((comparison.match(/<td\b/g) ?? []).length, 2);
});
