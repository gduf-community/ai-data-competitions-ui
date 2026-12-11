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
try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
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
  await writeFile(join(output, "report.json"), JSON.stringify({ browser: browser.version(), checks }, null, 2));
  console.log(JSON.stringify({ browser: browser.version(), checks: checks.length, output }));
} finally { await browser.close(); }
