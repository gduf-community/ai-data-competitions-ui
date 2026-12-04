import type { AppLocale } from "@/lib/i18n";

// User-facing support policy. This is advisory only: authorization, data access
// and API behavior never depend on the browser user agent.
export const BROWSER_SUPPORT_POLICY = {
  chromiumMajor: 111,
  firefoxMajor: 128,
  safariMajor: 16,
  safariMinor: 4,
} as const;

export type BrowserSupportLevel =
  | "full"
  | "degraded"
  | "unsupported"
  | "unknown";

export type BrowserEngine =
  | "chromium"
  | "webkit"
  | "gecko"
  | "legacy"
  | "unknown";

export type BrowserFamily =
  | "chrome"
  | "edge"
  | "safari"
  | "firefox"
  | "wechat"
  | "other"
  | "unknown";

// `engine`/`family` are diagnostics for the support record. Only `level` should
// drive user-facing behavior; do not use the family string for capabilities.

export interface BrowserAssessment {
  level: BrowserSupportLevel;
  engine: BrowserEngine;
  family: BrowserFamily;
  version: string | null;
  embedded: "wechat" | null;
}

export interface BrowserSupportMessage {
  title: string;
  body: string;
}

const MAX_USER_AGENT_LENGTH = 512;

function atLeast(
  major: number,
  minor: number,
  targetMajor: number,
  targetMinor: number,
): boolean {
  return major > targetMajor || (major === targetMajor && minor >= targetMinor);
}

function assessment(
  level: BrowserSupportLevel,
  engine: BrowserEngine,
  family: BrowserFamily,
  version: string | null,
  embedded: "wechat" | null,
): BrowserAssessment {
  return { level, engine, family, version, embedded };
}

/**
 * Classifies a user agent into the support policy above.
 *
 * Rules are deliberately conservative: only known engines with a version at or
 * above the policy are marked `full`; known older engines are `degraded`; IE and
 * legacy EdgeHTML are `unsupported`; anything unrecognized stays `unknown` and
 * produces no prompt. The user agent is only used to choose a notice and is not
 * logged or persisted.
 */
export function assessBrowser(
  userAgent: string | null | undefined,
): BrowserAssessment {
  const ua = (userAgent ?? "").slice(0, MAX_USER_AGENT_LENGTH);
  const embedded = /MicroMessenger\//i.test(ua) ? "wechat" : null;

  if (!ua.trim()) return assessment("unknown", "unknown", "unknown", null, embedded);

  if (/\bMSIE \d|Trident\//i.test(ua)) {
    return assessment("unsupported", "legacy", "other", null, embedded);
  }

  const legacyEdge = ua.match(/\bEdge\/(\d+)/i);
  if (legacyEdge) {
    return assessment("unsupported", "legacy", "edge", legacyEdge[1], embedded);
  }

  // iOS/iPadOS WebKit is the engine for Safari, Chrome, Firefox and WeChat on
  // iOS; the app version does not raise the engine version.
  const ios = ua.match(/(?:CPU (?:iPhone )?OS|iPhone OS) (\d+)[_.](\d+)/i);
  if (ios || /(?:iPhone|iPad|iPod)/i.test(ua)) {
    if (!ios) {
      return embedded
        ? assessment("degraded", "unknown", "wechat", null, embedded)
        : assessment("unknown", "unknown", "unknown", null, embedded);
    }
    const major = Number(ios[1]);
    const minor = Number(ios[2]);
    const level = atLeast(
      major,
      minor,
      BROWSER_SUPPORT_POLICY.safariMajor,
      BROWSER_SUPPORT_POLICY.safariMinor,
    )
      ? "full"
      : "degraded";
    let family: BrowserFamily = "safari";
    if (embedded) family = "wechat";
    else if (/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua)) family = "other";
    return assessment(
      level,
      "webkit",
      family,
      `${major}.${minor}`,
      embedded,
    );
  }

  const firefox = ua.match(/\bFirefox\/(\d+)/i);
  if (firefox) {
    const major = Number(firefox[1]);
    return assessment(
      major >= BROWSER_SUPPORT_POLICY.firefoxMajor ? "full" : "degraded",
      "gecko",
      "firefox",
      String(major),
      embedded,
    );
  }

  const chrome = ua.match(/Chrome\/(\d+)/i) ?? ua.match(/Chromium\/(\d+)/i);
  if (chrome) {
    const major = Number(chrome[1]);
    let family: BrowserFamily = "chrome";
    if (/\bEdg(?:A)?\//i.test(ua)) family = "edge";
    else if (embedded) family = "wechat";
    else if (
      /\b(?:OPR|SamsungBrowser|MQQBrowser|UCBrowser|Quark|QihooBrowser|360SE)\//i.test(
        ua,
      )
    ) {
      family = "other";
    }
    return assessment(
      major >= BROWSER_SUPPORT_POLICY.chromiumMajor ? "full" : "degraded",
      "chromium",
      family,
      String(major),
      embedded,
    );
  }

  if (/Android/i.test(ua)) {
    // Old Android WebView/WebKit UAs have no confirmable Chromium version.
    return assessment(
      "degraded",
      "unknown",
      embedded ? "wechat" : "other",
      null,
      embedded,
    );
  }

  const safari = ua.match(/\bVersion\/(\d+)(?:\.(\d+))?.*\bSafari\//i);
  if (safari) {
    const major = Number(safari[1]);
    const minor = Number(safari[2] ?? "0");
    return assessment(
      atLeast(major, minor, BROWSER_SUPPORT_POLICY.safariMajor, BROWSER_SUPPORT_POLICY.safariMinor)
        ? "full"
        : "degraded",
      "webkit",
      "safari",
      safari[2] ? `${major}.${minor}` : String(major),
      embedded,
    );
  }

  // An embedded WeChat UA without a recognizable engine is treated
  // conservatively: we cannot confirm the kernel meets the policy.
  if (embedded) {
    return assessment("degraded", "unknown", "wechat", null, embedded);
  }

  return assessment("unknown", "unknown", "unknown", null, embedded);
}

export function getBrowserSupportMessage(
  level: "degraded" | "unsupported",
  locale: AppLocale,
  embedded: "wechat" | null,
): BrowserSupportMessage {
  const chromium = BROWSER_SUPPORT_POLICY.chromiumMajor;
  const safari = `${BROWSER_SUPPORT_POLICY.safariMajor}.${BROWSER_SUPPORT_POLICY.safariMinor}`;
  const firefox = BROWSER_SUPPORT_POLICY.firefoxMajor;

  if (locale === "en-US") {
    return level === "unsupported"
      ? {
          title: "Browser not supported",
          body: `Use Chrome/Edge ${chromium}+, Safari ${safari}+, or Firefox ${firefox}+ to access this platform.`,
        }
      : {
          title: "Browser version is below the supported range",
          body:
            `Some features may not display correctly. Use Chrome/Edge ${chromium}+, Safari ${safari}+, or Firefox ${firefox}+.` +
            (embedded === "wechat"
              ? " Update WeChat and the system WebView as well."
              : ""),
        };
  }

  return level === "unsupported"
    ? {
        title: "当前浏览器不受支持",
        body: `请改用 Chrome/Edge ${chromium} 及以上、Safari ${safari} 及以上或 Firefox ${firefox} 及以上访问。`,
      }
    : {
        title: "浏览器版本低于完整支持范围",
        body:
          `当前浏览器可能无法完整显示平台功能。建议升级到 Chrome/Edge ${chromium} 及以上、Safari ${safari} 及以上或 Firefox ${firefox} 及以上。` +
          (embedded === "wechat"
            ? "微信内置浏览器请同时更新微信和系统 WebView。"
            : ""),
      };
}
