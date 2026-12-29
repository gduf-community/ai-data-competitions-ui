import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as awardGallery from "../src/lib/award-gallery";
import type { AwardCompetitionCertificates, AwardUserCertificates } from "../src/lib/contracts/award-gallery";
import { permittedBrowserRequest } from "../src/lib/web-transport";
import { Button } from "../src/components/ui/button";
import { buildAwardPictureSources } from "../src/components/marketing/certificate-card";
import { AwardCompetition } from "../src/components/marketing/award-gallery/competition";
import { AwardOverview } from "../src/components/marketing/award-gallery/overview";
import { AwardYear } from "../src/components/marketing/award-gallery/year";
import { UserAwardGallery, userAwardsHref } from "../src/components/marketing/award-gallery/user";

const { galleryHref, awardCompetitionCertificatesSchema, awardYearSummariesSchema, permittedAwardGalleryServerRead } = awardGallery;

const require = createRequire(import.meta.url);
const competitionId = "11111111-1111-4111-8111-111111111111";
const summary = { competitionId, competitionTitle: "合成比赛完整名称", certificateCount: 200 };
const page: AwardCompetitionCertificates = { ...summary, year: 2030, levels: [{ level: "一等奖", certificateCount: 200 }],
  awards: [{ id: competitionId, userName: "合成上传者", memberNames: ["合成成员甲", "合成成员乙"], competitionTitle: "历史名称", awardLevel: "一等奖", level: "一等奖", imageUrl: "/api/portal/assets?fixture=1" }],
  page: { limit: 24, nextCursor: "next", previousCursor: "previous" } };
function evaluate(file: string, dependencies: Record<string, unknown>, globals: Record<string, unknown> = {}) {
  const sandboxModule = { exports: {} };
  const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { ...globals, module: sandboxModule, exports: sandboxModule.exports, URLSearchParams, Map, Set, Number, Error,
    require: (name: string) => name in dependencies ? dependencies[name] : require(name) });
  return sandboxModule.exports;
}
const link = ({ children, href }: { children: React.ReactNode; href: string; prefetch?: boolean }) => React.createElement("a", { href }, children);

test("year links are canonical and cursor state is URL encoded", () => {
  assert.equal(galleryHref({}), "/awards");
  assert.equal(galleryHref({ year: 2030 }), "/awards/year/2030");
  assert.equal(galleryHref({ year: 2030, competition: competitionId, cursor: "a+b/=" }), `/awards/year/2030/${competitionId}?cursor=a%2Bb%2F%3D`);
  assert.equal(galleryHref({ year: 2030, competition: competitionId, page: 1 }), `/awards/year/2030/${competitionId}`);
  assert.equal(galleryHref({ year: 2030, competition: competitionId, page: 4 }), `/awards/year/2030/${competitionId}?page=4`);
  assert.throws(() => galleryHref({ year: 2030, competition: competitionId, page: 0 }));
  assert.throws(() => galleryHref({ year: 2030, competition: competitionId, page: 2, cursor: "a" }));
  assert.throws(() => galleryHref({ competition: competitionId }));
  assert.equal(galleryHref({ year: 2030, competition: competitionId, excludeLevels: ["一等奖"] }), `/awards/year/2030/${competitionId}?excludeLevels=${encodeURIComponent("一等奖")}`);
  assert.throws(() => galleryHref({ year: 2030, competition: competitionId, levels: ["一等奖"], excludeLevels: ["二等奖"] }));
  assert.doesNotThrow(() => galleryHref({ year: 2030, competition: competitionId, excludeLevels: Array.from({ length: 100 }, (_, index) => `等级${index}`) }));
  assert.throws(() => galleryHref({ year: 2030, competition: competitionId, excludeLevels: Array.from({ length: 101 }, (_, index) => `等级${index}`) }));
});
test("public schemas strip private fields and reject oversized certificate pages", () => {
  const parsed = awardCompetitionCertificatesSchema.parse({ ...page, email: "private-marker", awards: [{ ...page.awards[0], studentNo: "private-marker" }] });
  assert.doesNotMatch(JSON.stringify(parsed), /private-marker/);
  assert.throws(() => awardCompetitionCertificatesSchema.parse({ ...page, awards: Array(25).fill(page.awards[0]) }));
  assert.doesNotThrow(() => awardCompetitionCertificatesSchema.parse({ ...page, page: { ...page.page, nextCursor: "a".repeat(1536) } }));
  assert.throws(() => awardCompetitionCertificatesSchema.parse({ ...page, page: { ...page.page, nextCursor: "a".repeat(1537) } }));
  const a = awardYearSummariesSchema.parse({ totals: { yearCount: 0, competitionCount: 0, certificateCount: 0 }, years: [], awards: [page.awards[0]] });
  assert.ok(!("awards" in a));
});
test("A/B render aggregates without certificate images or selection instructions", () => {
  const overview = renderToStaticMarkup(React.createElement(AwardOverview, { data: { totals: { yearCount: 1, competitionCount: 1, certificateCount: 200 }, years: [{ year: 2030, competitionCount: 1, certificateCount: 200, competitions: [summary] }] } }));
  const year = renderToStaticMarkup(React.createElement(AwardYear, { data: { year: 2030, competitionCount: 1, certificateCount: 200, competitions: [{ ...summary, levels: page.levels }] } }));
  for (const html of [overview, year]) { assert.doesNotMatch(html, /<img|选择年份后查看|选择比赛后查看/); assert.match(html, /当前所在/); }
  assert.match(year, /2030年获奖比赛/); assert.match(year, /aria-current="page"/);
});
test("overview year directory ascends, scrolls without hashes and marks the current year", () => {
  const otherId = "55555555-5555-4555-8555-555555555555";
  const other = { ...summary, competitionId: otherId, competitionTitle: "合成另一比赛" };
  const html = renderToStaticMarkup(React.createElement(AwardOverview, { data: {
    totals: { yearCount: 2, competitionCount: 3, certificateCount: 600 },
    years: [
      { year: 2030, competitionCount: 2, certificateCount: 400, competitions: [summary, other] },
      { year: 2029, competitionCount: 1, certificateCount: 200, competitions: [{ ...summary, competitionId: "66666666-6666-4666-8666-666666666666" }] },
    ],
  } }));
  assert.match(html, /aria-label="获奖年份目录"/);
  assert.match(html, /<button\b[^>]*\btype="button"/);
  assert.doesNotMatch(html, /href="#award-year-/);
  assert.match(html, /id="award-year-2030"/);
  assert.match(html, /id="award-year-2029"/);
  assert.ok(html.indexOf("2029年") < html.indexOf("2030年"), "directory years must ascend");
  assert.ok(html.indexOf('id="award-year-2029"') < html.indexOf('id="award-year-2030"'), "year sections must ascend");
  assert.equal((html.match(/aria-current="location"/g) ?? []).length, 1);
  const firstButton = html.slice(html.indexOf("<button"), html.indexOf("</button>"));
  assert.match(firstButton, /aria-current="location"/);
  assert.match(firstButton, /2029年/);
  assert.doesNotMatch(html, /获奖比赛分类目录|创新创业/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(AwardOverview, { data: { totals: { yearCount: 0, competitionCount: 0, certificateCount: 0 }, years: [] } })), /获奖年份目录/);
});
test("C renders full-event totals, current-page counts, verified members and reversible links", () => {
  const html = renderToStaticMarkup(React.createElement(AwardCompetition, { data: page }));
  assert.match(html, /200份/); assert.match(html, /本页1份/);
  assert.match(html, /合成成员甲、合成成员乙/); assert.doesNotMatch(html, />合成上传者</);
  assert.match(html, /cursor=previous/); assert.match(html, /cursor=next/); assert.match(html, /年度总览/);
  assert.match(html, new RegExp(`/awards/${competitionId}`));
});
test("numbered pagination shows a window, the current page and a jump form", () => {
  const html = renderToStaticMarkup(React.createElement(AwardCompetition, { data: {
    ...page, certificateCount: 336,
    page: { limit: 24, nextCursor: "next", previousCursor: "previous", pageNumber: 4, pageCount: 14 },
  } }));
  const base = `/awards/year/2030/${competitionId}`;
  assert.match(html, /aria-label="获奖证书分页"/);
  assert.match(html, new RegExp(`href="${base}\\?page=3"`));
  assert.match(html, new RegExp(`href="${base}\\?page=5"`));
  assert.match(html, new RegExp(`href="${base}\\?page=14"`));
  assert.match(html, /上一页/); assert.match(html, /下一页/);
  assert.match(html, />4\/14页</);
  assert.match(html, /aria-current="page"[^>]*>4</);
  assert.match(html, /…/);
  assert.match(html, new RegExp(`action="${base}"`));
  assert.match(html, /name="page"/); assert.match(html, /max="14"/);
  assert.doesNotMatch(html, /cursor=/);
});
test("level buttons toggle multi-select filters and keep them while paging", () => {
  const base = `/awards/year/2030/${competitionId}`;
  const data: AwardCompetitionCertificates = {
    ...page, certificateCount: 260,
    levels: [{ level: "一等奖", certificateCount: 200 }, { level: "二等奖", certificateCount: 50 }, { level: "三等奖", certificateCount: 10 }],
    page: { limit: 24, nextCursor: null, previousCursor: null, pageNumber: 2, pageCount: 9 },
  };
  const filtered = renderToStaticMarkup(React.createElement(AwardCompetition, { data, selectedLevels: ["一等奖", "二等奖"] }))
    .replace(/<!-- -->/g, "");
  const third = encodeURIComponent("三等奖");
  const first = encodeURIComponent("一等奖");
  assert.match(filtered, /aria-label="按奖项等级筛选"/);
  assert.match(filtered, /aria-current="true"[^>]*>一等奖/);
  assert.match(filtered, /当前筛选<span[^>]*>250份/);
  assert.match(filtered, /2\/9页/);
  // Two of three selected is smaller as an exclusion; removing one leaves an inclusion.
  assert.match(filtered, new RegExp(`href="${base}\\?excludeLevels=${third}"`));
  assert.match(filtered, new RegExp(`href="${base}\\?page=3&amp;excludeLevels=${third}"`));
  assert.match(filtered, new RegExp(`href="${base}\\?levels=${first}"`));
  assert.match(filtered, /name="excludeLevels" value="三等奖"/);
  assert.doesNotMatch(filtered, /name="levels"/);
  const all = renderToStaticMarkup(React.createElement(AwardCompetition, { data }));
  assert.doesNotMatch(all, /当前筛选/);
  // Paging and the jump form stay unfiltered while every level is selected; only a pill's own toggle links carry `levels`.
  assert.match(all, new RegExp(`href="${base}\\?page=3"`));
  assert.doesNotMatch(all, /[?&]page=\d+&amp;levels=/);
  assert.doesNotMatch(all, /name="levels"/);
  assert.equal((all.match(/aria-current="true"/g) ?? []).length, 3);
});
test("more than 30 custom levels close over include/exclude without SSR throw", () => {
  const base = `/awards/year/2030/${competitionId}`;
  const levels = Array.from({ length: 32 }, (_, index) => ({ level: `自定义等级${index + 1}`, certificateCount: 1 }));
  const data: AwardCompetitionCertificates = {
    ...page, certificateCount: 32, levels,
    awards: [{ ...page.awards[0], level: levels[0].level }],
    page: { limit: 24, nextCursor: null, previousCursor: null, pageNumber: 1, pageCount: 2 },
  };
  const html = renderToStaticMarkup(React.createElement(AwardCompetition, { data })).replace(/<!-- -->/g, "");
  assert.equal((html.match(/aria-current="true"/g) ?? []).length, 32);
  // Deselecting one of 32 is expressible as a single exclusion rather than 31 includes.
  assert.match(html, new RegExp(`href="${base}\\?excludeLevels=${encodeURIComponent("自定义等级1")}"`));
  const excluded = renderToStaticMarkup(React.createElement(AwardCompetition, { data, excludedLevels: ["自定义等级1"] }))
    .replace(/<!-- -->/g, "");
  assert.equal((excluded.match(/aria-current="true"/g) ?? []).length, 31);
  assert.match(excluded, /当前筛选<span[^>]*>31份/);
  assert.match(excluded, /name="excludeLevels" value="自定义等级1"/);
  assert.match(excluded, new RegExp(`href="${base}\\?page=2&amp;excludeLevels=${encodeURIComponent("自定义等级1")}"`));
});
test("C preserves the API order when a level appears in multiple runs", () => {
  const awards = [
    { ...page.awards[0], id: "33333333-3333-4333-8333-333333333333", level: "二等奖" },
    page.awards[0],
    { ...page.awards[0], id: "44444444-4444-4444-8444-444444444444", level: "二等奖" },
  ];
  const html = renderToStaticMarkup(React.createElement(AwardCompetition, { data: { ...page, awards } }));
  const certificateLinks = [...html.matchAll(/href="\/awards\/([0-9a-f-]+)"/g)].map(match => match[1]);
  assert.deepEqual(certificateLinks, awards.map(award => award.id));
});

test("both galleries preserve selected levels, canonical filters, paging and certificate order", () => {
  const levels = ["一等奖", "二等奖", "三等奖"];
  const awards = [page.awards[0], { ...page.awards[0], id: "33333333-3333-4333-8333-333333333333", level: "二等奖" },
    { ...page.awards[0], id: "44444444-4444-4444-8444-444444444444" }];
  const data: AwardUserCertificates = { userId: competitionId, userName: "合成个人", certificateCount: 60,
    filteredCertificateCount: 60, levels: levels.map((level, index) => ({ level, certificateCount: (index + 1) * 10 })),
    awards, page: { limit: 24, pageNumber: 2, pageCount: 9 } };
  const surfaces = [
    { base: `/awards/year/2030/${competitionId}`, render: (filters: { selectedLevels?: string[]; excludedLevels?: string[] }) =>
      renderToStaticMarkup(React.createElement(AwardCompetition, { data: { ...page, ...data, year: 2030, competitionId,
        competitionTitle: "合成比赛", page: { ...data.page, nextCursor: null, previousCursor: null } }, ...filters })) },
    { base: `/profile/${competitionId}/awards`, render: (filters: { selectedLevels?: string[]; excludedLevels?: string[] }) =>
      renderToStaticMarkup(React.createElement(UserAwardGallery, { data, ...filters })) },
  ];
  const cases: [{ selectedLevels?: string[]; excludedLevels?: string[] }, string[], string[]][] = [
    [{}, levels, []],
    [{ selectedLevels: [] }, levels, []],
    [{ selectedLevels: ["二等奖", "一等奖", "二等奖"] }, levels.slice(0, 2), ["三等奖"]],
    [{ excludedLevels: ["三等奖"] }, levels.slice(0, 2), ["三等奖"]],
    [{ selectedLevels: ["不存在"] }, [], levels],
    [{ excludedLevels: levels }, [], levels],
    [{ selectedLevels: ["一等奖"], excludedLevels: ["一等奖"] }, ["一等奖"], []],
  ];
  for (const surface of surfaces) for (const [filters, selected, active] of cases) {
    const html = surface.render(filters).replace(/<!-- -->/g, "");
    const pills = html.slice(html.indexOf('<ul aria-label="按奖项等级筛选"'), html.indexOf("</ul>"));
    const enabled = [...pills.matchAll(/<a\b[^>]*aria-current="true"[^>]*title="取消筛选([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(enabled, selected);
    const query = selected.length === 1 ? `levels=${encodeURIComponent("一等奖")}`
      : active.map(level => `excludeLevels=${encodeURIComponent(level)}`).join("&amp;");
    assert.ok(html.includes(`href="${surface.base}?page=3${query ? `&amp;${query}` : ""}"`));
    const links = [...html.matchAll(/href="\/awards\/([0-9a-f-]+)"/g)].map(match => match[1]);
    assert.deepEqual(links, awards.map(award => award.id));
    const firstToggle = selected.includes("一等奖") ? selected.filter(level => level !== "一等奖") : ["一等奖"];
    const toggle = firstToggle.length === 2 ? `excludeLevels=${encodeURIComponent("一等奖")}`
      : firstToggle.map(level => `levels=${encodeURIComponent(level)}`).join("&amp;");
    const emptyToggle = levels.map(level => `excludeLevels=${encodeURIComponent(level)}`).join("&amp;");
    assert.ok(pills.includes(`href="${surface.base}?${toggle || emptyToggle}"`));
  }
  assert.equal(userAwardsHref("synthetic/id", { page: 1 }), "/profile/synthetic%2Fid/awards");
  assert.equal(userAwardsHref(competitionId, { page: 2, levels: [" A ", "A"], excludeLevels: ["B"] }),
    `/profile/${competitionId}/awards?page=2&levels=+A+&levels=A&excludeLevels=B`);
});

test("both galleries preserve bounded include/exclude fallbacks without losing their rendered selection", () => {
  for (const size of [100, 101, 202]) {
    const levels = Array.from({ length: size }, (_, index) => `等级${index}`);
    const selected = size === 202 ? levels.slice(0, 101) : ["不存在"];
    const data: AwardUserCertificates = { userId: competitionId, userName: "合成人物", certificateCount: size,
      filteredCertificateCount: 0, levels: levels.map(level => ({ level, certificateCount: 1 })), awards: [],
      page: { limit: 24, pageNumber: 2, pageCount: 9 } };
    const renders = [
      { base: `/awards/year/2030/${competitionId}`, html: renderToStaticMarkup(React.createElement(AwardCompetition, {
        data: { ...page, ...data, page: { ...data.page, nextCursor: null, previousCursor: null } }, selectedLevels: selected })) },
      { base: `/profile/${competitionId}/awards`, html: renderToStaticMarkup(React.createElement(UserAwardGallery, { data, selectedLevels: selected })) },
    ];
    for (const { base, html } of renders) {
      assert.equal((html.match(/aria-current="true"/g) ?? []).length, size === 202 ? 101 : 0);
      const form = html.slice(html.indexOf("<form"), html.indexOf("</form>"));
      assert.equal((form.match(/name="excludeLevels"/g) ?? []).length, size === 100 ? 100 : 0);
      assert.doesNotMatch(form, /name="levels"/);
      if (size > 100) assert.ok(html.includes(`href="${base}?page=3"`));
      const pills = html.slice(html.indexOf('<ul aria-label="按奖项等级筛选"'), html.indexOf("</ul>"));
      const first = [...pills.matchAll(/href="([^"]+)"/g)][0][1].replace(/&amp;/g, "&");
      const selection = new URL(first, "https://synthetic.invalid").searchParams;
      assert.deepEqual(selection.getAll("levels"), size === 202 ? levels.slice(1, 101) : [levels[0]]);
      assert.deepEqual(selection.getAll("excludeLevels"), []);
    }
  }
});

test("both real gallery pages preserve URL parsing, limits and rejection before data reads", async () => {
  type Query = { page?: string | string[]; levels?: string | string[]; excludeLevels?: string | string[]; cursor?: string | string[] };
  type Page = (props: { params: Promise<Record<string, string>>; searchParams: Promise<Query> }) => Promise<React.ReactElement>;
  const notFound = new Error("synthetic not found");
  const calls: unknown[][] = [];
  const data = { ...page, page: { ...page.page, pageNumber: 1, pageCount: 10000 } };
  const dependencies = {
    "next/navigation": { notFound: () => { throw notFound; } },
    "@/lib/award-gallery": awardGallery,
    "@/lib/contracts/award-gallery": require("../src/lib/contracts/award-gallery"),
    "@/lib/data/honors": { listAwardsByCompetition: async (...args: unknown[]) => { calls.push(args); return data; },
      listAwardsForUser: async (...args: unknown[]) => { calls.push(args); return { ...data, userId: competitionId }; } },
    "@/lib/web-api": { WebApiError: Error },
    "@/components/marketing/award-gallery/competition": { AwardCompetition },
    "@/components/marketing/award-gallery/search": { honorSearch: async () => ({ active: false }) },
    "@/components/marketing/award-gallery/user": { UserAwardGallery },
  };
  const routes: [string, typeof AwardCompetition | typeof UserAwardGallery, (string | number)[], Record<string, string>][] = [
    ["src/app/awards/year/[year]/[competitionId]/page.tsx", AwardCompetition, [2030, competitionId], { year: "2030", competitionId }],
    ["src/app/profile/[id]/awards/page.tsx", UserAwardGallery, [competitionId], { id: competitionId }],
  ];
  for (const [file, component, prefix, params] of routes) {
    const Page = (evaluate(file, dependencies) as { default: Page }).default;
    const valid: [Query, { page: number; levels?: string[]; excludeLevels?: string[] }][] = [
      [{}, { page: 1 }], [{ page: "10000" }, { page: 10000 }],
      [{ levels: [" 一等奖 ", "二等奖", "一等奖"] }, { page: 1, levels: ["一等奖", "二等奖"] }],
      [{ excludeLevels: [" 三等奖 ", "三等奖"] }, { page: 1, excludeLevels: ["三等奖"] }],
      [{ levels: [] }, { page: 1 }],
      [{ levels: Array(100).fill("一等奖") }, { page: 1, levels: ["一等奖"] }],
      [{ levels: "😀".repeat(120) }, { page: 1, levels: ["😀".repeat(120)] }],
    ];
    for (const [query, expected] of valid) {
      calls.length = 0;
      const result = await Page({ params: Promise.resolve(params), searchParams: Promise.resolve(query) });
      assert.equal(result.type, component);
      assert.deepEqual(JSON.parse(JSON.stringify(calls)), [[...prefix, expected]]);
    }
    const invalid: Query[] = [
      ...["", "0", "01", "10001", "1.0", "-1", "1e2"].map(page => ({ page })),
      { page: ["1"] }, { page: ["1", "2"] }, { levels: " " }, { levels: "a\0b" },
      { levels: "😀".repeat(121) }, { excludeLevels: " " }, { excludeLevels: "a\0b" },
      { excludeLevels: "😀".repeat(121) }, { levels: Array(101).fill("一等奖") },
      { excludeLevels: Array(101).fill("一等奖") }, { levels: ["一等奖"], excludeLevels: ["二等奖"] },
    ];
    for (const query of invalid) {
      calls.length = 0;
      await assert.rejects(Page({ params: Promise.resolve(params), searchParams: Promise.resolve(query) }), error => error === notFound);
      assert.deepEqual(calls, []);
    }
  }
  const CompetitionPage = (evaluate("src/app/awards/year/[year]/[competitionId]/page.tsx", dependencies) as { default: Page }).default;
  calls.length = 0;
  await CompetitionPage({ params: Promise.resolve({ year: "2030", competitionId }), searchParams: Promise.resolve({ cursor: "old_-cursor" }) });
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [[2030, competitionId, { cursor: "old_-cursor" }]]);
  for (const query of [{ cursor: "" }, { cursor: ["old"] }, { cursor: "old", page: "1" }]) {
    calls.length = 0;
    await assert.rejects(CompetitionPage({ params: Promise.resolve({ year: "2030", competitionId }), searchParams: Promise.resolve(query) }), error => error === notFound);
    assert.deepEqual(calls, []);
  }
});
test("new public server reads remain precise and are not browser capabilities", () => {
  for (const path of ["/api/awards/years", "/api/awards/years/2030", `/api/awards/years/2030/${competitionId}?cursor=x`]) {
    assert.equal(permittedAwardGalleryServerRead(path), true);
    assert.equal(permittedBrowserRequest(new Request("http://localhost:3000" + path), { api: new URL("http://localhost:3001"), web: new URL("http://localhost:3000"), business: false, serviceToken: "a".repeat(64), clientIpHeader: undefined }), false);
  }
  for (const path of ["/api/awards/years/2030/private", `/api/awards/years/2030/${competitionId}/members`, "/api/awards/years/no-year"]) assert.equal(permittedAwardGalleryServerRead(path), false);
});

test("data error retry refreshes server data before resetting its boundary", () => {
  const actions: string[] = [];
  const { PageLoadError } = evaluate("src/components/shared/page-load-error.tsx", {
    react: { useTransition: () => [false, (callback: () => void) => callback()] },
    "next/navigation": { useRouter: () => ({ refresh: () => actions.push("refresh") }) },
  }) as { PageLoadError: (props: { reset: () => void }) => React.ReactElement };
  function clickRetry(node: React.ReactNode): boolean {
    if (!React.isValidElement<{ children?: React.ReactNode; onClick?: () => void }>(node)) return false;
    if (node.type === PageLoadError) return clickRetry(PageLoadError(node.props as { reset: () => void }));
    if (node.type === Button && node.props.onClick) { node.props.onClick(); return true; }
    return React.Children.toArray(node.props.children).some(clickRetry);
  }
  for (const file of ["awards", "hall-of-fame", "profile/[id]", "me/achievements"]) {
    const ErrorPage = (evaluate(`src/app/${file}/error.tsx`, {
      "@/components/shared/page-load-error": { PageLoadError },
      "next/link": link,
    }) as { default: (props: { reset: () => void }) => React.ReactElement }).default;
    actions.length = 0;
    assert.equal(clickRetry(ErrorPage({ reset: () => actions.push("reset") })), true, file);
    assert.deepEqual(actions, ["refresh", "reset"], file);
  }
});

test("overview keeps zero counts visible and does not sum repeated competitions across years", () => {
  const empty = renderToStaticMarkup(React.createElement(AwardOverview, { data: {
    totals: { yearCount: 0, competitionCount: 0, certificateCount: 0 }, years: [],
  } }));
  assert.match(empty, /aria-label="累计成果速览"/);
  for (const unit of ["份", "项", "年"]) assert.ok(empty.includes(`aria-label="0${unit}"`));
  assert.match(empty, /暂无已通过审核的获奖证书/);
  assert.doesNotMatch(empty, /获奖年份目录|<img\b/);
  const otherId = "22222222-2222-4222-8222-222222222222";
  const entry = { competitionId, competitionTitle: "同名合成赛事", certificateCount: 2 };
  const html = renderToStaticMarkup(React.createElement(AwardOverview, { data: {
    totals: { yearCount: 2, competitionCount: 2, certificateCount: 30 },
    years: [
      { year: 2030, competitionCount: 2, certificateCount: 28, competitions: [{ ...entry, certificateCount: 3 }, { ...entry, competitionId: otherId, certificateCount: 25 }] },
      { year: 2029, competitionCount: 1, certificateCount: 2, competitions: [entry] },
    ],
  } }));
  assert.match(html, /aria-label="30份"/); assert.match(html, /aria-label="2项"/);
  assert.doesNotMatch(html, /aria-label="3项"|<img\b/);
  for (const [year, id] of [[2029, competitionId], [2030, competitionId], [2030, otherId]]) assert.ok(html.includes(`href="/awards/year/${year}/${id}"`));
});

test("the year directory keeps the first visible year across partial observer updates and a jump to the top", () => {
  const active: number[] = [];
  const sections = [2024, 2025, 2026].map(year => ({ getAttribute: () => String(year) }));
  type Entry = { target: typeof sections[number]; isIntersecting: boolean };
  let notify: (entries: Entry[]) => void;
  class Observer {
    constructor(callback: typeof notify) { notify = callback; }
    observe() {}
    disconnect() {}
  }
  const { AwardYearToc } = evaluate("src/components/marketing/award-gallery/year-toc.tsx", {
    react: { useState: (value: number) => [value, (next: number) => active.push(next)], useEffect: (effect: () => void) => effect() },
  }, {
    IntersectionObserver: Observer,
    document: { getElementById: (id: string) => sections.find(section => id === "award-year-" + section.getAttribute()) },
  }) as { AwardYearToc: (props: { years: Array<{ year: number; competitionCount: number }> }) => React.ReactElement };
  AwardYearToc({ years: [2024, 2025, 2026].map(year => ({ year, competitionCount: 2 })) });
  const entry = (index: number, isIntersecting: boolean) => ({ target: sections[index], isIntersecting });
  notify!([entry(0, true)]);
  notify!([entry(1, true)]);
  assert.equal(active.at(-1), 2024);
  notify!([entry(0, false)]);
  assert.equal(active.at(-1), 2025);
  notify!([entry(1, false), entry(2, true)]);
  assert.equal(active.at(-1), 2026);
  notify!([entry(0, true), entry(2, false)]);
  assert.equal(active.at(-1), 2024);
});

test("overview year buttons still scroll when IntersectionObserver is unavailable", () => {
  const effects: Array<() => unknown> = [];
  const scrolled: unknown[] = [];
  const active: unknown[] = [];
  const element = { scrollIntoView: (options: unknown) => scrolled.push(options) };
  const { AwardYearToc } = evaluate("src/components/marketing/award-gallery/year-toc.tsx", {
    react: { useState: (value: unknown) => [value, (next: unknown) => active.push(next)], useEffect: (effect: () => unknown) => effects.push(effect) },
  }, { IntersectionObserver: undefined, document: { getElementById: () => element }, window: { matchMedia: () => ({ matches: true }) } }) as {
    AwardYearToc: (props: { years: Array<{ year: number; competitionCount: number }> }) => React.ReactElement;
  };
  const tree = AwardYearToc({ years: [{ year: 2030, competitionCount: 2 }] });
  assert.doesNotThrow(() => effects.forEach(effect => effect()));
  function clickYear(node: React.ReactNode): boolean {
    if (!React.isValidElement<{ children?: React.ReactNode; onClick?: () => void }>(node)) return false;
    if (node.type === Button) { node.props.onClick!(); return true; }
    return React.Children.toArray(node.props.children).some(clickYear);
  }
  assert.equal(clickYear(tree), true);
  assert.deepEqual(active, [2030]);
  assert.deepEqual(JSON.parse(JSON.stringify(scrolled)), [{ behavior: "auto", block: "start" }]);
});

test("year overview keeps same-name competitions separate and never renders certificate payloads", () => {
  const other = "22222222-2222-4222-8222-222222222222";
  const title = "同名" + "很长的赛事名称".repeat(20);
  const data = { year: 2030, competitionCount: 2, certificateCount: 28, competitions: [
    { competitionId, competitionTitle: title, certificateCount: 3, levels: [{ level: "一等奖", certificateCount: 2 }, { level: "未标注等级", certificateCount: 1 }] },
    { competitionId: other, competitionTitle: title, certificateCount: 25, levels: [{ level: "一等奖", certificateCount: 24 }, { level: "二等奖", certificateCount: 1 }] },
  ] };
  const html = renderToStaticMarkup(React.createElement(AwardYear, { data }));
  assert.match(html, /已公开2项比赛、28份获奖证书/);
  assert.match(html, /未标注等级/); assert.ok(html.includes(title));
  assert.equal((html.match(/<article\b/g) ?? []).length, 2);
  for (const id of [competitionId, other]) assert.ok(html.includes(`href="/awards/year/2030/${id}"`));
  assert.doesNotMatch(html, /<img\b|\/awards\/11111111-1111-4111-8111-111111111111["?]/);
  const larger = renderToStaticMarkup(React.createElement(AwardYear, { data: { ...data, certificateCount: 1003,
    competitions: [data.competitions[0], { ...data.competitions[1], certificateCount: 1000, levels: [{ level: "一等奖", certificateCount: 1000 }] }],
  } }));
  assert.match(larger, /1000份证书/);
  assert.equal((larger.match(/<article\b/g) ?? []).length, 2);
  assert.doesNotMatch(larger, /<img\b/);
});

test("year route rejects invalid or missing years while preserving genuine read failures", async () => {
  const missing = new Error("synthetic 404");
  const failed = new Error("synthetic database unavailable");
  const reads: number[] = [];
  let mode: "present" | "missing" | "failed" = "present";
  const { default: YearPage } = evaluate("src/app/awards/year/[year]/page.tsx", {
    "next/navigation": { notFound: () => { throw missing; } },
    "@/lib/contracts/award-gallery": require("../src/lib/contracts/award-gallery"),
    "@/components/marketing/award-gallery/year": { AwardYear },
    "@/components/marketing/award-gallery/search": { honorSearch: async () => ({ active: false }) },
    "@/lib/data/honors": { listAwardCompetitionsByYear: async (year: number) => {
      reads.push(year);
      if (mode === "failed") throw failed;
      return mode === "missing" ? null : { year, competitionCount: 1, certificateCount: 2, competitions: [{ ...summary, certificateCount: 2, levels: [{ level: "一等奖", certificateCount: 2 }] }] };
    } },
  }) as { default: (props: { params: Promise<{ year: string }> }) => Promise<React.ReactElement> };
  for (const year of ["", "0000", "02030", "2030.0", "year", "10000"]) {
    await assert.rejects(YearPage({ params: Promise.resolve({ year }) }), error => error === missing);
  }
  assert.deepEqual(reads, []);
  for (const year of [2029, 2030]) await YearPage({ params: Promise.resolve({ year: String(year) }) });
  assert.deepEqual(reads, [2029, 2030]);
  mode = "missing";
  await assert.rejects(YearPage({ params: Promise.resolve({ year: "2031" }) }), error => error === missing);
  mode = "failed";
  await assert.rejects(YearPage({ params: Promise.resolve({ year: "2030" }) }), error => error === failed);
});

test("empty competition filters have a canonical recovery link and a real competition destination", () => {
  const html = renderToStaticMarkup(React.createElement(AwardCompetition, {
    data: { ...page, awards: [], page: { limit: 24, nextCursor: null, previousCursor: null, pageNumber: 1, pageCount: 1 } },
    selectedLevels: ["无匹配的合成等级"],
  }));
  assert.match(html, /本页暂无公开证书/);
  const reset = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .find(link => link[2] === "清除筛选，返回赛事首页");
  assert.ok(reset);
  assert.equal(reset[1], `/awards/year/2030/${competitionId}`);
  assert.match(html, new RegExp(`href="/competitions/${competitionId}"`));
  assert.doesNotMatch(html, /href="\/profile\//);
});

test("all 24 C images are discoverable in SSR without raising priority", () => {
  const data = { ...page, awards: Array.from({ length: 24 }, (_, index) => ({ ...page.awards[0], id: `fixture-${index}` })) };
  const html = renderToStaticMarkup(React.createElement(AwardCompetition, { data }));
  assert.equal((html.match(/<img /g) ?? []).length, 24);
  assert.equal((html.match(/loading="lazy"/g) ?? []).length, 24);
  assert.doesNotMatch(html, /fetchpriority="high"|rel="preload"/i);
});

test("personal gallery defers images after the fourth across groups and keeps personal page links", () => {
  const awards = Array.from({ length: 6 }, (_, index) => ({
    ...page.awards[0], id: `fixture-${index}`, level: index < 3 ? "一等奖" : "二等奖",
  }));
  const data: AwardUserCertificates = {
    userId: competitionId, userName: "合成用户", certificateCount: 30, filteredCertificateCount: 30,
    levels: ["一等奖", "二等奖"].map(level => ({ level, certificateCount: 15 })),
    awards, page: { limit: 24, pageNumber: 2, pageCount: 2 },
  };
  const html = renderToStaticMarkup(React.createElement(UserAwardGallery, { data }));
  assert.equal((html.match(/<img /g) ?? []).length, 4);
  assert.equal((html.match(/href="\/awards\/fixture-/g) ?? []).length, 6);
  assert.ok(html.includes(`action="/profile/${competitionId}/awards"`));
  assert.doesNotMatch(html, /查看相关比赛|cursor=/);
});

test("desktop gallery sources never overstate pixel density in a four-column PageMain", () => {
  const sources = ([320, 960, 1920] as const).map(maxDimension => ({ maxDimension, imageUrl: `/certificate-${maxDimension}` }));
  const desktop = buildAwardPictureSources(sources, "gallery")?.at(-1);
  assert.ok(desktop);
  const slot = 296; // Four columns inside the 1280px container, with 24px padding and 16px gaps.
  const densities = desktop.srcSet.split(", ").map(entry => Number.parseFloat(entry.split(" ")[1]));
  for (const [i, { maxDimension }] of sources.entries()) {
    assert.ok(densities[i] <= maxDimension / slot, `${maxDimension}px is advertised as ${densities[i]}x for a ${slot}px slot`);
  }
});

test("gallery accepts only bounded existing image tiers and keeps legacy responses valid", () => {
  const sources = [320, 960, 1920].map(maxDimension => ({ maxDimension, imageUrl: `/api/portal/assets?key=fixture-${maxDimension}&version=valid` }));
  const data = { ...page, awards: [{ ...page.awards[0], imageSources: sources }] };
  assert.deepEqual(awardCompetitionCertificatesSchema.parse(data).awards[0].imageSources, sources);
  assert.throws(() => awardCompetitionCertificatesSchema.parse({ ...data, awards: [{ ...data.awards[0], imageSources: [...sources, sources[0]] }] }));
  assert.throws(() => awardCompetitionCertificatesSchema.parse({ ...data, awards: [{ ...data.awards[0], imageSources: [{ maxDimension: 1280, imageUrl: "fixture" }] }] }));
  assert.throws(() => awardCompetitionCertificatesSchema.parse({ ...data, awards: [{ ...data.awards[0], imageSources: [sources[0], sources[0]] }] }));
  assert.equal(awardCompetitionCertificatesSchema.parse(page).awards[0].imageSources, undefined);
  const html = renderToStaticMarkup(React.createElement(AwardCompetition, { data }));
  assert.match(html, /<picture>/); assert.match(html, /<source/);
  assert.doesNotMatch(html, /rel="preload"|\/_next\/image/);
});

test("shared detail URL has an overview return and labels the upload date without hiding data failures", async () => {
  const missing = new Error("synthetic detail 404"), failed = new Error("synthetic detail read failed");
  let mode: "present" | "missing" | "failed" = "present";
  const { default: Detail } = evaluate("src/app/awards/[id]/page.tsx", {
    "next/link": link,
    "next/navigation": { notFound: () => { throw missing; } },
    "@/components/shared/lazy-fill-image": { LazyFillImage: () => null },
    "@/lib/data/honors": { getVisibleAwardById: async () => {
      if (mode === "failed") throw failed;
      return mode === "missing" ? null : { ...page.awards[0], competitionId, awardYear: 2029, createdAt: "2030-01-01T00:00:00Z" };
    } },
  }) as { default: (props: { params: Promise<{ id: string }>; searchParams?: Promise<{ from?: string }> }) => Promise<React.ReactElement> };
  const html = renderToStaticMarkup(await Detail({ params: Promise.resolve({ id: competitionId }) }));
  assert.match(html, /href="\/awards"[^>]*>返回荣誉展示/);
  const from = `/awards/year/2030/${competitionId}?q=abc&page=2`;
  const returned = renderToStaticMarkup(await Detail({ params: Promise.resolve({ id: competitionId }), searchParams: Promise.resolve({ from }) }));
  assert.ok(returned.includes(from.replace("&", "&amp;") + "#hit-" + competitionId));
  const outside = renderToStaticMarkup(await Detail({ params: Promise.resolve({ id: competitionId }), searchParams: Promise.resolve({ from: "//example.invalid" }) }));
  assert.doesNotMatch(outside, /example.invalid/);
  assert.match(html, /上传日期：/); assert.match(html, /年份：2029/);
  mode = "missing";
  await assert.rejects(Detail({ params: Promise.resolve({ id: competitionId }) }), error => error === missing);
  mode = "failed";
  await assert.rejects(Detail({ params: Promise.resolve({ id: competitionId }) }), error => error === failed);
});

test("gallery retains a qualified image candidate when the compatibility URL is empty", () => {
  const data = { ...page, awards: [{ ...page.awards[0], imageUrl: "", imageSources: [
    { maxDimension: 960 as const, imageUrl: "/api/portal/assets?qualified=medium" },
    { maxDimension: 1920 as const, imageUrl: "" },
  ] }] };
  const html = renderToStaticMarkup(React.createElement(AwardCompetition, { data }));
  assert.match(html, /<img /);
  assert.match(html, /src="\/api\/portal\/assets\?qualified=medium"/);
  assert.doesNotMatch(html, /奖状图片暂不可用/);
});

test("detail renders each remaining qualified tier when the compatibility URL is empty", async () => {
  for (const maxDimension of [320, 960] as const) {
    const { default: Detail } = evaluate("src/app/awards/[id]/page.tsx", {
      "next/link": link,
      "@/lib/data/honors": { getVisibleAwardById: async () => ({
        ...page.awards[0], competitionId, createdAt: "2030-01-01T00:00:00Z", imageUrl: "",
        imageSources: [{ maxDimension, imageUrl: "/api/portal/assets?qualified=remaining" }],
      }) },
    }) as { default: (props: { params: Promise<{ id: string }>; searchParams?: Promise<{ from?: string }> }) => Promise<React.ReactElement> };
    const html = renderToStaticMarkup(await Detail({ params: Promise.resolve({ id: competitionId }) }));
    assert.match(html, /<picture>/);
    assert.match(html, /src="\/api\/portal\/assets\?qualified=remaining"/);
    assert.doesNotMatch(html, /暂无图片/);
  }
});

test("honor search binds the route, preserves level filters and never requests an unfiltered gallery on invalid input", async () => {
  const calls: string[] = [];
  const { honorSearch } = evaluate("src/components/marketing/award-gallery/search.tsx", {
    "next/link": link,
    "@/components/shared/search-query-form": { SearchQueryForm: () => null },
    "@/lib/web-api": { WebApiError: Error },
    "@/lib/data/honors": evaluate("src/lib/data/honors.ts", {
      "server-only": {},
      "@/lib/web-api": { readAPI: async (url: string) => {
        calls.push(url);
        return { items: [{ item: { id: competitionId, year: 2030, competitionId, currentTitle: "合成赛事",
          competitionTitle: "历史赛名", names: ["核验成员"], awardLabel: "国家级一等奖", level: "一等奖", reviewComment: "私有标记" } }], total: 50 };
      } },
    }),
  }) as { honorSearch: (params: Record<string, string | string[]>, scope: { year: number; competition: string }) =>
    Promise<{ active: boolean; panel: React.ReactElement }> };
  const scope = { year: 2030, competition: competitionId };
  assert.equal((await honorSearch({}, scope)).active, false);
  for (const raw of [{ q: ["a", "b"] }, { mode: "regex" }, { q: "abc", year: "2029" }, { pageSize: "51" }] as Record<string, string | string[]>[]) {
    assert.match(renderToStaticMarkup((await honorSearch(raw, scope)).panel), /role="alert"/);
  }
  assert.equal(calls.length, 0);
  const { panel } = await honorSearch({ q: "ＡＢＣ", levels: "一等奖", page: "2" }, scope);
  const params = new URL(calls[0], "https://synthetic.invalid").searchParams;
  assert.equal(params.get("year"), "2030");
  assert.equal(params.get("competitionId"), competitionId);
  assert.equal(params.get("levels"), "一等奖");
  assert.equal(params.get("q"), "abc");
  const html = renderToStaticMarkup(panel);
  assert.match(html, /核验成员/);
  assert.match(html, /page=3/);
  assert.match(html, /共匹配 50 份证书/);
  assert.doesNotMatch(html, /私有标记/);
});
