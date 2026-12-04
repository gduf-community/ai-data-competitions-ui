import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  BROWSER_SUPPORT_POLICY,
  assessBrowser,
  getBrowserSupportMessage,
  type BrowserEngine,
  type BrowserSupportLevel,
} from "@/lib/browser-support";
import { BrowserSupportNotice } from "@/components/shared/browser-support-notice";

const USER_AGENTS = {
  chrome157:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36",
  chrome111:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/111.0.0.0 Safari/537.36",
  chrome110:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.5481.178 Safari/537.36",
  edge158:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0",
  edgeHtml18:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/70.0.3538.102 Safari/537.36 Edge/18.19045",
  safari164:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.4 Safari/605.1.15",
  safari163:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Safari/605.1.15",
  firefox128:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0",
  firefox127:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0",
  iosSafari163:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Mobile/15E148 Safari/604.1",
  iosSafari164:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.4 Mobile/15E148 Safari/604.1",
  iosWechat156:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 15_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x18003233) NetType/WIFI Language/zh_CN",
  iosWechat164:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x18003233) NetType/WIFI Language/zh_CN",
  iosSafari2721:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1",
  iosWechat2780:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.80(0x18005029) NetType/5G Language/zh_CN",
  iosChrome156:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 15_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1",
  ipadDesktop164:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.4 Safari/605.1.15",
  androidWechatLegacy:
    "Mozilla/5.0 (Linux; Android 10; MI 9) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 MQQBrowser/12.0 Mobile Safari/537.36 MicroMessenger/8.0.49.2600(0x28003133) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN ABI/arm64",
  unknownWechat:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 MicroMessenger/8.0.80(0x18005029) WindowsWechat",
  iosWechatNoVersion:
    "Mozilla/5.0 (iPhone; CPU iPhone like Mac OS X) AppleWebKit/605.1.15 MicroMessenger/8.0.80",
  androidWechat110:
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/110.0.5481.65 Mobile Safari/537.36 MicroMessenger/8.0.49.2600(0x28003133) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN ABI/arm64",
  androidWechat111:
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/111.0.5563.116 Mobile Safari/537.36 MicroMessenger/8.0.49.2600(0x28003133) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN ABI/arm64",
  androidChrome111:
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/111.0.5563.116 Mobile Safari/537.36",
  ie11:
    "Mozilla/5.0 (Windows NT 6.1; Trident/7.0; rv:11.0) like Gecko",
  unknown: "SomeBot/1.0",
} as const;

const CASES: Array<{
  name: string;
  ua: string;
  level: BrowserSupportLevel;
  engine?: BrowserEngine;
  version?: string | null;
}> = [
  { name: "Chrome 157", ua: USER_AGENTS.chrome157, level: "full", engine: "chromium", version: "157" },
  { name: "Chrome 111 boundary", ua: USER_AGENTS.chrome111, level: "full", engine: "chromium", version: "111" },
  { name: "Chrome 110 below boundary", ua: USER_AGENTS.chrome110, level: "degraded", engine: "chromium", version: "110" },
  { name: "Edge 158", ua: USER_AGENTS.edge158, level: "full", engine: "chromium", version: "158" },
  { name: "EdgeHTML 18", ua: USER_AGENTS.edgeHtml18, level: "unsupported", engine: "legacy", version: "18" },
  { name: "Safari 16.4 boundary", ua: USER_AGENTS.safari164, level: "full", engine: "webkit", version: "16.4" },
  { name: "Safari 16.3 below boundary", ua: USER_AGENTS.safari163, level: "degraded", engine: "webkit", version: "16.3" },
  { name: "Firefox 128 boundary", ua: USER_AGENTS.firefox128, level: "full", engine: "gecko", version: "128" },
  { name: "Firefox 127 below boundary", ua: USER_AGENTS.firefox127, level: "degraded", engine: "gecko", version: "127" },
  { name: "iOS Safari 16.3", ua: USER_AGENTS.iosSafari163, level: "degraded", engine: "webkit", version: "16.3" },
  { name: "iOS Safari 16.4", ua: USER_AGENTS.iosSafari164, level: "full", engine: "webkit", version: "16.4" },
  { name: "iOS WeChat 15.6", ua: USER_AGENTS.iosWechat156, level: "degraded", engine: "webkit", version: "15.6" },
  { name: "iOS WeChat 16.4", ua: USER_AGENTS.iosWechat164, level: "full", engine: "webkit", version: "16.4" },
  { name: "iOS Safari 27.2.1", ua: USER_AGENTS.iosSafari2721, level: "full", engine: "webkit", version: "27.2" },
  { name: "iOS WeChat 8.0.80 / iOS 27.2.1", ua: USER_AGENTS.iosWechat2780, level: "full", engine: "webkit", version: "27.2" },
  { name: "iOS Chrome uses the iOS engine", ua: USER_AGENTS.iosChrome156, level: "degraded", engine: "webkit", version: "15.6" },
  { name: "macOS/iPadOS desktop-mode Safari 16.4", ua: USER_AGENTS.ipadDesktop164, level: "full", engine: "webkit", version: "16.4" },
  { name: "Android WeChat without a Chrome token", ua: USER_AGENTS.androidWechatLegacy, level: "degraded", engine: "unknown", version: null },
  { name: "Unknown WeChat engine", ua: USER_AGENTS.unknownWechat, level: "degraded", engine: "unknown", version: null },
  { name: "iOS WeChat without an OS version", ua: USER_AGENTS.iosWechatNoVersion, level: "degraded", engine: "unknown", version: null },
  { name: "Android WeChat Chrome 110", ua: USER_AGENTS.androidWechat110, level: "degraded", engine: "chromium", version: "110" },
  { name: "Android WeChat Chrome 111", ua: USER_AGENTS.androidWechat111, level: "full", engine: "chromium", version: "111" },
  { name: "Android Chrome 111", ua: USER_AGENTS.androidChrome111, level: "full", engine: "chromium", version: "111" },
  { name: "IE11", ua: USER_AGENTS.ie11, level: "unsupported", engine: "legacy", version: null },
  { name: "Unknown bot", ua: USER_AGENTS.unknown, level: "unknown", engine: "unknown", version: null },
];

test("support policy matches the documented intersection", () => {
  assert.deepEqual(BROWSER_SUPPORT_POLICY, {
    chromiumMajor: 111,
    firefoxMajor: 128,
    safariMajor: 16,
    safariMinor: 4,
  });
});

for (const item of CASES) {
  test(`assessBrowser: ${item.name}`, () => {
    const result = assessBrowser(item.ua);
    assert.equal(result.level, item.level, item.name);
    if (item.engine) assert.equal(result.engine, item.engine, item.name);
    if (item.version !== undefined) assert.equal(result.version, item.version, item.name);
  });
}

test("assessBrowser: missing user agent is unknown", () => {
  assert.equal(assessBrowser(null).level, "unknown");
  assert.equal(assessBrowser("").level, "unknown");
  assert.equal(assessBrowser("   ").level, "unknown");
});

test("assessBrowser: WeChat flag follows the engine and keeps the embedded marker", () => {
  const ios = assessBrowser(USER_AGENTS.iosWechat164);
  assert.equal(ios.embedded, "wechat");
  assert.equal(ios.family, "wechat");

  const android = assessBrowser(USER_AGENTS.androidWechat110);
  assert.equal(android.embedded, "wechat");
  assert.equal(android.family, "wechat");

  const iosChrome = assessBrowser(USER_AGENTS.iosChrome156);
  assert.equal(iosChrome.engine, "webkit");
  assert.equal(iosChrome.family, "other");

  const unknownWechat = assessBrowser(USER_AGENTS.unknownWechat);
  assert.equal(unknownWechat.level, "degraded");
  assert.equal(unknownWechat.engine, "unknown");
  assert.equal(unknownWechat.family, "wechat");
});

test("notice renders for degraded and unsupported browsers only", () => {
  const supported = renderToStaticMarkup(
    createElement(BrowserSupportNotice, {
      assessment: assessBrowser(USER_AGENTS.chrome157),
      locale: "zh-CN",
    }),
  );
  assert.equal(supported, "");

  const unknown = renderToStaticMarkup(
    createElement(BrowserSupportNotice, {
      assessment: assessBrowser(USER_AGENTS.unknown),
      locale: "zh-CN",
    }),
  );
  assert.equal(unknown, "");

  const degraded = renderToStaticMarkup(
    createElement(BrowserSupportNotice, {
      assessment: assessBrowser(USER_AGENTS.chrome110),
      locale: "zh-CN",
    }),
  );
  assert.match(degraded, /浏览器版本低于完整支持范围/);
  assert.match(degraded, /Chrome\/Edge 111/);
  assert.match(degraded, /data-level="degraded"/);
  assert.match(degraded, /role="region"/);
  assert.match(degraded, /aria-label="关闭提示"/);
  assert.doesNotMatch(degraded, /Mozilla\/5\.0/);

  const unsupported = renderToStaticMarkup(
    createElement(BrowserSupportNotice, {
      assessment: assessBrowser(USER_AGENTS.ie11),
      locale: "zh-CN",
    }),
  );
  assert.match(unsupported, /当前浏览器不受支持/);
  assert.match(unsupported, /data-level="unsupported"/);
});

test("notice copy switches language and mentions WeChat for embedded browsers", () => {
  const english = renderToStaticMarkup(
    createElement(BrowserSupportNotice, {
      assessment: assessBrowser(USER_AGENTS.iosWechat156),
      locale: "en-US",
    }),
  );
  assert.match(english, /Browser version is below the supported range/);
  assert.match(english, /Update WeChat and the system WebView/);
  assert.match(english, /aria-label="Dismiss"/);

  const chineseWechat = getBrowserSupportMessage(
    "degraded",
    "zh-CN",
    "wechat",
  );
  assert.match(chineseWechat.body, /微信内置浏览器/);

  const chinesePlain = getBrowserSupportMessage("degraded", "zh-CN", null);
  assert.doesNotMatch(chinesePlain.body, /微信内置浏览器/);
});
