// Execute the shipped /read route handlers with real response/projection/render
// modules and only the public data source replaced. This checks direct status
// codes, no-store, public-field projection and readable HTML.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

import * as realReadable from "../src/lib/public-readable.ts";
import * as realResponse from "../src/lib/read-route-response.ts";
import * as realHtml from "../src/lib/read-html.ts";

const require = createRequire(import.meta.url);

function evaluate(file, dependencies) {
  const sandbox = { exports: {} };
  const code = ts.transpileModule(
    fs.readFileSync(new URL("../" + file, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    },
  ).outputText;
  vm.runInNewContext(code, {
    module: sandbox,
    exports: sandbox.exports,
    console: { error() {}, log() {}, warn() {} },
    Response,
    Request,
    URL,
    URLSearchParams,
    require: (name) =>
      name in dependencies ? dependencies[name] : require(name),
  });
  return sandbox.exports;
}

const withRealModules = (extra) => ({
  "@/lib/read-html": realHtml,
  "@/lib/read-route-response": realResponse,
  "@/lib/public-readable": realReadable,
  ...extra,
});

function listRoute(list) {
  return evaluate(
    "src/app/read/competitions/route.ts",
    withRealModules({
      "@/lib/data/competitions": { listReadableCompetitionPage: list },
    }),
  ).GET;
}

function detailRoute(getCompetition) {
  return evaluate(
    "src/app/read/competitions/[id]/route.ts",
    withRealModules({
      "@/lib/data/competitions": { getPublicCompetition: getCompetition },
    }),
  ).GET;
}

function clubRoute(getContent, clubs = [{ id: "quant-investment", name: "量化投资工作室" }]) {
  return evaluate(
    "src/app/read/clubs/[slug]/[contentId]/route.ts",
    withRealModules({
      "@/lib/data/clubs": { clubsData: clubs },
      "@/lib/data/club-content": { getPublishedClubContentById: getContent },
    }),
  ).GET;
}

function noticeRoute(list) {
  return evaluate(
    "src/app/read/notifications/route.ts",
    withRealModules({
      "@/lib/data/portal": {
        listPublishedNoticePage: async (limit, offset) => {
          const all = await list(limit, offset);
          return {
            notices: all.slice(offset, offset + limit),
            total: all.length,
            limit,
            offset,
            hasMore: offset + limit < all.length,
          };
        },
      },
    }),
  ).GET;
}

function experienceRoute(getPost) {
  return evaluate(
    "src/app/read/profiles/[userId]/experiences/[postId]/route.ts",
    withRealModules({
      "@/lib/data/profiles": { getPublishedExperiencePost: getPost },
    }),
  ).GET;
}

function experienceListRoute(getProfile) {
  return evaluate(
    "src/app/read/profiles/[userId]/experiences/route.ts",
    withRealModules({
      "@/lib/data/profiles": { getPublicProfile: getProfile },
    }),
  ).GET;
}

const publicCompetition = {
  id: "public-1",
  title: "合成公开比赛",
  status: "registration_open",
  competitionYear: 2026,
  category: "数据分析",
  summary: "公开摘要",
  department: "合成学院",
  registrationMode: "team",
  registrationStartAt: null,
  registrationEndAt: null,
  eventStartAt: null,
  eventEndAt: null,
};

test("readable list route returns real 200 HTML and filters non-public rows", async () => {
  const GET = listRoute(async (limit, offset) => {
    assert.equal(limit, 20);
    assert.equal(offset, 0);
    return {
      competitions: [
        publicCompetition,
        { ...publicCompetition, id: "draft-1", status: "draft", title: "SECRET DRAFT" },
      ],
      total: 1,
    };
  });
  const response = await GET(new Request("http://localhost/read/competitions"));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  const body = await response.text();
  assert.match(body, /合成公开比赛/);
  assert.doesNotMatch(body, /SECRET DRAFT/);
  assert.match(body, /read-copy\.js/);
  assert.match(body, /data-copy-read-link/);
});

test("readable list route returns real 404 for invalid and out-of-range pages", async () => {
  const GET = listRoute(async () => ({ competitions: [], total: 1 }));
  for (const page of ["0", "-1", "abc", "1.5", "2"]) {
    const response = await GET(
      new Request(`http://localhost/read/competitions?page=${page}`),
    );
    assert.equal(response.status, 404, page);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    const body = await response.text();
    assert.match(body, /内容不存在或未公开/, page);
    assert.match(body, /追踪号：/, page);
  }
});

test("readable list route returns real 503 when the public API fails", async () => {
  const GET = listRoute(async () => {
    throw new Error("synthetic list failure");
  });
  const response = await GET(
    new Request("http://localhost/read/competitions?page=2"),
  );
  assert.equal(response.status, 503);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  const body = await response.text();
  assert.match(body, /内容暂时无法读取/);
  assert.match(body, /追踪号：/);
  assert.doesNotMatch(body, /synthetic list failure|stack|node_modules/);
});

test("malformed competition list contracts fail closed as 503", async () => {
  const GET = listRoute(async () => ({ competitions: null, total: 1 }));
  const response = await GET(
    new Request("http://localhost/read/competitions"),
  );
  assert.equal(response.status, 503);
  assert.match(await response.text(), /内容暂时无法读取/);
});

test("readable competition route returns real 200, 404 and 503", async () => {
  const success = detailRoute(async () => ({
    id: "comp-1",
    title: "合成详情",
    status: "registration_open",
  }));
  const ok = await success(
    new Request("http://localhost/read/competitions/comp-1"),
    { params: Promise.resolve({ id: "comp-1" }) },
  );
  assert.equal(ok.status, 200);
  const okBody = await ok.text();
  assert.match(okBody, /合成详情/);
  assert.match(okBody, /返回公开比赛列表/);

  const missing = detailRoute(async () => null);
  const notFound = await missing(
    new Request("http://localhost/read/competitions/missing"),
    { params: Promise.resolve({ id: "missing" }) },
  );
  assert.equal(notFound.status, 404);
  assert.match(await notFound.text(), /内容不存在或未公开/);

  const draft = detailRoute(async () => ({
    id: "draft-1",
    title: "SECRET DRAFT",
    status: "draft",
  }));
  const draftResponse = await draft(
    new Request("http://localhost/read/competitions/draft-1"),
    { params: Promise.resolve({ id: "draft-1" }) },
  );
  assert.equal(draftResponse.status, 404);
  assert.doesNotMatch(await draftResponse.text(), /SECRET/);

  const failed = detailRoute(async () => {
    throw new Error("synthetic detail failure");
  });
  const unavailable = await failed(
    new Request("http://localhost/read/competitions/comp-1"),
    { params: Promise.resolve({ id: "comp-1" }) },
  );
  assert.equal(unavailable.status, 503);
  const failureBody = await unavailable.text();
  assert.match(failureBody, /内容暂时无法读取/);
  assert.doesNotMatch(failureBody, /synthetic detail failure/);
});

test("readable club route returns real 200, 404 and 503", async () => {
  const success = clubRoute(async () => ({
    id: "club-entry",
    clubSlug: "quant-investment",
    status: "published",
    title: "合成社团活动",
    content: "<p>公开社团正文</p>",
  }));
  const ok = await success(
    new Request("http://localhost/read/clubs/quant-investment/club-entry"),
    {
      params: Promise.resolve({
        slug: "quant-investment",
        contentId: "club-entry",
      }),
    },
  );
  assert.equal(ok.status, 200);
  const okBody = await ok.text();
  assert.match(okBody, /合成社团活动/);
  assert.match(okBody, /公开社团正文/);

  const unknownClub = clubRoute(async () => {
    throw new Error("must not fetch");
  }, []);
  const unknown = await unknownClub(
    new Request("http://localhost/read/clubs/unknown/x"),
    { params: Promise.resolve({ slug: "unknown", contentId: "x" }) },
  );
  assert.equal(unknown.status, 404);

  const crossClub = clubRoute(async () => ({
    id: "cross-1",
    clubSlug: "java-tribe",
    status: "published",
    title: "SECRET CROSS",
  }));
  const cross = await crossClub(
    new Request("http://localhost/read/clubs/quant-investment/cross-1"),
    {
      params: Promise.resolve({
        slug: "quant-investment",
        contentId: "cross-1",
      }),
    },
  );
  assert.equal(cross.status, 404);
  assert.doesNotMatch(await cross.text(), /SECRET/);

  const unpublished = clubRoute(async () => ({
    id: "offline-1",
    clubSlug: "quant-investment",
    status: "offline",
    title: "SECRET OFFLINE",
  }));
  const offline = await unpublished(
    new Request("http://localhost/read/clubs/quant-investment/offline-1"),
    {
      params: Promise.resolve({
        slug: "quant-investment",
        contentId: "offline-1",
      }),
    },
  );
  assert.equal(offline.status, 404);

  const failed = clubRoute(async () => {
    throw new Error("synthetic club failure");
  });
  const unavailable = await failed(
    new Request("http://localhost/read/clubs/quant-investment/club-entry"),
    {
      params: Promise.resolve({
        slug: "quant-investment",
        contentId: "club-entry",
      }),
    },
  );
  assert.equal(unavailable.status, 503);
  assert.doesNotMatch(await unavailable.text(), /synthetic club failure/);
});

test("readable notice route returns real 200 and 503", async () => {
  const success = noticeRoute(async (limit, offset) => {
    assert.equal(limit, 20);
    assert.equal(offset, 0);
    return [
      {
        id: "notice-1",
        title: "公开通知",
        content: "<p>通知正文</p>",
        priority: "important",
        deliveryScope: "global",
        competitionTitle: "合成比赛",
        publishedAt: "2026-06-01T00:00:00.000Z",
      },
    ];
  });
  const ok = await success(new Request("http://localhost/read/notifications"));
  assert.equal(ok.status, 200);
  const body = await ok.text();
  assert.match(body, /公开通知/);
  assert.match(body, /通知正文/);
  assert.doesNotMatch(body, /allowPopup/);

  const failed = noticeRoute(async () => {
    throw new Error("synthetic notice failure");
  });
  const unavailable = await failed(
    new Request("http://localhost/read/notifications"),
  );
  assert.equal(unavailable.status, 503);
  assert.doesNotMatch(await unavailable.text(), /synthetic notice failure/);
});

test("readable notice route paginates and clamps an out-of-range page", async () => {
  const notices = Array.from({ length: 45 }, (_, index) => ({
    id: `notice-${index + 1}`,
    title: `公开通知 ${index + 1}`,
    content: "<p>通知正文</p>",
    priority: "normal",
    deliveryScope: "global",
    competitionTitle: null,
    publishedAt: "2026-06-01T00:00:00.000Z",
  }));
  const route = noticeRoute(async () => notices);
  const middle = await route(new Request("http://localhost/read/notifications?page=2"));
  assert.equal(middle.status, 200);
  const middleHtml = await middle.text();
  assert.match(middleHtml, /当前第 2 \/ 3 页，共 45 条公开通知/);
  assert.match(middleHtml, /href="\/read\/notifications"/);
  assert.match(middleHtml, /href="\/read\/notifications\?page=3"/);
  assert.match(middleHtml, /公开通知 21/);
  assert.doesNotMatch(middleHtml, /公开通知 20/);

  const clamped = await route(new Request("http://localhost/read/notifications?page=99"));
  assert.equal(clamped.status, 200);
  const clampedHtml = await clamped.text();
  assert.match(clampedHtml, /当前第 3 \/ 3 页，共 45 条公开通知/);
  assert.match(clampedHtml, /href="\/read\/notifications\?page=2"/);
  assert.doesNotMatch(clampedHtml, /href="\/read\/notifications\?page=4"/);
});

test("readable notice route reaches the API offset boundary without a looping next link", async () => {
  for (const total of [10_001, 10_021]) {
    const notices = Array.from({ length: total }, (_, index) => ({
      id: `notice-${index + 1}`,
      title: `公开通知 ${index + 1}`,
      content: "<p>通知正文</p>",
      priority: "normal",
      deliveryScope: "global",
      publishedAt: "2026-06-01T00:00:00.000Z",
    }));
    const offsets = [];
    const route = noticeRoute(async (_limit, offset) => {
      offsets.push(offset);
      return notices;
    });
    const first = await route(new Request("http://localhost/read/notifications?page=500"));
    const next = (await first.text()).match(/rel="next" href="([^"]+)"/)[1];
    assert.equal(next, "/read/notifications?page=501");
    const last = await route(new Request(new URL(next, "http://localhost")));
    assert.equal(last.status, 200);
    const html = await last.text();
    assert.match(html, /当前第 501 \/ 501 页/);
    assert.match(html, /公开通知 10001/);
    assert.doesNotMatch(html, /rel="next"/);
    assert.equal(offsets.at(-1), 10_000);
    assert.ok(offsets.every(offset => offset <= 10_000));
  }
});

test("readable notice route returns an empty bookmarked page to page one", async () => {
  const route = noticeRoute(async () => []);
  const response = await route(new Request("http://localhost/read/notifications?page=2"));
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /当前第 1 \/ 1 页，共 0 条公开通知/);
  assert.match(html, /暂无公开通知/);
  assert.doesNotMatch(html, /rel="next"/);
});

test("readable experience route returns real 200, 404 and 503", async () => {
  const success = experienceRoute(async (userId, postId) => {
    assert.equal(userId, "user-1");
    assert.equal(postId, "post-1");
    return {
      id: "post-1",
      userId: "user-1",
      userName: "合成同学",
      title: "合成经验",
      content: "<p>经验正文</p>",
      competitionTitle: "合成比赛",
      awardLevel: "一等奖",
      publishedAt: "2026-06-02T00:00:00.000Z",
    };
  });
  const ok = await success(
    new Request("http://localhost/read/profiles/user-1/experiences/post-1"),
    { params: Promise.resolve({ userId: "user-1", postId: "post-1" }) },
  );
  assert.equal(ok.status, 200);
  const body = await ok.text();
  assert.match(body, /合成经验/);
  assert.match(body, /经验正文/);

  const missing = experienceRoute(async () => null);
  const notFound = await missing(
    new Request("http://localhost/read/profiles/user-1/experiences/missing"),
    { params: Promise.resolve({ userId: "user-1", postId: "missing" }) },
  );
  assert.equal(notFound.status, 404);

  const failed = experienceRoute(async () => {
    throw new Error("synthetic experience failure");
  });
  const unavailable = await failed(
    new Request("http://localhost/read/profiles/user-1/experiences/post-1"),
    { params: Promise.resolve({ userId: "user-1", postId: "post-1" }) },
  );
  assert.equal(unavailable.status, 503);
  assert.doesNotMatch(
    await unavailable.text(),
    /synthetic experience failure/,
  );
});

test("readable experience list returns real 200, 404 and 503", async () => {
  const profile = {
    id: "user-1",
    name: "合成同学",
    experiencePosts: [
      {
        id: "post-1",
        userId: "user-1",
        userName: "合成同学",
        competitionTitle: "合成比赛",
        title: "合成经验",
        awardLevel: "一等奖",
        coverImage: "/api/portal/assets?key=secret",
        publishedAt: "2026-06-02T00:00:00.000Z",
        excerpt: "公开经验摘要",
      },
    ],
  };
  const success = experienceListRoute(async (userId) => {
    assert.equal(userId, "user-1");
    return profile;
  });
  const ok = await success(
    new Request("http://localhost/read/profiles/user-1/experiences"),
    { params: Promise.resolve({ userId: "user-1" }) },
  );
  assert.equal(ok.status, 200);
  const body = await ok.text();
  assert.match(body, /合成经验/);
  assert.match(body, /公开经验摘要/);
  assert.match(body, /\/read\/profiles\/user-1\/experiences\/post-1/);
  assert.doesNotMatch(body, /secret|coverImage/);

  const missing = experienceListRoute(async () => null);
  const notFound = await missing(
    new Request("http://localhost/read/profiles/missing/experiences"),
    { params: Promise.resolve({ userId: "missing" }) },
  );
  assert.equal(notFound.status, 404);

  const failed = experienceListRoute(async () => {
    throw new Error("synthetic experience list failure");
  });
  const unavailable = await failed(
    new Request("http://localhost/read/profiles/user-1/experiences"),
    { params: Promise.resolve({ userId: "user-1" }) },
  );
  assert.equal(unavailable.status, 503);
  assert.doesNotMatch(
    await unavailable.text(),
    /synthetic experience list failure/,
  );
});
