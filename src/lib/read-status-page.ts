import { READ_STYLES } from "@/lib/read-styles";

export function escapeHtml(value: string | null | undefined): string {
  return (value ?? "").replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

/**
 * Only same-site read paths may become a retry link. Anything else falls back
 * to the public list so an error page can never become an open redirect.
 */
export function safeReadRetryHref(value: string | null | undefined): string {
  if (!value || !value.startsWith("/read/") || value.startsWith("//")) {
    return "/read/competitions";
  }

  let decoded = value;
  for (let round = 0; round < 2; round += 1) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      return "/read/competitions";
    }
  }

  const pathPart = decoded.split(/[?#]/, 1)[0] ?? "";
  const segments = pathPart.split("/");
  if (
    decoded.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(decoded) ||
    segments.some((segment) => segment === "." || segment === "..")
  ) {
    return "/read/competitions";
  }

  return value;
}

/**
 * Complete, self-contained document for a public read-only route. Route
 * handlers are not wrapped by the root layout, so this HTML carries its own
 * styles, header/footer and does not require any client bundle.
 */
export function renderReadDocument({
  title,
  bodyHtml,
  readUrl,
}: {
  title: string;
  bodyHtml: string;
  readUrl?: string | null;
}): string {
  const safeTitle = escapeHtml(title);
  const copyBlock = readUrl
    ? `<div class="read-copy" data-read-copy>
<button type="button" class="read-button" data-copy-read-link hidden>复制本页链接</button>
<span class="read-copy-status" data-copy-read-status role="status" aria-live="polite"></span>
<code class="read-url" data-read-url tabindex="0">${escapeHtml(readUrl)}</code>
</div>`
    : "";
  const copyScript = readUrl
    ? '<script src="/read-copy.js" defer></script><script src="/read-download.js" defer></script>'
    : "";

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${safeTitle} · 简洁阅读</title>
<style>${READ_STYLES}</style>
</head>
<body>
<div class="read-root">
<header class="read-header">
<div class="read-brand"><a href="/">学院竞赛中心</a> · 简洁阅读</div>
<nav class="read-nav" aria-label="简洁阅读导航"><a href="/read/competitions">公开比赛</a><a href="/competitions">标准页面</a><a href="/clubs">社团页面</a></nav>
${copyBlock}
</header>
<main class="read-main">${bodyHtml}</main>
<footer class="read-footer">
<p>这是公开内容的只读降级版本，不提供登录、报名或管理操作；公开附件可按页面链接下载。只读版不依赖脚本；旧浏览器可能缺少部分样式，正文和链接仍可阅读。</p>
<p><a href="/">返回首页</a><a href="/competitions">标准比赛列表</a><a href="/clubs">社团页面</a></p>
</footer>
</div>
${copyScript}
</body>
</html>`;
}

/**
 * Route-handler HTML for explicit 404/503 read statuses. The trace id is only
 * rendered when it matches a short opaque token; stacks and error messages are
 * never included.
 */
export function renderReadStatusPage({
  title,
  message,
  retryHref,
  traceId,
}: {
  title: string;
  message: string;
  retryHref?: string | null;
  traceId?: string | null;
}): string {
  const retry =
    retryHref === undefined || retryHref === null
      ? null
      : safeReadRetryHref(retryHref);
  const retryLink = retry
    ? `<a href="${escapeHtml(retry)}">重新加载</a>`
    : "";
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const safeTrace =
    traceId && /^[A-Za-z0-9_-]{1,64}$/.test(traceId)
      ? `<p class="read-trace">追踪号：${escapeHtml(traceId)}</p>`
      : "";

  const body = `<article class="read-article read-notice" role="alert">
<h1>${safeTitle}</h1>
<p>${safeMessage}</p>${safeTrace}
<nav class="read-actions" aria-label="错误操作">${retryLink}<a href="/read/competitions">返回公开比赛列表</a><a href="/">返回首页</a></nav>
</article>`;

  return renderReadDocument({ title, bodyHtml: body });
}
