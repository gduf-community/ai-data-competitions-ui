// Manual real-browser verification for /read. This is not part of `pnpm test`
// or CI: it needs a running Web production build and starts a synthetic public
// API on port 3001. Screenshots and the JSON report go to the ignored
// `.verification/public-read/` directory.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import http from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { chromium, firefox } from "playwright-core";

const origin = process.env.TEST_WEB_ORIGIN ?? "http://127.0.0.1:3000";
const browserEngine = process.env.TEST_BROWSER_ENGINE ?? "chromium";
const executablePath = process.env.TEST_BROWSER_EXECUTABLE;
const label = (process.env.TEST_BROWSER_LABEL ?? "browser").replace(/[^a-z0-9._-]/gi, "-");
const expectedLevel = process.env.TEST_EXPECTED_LEVEL ?? "full";
const headless = process.env.TEST_BROWSER_HEADLESS !== "false";
const apiPort = Number(process.env.TEST_API_PORT ?? 3001);
const output = resolve(".verification/public-read", label);

if (browserEngine !== "firefox" && !executablePath) {
  throw new Error(
    "Set TEST_BROWSER_EXECUTABLE to an installed Chrome/Chromium/Edge executable, or set TEST_BROWSER_ENGINE=firefox.",
  );
}
if (!Number.isInteger(apiPort)) throw new Error("TEST_API_PORT must be an integer.");

function gitValue(args) {
  try {
    return execFileSync("git", args, {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

const webSha = gitValue(["rev-parse", "HEAD"]);
const worktreeStatus = gitValue(["status", "--porcelain"]) ?? "";
const releaseMode = process.env.WEB_RELEASE_MODE ?? "unset";

const CHROME_110_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.5481.178 Safari/537.36";
const IE11_UA =
  "Mozilla/5.0 (Windows NT 6.1; Trident/7.0; rv:11.0) like Gecko";

const competitionSummary = {
  id: "comp-alpha",
  title: "合成比赛 Alpha（含长标题用于窄屏换行验证）",
  category: "数据分析",
  competitionYear: 2026,
  recognition: "unlisted",
  status: "registration_open",
  summary: "合成摘要：用于验证公开只读页字段选择，不包含真实学生数据。",
  department: "合成学院",
  registrationMode: "team",
  maxTeamSize: 3,
  maxAdvisors: 2,
  registrationStartAt: "2026-03-01T00:00:00.000Z",
  registrationEndAt: "2026-03-31T00:00:00.000Z",
  eventStartAt: "2026-04-10T00:00:00.000Z",
  eventEndAt: "2026-04-12T00:00:00.000Z",
  officialUrl: "https://official.example/alpha",
  wechatArticleUrl: "https://wechat.example/alpha",
  ctaType: "internal_only",
  ctaLabelOverride: null,
};

const competitionBeta = {
  ...competitionSummary,
  id: "comp-beta",
  title: "合成比赛 Beta",
  status: "finished",
  competitionYear: 2025,
};

const longUrl = "https://example.edu/" + "a".repeat(260);

const competitionDetail = {
  ...competitionSummary,
  location: "合成楼 101",
  coverLabel: "合成封面",
  description:
    "<p>公开正文 <strong>可读</strong>。</p>" +
    "<script>window.__readXss = 1</script>" +
    '<p><a href="javascript:alert(1)">坏链接</a></p>' +
    '<p><img src="https://evil.example/x.png" alt="坏图"></p>' +
    '<p><img src="/api/portal/assets?key=uploads%2Fpublic%2Fcompetition%2Fsynthetic%2Fread-image.png&version=' +
    "a".repeat(64) +
    '" alt="合成图片说明"></p>' +
    '<table><caption>合成表格</caption><thead><tr><th scope="col">项目</th><th>值</th></tr></thead><tbody><tr><td>Alpha</td><td>' +
    "A".repeat(80) +
    "</td></tr></tbody></table>" +
    `<p><a href="${longUrl}">长链接</a></p>`,
  highlights: [],
  timeline: [{ label: "报名", date: "2026-03-01", description: "开始报名" }],
  faqs: [{ question: "如何报名？", answer: "请返回标准页面。" }],
  attachments: ["SECRET-ATTACHMENT-KEY"],
  attachmentLinks: [
    {
      id: "attachment-1",
      name: "合成公开附件.pdf",
      href: "/api/portal/competitions/comp-alpha/attachments/attachment-1",
    },
    {
      id: "attachment-evil",
      name: "外部附件",
      href: "https://evil.example/attachment.pdf",
    },
  ],
  relatedQuestions: ["SECRET-RELATED-QUESTION"],
};

const emptyDetail = {
  ...competitionSummary,
  id: "comp-empty",
  title: "空内容比赛",
  summary: "该比赛没有公开正文。",
  location: "线上",
  description: "",
  timeline: [],
  faqs: [],
  attachments: [],
  relatedQuestions: [],
};

const draftDetail = { ...competitionDetail, id: "comp-draft", title: "SECRET DRAFT", status: "draft" };
const archivedDetail = { ...competitionDetail, id: "comp-archived", title: "SECRET ARCHIVED", status: "archived" };

const clubContent = {
  id: "club-entry",
  clubSlug: "quant-investment",
  contentType: "activity",
  title: "合成社团活动",
  content:
    "<p>公开社团正文。</p>" +
    "<script>window.__readClubXss = 1</script>" +
    '<p><img src="https://evil.example/c.png" alt="坏图"></p>',
  coverImage: null,
  coverImages: [],
  status: "published",
  revision: 3,
  recruitmentStartAt: null,
  recruitmentEndAt: null,
  registrationUrl: "https://secret.example/register",
  eventStartAt: "2026-05-01T00:00:00.000Z",
  eventEndAt: "2026-05-02T00:00:00.000Z",
  eventLocation: "合成活动室",
  publishedAt: "2026-04-20T00:00:00.000Z",
  createdAt: "2026-04-01T00:00:00.000Z",
  updatedAt: "2026-04-20T00:00:00.000Z",
  authorId: "SECRET-AUTHOR-ID",
  reviewComment: "SECRET-REVIEW-COMMENT",
};

const emptyClubContent = {
  ...clubContent,
  id: "club-empty",
  title: "空正文社团内容",
  content: "",
};

const offlineClubContent = {
  ...clubContent,
  id: "club-offline",
  title: "SECRET OFFLINE CLUB",
  status: "offline",
};

const crossClubContent = {
  ...clubContent,
  id: "club-cross",
  title: "SECRET CROSS CLUB",
  clubSlug: "java-tribe",
};

const notice = {
  id: "notice-1",
  competitionId: "competition-1",
  competitionTitle: "合成比赛",
  title: "合成公开通知",
  content:
    "<p>公开通知正文</p><script>window.__noticeXss = 1</script>",
  priority: "important",
  deliveryScope: "global",
  allowPopup: true,
  publishedAt: "2026-06-01T00:00:00.000Z",
  expiresAt: null,
  updatedAt: "2026-06-01T00:00:00.000Z",
};

const experience = {
  id: "post-1",
  userId: "user-1",
  userName: "合成同学",
  competitionTitle: "合成比赛",
  title: "合成经验",
  content: "<p>公开经验正文</p><script>window.__experienceXss = 1</script>",
  awardLevel: "一等奖",
  coverImage: "/api/portal/assets?key=secret",
  publishedAt: "2026-06-02T00:00:00.000Z",
};

const publicProfile = {
  id: "user-1",
  name: "合成同学",
  college: null,
  grade: null,
  major: null,
  image: null,
  hallOfFame: {
    id: "hof-1",
    userId: "user-1",
    userName: "合成同学",
    userImage: null,
    college: null,
    tag: "",
    bio: "",
    displayOrder: 0,
    milestones: [],
  },
  experiencePosts: [
    {
      id: experience.id,
      userId: experience.userId,
      userName: experience.userName,
      competitionTitle: experience.competitionTitle,
      title: experience.title,
      awardLevel: experience.awardLevel,
      coverImage: experience.coverImage,
      publishedAt: experience.publishedAt,
      excerpt: "公开经验摘要",
    },
  ],
};

let mode = "ok";

function sendJson(response, status, body) {
  const payload = Buffer.from(JSON.stringify(body), "utf8");
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": payload.length,
    "cache-control": "no-store",
  });
  response.end(payload);
}

function sendBinary(response, status, contentType, body) {
  const payload = Buffer.from(body);
  response.writeHead(status, {
    "content-type": contentType,
    "content-disposition": 'attachment; filename="synthetic.pdf"',
    "cache-control": "private, no-store",
    "content-length": payload.length,
  });
  response.end(payload);
}

function sendEmpty(response, status) {
  response.writeHead(status, { "cache-control": "no-store" });
  response.end();
}

const dataPath =
  /^\/api\/(?:competitions|portal\/competitions|clubs\/|notices\/published|profiles\/)/;

const server = http.createServer((request, response) => {
  try {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const path = url.pathname;

    if (path === "/api/web/access") {
      if (mode === "gate-error") return sendJson(response, 500, { message: "synthetic gate failure" });
      if (mode === "gate-forbidden") return sendJson(response, 403, { message: "synthetic forbidden" });
      if (mode === "gate-unauthorized") return sendJson(response, 401, { message: "synthetic unauthorized" });
      if (mode === "gate-rate-limited") return sendJson(response, 429, { message: "synthetic rate limit" });
      return sendEmpty(response, 204);
    }

    if (mode === "error" && dataPath.test(path)) {
      return sendJson(response, 500, { message: "synthetic data failure" });
    }

    if (path === "/api/competitions") {
      const competitions = mode === "empty" ? [] : [competitionSummary, competitionBeta];
      return sendJson(response, 200, {
        competitions,
        total: competitions.length,
        years: [],
        limit: 20,
        offset: 0,
        searchCapabilities: { regex: false },
      });
    }

    const detailMatch = path.match(/^\/api\/portal\/competitions\/([^/]+)$/);
    if (detailMatch) {
      const id = decodeURIComponent(detailMatch[1]);
      if (mode === "leak" && id === "comp-draft") {
        return sendJson(response, 200, { competition: draftDetail });
      }
      if (mode === "leak" && id === "comp-archived") {
        return sendJson(response, 200, { competition: archivedDetail });
      }
      if (id === "comp-alpha") return sendJson(response, 200, { competition: competitionDetail });
      if (id === "comp-beta") {
        return sendJson(response, 200, {
          competition: { ...competitionDetail, id: "comp-beta", title: "合成比赛 Beta", status: "finished" },
        });
      }
      if (id === "comp-empty") return sendJson(response, 200, { competition: emptyDetail });
      return sendJson(response, 404, { message: "not found" });
    }

    const clubMatch = path.match(/^\/api\/clubs\/([^/]+)\/contents\/([^/]+)$/);
    if (clubMatch) {
      const slug = decodeURIComponent(clubMatch[1]);
      const id = decodeURIComponent(clubMatch[2]);
      if (slug !== "quant-investment") return sendJson(response, 404, { message: "not found" });
      if (mode === "offline-entry") return sendJson(response, 404, { message: "not found" });
      if (mode === "leak" && id === "club-offline") {
        return sendJson(response, 200, { data: offlineClubContent });
      }
      if (mode === "leak" && id === "club-cross") {
        return sendJson(response, 200, { data: crossClubContent });
      }
      if (id === "club-entry") return sendJson(response, 200, { data: clubContent });
      if (id === "club-empty") return sendJson(response, 200, { data: emptyClubContent });
      return sendJson(response, 404, { message: "not found" });
    }

    if (path === "/api/portal/assets") return sendJson(response, 404, { message: "missing asset" });
    const attachmentMatch = path.match(
      /^\/api\/portal\/competitions\/([^/]+)\/attachments\/([^/]+)$/,
    );
    if (attachmentMatch) {
      if (
        decodeURIComponent(attachmentMatch[1]) === "comp-alpha" &&
        decodeURIComponent(attachmentMatch[2]) === "attachment-1"
      ) {
        return sendBinary(
          response,
          200,
          "application/pdf",
          "%PDF-1.4\nsynthetic attachment\n%%EOF",
        );
      }
      return sendJson(response, 404, { message: "not found" });
    }
    if (path === "/api/notices/published") {
      const noticeLimit = Math.max(
        1,
        Math.min(100, Number(url.searchParams.get("limit")) || 20),
      );
      const noticeOffset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
      const all = mode === "empty" ? [] : [notice];
      const notices = all.slice(noticeOffset, noticeOffset + noticeLimit);
      return sendJson(response, 200, {
        notices,
        total: all.length,
        limit: noticeLimit,
        offset: noticeOffset,
        hasMore: noticeOffset + notices.length < all.length,
      });
    }
    if (path === "/api/profiles/user-1" && mode !== "empty") {
      return sendJson(response, 200, { profile: publicProfile });
    }
    if (path === "/api/profiles/user-1/experiences/post-1" && mode !== "empty") {
      return sendJson(response, 200, { post: experience });
    }
    if (path === "/api/me/session") return sendJson(response, 200, { user: null });
    return sendJson(response, 404, { message: "not found" });
  } catch {
    sendJson(response, 500, { message: "synthetic stub failure" });
  }
});

await mkdir(output, { recursive: true });

const checks = [];
const pageErrorsByPage = {};
let browser;
let browserVersion = null;
let failure;

function screenshot(page, name) {
  return page.screenshot({ path: join(output, name + ".png"), fullPage: false });
}

function cacheControl(response) {
  return response?.headers()["cache-control"] ?? "";
}

function assertNoStore(response, name) {
  assert.match(cacheControl(response), /no-store/i, `${name}: Cache-Control is not no-store: ${cacheControl(response)}`);
}

async function goto(page, path) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await page.goto(origin + path, { waitUntil: "domcontentloaded", timeout: 30_000 });
    } catch (error) {
      lastError = error;
      if (attempt === 2) break;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  throw new Error(`navigation failed for ${path}: ${lastError?.message ?? "unknown error"}`);
}

async function newPage({
  viewport = { width: 1280, height: 800 },
  javaScriptEnabled = true,
  userAgent,
  permissions,
  initScript,
  extraHTTPHeaders,
  name = "page",
} = {}) {
  const context = await browser.newContext({
    viewport,
    locale: "zh-CN",
    javaScriptEnabled,
    ...(userAgent ? { userAgent } : {}),
    ...(permissions ? { permissions } : {}),
    ...(extraHTTPHeaders ? { extraHTTPHeaders } : {}),
  });
  const page = await context.newPage();
  if (initScript) await page.addInitScript(initScript);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  pageErrorsByPage[name] = errors;
  return { context, page, errors };
}

async function assertNoOverflow(page, name) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.clientWidth + 1,
    `${name}: horizontal overflow ${JSON.stringify(metrics)}`,
  );
}

async function check(name, callback) {
  await callback();
  checks.push({ name, result: "pass" });
  console.log(`PASS ${name}`);
}

async function run() {
  try {
    const probe = await fetch(origin + "/errors/not-found", { redirect: "manual" });
    if (!probe.ok) throw new Error(`probe returned ${probe.status}`);
  } catch {
    throw new Error(`Web server is not reachable at ${origin}; build and start it first.`);
  }

  browser =
    browserEngine === "firefox"
      ? await firefox.launch({ headless })
      : await chromium.launch({ executablePath, headless });
  browserVersion = browser.version();

  const main = await newPage({ name: "main" });
  const mainPage = main.page;

  await check("/read/competitions renders public list and no-store", async () => {
    const response = await goto(mainPage, "/read/competitions");
    assert.equal(response.status(), 200);
    assertNoStore(response, "list");
    await mainPage.locator("h1").first().waitFor();
    assert.equal(await mainPage.locator("h1").first().innerText(), "公开比赛");
    const text = await mainPage.locator("body").innerText();
    assert.match(text, /合成比赛 Alpha/);
    assert.match(text, /共 2 场/);
    const html = await response.text();
    assert.match(html, /\/read\/competitions\/comp-alpha/);
    assert.match(html, /\/competitions\/comp-alpha/);
    assert.doesNotMatch(html, /SECRET-/);
    await screenshot(mainPage, "list-1280");
  });

  await check("/read/competitions/[id] renders sanitized public detail", async () => {
    const response = await goto(mainPage, "/read/competitions/comp-alpha");
    assert.equal(response.status(), 200);
    assertNoStore(response, "detail");
    await mainPage.locator("h1").first().waitFor();
    assert.equal(
      await mainPage.locator("h1").first().innerText(),
      "合成比赛 Alpha（含长标题用于窄屏换行验证）",
    );
    const text = await mainPage.locator("body").innerText();
    assert.match(text, /公开正文/);
    assert.match(text, /时间安排/);
    assert.match(text, /常见问题/);
    assert.match(text, /公开附件/);
    assert.match(text, /合成公开附件\.pdf/);
    assert.doesNotMatch(text, /外部附件/);
    const html = await response.text();
    assert.doesNotMatch(html, /SECRET-ATTACHMENT|SECRET-RELATED/);
    assert.doesNotMatch(html, /javascript:/i);
    assert.doesNotMatch(html, /evil\.example/i);
    assert.match(html, /查看标准页面/);
    assert.equal(await mainPage.evaluate(() => window.__readXss), undefined);
    assert.equal(await mainPage.locator('.read-rich table').count(), 1);
    assert.equal(await mainPage.locator('.read-rich th[scope="col"]').count(), 1);
    const image = mainPage.locator('.read-rich img[alt="合成图片说明"]');
    await image.waitFor({ state: "attached" });
    await mainPage.waitForFunction(() => {
      const node = document.querySelector('.read-rich img[alt="合成图片说明"]');
      return node instanceof HTMLImageElement && node.complete;
    });
    const imageState = await image.evaluate((node) => ({
      alt: node.alt,
      naturalWidth: node.naturalWidth,
    }));
    assert.equal(imageState.alt, "合成图片说明");
    assert.equal(imageState.naturalWidth, 0, "synthetic asset is a 404; alt must remain");
    await screenshot(mainPage, "detail-1280");
  });

  await check("read page attachment download reports success and failure", async () => {
    await mainPage.locator("[data-read-download]").first().click();
    await mainPage.waitForFunction(
      () =>
        document
          .querySelector("[data-read-download-status]")
          ?.getAttribute("data-download-state") === "success",
    );
    assert.match(
      await mainPage.locator("[data-read-download-status]").innerText(),
      /下载已开始/,
    );

    const failure = await newPage({ name: "attachment-failure" });
    await goto(failure.page, "/read/competitions/comp-alpha");
    await failure.page.route(
      "**/api/portal/competitions/**/attachments/**",
      (route) =>
        route.fulfill({
          status: 404,
          contentType: "application/json",
          body: "{}",
        }),
    );
    await failure.page.locator("[data-read-download]").first().click();
    await failure.page.waitForFunction(
      () =>
        document
          .querySelector("[data-read-download-status]")
          ?.getAttribute("data-download-state") === "failed",
    );
    assert.match(
      await failure.page.locator("[data-read-download-status]").innerText(),
      /下载失败，请重试或返回标准页面/,
    );
    await failure.context.close();
  });

  await check("/read/clubs/[slug]/[contentId] renders sanitized public content", async () => {
    const response = await goto(mainPage, "/read/clubs/quant-investment/club-entry");
    assert.equal(response.status(), 200);
    assertNoStore(response, "club");
    const text = await mainPage.locator("body").innerText();
    assert.match(text, /量化投资工作室/);
    assert.match(text, /合成社团活动/);
    assert.match(text, /公开社团正文/);
    const html = await response.text();
    assert.doesNotMatch(html, /SECRET-AUTHOR|SECRET-REVIEW|secret\.example/);
    assert.match(html, /返回社团页面/);
    assert.equal(await mainPage.evaluate(() => window.__readClubXss), undefined);
    await screenshot(mainPage, "club-1280");
  });

  await check("/read/notifications renders sanitized public notices", async () => {
    const response = await goto(mainPage, "/read/notifications");
    assert.equal(response.status(), 200);
    assertNoStore(response, "notices");
    const text = await mainPage.locator("body").innerText();
    assert.match(text, /通知公告/);
    assert.match(text, /合成公开通知/);
    assert.match(text, /公开通知正文/);
    const html = await response.text();
    assert.doesNotMatch(html, /__noticeXss|<script>window\.__noticeXss/);
    assert.doesNotMatch(html, /allowPopup/);
    assert.equal(await mainPage.evaluate(() => window.__noticeXss), undefined);
    await screenshot(mainPage, "notices-1280");
  });

  await check("/read/profiles/[userId]/experiences/[postId] renders public experience", async () => {
    const response = await goto(
      mainPage,
      "/read/profiles/user-1/experiences/post-1",
    );
    assert.equal(response.status(), 200);
    assertNoStore(response, "experience");
    const text = await mainPage.locator("body").innerText();
    assert.match(text, /经验分享/);
    assert.match(text, /合成经验/);
    assert.match(text, /公开经验正文/);
    const html = await response.text();
    assert.doesNotMatch(html, /__experienceXss|secret/);
    assert.equal(
      await mainPage.evaluate(() => window.__experienceXss),
      undefined,
    );
    await screenshot(mainPage, "experience-1280");
  });

  await check("/read/profiles/[userId]/experiences renders public list", async () => {
    const response = await goto(mainPage, "/read/profiles/user-1/experiences");
    assert.equal(response.status(), 200);
    assertNoStore(response, "experience-list");
    const text = await mainPage.locator("body").innerText();
    assert.match(text, /公开经验/);
    assert.match(text, /合成经验/);
    assert.match(text, /公开经验摘要/);
    assert.match(text, /经验分享/);
    assert.doesNotMatch(text, /SECRET|coverImage/);
    const html = await response.text();
    assert.match(
      html,
      /\/read\/profiles\/user-1\/experiences\/post-1/,
    );
    assert.match(html, /\/profile\/user-1\/experiences\/post-1/);
    await screenshot(mainPage, "experience-list-1280");
  });

  await check("empty content renders an explicit readable state", async () => {
    const detail = await goto(mainPage, "/read/competitions/comp-empty");
    assert.equal(detail.status(), 200);
    assert.match(await mainPage.locator("body").innerText(), /暂无详细内容/);

    const club = await goto(mainPage, "/read/clubs/quant-investment/club-empty");
    assert.equal(club.status(), 200);
    assert.match(await mainPage.locator("body").innerText(), /暂无详细内容/);
  });

  await check("empty competition list is not an error or blank page", async () => {
    mode = "empty";
    const response = await goto(mainPage, "/read/competitions");
    assert.equal(response.status(), 200);
    assertNoStore(response, "empty-list");
    const text = await mainPage.locator("body").innerText();
    assert.match(text, /暂无公开比赛/);
    assert.doesNotMatch(text, /合成比赛 Alpha/);

    const notices = await goto(mainPage, "/read/notifications");
    assert.equal(notices.status(), 200);
    assert.match(await mainPage.locator("body").innerText(), /暂无公开通知/);
    mode = "ok";
  });

  await check("read pages expose copy-link capability feedback", async () => {
    const path = "/read/competitions/comp-alpha";
    const state = (page) =>
      page
        .locator("[data-read-copy]")
        .getAttribute("data-copy-state");

    const supported = await newPage({
      ...(browserEngine === "firefox"
        ? {}
        : { permissions: ["clipboard-write"] }),
      name: "copy-success",
    });
    await goto(supported.page, path);
    await supported.page.waitForFunction(
      () =>
        document
          .querySelector("[data-read-copy]")
          ?.getAttribute("data-copy-state") === "ready",
    );
    const copyButton = supported.page.locator("[data-copy-read-link]");
    assert.equal(await copyButton.isVisible(), true);
    assert.equal(
      await supported.page.locator("[data-read-url]").innerText(),
      path,
    );
    await copyButton.click();
    await supported.page.waitForFunction(
      () =>
        document
          .querySelector("[data-read-copy]")
          ?.getAttribute("data-copy-state") === "success",
    );
    assert.match(
      await supported.page.locator("[data-copy-read-status]").innerText(),
      /已复制本页链接/,
    );
    await supported.context.close();

    const timing = await newPage({
      name: "copy-timing",
      initScript: () => {
        window.__copiedReadUrl = null;
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: (value) =>
              new Promise((resolve) => {
                window.__copiedReadUrl = value;
                setTimeout(resolve, 300);
              }),
          },
        });
      },
    });
    await goto(timing.page, path);
    await timing.page.waitForFunction(
      () =>
        document
          .querySelector("[data-read-copy]")
          ?.getAttribute("data-copy-state") === "ready",
    );
    await timing.page.locator("[data-copy-read-link]").click();
    assert.equal(await state(timing.page), "pending");
    await timing.page.waitForFunction(
      () =>
        document
          .querySelector("[data-read-copy]")
          ?.getAttribute("data-copy-state") === "success",
    );
    const copiedUrl = await timing.page.evaluate(
      () => window.__copiedReadUrl,
    );
    assert.equal(new URL(copiedUrl).pathname, path);
    assert.equal(
      await timing.page.locator("[data-copy-read-status]").innerText(),
      "已复制本页链接。",
    );
    await timing.context.close();

    const cases = [
      {
        state: "unsupported",
        init: () => {
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: undefined,
          });
        },
      },
      {
        state: "denied",
        init: () => {
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: {
              writeText: () =>
                Promise.reject(
                  Object.assign(new Error("denied"), {
                    name: "NotAllowedError",
                  }),
                ),
            },
          });
        },
      },
      {
        state: "failed",
        init: () => {
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: {
              writeText: () =>
                Promise.reject(new Error("synthetic clipboard failure")),
            },
          });
        },
      },
    ];

    for (const item of cases) {
      const pageBundle = await newPage({
        initScript: item.init,
        name: `copy-${item.state}`,
      });
      await goto(pageBundle.page, path);
      await pageBundle.page.waitForFunction(() => {
        const value = document
          .querySelector("[data-read-copy]")
          ?.getAttribute("data-copy-state");
        return value === "ready" || value === "unsupported";
      });

      const button = pageBundle.page.locator("[data-copy-read-link]");
      if (item.state !== "unsupported") {
        assert.equal(await button.isVisible(), true);
        await button.click();
        await pageBundle.page.waitForFunction(
          (expected) =>
            document
              .querySelector("[data-read-copy]")
              ?.getAttribute("data-copy-state") === expected,
          item.state,
        );
      }

      assert.equal(await state(pageBundle.page), item.state);
      assert.match(
        await pageBundle.page.locator("[data-copy-read-status]").innerText(),
        item.state === "unsupported"
          ? /不支持自动复制/
          : item.state === "denied"
            ? /复制被浏览器拒绝/
            : /复制失败/,
      );
      assert.equal(
        await button.isVisible(),
        item.state !== "unsupported",
      );
      assert.equal(
        await pageBundle.page.locator("[data-read-url]").innerText(),
        path,
      );
      if (item.state !== "unsupported") {
        assert.match(
          await pageBundle.page.evaluate(
            () => window.getSelection()?.toString() ?? "",
          ),
          /\/read\/competitions\/comp-alpha/,
          `${item.state}: failed copy must select the URL`,
        );
      }
      await pageBundle.context.close();
    }

    const timeout = await newPage({
      name: "copy-timeout",
      initScript: () => {
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: () => new Promise(() => {}),
          },
        });
      },
    });
    await goto(timeout.page, path);
    await timeout.page.waitForFunction(
      () =>
        document
          .querySelector("[data-read-copy]")
          ?.getAttribute("data-copy-state") === "ready",
    );
    await timeout.page.locator("[data-copy-read-link]").click();
    assert.equal(await state(timeout.page), "pending");
    await timeout.page.waitForFunction(
      () =>
        document
          .querySelector("[data-read-copy]")
          ?.getAttribute("data-copy-state") === "failed",
      undefined,
      { timeout: 8_000 },
    );
    assert.match(
      await timeout.page.locator("[data-copy-read-status]").innerText(),
      /复制失败/,
    );
    await timeout.context.close();
  });

  await check("read pages expose landmarks and keyboard-focusable links", async () => {
    const response = await goto(mainPage, "/read/competitions/comp-alpha");
    assert.equal(response.status(), 200);
    assert.equal(await mainPage.locator("main").count(), 1);
    assert.equal(await mainPage.locator("h1").count(), 1);
    assert.equal(
      await mainPage.locator('nav[aria-label="简洁阅读导航"]').count(),
      1,
    );
    assert.equal(
      await mainPage.locator('nav[aria-label="页面操作"]').count(),
      1,
    );
    assert.equal(await mainPage.locator("footer").count(), 1);

    const focused = [];
    for (let index = 0; index < 8; index += 1) {
      await mainPage.keyboard.press("Tab");
      focused.push(
        await mainPage.evaluate(() => ({
          tag: document.activeElement?.tagName ?? "",
          href: document.activeElement?.getAttribute("href") ?? "",
          outline: document.activeElement
            ? getComputedStyle(document.activeElement).outlineStyle
            : "",
        })),
      );
    }
    assert.ok(
      focused.some((item) => item.tag === "A" && item.href),
      `keyboard focus did not reach a link: ${JSON.stringify(focused)}`,
    );
    assert.ok(
      focused.some((item) => item.tag === "A" && item.outline !== "none"),
      `keyboard focus ring missing: ${JSON.stringify(focused)}`,
    );
  });

  await check("read pages keep heading, link and image semantics at 200% zoom", async () => {
    const zoom = await newPage({
      viewport: { width: 640, height: 900 },
      name: "zoom-200",
    });
    try {
      for (const [path, name] of [
        ["/read/competitions", "list"],
        ["/read/competitions/comp-alpha", "detail"],
        ["/read/clubs/quant-investment/club-entry", "club"],
        ["/read/notifications", "notices"],
        ["/read/profiles/user-1/experiences", "experience-list"],
        ["/read/profiles/user-1/experiences/post-1", "experience"],
      ]) {
        const response = await goto(zoom.page, path);
        assert.equal(response.status(), 200, `${name}: status`);
        assert.equal(await zoom.page.locator("h1").count(), 1, `${name}: one h1`);
        assert.equal(await zoom.page.locator("main").count(), 1, `${name}: main`);
        assert.equal(await zoom.page.locator("footer").count(), 1, `${name}: footer`);
        const invalidLinks = await zoom.page.locator("a").evaluateAll((nodes) =>
          nodes.filter(
            (node) =>
              !(node.textContent ?? "").trim() &&
              !(node.getAttribute("aria-label") ?? "").trim(),
          ).length,
        );
        assert.equal(invalidLinks, 0, `${name}: link names`);
        const missingAlt = await zoom.page.locator("img").evaluateAll((nodes) =>
          nodes.filter((node) => !node.hasAttribute("alt")).length,
        );
        assert.equal(missingAlt, 0, `${name}: image alt`);
        await assertNoOverflow(zoom.page, `${name}-zoom-200`);
      }
    } finally {
      await zoom.context.close();
    }
  });

  await check("non-public, cross-club and unknown objects return 404", async () => {
    for (const [path, name] of [
      ["/read/competitions/comp-draft", "draft"],
      ["/read/competitions/missing", "missing"],
      ["/read/clubs/quant-investment/club-cross", "cross-club"],
      ["/read/clubs/unknown/club-entry", "unknown-club"],
      ["/read/profiles/user-1/experiences/missing", "missing-experience"],
      ["/read/profiles/missing/experiences", "missing-experience-list"],
    ]) {
      const response = await goto(mainPage, path);
      assert.equal(response.status(), 404, `${name}: expected 404`);
      assertNoStore(response, name);
      assert.equal(response.request().redirectedFrom(), null, `${name}: direct 404`);
      assert.equal(new URL(mainPage.url()).pathname, path, `${name}: URL must stay`);
      const text = await mainPage.locator("body").innerText();
      assert.match(text, /内容不存在或未公开/, `${name}: generic 404 copy`);
      assert.match(
        text,
        /追踪号：[A-Za-z0-9_-]{1,64}/,
        `${name}: trace id`,
      );
      assert.doesNotMatch(text, /SECRET/, `${name}: private field leaked`);
      assert.match(text, /返回公开比赛列表/, `${name}: return link missing`);
    }
  });

  await check("defense-in-depth rejects 200 responses for non-public rows", async () => {
    mode = "leak";
    for (const [path, name] of [
      ["/read/competitions/comp-draft", "draft-200"],
      ["/read/competitions/comp-archived", "archived-200"],
      ["/read/clubs/quant-investment/club-offline", "offline-200"],
      ["/read/clubs/quant-investment/club-cross", "cross-club-200"],
    ]) {
      const response = await goto(mainPage, path);
      assert.equal(response.status(), 404, `${name}: expected 404`);
      assertNoStore(response, name);
      assert.equal(response.request().redirectedFrom(), null, `${name}: direct 404`);
      assert.equal(new URL(mainPage.url()).pathname, path, `${name}: URL must stay`);
      const text = await mainPage.locator("body").innerText();
      assert.match(text, /内容不存在或未公开/, `${name}: generic 404 copy`);
      assert.match(
        text,
        /追踪号：[A-Za-z0-9_-]{1,64}/,
        `${name}: trace id`,
      );
      assert.doesNotMatch(text, /SECRET/, `${name}: private field leaked`);
    }
    mode = "ok";
  });

  await check("synthetic admin cookie does not widen read-only access", async () => {
    const admin = await newPage({
      extraHTTPHeaders: {
        Cookie: "authjs.session-token=synthetic-admin",
      },
      name: "admin-cookie",
    });
    const publicPage = await goto(
      admin.page,
      "/read/competitions/comp-alpha",
    );
    assert.equal(publicPage.status(), 200);
    assert.doesNotMatch(
      await admin.page.locator("body").innerText(),
      /SECRET-ATTACHMENT|SECRET-RELATED/,
    );
    const draft = await goto(
      admin.page,
      "/read/competitions/comp-draft",
    );
    assert.equal(draft.status(), 404);
    const cross = await goto(
      admin.page,
      "/read/clubs/quant-investment/club-cross",
    );
    assert.equal(cross.status(), 404);
    await admin.context.close();
  });

  await check("offline club content is hidden from standard and read entries", async () => {
    const standard = await goto(mainPage, "/clubs/quant-investment/club-offline");
    assert.equal(standard.status(), 404);
    const read = await goto(mainPage, "/read/clubs/quant-investment/club-offline");
    assert.equal(read.status(), 404);
    assert.equal(
      new URL(mainPage.url()).pathname,
      "/read/clubs/quant-investment/club-offline",
    );
    assert.match(await mainPage.locator("body").innerText(), /内容不存在或未公开/);
  });

  await check("published-to-offline hides both read and standard entries without stale text", async () => {
    mode = "ok";
    const before = await goto(
      mainPage,
      "/read/clubs/quant-investment/club-entry",
    );
    assert.equal(before.status(), 200);
    assert.match(await mainPage.locator("body").innerText(), /公开社团正文/);

    mode = "offline-entry";
    const read = await goto(
      mainPage,
      "/read/clubs/quant-investment/club-entry",
    );
    assert.equal(read.status(), 404);
    const readText = await mainPage.locator("body").innerText();
    assert.match(readText, /内容不存在或未公开/);
    assert.doesNotMatch(readText, /公开社团正文/);

    const standard = await goto(
      mainPage,
      "/clubs/quant-investment/club-entry",
    );
    assert.equal(standard.status(), 404);
    mode = "ok";
  });

  await check("API data failure returns a direct readable 503 page with links", async () => {
    mode = "error";
    for (const [path, name] of [
      ["/read/competitions", "list-error"],
      ["/read/competitions/comp-alpha", "detail-error"],
      ["/read/clubs/quant-investment/club-entry", "club-error"],
      ["/read/notifications", "notices-error"],
      ["/read/profiles/user-1/experiences/post-1", "experience-error"],
      ["/read/profiles/user-1/experiences", "experience-list-error"],
    ]) {
      const response = await goto(mainPage, path);
      assert.equal(response.status(), 503, `${name}: expected 503 status`);
      assertNoStore(response, name);
      assert.equal(response.request().redirectedFrom(), null, `${name}: direct 503`);
      assert.equal(new URL(mainPage.url()).pathname, path, `${name}: URL must stay`);
      const text = await mainPage.locator("body").innerText();
      assert.match(text, /内容暂时无法读取/, `${name}: error copy`);
      assert.match(text, /重新加载/, `${name}: retry link`);
      assert.match(text, /返回公开比赛列表/, `${name}: back link`);
      assert.match(text, /追踪号：[A-Za-z0-9_-]{1,64}/, `${name}: trace id`);
      assert.doesNotMatch(text, /synthetic data failure|API_SERVICE_TOKEN|stack/i, `${name}: leaked details`);
    }
    mode = "ok";
  });

  await check("transient access-gate failure also fails closed for /read", async () => {
    mode = "gate-error";
    const response = await goto(mainPage, "/read/competitions");
    assert.equal(response.status(), 503);
    const text = await mainPage.locator("body").innerText();
    assert.match(text, /服务暂不可用，请稍后重试。/);
    assert.doesNotMatch(text, /合成比赛 Alpha/);
    mode = "ok";
  });

  await check("explicit access-gate 403 still redirects to the policy page", async () => {
    mode = "gate-forbidden";
    const response = await goto(mainPage, "/read/competitions");
    assert.equal(response.status(), 200);
    assert.match(mainPage.url(), /\/errors\/forbidden\?mode=regional-policy/);
    assert.match(await mainPage.locator("body").innerText(), /访问已被策略拦截|无权访问/);

    // A dotted object ID must still pass through the proxy matcher.
    await goto(mainPage, "/read/competitions/foo.bar");
    assert.match(mainPage.url(), /\/errors\/forbidden\?mode=regional-policy/);
    mode = "ok";
  });

  await check("read-only gate 4xx still fails closed", async () => {
    for (const gateMode of ["gate-unauthorized", "gate-rate-limited"]) {
      mode = gateMode;
      const response = await goto(mainPage, "/read/competitions");
      assert.equal(response.status(), 503, gateMode);
      assert.match(
        await mainPage.locator("body").innerText(),
        /服务暂不可用/,
        gateMode,
      );
      mode = "ok";
    }
  });

  await check("degraded and unsupported user agents get no fixed notice on /read", async () => {
    for (const [ua, level] of [
      [CHROME_110_UA, "degraded"],
      [IE11_UA, "unsupported"],
    ]) {
      const simulated = await newPage({ userAgent: ua, viewport: { width: 375, height: 667 }, name: `ua-${level}` });
      const response = await goto(simulated.page, "/read/competitions");
      assert.equal(response.status(), 200);
      assert.equal(
        await simulated.page.locator("html").getAttribute("data-browser-support"),
        null,
        `${level}: read routes bypass the root layout`,
      );
      assert.equal(await simulated.page.locator("#browser-support-notice").count(), 0);
      assert.match(await simulated.page.locator("body").innerText(), /合成比赛 Alpha/);

      await goto(simulated.page, "/errors/not-found");
      assert.equal(
        await simulated.page.locator("html").getAttribute("data-browser-support"),
        level,
      );
      assert.equal(await simulated.page.locator("#browser-support-notice").count(), 1);
      await simulated.context.close();
    }
  });

  await check("JavaScript disabled keeps content and the noscript/footer entry", async () => {
    const noJs = await newPage({ javaScriptEnabled: false, name: "no-js" });
    const response = await goto(noJs.page, "/competitions");
    assert.equal(response.status(), 200);
    const text = await noJs.page.locator("body").innerText();
    assert.match(text, /JavaScript 已禁用或未加载/);
    assert.equal(await noJs.page.locator('noscript a[href="/read/competitions"]').count(), 1);
    assert.equal(await noJs.page.locator('footer a[href="/read/competitions"]').count(), 1);

    await noJs.page.locator('noscript a[href="/read/competitions"]').click();
    await noJs.page.waitForURL("**/read/competitions");
    assert.match(await noJs.page.locator("body").innerText(), /合成比赛 Alpha/);
    assert.equal(
      await noJs.page.locator("[data-copy-read-link]").isVisible(),
      false,
    );
    assert.equal(
      await noJs.page.locator("[data-read-url]").innerText(),
      "/read/competitions",
    );
    await screenshot(noJs.page, "no-js-list-1280");

    for (const [path, expected] of [
      ["/read/competitions", "合成比赛 Alpha"],
      ["/read/competitions/comp-alpha", "公开正文"],
      ["/read/clubs/quant-investment/club-entry", "公开社团正文"],
      ["/read/notifications", "公开通知正文"],
      ["/read/profiles/user-1/experiences/post-1", "公开经验正文"],
      ["/read/profiles/user-1/experiences", "公开经验摘要"],
    ]) {
      const response = await goto(noJs.page, path);
      assert.equal(response.status(), 200, `no-js ${path}`);
      assert.match(await noJs.page.locator("body").innerText(), new RegExp(expected), `no-js ${path}`);
      assert.equal(
        await noJs.page.locator("[data-copy-read-link]").isVisible(),
        false,
        `no-js ${path}: copy button must stay hidden`,
      );
    }

    const missing = await goto(noJs.page, "/read/competitions/comp-draft");
    assert.equal(missing.status(), 404);
    assert.equal(
      new URL(noJs.page.url()).pathname,
      "/read/competitions/comp-draft",
    );
    assert.match(await noJs.page.locator("body").innerText(), /内容不存在或未公开/);
    await noJs.context.close();

    const noJsErrorMode = await newPage({ javaScriptEnabled: false, name: "no-js-api-error" });
    mode = "error";
    const errorResponse = await goto(noJsErrorMode.page, "/read/competitions");
    assert.equal(errorResponse.status(), 503);
    assert.equal(
      new URL(noJsErrorMode.page.url()).pathname,
      "/read/competitions",
    );
    assert.match(await noJsErrorMode.page.locator("body").innerText(), /内容暂时无法读取/);
    mode = "ok";
    await noJsErrorMode.context.close();
  });

  await check("JavaScript disabled at 320 keeps read content and links", async () => {
    const noJsNarrow = await newPage({
      javaScriptEnabled: false,
      viewport: { width: 320, height: 568 },
      name: "no-js-320",
    });
    const response = await goto(noJsNarrow.page, "/read/competitions/comp-alpha");
    assert.equal(response.status(), 200);
    await assertNoOverflow(noJsNarrow.page, "no-js-320");
    assert.match(await noJsNarrow.page.locator("body").innerText(), /公开正文/);
    assert.ok(
      await noJsNarrow.page
        .getByRole("link", { name: "返回公开比赛列表" })
        .isVisible(),
    );
    await screenshot(noJsNarrow.page, "no-js-detail-320");
    await noJsNarrow.context.close();
  });

  await check("blocked JS chunks still allow footer navigation into /read", async () => {
    const blocked = await newPage({ name: "blocked-chunks" });
    await blocked.page.route("**/_next/static/chunks/**", (route) => route.abort());
    const response = await goto(blocked.page, "/competitions");
    assert.equal(response.status(), 200);
    const footerLink = blocked.page.locator('footer a[href="/read/competitions"]');
    await footerLink.waitFor();
    await footerLink.click();
    await blocked.page.waitForURL("**/read/competitions");
    assert.match(await blocked.page.locator("body").innerText(), /合成比赛 Alpha/);
    await blocked.context.close();
  });

  await check("blocked CSS still leaves the inline read styles readable", async () => {
    const noCss = await newPage({ name: "no-css" });
    await noCss.page.route("**/*.css", (route) => route.abort());
    const response = await goto(noCss.page, "/read/competitions/comp-alpha");
    assert.equal(response.status(), 200);
    assert.match(await noCss.page.locator("body").innerText(), /公开正文/);
    const background = await noCss.page
      .locator(".read-root")
      .evaluate((node) => getComputedStyle(node).backgroundColor);
    assert.equal(background, "rgb(255, 255, 255)");
    await noCss.context.close();
  });

  await check("320/375 viewports have no horizontal overflow", async () => {
    for (const [width, height] of [
      [375, 667],
      [320, 568],
    ]) {
      const narrow = await newPage({ viewport: { width, height }, name: `narrow-${width}` });
      for (const [path, name] of [
        ["/read/competitions", "list"],
        ["/read/competitions/comp-alpha", "detail"],
        ["/read/clubs/quant-investment/club-entry", "club"],
        ["/read/notifications", "notices"],
        ["/read/profiles/user-1/experiences", "experience-list"],
        ["/read/profiles/user-1/experiences/post-1", "experience"],
        ["/read/competitions/comp-draft", "not-found"],
      ]) {
        const response = await goto(narrow.page, path);
        assert.equal(response.status(), path.endsWith("comp-draft") ? 404 : 200, `${name}: status`);
        await assertNoOverflow(narrow.page, `${name}-${width}`);
        if (name === "detail" && width === 320) {
          const tableMetrics = await narrow.page
            .locator(".read-rich")
            .evaluate((node) => {
              const table = node.querySelector("table");
              return {
                richWidth: node.clientWidth,
                tableWidth: table
                  ? table.getBoundingClientRect().width
                  : 0,
              };
            });
          assert.ok(
            tableMetrics.tableWidth > tableMetrics.richWidth,
            `table-320: table should exceed its scroll container ${JSON.stringify(tableMetrics)}`,
          );
        }
        assert.ok(
          await narrow.page.getByRole("link", { name: /公开比赛|返回公开比赛列表|公开比赛简洁阅读/ }).first().isVisible(),
          `${name}-${width}: return link not visible`,
        );
        if (width === 320) {
          await narrow.page.evaluate(() => {
            document.documentElement.style.zoom = "2";
          });
          await assertNoOverflow(narrow.page, `${name}-${width}-zoom200`);
          await narrow.page.evaluate(() => {
            document.documentElement.style.zoom = "";
          });
        }
        await screenshot(narrow.page, `${name}-${width}`);
      }

      mode = "error";
      const errorResponse = await goto(narrow.page, "/read/competitions");
      assert.equal(errorResponse.status(), 503);
      await assertNoOverflow(narrow.page, `error-${width}`);
      assert.ok(await narrow.page.getByRole("link", { name: "重新加载" }).isVisible());
      await screenshot(narrow.page, `error-${width}`);
      mode = "ok";
      await narrow.context.close();
    }
  });

  await check("current browser support level and read-page notice suppression", async () => {
    await goto(mainPage, "/read/competitions");
    assert.equal(await mainPage.locator("#browser-support-notice").count(), 0);

    await goto(mainPage, "/errors/not-found");
    const level = await mainPage.locator("html").getAttribute("data-browser-support");
    assert.equal(level, expectedLevel, `expected ${expectedLevel}, got ${level}`);
    const expectedNotice = expectedLevel === "full" ? 0 : 1;
    assert.equal(
      await mainPage.locator("#browser-support-notice").count(),
      expectedNotice,
    );
  });

  if (expectedLevel === "full") {
    await check("no page errors on the current browser", async () => {
      assert.deepEqual(main.errors, [], "page errors: " + main.errors.join(" | "));
    });
  }
}

try {
  await new Promise((resolve, reject) => {
    server.once("error", (error) => {
      if (error.code === "EADDRINUSE") {
        reject(
          new Error(
            `Port ${apiPort} is already in use; stop the existing API before running this harness.`,
          ),
        );
      } else {
        reject(error);
      }
    });
    server.listen(apiPort, "127.0.0.1", resolve);
  });

  await run();
} catch (error) {
  failure = error;
  console.error(error);
} finally {
  const reportPath = join(output, "report.json");
  try {
    const report = {
      origin,
      executablePath,
      browserVersion,
      label,
      expectedLevel,
      webSha,
      worktreeDirty: worktreeStatus.length > 0,
      releaseMode,
      syntheticApi: `http://127.0.0.1:${apiPort}`,
      note: "Synthetic API stub; not a real API integration or production run.",
      viewport: "1280x800, 375x667, 320x568",
      generatedAt: new Date().toISOString(),
      checks,
      pageErrorsByPage,
      failure: failure ? String(failure.message ?? failure) : null,
    };
    await mkdir(output, { recursive: true });
    await writeFile(reportPath, JSON.stringify(report, null, 2), "utf8");
    if (failure) console.error(`Report written to ${reportPath}`);
    else console.log(`Passed ${checks.length} checks; report: ${reportPath}`);
  } catch (reportError) {
    console.error("Could not write report:", reportError);
  }
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
  if (failure) process.exitCode = 1;
}
