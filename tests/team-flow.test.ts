import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TeamCard } from "../src/components/teams/team-card";
import { teamSummarySchema, teamListSchema, myTeamsSchema, personalTeamApplicationListSchema, verifiedTeamFormSchema, createTeamSchema, teamDetailSchema, canApplyToTeam, canRegisterTeam, formatTeamTime } from "../src/lib/contracts/teams";
import { useIsMobile } from "../src/hooks/use-mobile";
import { createTeamCommand } from "../src/hooks/use-team-command";
import { HttpRequestError } from "../src/lib/http-client";
import { buildVerifiedTeamSubmission } from "../src/components/teams/verified-team-application-form";
import { forwardedHeaders, permittedBrowserRequest, permittedPublicServerRead, type TransportConfig } from "../src/lib/web-transport";

const teamId = "11111111-1111-4111-8111-111111111111";
const team = { id: teamId, competitionId: "22222222-2222-4222-8222-222222222222", competitionTitle: "合成比赛",
  selectedSubTrack: "建模", name: "合成队伍", description: "简介", recruitmentText: "寻找队友", capacity: 3, memberCount: 2,
  status: "recruiting" as const, version: 4, createdAt: "2026-12-12T00:00:00.000Z" };

test("team detail and queues drop legacy review history and prevent duplicate applications", () => {
  const application = { id: "current", teamId, teamName: team.name, competitionId: team.competitionId, competitionTitle: team.competitionTitle,
    applicantName: "合成申请人", message: "本次申请", version: 1, createdAt: team.createdAt, updatedAt: team.createdAt };
  const past = ["approved", "cancelled", "rejected_by_leader", "rejected_by_admin", "expired"].map(status =>
    ({ ...application, id: status, status, message: "PRIVATE-OLD" }));
  const base = { team, enabled: true, profileComplete: true, inWindow: true, members: [], isMember: false, isCaptain: false,
    logs: [{ actorName: "PRIVATE-NAME", reason: "PRIVATE-REASON" }] };
  assert.ok(canApplyToTeam(teamDetailSchema.parse({ ...base, applications: past })));
  for (const status of ["pending_leader_review", "pending_admin_review"]) {
    const current = { ...application, status };
    const items = [...past, current];
    const detail = teamDetailSchema.parse({ ...base, applications: items });
    assert.deepEqual(detail.applications, [current]);
    assert.equal(canApplyToTeam(detail), false);
    assert.equal("logs" in detail, false);
    assert.doesNotMatch(JSON.stringify(detail), /PRIVATE-/);
    assert.deepEqual(personalTeamApplicationListSchema.parse({ items, total: 1, page: 1, pageSize: 20, enabled: true }).items, [current]);
  }
});

test("team public projection strips identity markers before cards or hydration", () => {
  const projected = teamSummarySchema.parse({ ...team, studentId: "PRIVATE-STUDENT", phone: "PRIVATE-PHONE", captainUserId: "PRIVATE-USER", applications: [{ message: "PRIVATE-REASON" }] });
  const serialized = JSON.stringify(projected);
  const html = renderToStaticMarkup(createElement(TeamCard, { team: projected }));
  assert.doesNotMatch(serialized + html, /PRIVATE-/);
  const full = renderToStaticMarkup(createElement(TeamCard, { team: { ...team, memberCount: 3 } }));
  assert.match(full, /已满员/);
  assert.doesNotMatch(full, /招募中/);
  assert.match(html, /已确认 2 \/ 3 人/);
  assert.match(html, /\/teams\/11111111-1111-4111-8111-111111111111/);
});

test("team cards use the current seat limit and the overview does not retain application text", () => {
  const reduced = teamSummarySchema.parse({ ...team, effectiveCapacity: 2 });
  const html = renderToStaticMarkup(createElement(TeamCard, { team: reduced }));
  assert.match(html, /已满员/);
  assert.match(html, /已确认 2 \/ 2 人/);
  const overview = { teams: [reduced], profileComplete: true, enabled: true };
  assert.deepEqual(myTeamsSchema.parse(overview), overview);
  assert.deepEqual(myTeamsSchema.parse({ ...overview, applications: [{ message: "private" }], leaderApplications: [] }), overview);
});

test("team cards keep article semantics, status and the return filters in detail links", () => {
  const filters = new URLSearchParams({ selectedSubTrack: "建模", recruiting: "1", page: "2" }).toString();
  for (const [status, label] of [["recruiting", "招募中"], ["frozen", "报名名单已冻结"]] as const) {
    const html = renderToStaticMarkup(createElement(TeamCard, { team: { ...team, status }, filters }));
    assert.match(html, /<article\b[^>]*data-slot="card"/);
    assert.ok(html.includes(`href="/teams/${teamId}?${filters.replaceAll("&", "&amp;")}"`));
    assert.ok(html.includes(label));
    assert.ok(html.includes(status === "recruiting" ? "bg-emerald-500/10" : "bg-sky-500/10"));
  }
});

test("captain registration follows the confirmed roster, current limits and legacy defaults", () => {
  const captain = { id: "a", name: "队长", role: "captain" };
  const member = { id: "b", name: "成员", role: "member" };
  const base = { team, enabled: true, inWindow: true, isCaptain: true, isMember: true,
    profileComplete: true, applications: [], members: [captain, member] };
  const solo = { ...base, team: { ...team, memberCount: 1 }, members: [captain] };
  assert.equal(canRegisterTeam(teamDetailSchema.parse(base)), true);
  assert.equal(canRegisterTeam(teamDetailSchema.parse(solo)), false);
  assert.equal(canRegisterTeam(teamDetailSchema.parse({ ...solo, minTeamSize: 1, minCapacity: 2 })), true);
  for (const change of [{ minTeamSize: 3 }, { isCaptain: false }, { enabled: false }, { inWindow: false },
    { team: { ...team, effectiveCapacity: 1 } }, { team: { ...team, status: "frozen" } },
    { team: { ...team, memberCount: 3 } }]) {
    assert.equal(canRegisterTeam(teamDetailSchema.parse({ ...base, ...change })), false);
  }
});

test("team DTO readers distinguish malformed responses from genuine empty pages", () => {
  assert.equal(teamListSchema.safeParse({ items: [], total: 0, page: 1, pageSize: 20, enabled: false }).success, true);
  assert.equal(personalTeamApplicationListSchema.safeParse({ items: [], total: 0, page: 1, pageSize: 20, enabled: false }).success, true);
  for (const items of [undefined, null, {}, [{ ...team, status: "unknown" }]]) {
    assert.equal(teamListSchema.safeParse({ items, total: 0, page: 1, pageSize: 20, enabled: true }).success, false);
  }
  assert.equal(createTeamSchema.safeParse({ competitionId: team.competitionId, name: team.name, description: "", recruitmentText: "", capacity: 3, statement: "", advisors: [], captainUserId: "other-user" }).success, false);
});

test("verified submission contains references and form fields without editable member identity", () => {
  const values = { statement: "合成说明", advisors: [] };
  const body = buildVerifiedTeamSubmission({ ...values, teamMembers: [{ name: "FORGED" }], applicantName: "FORGED" } as typeof values,
    { id: teamId, version: 4, selectedSubTrack: "建模" }, team.competitionId);
  assert.deepEqual(body, { competitionId: team.competitionId, mode: "team", teamId, expectedTeamVersion: 4, selectedSubTrack: "建模", statement: values.statement, advisors: [] });
  const resubmit = buildVerifiedTeamSubmission(values, { id: teamId, version: 4, selectedSubTrack: "建模" });
  assert.equal("competitionId" in resubmit, false);
  assert.equal("mode" in resubmit, false);
  assert.equal(verifiedTeamFormSchema(true, 5).safeParse(values).success, false);
  assert.equal(verifiedTeamFormSchema(false, 5).safeParse(values).success, true);
});

test("team commands stay single flight and retry a lost response with the same business key", async () => {
  const calls: Array<{ key: string; signal: AbortSignal }> = [];
  let reject: (error: Error) => void = () => {};
  let first = true;
  const command = createTeamCommand(async <T,>(_url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => {
    calls.push({ key: init.headers["Idempotency-Key"], signal: init.signal });
    if (first) { first = false; return new Promise<T>((_resolve, no) => { reject = no; }); }
    return { ok: true } as T;
  });
  const states: unknown[] = [], refreshes: string[] = [];
  const run = () => command.run("/api/teams", { name: "合成队伍" }, "POST", state => states.push(state), () => refreshes.push("refresh"));
  const firstRequest = run();
  assert.equal(await run(), undefined);
  assert.equal(calls.length, 1);
  reject(new Error("lost response")); await firstRequest;
  assert.deepEqual(await run(), { ok: true });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].key, calls[1].key);
  assert.equal(refreshes.length, 1);
  assert.match(JSON.stringify(states), /lost response/);
  command.dispose();
});

test("changed command body gets a new key and conflicts refresh without losing input", async () => {
  const keys: string[] = [];
  let refreshes = 0;
  const body = { message: "保留申请说明", expectedVersion: 1 };
  const command = createTeamCommand(async <T,>(_url: string, init: { headers: Record<string, string> }) => {
    keys.push(init.headers["Idempotency-Key"]);
    throw new HttpRequestError("队伍已变化，请核对最新状态", 409);
    return undefined as T;
  });
  let message: string | undefined;
  await command.run("/api/teams/" + teamId + "/applications", body, "POST", state => { message = state.error; }, () => { refreshes++; });
  await command.run("/api/teams/" + teamId + "/applications", { ...body, expectedVersion: 2 }, "POST", () => {}, () => { refreshes++; });
  assert.equal(refreshes, 2);
  assert.notEqual(keys[0], keys[1]);
  assert.equal(body.message, "保留申请说明");
  assert.match(message ?? "", /核对最新状态/);
  command.dispose();
});

test("leaving a team form cancels its request and isolates a late success", async () => {
  let finish: (value: unknown) => void = () => {};
  let signal: AbortSignal | undefined;
  const command = createTeamCommand(async <T,>(_url: string, init: { signal: AbortSignal }) => {
    signal = init.signal;
    return new Promise<T>(resolve => { finish = resolve as (value: unknown) => void; });
  });
  const states: unknown[] = [];
  let refreshes = 0;
  const pending = command.run("/api/teams", {}, "POST", state => states.push(state), () => { refreshes++; });
  command.dispose();
  assert.equal(signal?.aborted, true);
  finish({ teamId });
  assert.equal(await pending, undefined);
  assert.equal(states.length, 1);
  assert.equal(refreshes, 0);
  assert.equal(await command.run("/api/teams", {}, "POST", state => states.push(state), () => {}), undefined);
});

test("team BFF permits only declared trusted methods and forwards idempotency without browser authority", () => {
  const config: TransportConfig = { api: new URL("http://127.0.0.1:3001"), web: new URL("https://web.example.invalid"), business: true, clientIpHeader: undefined, serviceToken: "a".repeat(64) };
  for (const [path, methods] of [
    ["/api/teams", ["GET", "HEAD", "POST"]], ["/api/teams/" + teamId, ["GET", "HEAD", "PATCH"]],
    ["/api/teams/" + teamId + "/applications", ["GET", "HEAD", "POST"]],
    ["/api/team-applications/" + teamId + "/leader-review", ["POST"]],
    ["/api/admin/team-applications", []],
    ["/api/admin/team-applications/" + teamId + "/review", []],
    ["/api/me/team-applications", ["GET", "HEAD"]],
    ["/api/me/team-notifications", ["GET", "HEAD"]],
    ["/api/me/team-notifications/read", ["POST"]],
  ] as const) {
    for (const method of ["GET", "HEAD", "POST", "PATCH", "DELETE"]) {
      const request = new Request(config.web.origin + path, { method, headers: { host: config.web.host, origin: config.web.origin } });
      assert.equal(permittedBrowserRequest(request, config), (methods as readonly string[]).includes(method), path + method);
      assert.equal(permittedBrowserRequest(request, { ...config, business: false }), false);
    }
  }
  const request = new Request(config.web.origin + "/api/teams", { method: "POST", headers: { host: config.web.host, origin: "https://other.example.invalid" } });
  assert.equal(permittedBrowserRequest(request, config), false);
  assert.equal(permittedPublicServerRead("/api/teams/" + teamId + "/applications"), false);
  assert.equal(permittedPublicServerRead("/api/teams/" + teamId), true);
  const headers = forwardedHeaders(new Headers({ "Idempotency-Key": "synthetic-key", authorization: "browser-forged", cookie: "synthetic=session" }), config);
  assert.equal(headers.get("idempotency-key"), "synthetic-key");
  assert.equal(headers.get("authorization"), "Bearer " + config.serviceToken);
  assert.equal(forwardedHeaders(new Headers({ cookie: "synthetic=session" }), { ...config, business: false }).has("cookie"), false);
});

test("team timestamps render the same explicit Beijing time across server and browser zones", () => {
  assert.equal(formatTeamTime("2026-12-12T00:30:00.000Z"), "2026-12-12 08:30（北京时间）");
  assert.equal(formatTeamTime("2026-12-12T08:30:00+08:00"), "2026-12-12 08:30（北京时间）");
  assert.equal(formatTeamTime("invalid"), "时间不可用");
});

test("the sidebar server snapshot stays identical even when the renderer sees a mobile window", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { innerWidth: 360, matchMedia: () => ({ matches: true }) } });
  function ViewportProbe() { return createElement("span", null, useIsMobile() ? "mobile" : "desktop"); }
  try { assert.equal(renderToStaticMarkup(createElement(ViewportProbe)), "<span>desktop</span>"); }
  finally { if (original) Object.defineProperty(globalThis, "window", original); else Reflect.deleteProperty(globalThis, "window"); }
});
