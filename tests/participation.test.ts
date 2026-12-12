import assert from "node:assert/strict";
import { test } from "node:test";
import { permittedBrowserRequest } from "../src/lib/web-transport";
import { analyticsDateInput, analyticsDuration, analyticsErrorMessage, analyticsNumber, analyticsRate, participationQuery, participationTab } from "../src/lib/admin/participation-query";

const base = "/api/admin/analytics/competitions";
const competition = base + "/00000000-0000-4000-8000-000000000154";
const reads = [base, competition + "/overview"];
const writes: string[] = [];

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
