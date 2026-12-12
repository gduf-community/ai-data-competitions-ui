// Manual browser regression. Start the paired Web/API with disposable synthetic
// data first; no database or storage management code belongs in this consumer.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { chromium } from "playwright-core";

const origin = process.env.TEST_WEB_ORIGIN;
const executablePath = process.env.TEST_BROWSER_EXECUTABLE;
if (!origin || !executablePath || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)) {
  throw Error("Set a loopback TEST_WEB_ORIGIN with synthetic data and TEST_BROWSER_EXECUTABLE.");
}
const fixture = process.env.TEST_AWARD_FIXTURE_FILE
  ? JSON.parse(await readFile(process.env.TEST_AWARD_FIXTURE_FILE, "utf8")) : null;
if (fixture) {
  assert.ok(Number.isInteger(fixture.year) && fixture.year >= 1000 && fixture.year <= 9999);
  assert.ok(Array.isArray(fixture.competitionIds) && fixture.competitionIds.every(id => /^[0-9a-f-]{36}$/i.test(id)));
  assert.ok(Number.isSafeInteger(fixture.certificateCount) && fixture.certificateCount > 0);
}
const output = resolve(".verification/awards-gallery");
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath });
const checks = [];
// Optional headers target only an existing disposable test ingress, never production.
let testClient = 210;
const testHeaders = () => process.env.TEST_BROWSER_CLIENT_IP_PREFIX
  ? { "x-test-client-ip": process.env.TEST_BROWSER_CLIENT_IP_PREFIX + (++testClient) } : undefined;
try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: "reduce", extraHTTPHeaders: testHeaders() });
    try {
      const page = await context.newPage();
      const overview = await page.goto(new URL("/awards", origin).href);
      assert.equal(overview.status(), 200);
      await page.getByRole("heading", { name: "荣誉展示", exact: true }).waitFor();
      assert.equal(await page.getByRole("main").locator("img").count(), 0);
      for (const year of ["0000", "02030", "2030.0", "10000"]) {
        const response = await page.goto(new URL("/awards/year/" + year, origin).href);
        assert.equal(response.status(), 404, "Invalid years must not become streamed HTTP 200");
        await page.getByRole("heading", { name: "未找到对应的公开荣誉记录", exact: true }).waitFor();
        checks.push({ viewport, path: "/awards/year/" + year, status: response.status() });
      }
      if (fixture) {
        const response = await page.goto(new URL("/awards/year/" + fixture.year, origin).href);
        assert.equal(response.status(), 200);
        const main = page.getByRole("main");
        await page.getByRole("heading", { name: fixture.year + "年获奖比赛", exact: true }).waitFor();
        await main.getByText(`已公开${fixture.competitionIds.length}项比赛、${fixture.certificateCount}份获奖证书。`, { exact: true }).waitFor();
        assert.equal(await main.locator("img").count(), 0);
        for (const id of fixture.competitionIds) assert.equal(await main.locator(`a[href="/awards/year/${fixture.year}/${id}"]`).count(), 1);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await page.screenshot({ path: join(output, `year-${viewport.width}.png`), fullPage: true });
        checks.push({ viewport, year: fixture.year, status: response.status(), certificateImages: 0 });
        if (fixture.galleryCompetitionId) {
          assert.ok(fixture.competitionIds.includes(fixture.galleryCompetitionId));
          assert.ok(Number.isSafeInteger(fixture.galleryCertificateCount) && fixture.galleryCertificateCount > 0);
          const base = `/awards/year/${fixture.year}/${fixture.galleryCompetitionId}`;
          const cards = () => page.getByRole("main").locator('a[href^="/awards/"]:not([href^="/awards/year/"])');
          const response = await page.goto(new URL(base, origin).href);
          assert.equal(response.status(), 200);
          assert.equal(await cards().count(), Math.min(fixture.galleryCertificateCount, 24));
          assert.equal(await page.getByRole("main").locator(`a[href="/competitions/${fixture.galleryCompetitionId}"]`).count(), 1);
          await page.goto(new URL(base + "?levels=" + encodeURIComponent("无匹配的合成等级"), origin).href);
          await page.getByRole("main").getByText(/^本页暂无公开证书/).waitFor();
          const reset = page.getByRole("link", { name: "清除筛选，返回赛事首页", exact: true });
          assert.equal(await reset.getAttribute("href"), base);
          await reset.click();
          await page.waitForURL(url => url.pathname === base && url.search === "");
          await cards().nth(Math.min(fixture.galleryCertificateCount, 24) - 1).waitFor();
          assert.equal(await cards().count(), Math.min(fixture.galleryCertificateCount, 24));
          if (fixture.galleryCertificateCount > 24) {
            await page.getByRole("navigation", { name: "获奖证书分页" }).getByRole("link", { name: "下一页", exact: true }).click();
            await page.waitForURL(url => url.searchParams.get("page") === "2");
            await page.reload();
            assert.equal(await cards().count(), Math.min(24, fixture.galleryCertificateCount - 24));
            await page.goBack();
            await page.waitForURL(url => !url.searchParams.has("page"));
            await cards().nth(23).waitFor();
            assert.equal(await cards().count(), 24);
          }
          checks.push({ viewport, path: base, emptyFilterRecovered: true, paginationRestored: fixture.galleryCertificateCount > 24 });
        }
      }
    } finally { await context.close(); }
  }
  // This fixture runs against the paired, disposable API browser harness only.
  if (process.env.TEST_HONOR_BROWSER_FIXTURE === "1") {
    for (const width of [360, 1440]) {
      const context = await browser.newContext({ baseURL: origin, viewport: { width, height: 850 }, reducedMotion: "reduce" });
      try {
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        const link = name => page.getByRole("link", { name, exact: true }).first();
        const input = page.locator('input[aria-label^="搜索"]').first();
        const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await page.goto("/awards");
        await input.fill("星河");
        await page.getByText(/共匹配 22 份证书/).waitFor();
        assert.ok(await input.evaluate(element => document.activeElement === element));
        await fits();
        await link("仅看 2026 年").click();
        await page.waitForURL(url => url.pathname === "/awards/year/2026");
        await link("仅看本赛事").click();
        await page.waitForURL(url => url.pathname.startsWith("/awards/year/2026/"));
        await link("仅看一等奖").click();
        await page.getByText(/共匹配 21 份证书/).waitFor();
        await link("下一页").click();
        await page.getByText(/第 2 页/).waitFor();
        const previous = page.url();
        await page.locator('li[id^="hit-"] h2').first().click();
        await link("返回搜索结果").click();
        await page.getByText(/第 2 页/).waitFor();
        assert.equal(page.url().split("#")[0], previous);
        await page.getByRole("button", { name: "清空搜索" }).click();
        await page.waitForURL(url => !url.searchParams.has("q") && url.searchParams.get("levels") === "一等奖" && !url.searchParams.has("page"));
        await link("重置全部").click();
        await page.waitForURL(url => !url.search);
        await input.fill("绝无此赛事");
        await page.getByText(/没有匹配结果/).waitFor();
        await fits();
        await page.goto("/hall-of-fame");
        await input.fill("星河人物");
        await page.getByText(/共匹配 1 人/).waitFor();
        await fits();
        await page.goto("/sign-in");
        await page.locator('input[type="email"]').fill(process.env.TEST_HONOR_EMAIL);
        await page.locator('input[type="password"]').fill(process.env.TEST_HONOR_PASSWORD);
        await page.locator('button[type="submit"]').first().click();
        await page.waitForURL(url => url.pathname !== "/sign-in");
        await page.goto("/me/achievements?status=rejected");
        await page.getByText(/比赛资料暂不可用/).waitFor();
        await fits();
        await page.getByRole("button", { name: "查看证书与审核详情" }).press("Enter");
        await page.getByRole("dialog").waitFor();
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").waitFor({ state: "hidden" });
        const status = page.locator("#my-award-status");
        await status.selectOption("pending");
        await link("待审合成证书").click();
        await page.getByText("浏览器数学测试0", { exact: true }).first().waitFor();
        await page.goBack();
        await link("待审合成证书").waitFor();
        assert.equal(await status.inputValue(), "pending");
        await fits();
        assert.deepEqual(errors, []);
        await page.goto("/admin/award-reviews");
        await page.getByRole("button", { name: "已通过", exact: true }).click();
        const cards = page.locator("span.truncate").filter({ hasText: "合成星河建模大赛" });
        await cards.first().waitFor();
        assert.equal(await cards.count(), width === 360 ? 3 : 9);
        for (const name of ["选择比赛", "选择年份"]) {
          const trigger = page.getByRole("combobox", { name, exact: true });
          await trigger.press("Enter");
          await page.locator("[cmdk-root]:focus").waitFor();
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("Enter");
          await trigger.getByRole("button", { name: /^移除 / }).waitFor();
          await page.keyboard.press("Escape");
        }
        await page.getByRole("button", { name: "待审核", exact: true }).click();
        await page.getByRole("main").getByText("待审合成证书", { exact: true }).waitFor();
        for (const name of ["选择比赛", "选择年份"]) {
          assert.equal(await page.getByRole("combobox", { name, exact: true }).innerText(), name);
        }
        await fits();
        assert.deepEqual(errors, []);
        checks.push({ width, searchReturn: true, personalStatusRestored: true, adminKeyboardFilters: true });
      } finally { await context.close(); }
    }
  }
  if (fixture?.galleryCompetitionId) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1800 }, javaScriptEnabled: false, extraHTTPHeaders: testHeaders() });
    try {
      const page = await context.newPage();
      await page.goto(new URL(`/awards/year/${fixture.year}/${fixture.galleryCompetitionId}`, origin).href);
      const discovery = await page.getByRole("main").evaluate(main => {
        const cards = [...main.querySelectorAll('a[href^="/awards/"]:not([href^="/awards/year/"])')];
        const visible = cards.filter(card => card.firstElementChild.getBoundingClientRect().top < innerHeight);
        return { cards: cards.length, images: main.querySelectorAll("img").length, visible: visible.length, visibleImages: visible.filter(card => card.querySelector("img")).length };
      });
      assert.equal(discovery.images, discovery.cards, "Every possible first-viewport image must be discoverable before hydration");
      assert.equal(discovery.visibleImages, discovery.visible);
      checks.push({ javaScript: false, discovery });
    } finally { await context.close(); }
  }
  if (fixture?.homepageAwardId) {
    assert.match(fixture.homepageAwardId, /^[0-9a-f-]{36}$/i);
    for (const mode of ["normal", "reduced", "no-observer"]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: mode === "reduced" ? "reduce" : "no-preference", extraHTTPHeaders: testHeaders() });
      if (mode === "no-observer") await context.addInitScript(() => { window.IntersectionObserver = undefined; });
      try {
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await page.goto(new URL("/", origin).href);
        const card = page.locator(`a[href="/awards/${fixture.homepageAwardId}"]`);
        await card.scrollIntoViewIfNeeded();
        await page.waitForFunction(id => {
          const card = document.querySelector(`a[href="/awards/${id}"]`);
          const image = card?.querySelector("img");
          if (!image?.complete || !image.naturalWidth) return false;
          for (let node = card; node; node = node.parentElement) if (getComputedStyle(node).opacity === "0") return false;
          return true;
        }, fixture.homepageAwardId);
        assert.deepEqual(errors, []);
        assert.equal(await page.getByRole("heading", { name: "加载失败", exact: true }).count(), 0);
        checks.push({ mode, intersectionObserver: mode !== "no-observer", homepageCardVisible: true });
      } finally { await context.close(); }
    }
  }
  if (fixture?.responsiveCertificateId) {
    assert.match(fixture.responsiveCertificateId, /^[0-9a-f-]{36}$/i);
    const ready = async image => {
      for (let attempt = 0; attempt < 200; attempt++) {
        if (await image.count() && await image.evaluate(node => node.complete && node.naturalWidth > 0)) return;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      throw Error("Selected certificate image did not complete");
    };
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      for (const dpr of [1, 2, 3]) {
        const context = await browser.newContext({ viewport, deviceScaleFactor: dpr, reducedMotion: "reduce", extraHTTPHeaders: testHeaders() });
        try {
          const page = await context.newPage(), pending = new Set(), navigationEvents = [];
          page.on("request", request => pending.add(request.url()));
          for (const event of ["requestfinished", "requestfailed"]) page.on(event, request => {
            pending.delete(request.url());
            navigationEvents.push({ event, url: request.url(), failure: request.failure()?.errorText });
          });
          page.on("response", response => navigationEvents.push({ event: "response", url: response.url(), status: response.status() }));
          for (const stage of ["C", "D"]) {
            const route = stage === "C" ? `/awards/year/${fixture.year}/${fixture.galleryCompetitionId}` : `/awards/${fixture.responsiveCertificateId}`;
            console.log(JSON.stringify({ stage, viewport, dpr, navigation: route }));
            try {
              assert.equal((await page.goto(new URL(route, origin).href)).status(), 200);
            } catch (error) {
              const dom = await page.evaluate(() => ({ readyState: document.readyState, title: document.title,
                images: [...document.querySelectorAll("main img")].map(image => ({ src: image.currentSrc, complete: image.complete, width: image.naturalWidth })),
                resources: performance.getEntriesByType("resource").map(resource => resource.toJSON()) }));
              await writeFile(join(output, "navigation-failure.json"), JSON.stringify({ stage, viewport, dpr, pending: [...pending], dom, events: navigationEvents }, null, 2));
              throw error;
            }
            const image = stage === "C" ? page.locator(`a[href="/awards/${fixture.responsiveCertificateId}"] img`) : page.getByRole("main").locator("img");
            await image.scrollIntoViewIfNeeded(); await ready(image);
            const sample = await image.evaluate(async node => {
              const response = await fetch(node.currentSrc); if (!response.ok) throw Error("Selected asset fetch failed");
              const bitmap = await createImageBitmap(await response.blob()), box = node.getBoundingClientRect();
              const value = { src: node.currentSrc, box: { width: box.width, height: box.height }, pixels: { width: bitmap.width, height: bitmap.height }, fit: getComputedStyle(node).objectFit, picture: node.parentElement.tagName === "PICTURE" };
              bitmap.close(); return value;
            });
            assert.ok(sample.picture); assert.equal(sample.fit, "contain");
            const selected = new URL(sample.src); assert.equal(selected.pathname, "/api/portal/assets"); assert.ok(selected.searchParams.has("version"));
            const ratio = sample.pixels.width / sample.pixels.height, width = Math.min(sample.box.width, sample.box.height * ratio);
            const required = Math.max(width, width / ratio) * dpr;
            assert.ok(Math.max(sample.pixels.width, sample.pixels.height) + 1 >= Math.min(required, fixture.responsiveMaxDimension ?? 1920));
            const preloads = await page.locator('link[rel="preload"][as="image"]').evaluateAll(nodes => nodes.map(node => node.href));
            assert.ok(preloads.every(url => url === sample.src), "Image preload must match the native selected URL");
            checks.push({ stage, viewport, dpr, requiredPixels: required, sample });
          }
        } finally { await context.close(); }
      }
    }
    if (fixture.missingVariantCertificateId) {
      assert.match(fixture.missingVariantCertificateId, /^[0-9a-f-]{36}$/i);
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, extraHTTPHeaders: testHeaders() });
      try {
        const page = await context.newPage(), requests = [];
        page.on("request", request => { if (new URL(request.url()).pathname === "/api/portal/assets") requests.push(request.url()); });
        assert.equal((await page.goto(new URL(`/awards/${fixture.missingVariantCertificateId}`, origin).href)).status(), 200);
        const image = page.getByRole("main").locator("img"); await ready(image);
        const selected = await image.evaluate(node => node.currentSrc);
        assert.equal(selected, new URL(fixture.fallbackVariantUrl, origin).href);
        assert.ok(requests.includes(new URL(fixture.missingVariantUrl, origin).href));
        assert.ok(requests.includes(selected));
        checks.push({ missingVariantFallback: true, selected, distinctAssetRequests: new Set(requests).size });
      } finally { await context.close(); }
    }
  }

  await writeFile(join(output, "report.json"), JSON.stringify({ browser: browser.version(), checks }, null, 2));
  console.log(JSON.stringify({ browser: browser.version(), checks: checks.length, output }));
} finally { await browser.close(); }
