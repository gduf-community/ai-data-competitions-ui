// Manual behavioral regression for the #20 review fixes.
// Requires a running Web instance and an authenticated storage state.
//
//   $env:TEST_WEB_ORIGIN = "http://localhost:3000"
//   $env:TEST_STORAGE_STATE = "D:\path\to\storage-state.json"
//   $env:TEST_COMPETITION_ID = "<open team competition id>"
//   node tests/verify-mobile-layout.mjs
//
// This is intentionally not part of CI: it needs a synthetic authenticated
// session and a team competition. It supplements, and does not replace, the
// source-level tests in tests/mobile-layout.test.ts.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";

const origin = process.env.TEST_WEB_ORIGIN ?? "http://localhost:3000";
const browserPath =
  process.env.TEST_BROWSER_PATH ??
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const storageState = process.env.TEST_STORAGE_STATE;
const competitionId = process.env.TEST_COMPETITION_ID;
const clientIp = process.env.TEST_CLIENT_IP ?? "127.0.0.1";
const screenshotDir = process.env.TEST_SCREENSHOT_DIR ?? ".verification";
fs.mkdirSync(screenshotDir, { recursive: true });

if (!storageState) {
  throw new Error("TEST_STORAGE_STATE is required (authenticated Playwright storage state).");
}
if (!competitionId) {
  throw new Error("TEST_COMPETITION_ID is required (open team competition id).");
}

const browser = await chromium.launch({ executablePath: browserPath, headless: true });

async function assertDeleteButtonDoesNotCoverStatus(width) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    locale: "zh-CN",
    storageState,
    extraHTTPHeaders: { "x-real-ip": clientIp },
  });
  const page = await context.newPage();
  await page.goto(`${origin}/me/applications`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(600);

  const result = await page.evaluate(() => {
    const button = document.querySelector('button[aria-label^="删除报名"]');
    if (!button) return { error: "no delete button; is the session authenticated?" };
    const buttonRect = button.getBoundingClientRect();
    const labels = new Set(["待审核", "审核通过", "审核驳回", "已撤回", "已取消", "草稿"]);
    const badge = [...document.querySelectorAll("div")].find(
      (element) => labels.has((element.textContent ?? "").trim()),
    );
    if (!badge) return { error: "no status badge found" };
    const badgeRect = badge.getBoundingClientRect();
    const overlap = !(
      buttonRect.right <= badgeRect.left ||
      buttonRect.left >= badgeRect.right ||
      buttonRect.bottom <= badgeRect.top ||
      buttonRect.top >= badgeRect.bottom
    );
    return {
      overlap,
      button: {
        width: Math.round(buttonRect.width),
        height: Math.round(buttonRect.height),
      },
      badge: {
        width: Math.round(badgeRect.width),
        height: Math.round(badgeRect.height),
      },
    };
  });

  assert.equal(result.error, undefined, result.error);
  assert.equal(result.overlap, false, `${width}px: delete button overlaps status badge`);
  assert.ok(result.button.width >= 44, `${width}px: delete button is narrower than 44px`);
  assert.ok(result.button.height >= 44, `${width}px: delete button is shorter than 44px`);
  await page.screenshot({
    path: `${screenshotDir}/review-behavior-${width}.png`,
    fullPage: false,
  }).catch(() => undefined);
  await context.close();
  return result;
}

async function assertFocusAfterDynamicRemove() {
  const context = await browser.newContext({
    viewport: { width: 375, height: 900 },
    locale: "zh-CN",
    storageState,
    extraHTTPHeaders: { "x-real-ip": clientIp },
  });
  const page = await context.newPage();
  await page.goto(`${origin}/competitions/${competitionId}/apply`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "增加队员" }).click();
  await page.waitForTimeout(200);

  const remove = page.getByRole("button", { name: /删除队员/ }).first();
  await remove.focus();
  await remove.click();
  await page.waitForTimeout(300);

  const active = await page.evaluate(() => ({
    tag: document.activeElement?.tagName,
    label: document.activeElement?.getAttribute("aria-label"),
    text: (document.activeElement?.textContent ?? "").trim().slice(0, 30),
  }));
  assert.notEqual(active.tag, "BODY", "focus fell back to body after removing a member");
  assert.ok(
    active.label?.startsWith("删除队员") || active.text.includes("增加队员"),
    `unexpected focus target after remove: ${JSON.stringify(active)}`,
  );
  await context.close();
  return active;
}

for (const width of [320, 375]) {
  const result = await assertDeleteButtonDoesNotCoverStatus(width);
  console.log(`overlap ${width}px: pass`, JSON.stringify(result));
}
const focus = await assertFocusAfterDynamicRemove();
console.log("focus after member removal: pass", JSON.stringify(focus));

await browser.close();
