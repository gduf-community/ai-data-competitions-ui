// Browser compatibility matrix probe. This is a manual verification harness, not
// part of `pnpm run ci`: it needs a running Web server and an explicit browser
// executable. It writes screenshots and a JSON report to the ignored
// `.verification/browser-support/` directory.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { chromium } from "playwright-core";

const origin = process.env.TEST_WEB_ORIGIN ?? "http://127.0.0.1:3000";
const executablePath = process.env.TEST_BROWSER_EXECUTABLE;
const label = (process.env.TEST_BROWSER_LABEL ?? "browser").replace(/[^a-z0-9._-]/gi, "-");
const realExpectedLevel = process.env.TEST_REAL_EXPECTED_LEVEL ?? "full";
const headless = process.env.TEST_BROWSER_HEADLESS !== "false";
const width = Number(process.env.TEST_VIEWPORT_WIDTH ?? 1280);
const height = Number(process.env.TEST_VIEWPORT_HEIGHT ?? 800);

if (!executablePath) {
  throw new Error(
    "Set TEST_BROWSER_EXECUTABLE to an installed Chrome/Chromium/Edge executable.",
  );
}
if (!Number.isInteger(width) || !Number.isInteger(height)) {
  throw new Error("TEST_VIEWPORT_WIDTH/TEST_VIEWPORT_HEIGHT must be integers.");
}

const FIXTURES = [
  {
    name: "chrome-110",
    level: "degraded",
    ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.5481.178 Safari/537.36",
    text: /Chrome\/Edge 111/,
  },
  {
    name: "chrome-111",
    level: "full",
    ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/111.0.0.0 Safari/537.36",
  },
  {
    name: "safari-16.3",
    level: "degraded",
    ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Safari/605.1.15",
    text: /Safari 16.4/,
  },
  {
    name: "safari-16.4",
    level: "full",
    ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.4 Safari/605.1.15",
  },
  {
    name: "ios-wechat-15.6",
    level: "degraded",
    ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 15_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x18003233) NetType/WIFI Language/zh_CN",
    text: /微信内置浏览器/,
  },
  {
    name: "ios-wechat-16.4",
    level: "full",
    ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x18003233) NetType/WIFI Language/zh_CN",
  },
  {
    name: "android-wechat-110",
    level: "degraded",
    ua: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/110.0.5481.65 Mobile Safari/537.36 MicroMessenger/8.0.49.2600(0x28003133) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN ABI/arm64",
    text: /微信内置浏览器/,
  },
  {
    name: "android-wechat-111",
    level: "full",
    ua: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/111.0.5563.116 Mobile Safari/537.36 MicroMessenger/8.0.49.2600(0x28003133) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN ABI/arm64",
  },
  {
    name: "firefox-127",
    level: "degraded",
    ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0",
    text: /Firefox 128/,
  },
  {
    name: "firefox-128",
    level: "full",
    ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0",
  },
  {
    name: "ie11",
    level: "unsupported",
    ua: "Mozilla/5.0 (Windows NT 6.1; Trident/7.0; rv:11.0) like Gecko",
    text: /当前浏览器不受支持/,
  },
  {
    name: "unknown",
    level: "unknown",
    ua: "SomeBot/1.0",
  },
];

const output = resolve(".verification/browser-support", label);
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ executablePath, headless });
const results = [];

async function gotoWithRetry(page, name) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await page.goto(`${origin}/errors/not-found`, {
        waitUntil: "domcontentloaded",
      });
    } catch (error) {
      lastError = error;
      // Edge occasionally reports ERR_ADDRESS_IN_USE immediately after a
      // previous context closes; retry the transient bind failure.
      if (!String(error?.message ?? "").includes("ERR_ADDRESS_IN_USE")) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  throw new Error(`${name}: navigation failed: ${lastError?.message ?? "unknown error"}`, {
    cause: lastError,
  });
}

async function probe({ name, level, ua, text }) {
  const context = await browser.newContext({
    userAgent: ua,
    locale: "zh-CN",
    viewport: { width, height },
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const response = await gotoWithRetry(page, name);
  assert.ok(response && response.ok(), `${name}: expected a 2xx response`);
  await page.locator("h1").first().waitFor();
  const observedLevel = await page
    .locator("html")
    .getAttribute("data-browser-support");
  assert.equal(
    observedLevel,
    level,
    `${name}: server classified ${observedLevel}, expected ${level}`,
  );
  const notice = page.locator("#browser-support-notice");
  const count = await notice.count();
  if (level === "full" || level === "unknown") {
    assert.equal(count, 0, `${name}: supported browser must not see a notice`);
  } else {
    assert.equal(count, 1, `${name}: expected exactly one notice`);
    assert.equal(await notice.isVisible(), true, `${name}: notice is not visible`);
    assert.equal(
      await notice.getAttribute("data-level"),
      level,
      `${name}: wrong notice level`,
    );
    if (text) assert.match(await notice.innerText(), text, `${name}: missing copy`);
  }
  const screenshot = join(output, `${name}.png`);
  await page.screenshot({ path: screenshot, fullPage: false });
  results.push({
    name,
    mode: name.startsWith("real-") ? "real-browser" : "simulated-user-agent",
    expectedLevel: level,
    observedLevel,
    url: `${origin}/errors/not-found`,
    viewport: `${width}x${height}`,
    pageErrors,
    screenshot,
  });
  await context.close();
}

const edgeCases = [];

async function checkEdgeCases() {
  const degradedUa = FIXTURES[0].ua;

  // 320px: the dismissible notice must not cover the 404 page's primary link.
  {
    const context = await browser.newContext({
      userAgent: degradedUa,
      locale: "zh-CN",
      viewport: { width: 320, height: 568 },
    });
    const page = await context.newPage();
    await gotoWithRetry(page, "edge-320");
    await page.locator("#browser-support-notice").waitFor();
    const notice = page.locator("#browser-support-notice");
    const noticeBox = await notice.boundingBox();
    const ctaBox = await page.getByRole("link", { name: "返回首页" }).boundingBox();
    assert.ok(noticeBox && ctaBox, "edge-320: missing notice or CTA box");
    const overlaps = !(
      noticeBox.y + noticeBox.height <= ctaBox.y ||
      noticeBox.y >= ctaBox.y + ctaBox.height
    );
    assert.equal(overlaps, false, `edge-320: notice overlaps CTA ${JSON.stringify({ noticeBox, ctaBox })}`);
    assert.equal(
      await notice.evaluate((node) => getComputedStyle(node).zIndex),
      "9",
      "edge-320: notice must stay below app chrome",
    );
    const screenshot = join(output, "edge-320.png");
    await page.screenshot({ path: screenshot, fullPage: false });
    await page.getByRole("button", { name: "关闭提示" }).click();
    await page.waitForFunction(() => !document.getElementById("browser-support-notice"));
    assert.equal(await notice.count(), 0, "edge-320: dismiss did not remove the notice");
    edgeCases.push({ name: "edge-320", screenshot, dismissed: true });
    await context.close();
  }

  // CSS blocked: inline notice must remain visible.
  {
    const context = await browser.newContext({
      userAgent: degradedUa,
      locale: "zh-CN",
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    await page.route("**/*.css", (route) => route.abort());
    await gotoWithRetry(page, "edge-no-css");
    const notice = page.locator("#browser-support-notice");
    await notice.waitFor();
    assert.equal(await notice.isVisible(), true, "edge-no-css: notice not visible");
    assert.equal(
      await notice.evaluate((node) => getComputedStyle(node).backgroundColor),
      "rgb(255, 251, 235)",
      "edge-no-css: inline background missing",
    );
    const screenshot = join(output, "edge-no-css.png");
    await page.screenshot({ path: screenshot, fullPage: false });
    edgeCases.push({ name: "edge-no-css", screenshot });
    await context.close();
  }

  // JavaScript disabled: SSR 404 text and notice still exist.
  {
    const context = await browser.newContext({
      userAgent: degradedUa,
      locale: "zh-CN",
      javaScriptEnabled: false,
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    await gotoWithRetry(page, "edge-no-js");
    const text = await page.locator("body").innerText();
    assert.match(text, /页面不存在/, "edge-no-js: 404 text missing");
    assert.match(text, /浏览器版本低于完整支持范围/, "edge-no-js: notice text missing");
    const screenshot = join(output, "edge-no-js.png");
    await page.screenshot({ path: screenshot, fullPage: false });
    edgeCases.push({ name: "edge-no-js", screenshot });
    await context.close();
  }

  // English copy in the browser, not just the unit test.
  {
    const context = await browser.newContext({
      userAgent: degradedUa,
      locale: "en-US",
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    await gotoWithRetry(page, "edge-en-US");
    const text = await page.locator("#browser-support-notice").innerText();
    assert.match(text, /Browser version is below the supported range/);
    assert.match(text, /Chrome\/Edge 111\+/);
    const screenshot = join(output, "edge-en-US.png");
    await page.screenshot({ path: screenshot, fullPage: false });
    edgeCases.push({ name: "edge-en-US", screenshot });
    await context.close();
  }
}

try {
  const realUa = await (async () => {
    const context = await browser.newContext({
      locale: "zh-CN",
      viewport: { width, height },
    });
    const page = await context.newPage();
    await gotoWithRetry(page, "real-ua-capture");
    const value = await page.evaluate(() => navigator.userAgent);
    await context.close();
    return value;
  })();
  await probe({ name: `real-${label}`, level: realExpectedLevel, ua: realUa });
  for (const fixture of FIXTURES) await probe(fixture);
  if (process.env.TEST_EDGE_CASES === "1") await checkEdgeCases();

  const report = {
    origin,
    executablePath,
    browserVersion: browser.version(),
    realUserAgent: realUa,
    viewport: `${width}x${height}`,
    generatedAt: new Date().toISOString(),
    results,
    edgeCases,
  };
  await writeFile(
    join(output, "report.json"),
    JSON.stringify(report, null, 2),
    "utf8",
  );
  for (const item of results) {
    console.log(
      `${item.name}: expected=${item.expectedLevel} observed=${item.observedLevel}${item.pageErrors.length ? ` pageErrors=${item.pageErrors.length}` : ""}`,
    );
  }
  for (const item of edgeCases) console.log(`edge ${item.name}: ok`);
  assert.deepEqual(
    results.flatMap((item) => item.pageErrors),
    [],
    "notice check must not raise page errors",
  );
  console.log(`Browser ${browser.version()} passed ${results.length} probes; report: ${join(output, "report.json")}`);
} finally {
  await browser.close();
}
