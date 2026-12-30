// Execute shipped pages/effects with isolated HTTP and visual dependencies.
// This checks public output and async ordering, not a real browser lifecycle.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
function evaluate(file, dependencies, globals = {}) {
  const sandbox = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(new URL("../" + file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { module: sandbox, exports: sandbox.exports, ...globals,
    require: name => name in dependencies ? dependencies[name] : require(name) });
  return sandbox.exports;
}
function withData(name, api) {
  return {
    "@/lib/web-api": api,
    ["@/lib/data/" + name]: evaluate("src/lib/data/" + name + ".ts", {
      "server-only": {}, "@/lib/web-api": api,
    }, { URLSearchParams }),
  };
}
const turn = () => new Promise(resolve => setImmediate(resolve));
const block = ({ children }) => React.createElement("section", null, children);
const empty = () => null;
const notice = { id: "notice-1", title: "公开通知", content: "<p>公开正文</p>", priority: "normal", deliveryScope: "global", competitionId: "competition-1" };

test("dashboard sidebar immediately drops the previous profile and menu capabilities on revalidation", () => {
  let user = { id: "first", name: "Old Admin", studentNo: "Ab123xy09", email: "old@example.org", role: "super_admin", capabilities: { canManageSecurityCenter: true } };
  const nav = evaluate("src/components/nav-user.tsx", {
    "next-auth/react": {}, "@/lib/auth/client-session": {}, "@/lib/i18n/toast": {},
    "@/components/logo": { Logo: empty },
    "@/components/ui/sidebar": { SidebarMenu: block, SidebarMenuItem: block, SidebarMenuButton: block, useSidebar: () => ({}) },
    "@/components/ui/dropdown-menu": new Proxy({}, { get: () => block }),
    "@/components/shared/euler-bridge-loader": {},
  });
  const { AppSidebar } = evaluate("src/components/app-sidebar.tsx", {
    "@/contexts/portal-session": { usePortalSession: () => ({ user }) },
    "@/components/nav-main": { NavMain: ({ items }) => items.map(item => React.createElement("a", { key: item.url, href: item.url }, item.title)) },
    "@/components/nav-user": nav,
    "@/components/logo": { Logo: () => null },
    "@/components/ui/sidebar": new Proxy({}, { get: () => "div" }),
    "next/link": "a",
  });
  const render = () => renderToStaticMarkup(React.createElement(AppSidebar));
  const first = render();
  assert.equal(first.match(/Old Admin/g)?.length, 2);
  assert.equal(first.match(/Ab123xy09/g)?.length, 2);
  assert.match(first, /告警中心/);
  assert.match(first, /退出登录/);
  assert.doesNotMatch(first, /old@example.org|账号与权限|我的报名|>管理台</);
  user = null;
  assert.doesNotMatch(render(), /Old Admin|old@example.org|Ab123xy09|告警中心|退出登录|unknown@local/);
  user = { id: "second", name: "New User", email: "new@example.org", studentNo: null, capabilities: { canReadOfficialAwards: true, canReadUserManagement: true } };
  const html = render();
  assert.match(html, /New User/);
  assert.match(html, /href="\/admin\/official-awards">官方获奖名单/);
  assert.doesNotMatch(html, /用户管理|告警中心|@example.org|Ab123xy09|<span[^>]*><\/span>/);
  delete user.studentNo;
  assert.equal(render(), html);
});

test("security layout uses the server capability including secondary roles, never the primary role alone", async () => {
  let user = { id: "admin", role: "business_admin", roles: ["business_admin", "security_admin"], capabilities: { canManageSecurityCenter: true } };
  const layout = evaluate("src/app/(dashboard)/admin/security/layout.tsx", {
    "next/navigation": { redirect: path => { throw Error(path); } },
    "@/lib/web-session": { getSessionUser: async () => user },
  }).default;
  assert.equal(renderToStaticMarkup(await layout({ children: "allowed" })), "allowed");
  user = { id: "changed", role: "super_admin", capabilities: { canManageSecurityCenter: false } };
  await assert.rejects(layout({ children: "denied" }), /admin/);
  delete user.capabilities;
  await assert.rejects(layout({ children: "denied" }), /admin/);
});

test("official awards entry restricts competition options before search, paging and rendering", async () => {
  const first = { id: "10000000-0000-4000-8000-000000000001", title: "数学竞赛" };
  const second = { id: "10000000-0000-4000-8000-000000000002", title: "数据竞赛" };
  let capabilities, competitions = [first, second], reads = 0;
  const progress = [];
  const Page = evaluate("src/app/(dashboard)/admin/official-awards/page.tsx", {
    "next/link": ({ href, children }) => React.createElement("a", { href }, children),
    "next/navigation": { redirect: path => { throw Error(path); } },
    "@/lib/web-session": { getWebSession: async () => ({ user: { capabilities, scopedCompetitionIds: [first.id, second.id] } }) },
    "@/lib/search": await import("../src/lib/search.ts"),
    "@/components/shared/search-query-form": { SearchQueryForm: empty },
    "@/components/shared/list-pagination": { ListPagination: ({ totalLabel }) => totalLabel },
    "@/components/shared/empty-state": { EmptyState: ({ title }) => title },
    "@/components/shared/page-header": { PageHeader: empty },
    ...withData("competitions", { WebApiError: class extends Error {}, readAPI: async url => {
      if (url.startsWith("/api/admin/official-awards/competitions?")) {
        const params = new URL(url, "https://test.invalid").searchParams;
        progress.push(Object.fromEntries(params));
        return {
          items: params.get("ids").split(",").map(id => ({ id, competitionYear: 2026, pending: 2, confirmed: 1, lastImport: null })),
          drafts: params.has("draftsFor") ? [{ sourceLabel: "合成草稿", batchId: second.id, createdAt: "2026-01-02T00:00:00Z" }] : [], hasMore: false,
        };
      }
      assert.equal(url, "/api/admin/competitions?projection=official-awards");
      reads++;
      return { competitions };
    } }),
  }, { URLSearchParams }).default;
  const render = async (params = {}) => renderToStaticMarkup(await Page({ searchParams: Promise.resolve(params) }));
  for (capabilities of [{}, { canReadOfficialAwards: false, officialAwardsCompetitionIds: null },
    { canReadOfficialAwards: true }, { canReadOfficialAwards: true, officialAwardsCompetitionIds: [] }]) {
    await assert.rejects(render(), /errors\/forbidden/);
  }
  assert.equal(reads, 0);
  capabilities = { canReadOfficialAwards: true, officialAwardsCompetitionIds: [second.id] };
  const scoped = await render({ pageSize: "1" });
  assert.ok(scoped.includes(`href="/admin/official-awards/competitions/${second.id}"`));
  assert.match(scoped, /共 1 场赛事/);
  assert.ok(!scoped.includes(first.id) && !scoped.includes(first.title));
  assert.doesNotMatch(scoped, /导入名单|继续草稿/);
  assert.match(scoped, /已确认 1 项 · 待处理 2 行/);
  assert.deepEqual(progress, [{ ids: second.id }]);
  capabilities.canManageOfficialAwards = true;
  assert.doesNotMatch(await render({ draftsFor: first.id }), /合成草稿/);
  const managed = await render({ draftsFor: second.id, draftPage: "2" });
  assert.match(managed, /导入名单/); assert.match(managed, /合成草稿/);
  assert.deepEqual(progress.at(-1), { ids: second.id, draftsFor: second.id, page: "2" });
  assert.match(await render({ q: first.title }), /没有匹配的赛事/);
  capabilities.officialAwardsCompetitionIds = null;
  assert.match(await render(), /共 2 场赛事/);
  assert.match(await render({ pageSize: "1", page: "2" }), /数据竞赛/);
  competitions = [first, { ...second, title: first.title }];
  assert.ok((await render({ pageSize: "1" })).includes("赛事 ID · " + first.id));
  capabilities.officialAwardsCompetitionIds = [first.id];
  assert.doesNotMatch(await render(), /赛事 ID/);
  competitions = [];
  assert.match(await render(), /暂无可查看的赛事/);
  competitions = [{ id: "invalid", title: "错误数据" }];
  assert.match(await render(), /赛事列表加载失败/);
});

test("moderation, club management and public lists restore the same dates without changing the wire data", async () => {
  const iso = "2026-12-23T18:23:00.000Z";
  const row = { publishedAt: iso, createdAt: iso, updatedAt: iso, eventStartAt: iso, eventEndAt: null,
    recruitmentStartAt: null, recruitmentEndAt: null, reviewComment: "合成记录" };
  const requests = [];
  const clubs = evaluate("src/lib/data/club-content.ts", {
    "server-only": {},
    "@/lib/web-api": { readAPI: async path => { requests.push(path); return { data: [row] }; } },
  }, { Date });
  const lists = [
    await clubs.listPublishedClubContentsForModeration(),
    await clubs.listManagedClubContents("a/b"),
    (await clubs.getClubContentPage("a/b", "activity", 10, 20)).data,
  ];
  assert.deepEqual(requests, [
    "/api/admin/clubs/contents?status=published", "/api/admin/clubs/a%2Fb/contents",
    "/api/clubs/a%2Fb/contents?overview=1&type=activity&limit=10&offset=20",
  ]);
  for (const [item] of lists) {
    assert.equal(item.publishedAt.toISOString(), iso);
    assert.equal(item.createdAt.toISOString(), iso);
    assert.equal(item.eventStartAt.toISOString(), iso);
    assert.equal(item.eventEndAt, null);
  }
  assert.equal(row.eventStartAt, iso);
  assert.equal(row.publishedAt, iso);
});

test("club moderation groups published rows by club without repeating management filters", async () => {
  const row = (clubSlug, title) => ({
    clubSlug, clubName: clubSlug + "社团", id: title, title, status: "published",
    contentType: "activity", updatedAt: new Date(), allowedActions: ["edit", "offline"],
  });
  const data = [row("甲", "甲一"), row("乙", "乙一"), row("甲", "甲二")];
  const Page = evaluate("src/app/(dashboard)/admin/clubs/governance/page.tsx", {
    "@/lib/web-session": { getWebSession: async () => ({ user: { capabilities: { canModerateClubContent: true } } }) },
    "@/lib/data/club-content": { listPublishedClubContentsForModeration: async () => data },
    "@/components/clubs-admin/club-content-manage-list": evaluate("src/components/clubs-admin/club-content-manage-list.tsx", {
      "next/navigation": { useRouter: () => ({}) },
    }),
  }).default;
  const html = renderToStaticMarkup(await Page());
  const groups = html.match(/<details\b[^>]*open[^>]*>.*?<\/details>/gs) ?? [];
  assert.equal(groups.length, 2);
  assert.match(groups[0], /甲社团.*2 条.*甲一.*甲二/s);
  assert.match(groups[1], /乙社团.*1 条.*乙一/s);
  assert.equal(html.match(/下线<\/button>/g)?.length, 3);
  assert.doesNotMatch(html, /草稿|已归档|编辑<\/a>/);
});

test("personal pages read the complete response once and preserve read-only applications", async () => {
  const paths = [];
  const record = { application: { readOnly: true }, logs: [{ action: "submit" }], editData: null };
  const profile = { data: { user: { name: "合成用户" } }, titles: [{ title: "成员" }] };
  const api = {
    readOptionalAPI: async path => { paths.push(path); return record; },
    readAPI: async path => { paths.push(path); return profile; },
  };
  const deps = { "server-only": {}, "@/lib/web-api": api };
  const { getMyApplication } = evaluate("src/lib/data/applications.ts", deps);
  assert.equal(await getMyApplication("a/b"), record);
  const Page = evaluate("src/app/me/profile/page.tsx", {
    "@/lib/data/profiles": evaluate("src/lib/data/profiles.ts", deps),
    "@/components/profile/profile-view": { ProfileView: empty },
  }).default;
  const { props } = await Page();
  assert.equal(props.initialData, profile.data);
  assert.equal(props.titles, profile.titles);
  assert.deepEqual(paths, ["/api/me/applications/a%2Fb", "/api/me/profile"]);
});

test("SSR read diagnostics finish after JSON and preserve empty, failure and optional-404 semantics", async () => {
  const logs = [], apiId = "00000000-0000-4000-8000-000000000148";
  const transport = evaluate("src/lib/web-transport.ts", {}, { URL, Headers, performance,
    console: { info: (...args) => logs.push(args.join(" ")) },
    process: { env: { API_ORIGIN: "http://127.0.0.1:3001", WEB_TRUSTED_ORIGIN: "https://business.example.invalid", WEB_RELEASE_MODE: "trusted", API_SERVICE_TOKEN: "a".repeat(64) } },
  });
  let upstream, failure, controller;
  const { readAPI, readOptionalAPI } = evaluate("src/lib/web-api.ts", {
    "server-only": {}, "next/headers": { headers: async () => new Headers({ cookie: "session=synthetic-private-cookie", "x-request-id": "synthetic-caller-id" }) },
    "@/lib/web-transport": transport, "@/lib/award-gallery": { permittedAwardGalleryServerRead: () => false },
  }, { URL, AbortSignal, performance, fetch: async (_url, init) => {
    assert.equal(new Headers(init.headers).has("x-request-id"), false);
    assert.equal(init.cache, "no-store"); assert.equal(init.redirect, "manual"); assert.ok(init.signal);
    if (failure) throw failure;
    return upstream;
  } });
  upstream = new Response(new ReadableStream({ start(value) { controller = value; } }), { headers: { "x-request-id": apiId } });
  const pending = readAPI("/api/awards?synthetic-private-query");
  await turn();
  assert.equal(logs.length, 0, "SSR timing must wait for its JSON read without claiming page completion");
  controller.enqueue(new TextEncoder().encode("[]")); controller.close();
  assert.deepEqual(await pending, []);
  let record = JSON.parse(logs.at(-1).slice("[web:public-read] ".length));
  assert.equal(record.phase, "ssr"); assert.equal(record.apiRequestId, apiId); assert.equal(record.failed, false);
  assert.ok(record.totalMs >= record.headersMs && Number.isFinite(record.totalMs));
  for (const status of [404, 500, 503]) {
    upstream = new Response("synthetic-private-error", { status, headers: { "x-request-id": apiId } });
    if (status === 404) assert.equal(await readOptionalAPI("/api/awards/missing"), null);
    else await assert.rejects(readOptionalAPI("/api/awards/missing"), error => error.status === status);
    record = JSON.parse(logs.at(-1).slice("[web:public-read] ".length));
    assert.equal(record.upstreamStatus, status); assert.equal(record.failed, true);
  }
  upstream = new Response("malformed-json", { headers: { "x-request-id": "synthetic-private-invalid-id" } });
  await assert.rejects(readAPI("/api/awards"));
  record = JSON.parse(logs.at(-1).slice("[web:public-read] ".length));
  assert.equal(record.upstreamStatus, 200); assert.equal(record.failed, true); assert.equal(record.apiRequestId, null);
  failure = new DOMException("synthetic-private-timeout", "TimeoutError");
  await assert.rejects(readAPI("/api/awards"));
  record = JSON.parse(logs.at(-1).slice("[web:public-read] ".length));
  assert.equal(record.upstreamStatus, null); assert.equal(record.headersMs, null); assert.equal(record.failed, true);
  assert.doesNotMatch(logs.join("\n"), /synthetic-(private|caller)|Bearer|127\.0\.0\.1/);
});

test("reduced motion preserves the SSR child structure during hydration", () => {
  const children = [React.createElement("p", { key: "one" }, "公开正文"), React.createElement("p", { key: "two" }, "第二段")];
  for (const [file, name] of [
    ["stagger-children", "StaggerChildren"], ["fade-in-on-scroll", "FadeInOnScroll"],
  ]) {
    const render = reduced => {
      const Component = evaluate(`src/components/motion/${file}.tsx`, {
        "framer-motion": { motion: { div: ({ children, className }) => React.createElement("div", { className }, children) },
          useInView: () => false, useReducedMotion: () => reduced },
        "@/lib/utils": { cn: value => value },
      })[name];
      return renderToStaticMarkup(React.createElement(Component, { className: "content" }, children));
    };
    const server = render(null);
    assert.equal(render(true), server, `${name} must not remove wrappers on hydration`);
    assert.equal(render(false), server);
    assert.match(server, /公开正文/);
  }
});

test("homepage shows one link per featured competition and distinguishes dates from missing values", () => {
  const { NewFeatured } = evaluate("src/components/marketing/new-featured.tsx", {
    "@/components/notifications/homepage-notices": { HomepageNotices: empty },
  });
  const item = { id: "one", title: "合成赛事", category: "数学", registrationMode: "team", status: "registration_open" };
  const render = competitions => renderToStaticMarkup(React.createElement(NewFeatured, { competitions }));
  assert.match(render([]), /暂无重点赛事/);
  const html = render([item, { ...item, id: "two", status: "upcoming", registrationStartAt: "2026-12-01T12:00:00Z" }]);
  assert.equal(html.match(/href="\/competitions\/one"/g)?.length, 1);
  assert.match(html, /报名截止 待公布/);
  assert.match(html, /报名开始 2026/);
  assert.doesNotMatch(html, /hero-pointer-glow|animate-appear/);
});

test("homepage announcement states and links use the portal list without marking items read", () => {
  let value = "loading";
  const notices = evaluate("src/contexts/notices.tsx", {
    react: { ...React, useContext: () => value },
  });
  const { HomepageNotices } = evaluate("src/components/notifications/homepage-notices.tsx", {
    "@/contexts/notices": notices,
    "@/components/shared/euler-bridge-loader": { LoadingStatus: block },
  });
  const render = () => renderToStaticMarkup(React.createElement(HomepageNotices));
  assert.match(render(), /正在加载通知/);
  value = "error";
  assert.match(render(), /role="alert"/);
  value = [];
  assert.match(render(), /暂无已发布的通知/);
  value = [notice];
  assert.match(render(), /href="\/notifications#notice-notice-1"/);
});

test("homepage Hero keeps separate background effects guards for pause and motion preferences", () => {
  const css = fs.readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const layers = [".hero-band-drift", ".hero-dot-matrix", ".hero-orb-float", ".hero-orb-float-delayed"];
  const selectors = (rule) => rule?.[1].split(",").map((selector) => selector.trim()).sort();

  const paused = css.match(/\.hero-gradient-surface\[data-effects-paused="true"\]\s+:is\(([^)]+)\)\s*\{\s*animation-play-state:\s*paused\s*;/);
  assert.deepEqual(selectors(paused), layers, "the paused dataset must stop all four effects");

  const restricted = css.match(/@media\s+\(prefers-reduced-motion:\s*reduce\)\s*,\s*\(pointer:\s*coarse\)\s*\{\s*\.hero-gradient-surface\s+:is\(([^)]+)\)\s*\{\s*animation:\s*none\s*;\s*\}\s*\.hero-pointer-glow\s*\{\s*display:\s*none\s*;/);
  assert.deepEqual(selectors(restricted), layers, "both media queries must disable the animation and hide the pointer glow");
});

test("reduced motion keeps homepage entrances static and a single wrapping marquee", () => {
  const css = fs.readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(css, /@media\s+\(prefers-reduced-motion: no-preference\)\s*\{\s*html\s*\{\s*scroll-behavior: smooth;/);
  const disabled = css.match(/@media\s+\(prefers-reduced-motion: reduce\)\s*\{\s*([^{}]+)\{\s*animation: none;/);
  const selectors = disabled?.[1].split(",").map(selector => selector.trim());
  for (const name of ["appear", "appear-zoom", "marquee", "logo-scroll", "float-orb"]) {
    assert.ok(selectors?.includes(".animate-" + name), name);
  }

  const { Marquee } = evaluate("src/components/motion/marquee.tsx", {
    "@/lib/utils": { cn: (...classes) => classes.filter(Boolean).join(" ") },
  });
  const html = renderToStaticMarkup(React.createElement(Marquee, null, duplicate => React.createElement("a", { tabIndex: duplicate ? -1 : undefined }, "A")));
  assert.equal(html.match(/tabindex="-1"/gi)?.length, 1);
  assert.match(html, /data-pause-on-hover="true"/);
  assert.match(css, /\[data-pause-on-hover="true"\]:is\(:hover, :focus-within\) > \.animate-marquee\s*\{\s*animation-play-state: paused/);
  assert.match(html, /motion-reduce:w-full[^"]*motion-reduce:flex-wrap[^>]*aria-hidden="false"/);
  assert.match(html, /motion-reduce:hidden[^>]*aria-hidden="true"/);
});

test("calendar uses Shanghai time, groups same-day events and keeps detail links and empty dates", () => {
  let events = [
    { id: "a", title: "跨年赛事", kind: "registrationEndAt", at: "2026-12-31T16:00:00.000Z" },
    { id: "b", title: "第二场", kind: "eventStartAt", at: "2027-01-01T04:00:00.000Z" },
  ];
  const { CompetitionCalendar } = evaluate("src/components/marketing/competition-calendar.tsx", {
    "next/link": "a", "@/components/ui/button": { Button: "button" },
    "@/lib/utils": { cn: (...classes) => classes.filter(Boolean).join(" ") },
    "@/components/shared/euler-bridge-loader": { LoadingStatus: empty },
    "@/hooks/use-json-resource": { useJSONResource: (url, parse) => {
      assert.equal(url, "/api/competitions/calendar?month=2027-01");
      return { data: parse({ events }) };
    } },
  });
  const render = () => renderToStaticMarkup(React.createElement(CompetitionCalendar, { today: "2027-01-01" }));
  const html = render();
  assert.match(html, /1月1日，2 项赛程/);
  assert.match(html, /href="\/competitions\/a".*00:00.*报名截止.*跨年赛事/);
  assert.match(html, /href="\/competitions\/b".*12:00.*比赛开始.*第二场/);
  assert.match(html, /1月31日/);
  events = [];
  assert.match(render(), /1 月 1 日暂无赛程/);
});

test("competition sign-in prompt waits for anonymous session and preserves filters", () => {
  const session = { user: null, status: "loading" };
  const { CompetitionLoginPrompt } = evaluate("src/components/competitions/competition-filter-bar.tsx", {
    "next/link": "a", "@/components/ui/button": { Button: block },
    "@/components/ui/dialog": { Dialog: ({ open, children }) => open ? React.createElement("div", { role: "dialog" }, children) : null,
      DialogContent: block, DialogHeader: block, DialogTitle: block, DialogDescription: block, DialogFooter: block },
    "@/contexts/portal-session": { usePortalSession: () => session },
    "@/components/shared/search-query-form": {}, "@/lib/competition-status": {},
  });
  const parameters = "year=2027&status=upcoming";
  const render = () => renderToStaticMarkup(React.createElement(CompetitionLoginPrompt, { parameters }));
  assert.equal(render(), "");
  session.status = "ready";
  assert.match(render(), /role="dialog".*继续浏览.*立即登录/);
  assert.ok(render().includes("/sign-in?callbackUrl=" + encodeURIComponent("/competitions?" + parameters)));
  session.user = { id: "signed-in" };
  assert.equal(render(), "");
});

function notifications(session, list = async () => [notice]) {
  return evaluate("src/app/notifications/page.tsx", {
    "lucide-react": { Bell: empty, Megaphone: empty },
    "@/components/marketing/portal-navbar": { PortalNavbar: empty },
    "@/components/marketing/portal-footer": { PortalFooter: empty },
    "@/components/marketing/section": { Section: block },
    "@/components/notifications/notice-actions": { NoticeReadState: empty,
      NoticeCompetitionLink: ({ noticeId }) => React.createElement("a", { href: `/api/notices/${noticeId}/open` }, "查看关联比赛") },
    "@/components/shared/rich-text-content": { RichTextContent: ({ html }) => React.createElement("div", { dangerouslySetInnerHTML: { __html: html } }) },
    "@/components/ui/card": { Card: block, CardContent: block },
    "@/lib/web-session": { getOptionalWebSession: session },
    "@/lib/data/portal": { listPublishedNoticePage: async limit => ({ notices: await list(limit) }) },
    "@/lib/notice-format": { formatNoticeDate: () => "2026-11-16" },
  }).default;
}

test("public notifications render the same body without waiting for optional identity", async () => {
  let expected;
  for (const identity of [async () => null, () => new Promise(() => {}), async () => { throw Error("session unavailable"); }]) {
    const Page = notifications(identity, async limit => { assert.equal(limit, 100); return [notice]; });
    const outcome = await Promise.race([Page().then(tree => ({ tree })), turn().then(() => null)]);
    assert.ok(outcome, "optional session must not hold the public page pending");
    const html = renderToStaticMarkup(outcome.tree);
    assert.match(html, /通知中心/); assert.match(html, /公开正文/);
    assert.match(html, /\/api\/notices\/notice-1\/open/);
    if (expected === undefined) expected = html;
    else assert.equal(html, expected);
  }
});

test("required public notice failures still reach the page error boundary", async () => {
  const Page = notifications(async () => null, async () => { throw Error("notices unavailable"); });
  await assert.rejects(Page(), /notices unavailable/);
});

test("notification rows share the current account's read set without marking anything on mount", () => {
  let userId = null;
  const readIds = new Set(["notice-1"]), writes = [];
  const { NoticeReadState } = evaluate("src/components/notifications/notice-actions.tsx", {
    "@/contexts/notices": { useNoticeReads: () => ({ userId, readIds }) },
    "@/lib/notice-read-state": { markNoticeRead: (...args) => writes.push(args) },
  });
  assert.equal(NoticeReadState({ noticeId: "notice-1" }), null);
  userId = "user-a";
  const rows = Array.from({ length: 100 }, (_, i) => NoticeReadState({ noticeId: "notice-" + i }));
  assert.equal(rows[1].type, "span");
  assert.equal(rows[2].type, "button");
  assert.deepEqual(writes, []);
  rows[2].props.onClick();
  assert.deepEqual(writes, [["notice-2", "user-a"]]);
  userId = null;
  assert.equal(NoticeReadState({ noticeId: "notice-2" }), null);
});

test("unmounting discards pending portal identity and never issues a late read request", async () => {
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  const harness = providerHarness(() => pending);
  await harness.settle();
  harness.unmount();
  resolve({ id: "old-user" });
  await turn();
  assert.equal(harness.tree().props.value.user, null);
  assert.equal(harness.requests.includes("/api/me/notices/read"), false);
});

test("client notification enhancement preserves user-scoped storage and the read POST", () => {
  const storage = new Map(), requests = [];
  const state = evaluate("src/lib/notice-read-state.ts", {
    "@/lib/http-client": { requestJSON: async (...args) => { requests.push(args); } },
    "@/lib/safe-storage": { getSafeStorageItem: key => storage.get(key) ?? null,
      setSafeStorageItem: (key, value) => { storage.set(key, value); return true; } },
  }, { window: new EventTarget(), Event });
  let updates = 0;
  const dispose = state.subscribeToNoticeReads(() => updates++);
  for (const user of [null, " ", undefined]) state.markNoticeRead("notice-1", user);
  assert.equal(requests.length, 0);
  state.markNoticeRead("notice-1", "user-1");
  assert.equal(updates, 1);
  assert.equal(state.getReadNoticeSnapshot("user-1"), '["notice-1"]');
  assert.equal(state.getReadNoticeSnapshot("user-2"), null);
  assert.equal(storage.has("read_notice_ids"), false);
  assert.equal(JSON.stringify(requests), JSON.stringify([["/api/me/notices/read", { method: "POST", json: { noticeIds: ["notice-1"], expectedUserId: "user-1" }, keepalive: true }]]));
  dispose();
  state.mergeReadNoticeIdsFromServer(["new"], "user-1");
  assert.equal(updates, 1);
});

test("notice reads survive blocked storage, sync by account and recover on the next write", () => {
  let denied = true;
  const storage = new Map(), requests = [];
  const state = evaluate("src/lib/notice-read-state.ts", {
    "@/lib/http-client": { requestJSON: async (_, options) => requests.push(options.json.expectedUserId) },
    "@/lib/safe-storage": { getSafeStorageItem: key => storage.get(key) ?? null,
      setSafeStorageItem: (key, value) => { if (denied) return false; storage.set(key, value); return true; } },
  }, { window: new EventTarget(), Event });
  state.markNoticeRead("first", "a");
  state.mergeReadNoticeIdsFromServer(["second"], "a");
  assert.deepEqual(requests, ["a"]);
  assert.equal(state.getReadNoticeSnapshot("a"), '["first","second"]');
  assert.equal(state.getReadNoticeSnapshot("b"), null);
  denied = false;
  state.markNoticeRead("third", "a");
  assert.equal(storage.get("read_notice_ids:a"), '["first","second","third"]');
});

test("late server read snapshots cannot undo local reads or cross user boundaries", () => {
  const storage = new Map(), requests = [];
  const state = evaluate("src/lib/notice-read-state.ts", {
    "@/lib/http-client": { requestJSON: async (...args) => { requests.push(args); } },
    "@/lib/safe-storage": { getSafeStorageItem: key => storage.get(key) ?? null,
      setSafeStorageItem: (key, value) => { storage.set(key, value); return true; } },
  }, { window: { dispatchEvent() {} }, Event });
  state.markNoticeRead("local-read", "user-a");
  state.mergeReadNoticeIdsFromServer([], "user-a");
  assert.equal(storage.get("read_notice_ids:user-a"), '["local-read"]');
  state.mergeReadNoticeIdsFromServer(["server-read", "server-read"], "user-a");
  assert.equal(storage.get("read_notice_ids:user-a"), '["local-read","server-read"]');
  state.mergeReadNoticeIdsFromServer(["other-user-read"], "user-b");
  assert.equal(storage.get("read_notice_ids:user-b"), '["other-user-read"]');
  assert.equal(storage.get("read_notice_ids:user-a"), '["local-read","server-read"]');
  state.mergeReadNoticeIdsFromServer(["anonymous"], null);
  assert.equal(storage.has("read_notice_ids"), false);
  assert.equal(requests.length, 1, "merging server state must not replay read writes");
});

test("closing a critical popup affects only that account or the anonymous tab", () => {
  const storage = new Map(), writes = [];
  const safe = { getSafeStorageItem: key => storage.get(key) ?? null,
    setSafeStorageItem: (key, value) => { storage.set(key, value); return true; } };
  const state = evaluate("src/lib/notice-read-state.ts", {
    "@/lib/http-client": { requestJSON: async (_, options) => writes.push(options.json.expectedUserId) },
    "@/lib/safe-storage": safe,
  }, { window: { dispatchEvent() {} }, Event });
  let userId, selected;
  const { NoticePopup } = evaluate("src/components/notifications/notice-popup.tsx", {
    react: { ...React, useState: () => [selected, value => { selected = value; }], useEffect: effect => effect() },
    "@/contexts/notices": {
      usePublishedNotices: () => ({ notices: [{ ...notice, priority: "critical", allowPopup: true }] }),
      useNoticeReads: () => ({ userId, ready: true }),
    },
    "next/navigation": {}, "lucide-react": {}, "@/components/ui/button": { Button: empty },
    "@/lib/auth/client-session": {}, "@/lib/notice-read-state": state, "@/lib/safe-storage": safe,
  }, { window: { setTimeout: fn => fn() } });
  const open = id => { userId = id; NoticePopup(); return NoticePopup(); };
  for (const id of ["user-a", "user-b", null]) {
    const popup = open(id);
    assert.ok(popup, "missing popup for " + id);
    popup.props.children.props.children[0].props.onClick();
    assert.equal(open(id), null);
  }
  assert.ok(open("user-c"));
  assert.deepEqual(writes, ["user-a", "user-b"]);
});

function providerHarness(session, read = async userId => ({ noticeIds: ["server-read"], userId })) {
  const slots = [], pendingEffects = [], events = new EventTarget();
  let cursor = 0, tree, noticeTree, pathname = "/", currentUserId, sessions = 0;
  const requests = [], merged = [];
  const render = () => {
    cursor = 0;
    tree = PortalSessionProvider({ children: null });
    noticeTree = NoticeProvider({ children: null });
  };
  const hooks = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!slots[index]) slots[index] = { value: initial };
      return [slots[index].value, value => { slots[index].value = typeof value === "function" ? value(slots[index].value) : value; }];
    },
    useEffect(effect, dependencies) {
      const index = cursor++, previous = slots[index];
      if (!previous || dependencies.some((item, i) => item !== previous.dependencies[i])) {
        previous?.cleanup?.(); slots[index] = { dependencies };
        pendingEffects.push(() => { slots[index].cleanup = effect(); });
      }
    },
  };
  const client = {
    CLIENT_SESSION_EVENT: "session-change",
    invalidateClientSession: () => events.dispatchEvent(new Event("session-change")),
    fetchClientSessionUser: async () => { sessions++; const user = await session(); currentUserId = user?.id; return user; },
  };
  const { PortalSessionProvider, usePortalSession } = evaluate("src/contexts/portal-session.tsx", {
    react: { ...hooks, useContext: () => tree.props.value },
    "next/navigation": { usePathname: () => pathname },
    "@/lib/auth/client-session": client,
  }, { window: events, document: Object.assign(new EventTarget(), { visibilityState: "visible" }) });
  const { NoticeProvider } = evaluate("src/contexts/notices.tsx", {
    react: { ...hooks, useSyncExternalStore: (_, read) => read(), useMemo: compute => compute() },
    "@/contexts/portal-session": { usePortalSession },
    "@/lib/auth/client-session": client,
    "@/lib/notice-read-state": {
      mergeReadNoticeIdsFromServer: (...args) => merged.push(args),
      getReadNoticeSnapshot: id => id ? JSON.stringify([id + "-local"]) : null,
      parseReadNoticeIds: raw => raw ? JSON.parse(raw) : [],
    },
  }, { AbortController, AbortSignal, setTimeout, clearTimeout, console,
    fetch: async url => { requests.push(url); return { ok: true, json: async () => url.startsWith("/api/notices/published") ? { notices: [notice] } : read(currentUserId) }; } });
  render();
  const settle = async () => {
    for (let index = 0; index < 5; index++) { while (pendingEffects.length) pendingEffects.shift()(); await turn(); render(); }
  };
  return { settle, requests, merged, sessions: () => sessions, tree: () => tree, reads: () => noticeTree.props.value,
    navigate: next => { pathname = next; render(); }, invalidate: () => events.dispatchEvent(new Event("session-change")),
    focus: () => events.dispatchEvent(new Event("focus")),
    unmount: () => slots.forEach(slot => slot.cleanup?.()) };
}

test("portal bootstrap reads one session, published list once, and reads only after a confirmed user", async () => {
  for (const user of [null, { id: "user-a", name: "A", role: "student_user" }]) {
    const harness = providerHarness(async () => user);
    await harness.settle();
    assert.equal(harness.sessions(), 1);
    assert.equal(harness.requests.filter(url => url.startsWith("/api/notices/published")).length, 1);
    assert.equal(harness.requests.filter(url => url === "/api/me/notices/read").length, user ? 1 : 0);
    assert.equal(harness.merged.length, user ? 1 : 0);
    harness.unmount();
  }
});

test("navigation and focus keep the navbar stable until revalidation, but an explicit account change clears it", async () => {
  const user = { id: "user-a", name: "A", role: "student_user" };
  let session = user, finish;
  const harness = providerHarness(() => session);
  const state = () => harness.tree().props.value;
  await harness.settle();
  session = new Promise(resolve => { finish = resolve; });
  harness.navigate("/teams");
  await harness.settle();
  assert.equal(state().navbarUser.name, "A");
  harness.focus();
  await harness.settle();
  assert.equal(state().navbarUser.name, "A");
  assert.equal(state().user, null, "private consumers still wait for confirmation");
  assert.equal(harness.reads().readIds.size, 0);
  harness.invalidate();
  await harness.settle();
  assert.equal(state().navbarUser, null, "an explicit reset overrides the server-rendered identity");
  finish(null);
  await harness.settle();
  assert.equal(state().status, "ready");
  assert.equal(state().navbarUser, null);
  session = new Promise(resolve => { finish = resolve; });
  harness.focus();
  await harness.settle();
  assert.equal(state().navbarUser, null, "a confirmed guest keeps the login link");
  finish(null);
  harness.unmount();
});

test("a slow session cannot restore a prior student number after a switch or logout", async () => {
  let finish;
  let session = new Promise(resolve => { finish = resolve; });
  const harness = providerHarness(() => session);
  await harness.settle();
  session = { id: "second", name: "B", studentNo: null };
  harness.invalidate();
  await harness.settle();
  finish({ id: "first", name: "A", studentNo: "Old000001" });
  await harness.settle();
  assert.equal(harness.tree().props.value.user, session);
  session = null;
  harness.invalidate();
  await harness.settle();
  assert.equal(harness.tree().props.value.user, null);
  harness.unmount();
});

test("a late read snapshot is discarded after an identity change", async () => {
  let user = { id: "user-a", name: "A", role: "student_user" }, resolveRead;
  const read = new Promise(resolve => { resolveRead = resolve; });
  const harness = providerHarness(async () => user, async id => id === "user-a" ? read : { userId: id, noticeIds: ["b-only"] });
  await harness.settle();
  user = { ...user, id: "user-b" };
  harness.navigate("/competitions");
  await harness.settle();
  resolveRead({ userId: "user-a", noticeIds: ["a-only"] });
  await harness.settle();
  assert.deepEqual(JSON.parse(JSON.stringify(harness.merged)), [[["b-only"], "user-b"]]);
  assert.deepEqual([...harness.reads().readIds], ["user-b-local"]);
  assert.equal(harness.sessions(), 2);
  harness.unmount();
});

test("concurrent imperative session readers share one request and fresh calls do not reuse settled authorization", async () => {
  let resolve, calls = 0;
  const state = evaluate("src/lib/auth/client-session.ts", {
    "@/lib/http-client": { HttpRequestError: class extends Error {}, requestJSON: () => { calls++; return new Promise(done => { resolve = done; }); } },
  });
  const one = state.fetchClientSessionUser(), two = state.fetchClientSessionUser();
  assert.equal(calls, 1);
  resolve({ user: { id: "first" } });
  assert.equal((await one).id, "first"); assert.equal((await two).id, "first");
  const fresh = state.fetchClientSessionUser();
  assert.equal(calls, 2);
  resolve({ user: { id: "second" } });
  assert.equal((await fresh).id, "second");
  const slow = state.fetchClientSessionUser();
  const finishSlow = resolve;
  const switched = state.fetchClientSessionUser({ fresh: true });
  assert.equal(calls, 4);
  finishSlow({ user: { id: "old", studentNo: "Old000001" } });
  await slow;
  assert.equal(state.fetchClientSessionUser(), switched);
  resolve({ user: { id: "switched", studentNo: null } });
  assert.equal((await switched).studentNo, null);
});

test("competition list uses a single paged request for latest and explicit years", async () => {
  const search = await import("../src/lib/search.ts");
  for (const selected of [undefined, "2025"]) {
    const requests = [];
    const Page = evaluate("src/app/competitions/page.tsx", {
      "@/lib/search": search,
      "@/components/competitions/competition-card": { CompetitionCard: empty },
      "@/components/competitions/competition-filter-bar": { CompetitionFilterBar: empty, CompetitionLoginPrompt: empty },
      "@/components/marketing/portal-layout": block,
      "@/components/shared/empty-state": { EmptyState: empty },
      "@/components/shared/page-header": { PageHeader: empty, PageMain: block },
      "@/lib/competition-status": { publicCompetitionFilterStatuses: ["upcoming", "finished", "registration_open"] },
      ...withData("competitions", { WebApiError: class extends Error {}, readAPI: async url => {
        requests.push(url); return { competitions: [], total: 0, years: [{ year: 2026, total: 1 }, { year: 2025, total: 1 }], resolvedYear: Number(selected ?? 2026), searchCapabilities: { regex: false } };
      } }),
    }, { process: { env: {} }, URLSearchParams }).default;
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve(selected ? { year: selected } : {}) }));
    assert.match(html, /aria-label="比赛分页"/);
    assert.doesNotMatch(html, /下一页|上一页/);
    assert.equal(requests.length, 1);
    const query = new URL(requests[0], "https://example.invalid").searchParams;
    assert.equal(query.get("search"), "1");
    assert.equal(query.get("year"), selected ?? null);
    assert.equal(query.get("defaultYear"), selected ? null : "latest");
  }
});

test("competition list keeps its shell and recovery links for invalid filters and failed reads", async () => {
  let reads = 0;
  class WebApiError extends Error { publicMessage = "暂时无法读取比赛"; }
  const Page = evaluate("src/app/competitions/page.tsx", {
    "@/components/marketing/portal-layout": ({ children }) => React.createElement("div", { "data-portal": true }, children),
    ...withData("competitions", { WebApiError, readAPI: async () => { reads++; throw new WebApiError(); } }),
  }, { process: { env: {} }, URLSearchParams }).default;
  for (const year of ["bad", ["2026", "2025"], "2026"]) {
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ year }) }));
    assert.match(html, /data-portal="true"/);
    assert.match(html, /<main[^>]*\beditorial\b/);
    assert.match(html, /<h1\b[^>]*>比赛列表<\/h1>/);
    assert.match(html, /role="alert"/);
    assert.match(html, /href="\/competitions"[^>]*>重置搜索/);
    if (year === "2026") {
      assert.match(html, /暂时无法读取比赛/);
      assert.match(html, /href="\/competitions\?year=2026"[^>]*>重试搜索/);
    } else assert.doesNotMatch(html, /重试搜索/);
  }
  assert.equal(reads, 1);
});

test("club detail requests only the selected tab page and a single overview", async () => {
  const requests = [];
  const Page = evaluate("src/app/clubs/[slug]/page.tsx", {
    "next/navigation": { notFound: () => { throw Error("not found"); } },
    "next/headers": { cookies: async () => ({ get: () => undefined }), headers: async () => ({ get: () => "zh-CN" }) },
    "@/lib/data/clubs": { clubsData: [{ id: "club-a" }] }, "@/lib/i18n": { normalizeLocale: () => "zh-CN" },
    "@/components/clubs/club-content-tabs": { ClubContentTabs: empty }, "@/components/clubs/club-detail-hero": { ClubDetailHero: empty },
    "@/components/marketing/new-navbar": { NewNavbar: empty }, "@/components/marketing/new-footer": { NewFooter: empty },
    "@/lib/data/club-content": { getClubContentPage: async (...args) => { requests.push(args); return { data: [], contacts: [], counts: {}, pagination: { total: 60, limit: 20, offset: 20 } }; } },
  }).default;
  await Page({ params: Promise.resolve({ slug: "club-a" }), searchParams: Promise.resolve({ type: "activity", page: "2" }) });
  assert.deepEqual(JSON.parse(JSON.stringify(requests)), [["club-a", "activity", 20, 20]]);
});

test("list and detail share the registration destination, override and closed state", async () => {
  const { RegistrationActions } = await import("../src/components/competitions/competition-card.tsx");
  const render = (ctaType, status, extra = {}) => renderToStaticMarkup(React.createElement(RegistrationActions, {
    competition: { id: "c", officialUrl: "https://example.invalid/", ctaType, status, ...extra },
  }));
  const official = render("official_only", "registration_open");
  assert.match(official, /href="\/api\/competitions\/c\/official-link"/);
  assert.match(official, /target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(official, /\/apply/);
  const both = render("official_plus_profile", "registration_open");
  assert.match(both, /\/competitions\/c\/apply/);
  assert.match(both, /查看官网/);
  const internal = render("internal_only", "previous_recording", { ctaLabelOverride: "补交资料" });
  assert.match(internal, /补交资料/);
  assert.doesNotMatch(internal, /official-link/);
  for (const state of ["draft", "upcoming", "in_progress", "finished", "archived"]) {
    const closed = render("internal_only", state);
    assert.match(closed, /disabled/);
    assert.doesNotMatch(closed, /\/apply/);
  }
});

test("public competition body does not wait for identity, while drafts still require it", async () => {
  let authReads = 0, status = "upcoming";
  const materials = {};
  const Page = evaluate("src/app/competitions/[id]/page.tsx", {
    "next/navigation": { notFound: () => { throw Error("not found"); } },
    "lucide-react": { HelpCircle: empty }, "@/lib/web-session": { getOptionalWebSession: () => { authReads++; return new Promise(() => {}); } },
    "@/lib/auth/authorization": { canAccessDashboard: () => false },
    "@/components/competitions/competition-detail-header": { CompetitionDetailHeader: empty },
    "@/components/marketing/portal-footer": { PortalFooter: empty }, "@/components/marketing/portal-navbar": { PortalNavbar: empty },
    "@/components/marketing/section": { Section: block }, "@/components/ui/card": { Card: block, CardContent: block, CardHeader: block, CardTitle: block },
    "@/components/ui/accordion": { Accordion: block, AccordionContent: block, AccordionItem: block, AccordionTrigger: block },
    "@/components/questions/question-summary-card": { QuestionSummaryCard: empty },
    "@/components/competitions/competition-experience-section": { CompetitionExperienceSection: empty },
    "@/components/competitions/competition-hall-of-fame-section": { CompetitionHallOfFameSection: empty },
    "@/lib/data/competitions": { getPublicCompetition: async () => ({ id: "c", status, timeline: [], faqs: [], ...materials }) },
  }).default;
  const outcome = await Promise.race([Page({ params: Promise.resolve({ id: "c" }) }).then(tree => ({ tree })), turn().then(() => null)]);
  assert.ok(outcome); assert.equal(authReads, 0);
  const markup = renderToStaticMarkup(outcome.tree);
  assert.match(markup, /时间安排/);
  assert.match(markup, /暂无公开材料/);
  assert.match(markup, /暂无常见问题/);
  assert.match(markup, /<main[^>]*\beditorial\b/);
  materials.attachments = ["公开.pdf", "其他赛事.pdf", "名称不符.pdf", "旧文件.pdf"];
  materials.attachmentLinks = [
    { id: "a", name: "公开.pdf", href: "/api/portal/competitions/c/attachments/a" },
    { id: "b", name: "其他赛事.pdf", href: "/api/portal/competitions/other/attachments/b" },
    { id: "c", name: "错位.pdf", href: "/api/portal/competitions/c/attachments/c" },
  ];
  const files = renderToStaticMarkup(await Page({ params: Promise.resolve({ id: "c" }) }));
  assert.match(files, /href="\/api\/portal\/competitions\/c\/attachments\/a"/);
  assert.equal(files.match(/未提供下载链接/g)?.length, 3);
  assert.doesNotMatch(files, /attachments\/[bc]"/);
  status = "draft";
  assert.equal(await Promise.race([Page({ params: Promise.resolve({ id: "c" }) }).then(() => "rendered"), turn().then(() => "waiting")]), "waiting");
  assert.equal(authReads, 1);
});

test("registration uses the competition policy even when there are no team creation choices", async () => {
  const competition = { id: "c", title: "合成比赛", registrationMode: "team", status: "registration_open" };
  const detail = {
    enabled: true, isCaptain: true, isMember: true, inWindow: true, profileComplete: true, applications: [],
    team: { id: "t", competitionId: "c", competitionTitle: "合成比赛", name: "合成队", selectedSubTrack: null,
      description: "", recruitmentText: "", capacity: 2, memberCount: 2, status: "closed", version: 1, createdAt: "2026-12-20" },
    members: [{ id: "a", name: "甲", role: "captain" }, { id: "b", name: "乙", role: "member" }],
  };
  const Page = evaluate("src/app/competitions/[id]/apply/page.tsx", {
    "@/lib/web-session": { getWebSession: async () => ({ user: { id: "captain" } }) },
    "@/lib/data/competitions": { getRegistrationCompetition: async () => competition },
    ...withData("teams", { readOptionalAPI: async path => { assert.equal(path, "/api/teams/t"); return detail; } }),
    "@/components/teams/verified-team-application-form": { VerifiedTeamApplicationForm: () => "已确认队伍报名表" },
    "@/components/competitions/application-form": { ApplicationForm: ({ userId }) => {
      assert.equal(userId, "captain");
      return "普通报名表";
    } },
    "@/components/marketing/portal-navbar": { PortalNavbar: empty },
    "@/components/marketing/portal-footer": { PortalFooter: empty },
    "@/components/marketing/section": { Section: block },
  }).default;
  const render = async (searchParams = {}) => renderToStaticMarkup(await Page({ params: { id: "c" }, searchParams }));
  competition.teamRegistration = "required";
  assert.match(await render(), /须使用已确认队伍/);
  assert.match(await render({ teamId: "t" }), /已确认队伍报名表/);
  competition.teamRegistration = "closed";
  for (const status of ["registration_open", "previous_recording"]) {
    competition.status = status;
    assert.match(await render(), /报名未开放/);
    assert.doesNotMatch(await render(), /普通报名表/);
  }
  competition.teamRegistration = "manual";
  assert.match(await render(), /普通报名表/);
  competition.status = "registration_open";
  assert.match(await render({ teamId: "t" }), /已确认队伍报名表/);
  detail.minTeamSize = competition.minTeamSize = 3;
  assert.doesNotMatch(await render({ teamId: "t" }), /已确认队伍报名表/);
  detail.minTeamSize = competition.minTeamSize = 1;
  detail.team.memberCount = 1;
  detail.members.pop();
  assert.match(await render({ teamId: "t" }), /已确认队伍报名表/);
  detail.isCaptain = false;
  assert.match(await render({ teamId: "t" }), /仅队长/);
  competition.registrationMode = "individual";
  assert.match(await render(), /普通报名表/);
});

test("competition and notice editors cancel old details and serialize writes before the next render", async () => {
  for (const section of ["competitions", "notices"]) {
    const requests = [];
    let reloads = 0;
    const dependencies = {
      react: { useState: value => [value, () => {}], useRef: current => ({ current }), useEffect: fn => fn() },
      "next/dynamic": () => empty,
      "@/lib/i18n/client": { confirmI18n: () => true, useI18nText: () => ({ tt: value => value }) },
      "@/lib/i18n/toast": { toast: { success() {}, error: assert.fail } },
      "@/hooks/use-json-resource": { useJSONResource: url => {
        if (section === "competitions") assert.match(url, /page=1&pageSize=20&keyword=/);
        return { reload: () => reloads++ };
      } },
      "@/contexts/portal-session": { usePortalSession: () => ({ user: { id: "owner" }, status: "ready" }) },
      "@/lib/http-client": { isAbortError: () => false, requestJSON: (url, options) =>
        new Promise(resolve => requests.push({ url, options, resolve })) },
    };
    dependencies["@/hooks/use-editor-requests"] = evaluate("src/hooks/use-editor-requests.ts", dependencies, { AbortController });
    const { default: Page } = evaluate("src/app/(dashboard)/admin/" + section + "/page.tsx", dependencies, { AbortController });
    const table = Page().props.children.props.children.find(item => item?.props?.columns);
    const row = { original: { id: "test", title: "合成记录" } };
    const [edit, remove] = table.props.columns.find(c => c.id === "actions").cell({ row }).props.children;
    edit.props.onClick();
    remove.props.onClick();
    remove.props.onClick();
    edit.props.onClick();
    assert.equal(requests.length, 2);
    assert.equal(requests[0].options.signal.aborted, true);
    assert.equal(requests[1].options.method, "DELETE");
    requests[0].resolve({});
    requests[1].resolve();
    await turn();
    assert.equal(reloads, 1);
    edit.props.onClick();
    assert.equal(requests.length, 3);
  }
});

test("failed writes unlock the editor and unmounted editors ignore late success", async () => {
  let unmount, finish;
  const { useEditorRequests } = evaluate("src/hooks/use-editor-requests.ts", {
    react: { useState: initial => [initial, () => {}], useRef: current => ({ current }), useEffect: fn => { unmount = fn(); } },
    "@/lib/i18n/toast": { toast: { error: assert.fail } },
    "@/lib/http-client": {},
  });
  const editor = useEditorRequests(() => assert.fail("unexpected list refresh"));
  await assert.rejects(editor.write(async () => { throw new Error("failed"); }), /failed/);
  assert.equal(editor.busy(), false);
  const pending = editor.write(() => new Promise(resolve => { finish = resolve; }));
  assert.equal(await editor.write(() => assert.fail("duplicate write")), false);
  unmount();
  finish();
  assert.equal(await pending, false);
});

test("resource refresh drops inaccessible rows but keeps a transient failure retryable", async () => {
  class HttpRequestError extends Error { constructor(status) { super("failed"); this.status = status; } }
  for (const status of [401, 403, 404, 503]) {
    let result, failure;
    const { useJSONResource } = evaluate("src/hooks/use-json-resource.ts", {
      react: { useState: initial => initial === 0 ? [0, () => {}] : [result, value => {
        result = typeof value === "function" ? value(result) : value;
      }], useCallback: fn => fn, useEffect: fn => fn() },
      "@/lib/http-client": { HttpRequestError, requestJSON: async () => {
        if (failure) throw failure;
        return { canManageGlobal: true };
      } },
    }, { AbortController, Error });
    const Resource = () => useJSONResource("/api/admin/notices", value => value);
    Resource(); await turn();
    assert.equal(result.data.canManageGlobal, true);
    failure = new HttpRequestError(status);
    Resource(); await turn();
    assert.equal(result.error, "failed");
    assert.equal(result.data?.canManageGlobal, status === 503 ? true : undefined);
  }
});

test("team filters submit the native GET fields and preserve the query across pages", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const Page = evaluate("src/app/teams/page.tsx", {
    ...withData("teams", { WebApiError: class extends Error {}, readAPI: async url =>
      url.endsWith("/competition-options") ? { items: [{ id, title: "合成比赛", subTracks: ["建模"], maxTeamSize: 3, advisorsRequired: false, maxAdvisors: 2 }], enabled: true }
        : { items: [], total: 48, page: 2, pageSize: 20, enabled: true } }),
  }, { URLSearchParams }).default;
  const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({
    competitionId: id, selectedSubTrack: "建模", recruiting: "1", page: "2",
  }) }));
  assert.match(html, /<form\b(?=[^>]*method="GET")(?=[^>]*action="\/teams")/i);
  assert.match(html, /<select\b[^>]*name="competitionId"/);
  assert.match(html, /<option[^>]*selected=""[^>]*>合成比赛/);
  assert.match(html, /<input[^>]*name="selectedSubTrack"[^>]*value="建模"/);
  assert.doesNotMatch(html, /name="recruiting"|仅看招募中|管理员复审/);
  for (const page of [1, 3]) {
    assert.ok(html.includes(`href="/teams?competitionId=${id}&amp;selectedSubTrack=${encodeURIComponent("建模")}&amp;page=${page}"`));
  }
});

test("team review keeps stale records visible but disables approval during reload, errors and read-only mode", () => {
  const data = {
    items: [{ id: "application-1", teamId: "team-1", teamName: "合成队伍", competitionTitle: "合成比赛",
      applicantName: "合成申请人", status: "pending_admin_review", createdAt: "2026-12-10T01:00:00Z" }],
    total: 41, page: 2, pageSize: 20, enabled: true,
  };
  let resource;
  const { PersonalApplicationQueue } = evaluate("src/components/teams/team-workspace.tsx", {
    "@/hooks/use-json-resource": { useJSONResource: path => path.startsWith("/api/me/team-applications?role=leader") ? resource : {} },
    "@/hooks/use-team-command": { useTeamCommand: () => ({ pending: false }) },
  }, { URLSearchParams });
  for (const state of [{}, { loading: true }, { error: "读取失败" }, { data: { ...data, enabled: false } }]) {
    resource = { data, ...state };
    const html = renderToStaticMarkup(React.createElement(PersonalApplicationQueue, { mode: "leader", refreshWorkspace() {} }));
    assert.match(html, /合成申请人/);
    const approve = html.match(/<button\b[^>]*>确认加入队伍<\/button>/)?.[0];
    assert.ok(approve);
    assert.equal(approve.includes(' disabled=""'), Boolean(resource.loading || resource.error || !resource.data.enabled));
    for (const label of ["上一页", "下一页"]) {
      const button = html.match(new RegExp(`<button\\b[^>]*>${label}</button>`))?.[0];
      assert.ok(button);
      assert.equal(button.includes(' disabled=""'), Boolean(resource.loading));
    }
  }
});

test("personal and review lists use the same application labels and reject unknown states", async () => {
  const { ApplicationStatusBadge } = await import("../src/components/competitions/application-status-timeline.tsx");
  const { APPLICATION_STATUS_LABEL } = await import("../src/lib/admin-applications.ts");
  const render = status => renderToStaticMarkup(React.createElement(ApplicationStatusBadge, { status }));
  for (const [state, label] of Object.entries(APPLICATION_STATUS_LABEL)) assert.ok(render(state).includes(label));
  assert.match(render("published"), /未知状态/);
  assert.match(render("constructor"), /未知状态/);
});

test("reading layout keeps Markdown tables, long code and safe links separate from sanitized HTML", async () => {
  const { MarkdownContent } = await import("../src/components/questions/markdown-content.tsx");
  const { RichTextContent } = await import("../src/components/shared/rich-text-content.tsx");
  const { sanitizeRichTextHtml } = await import("../src/lib/security/html-sanitize.ts");
  const content = "# 标题\n\n|列|值|\n|---|---|\n|甲|乙|\n\n~~~\n" + "x".repeat(200) + "\n~~~\n\n[链接](javascript:alert(1))\n\n<script>bad()</script>";
  const html = renderToStaticMarkup(React.createElement(MarkdownContent, { content }));
  assert.match(html, /<h2>标题/);
  assert.match(html, /<table tabindex="0"/i);
  assert.match(html, /<pre tabindex="0"/i);
  assert.doesNotMatch(html, /<script|href="javascript:/i);
  const render = (body, reading) => renderToStaticMarkup(React.createElement(RichTextContent, { html: sanitizeRichTextHtml(body), reading }));
  const rich = render('<p onclick="bad()">正文</p><script>bad()</script>', true);
  assert.match(rich, /reading-content/);
  assert.doesNotMatch(rich, /onclick|<script/);
  assert.match(render("", true), /暂无正文/);
  assert.equal(render("", false), "");
});
