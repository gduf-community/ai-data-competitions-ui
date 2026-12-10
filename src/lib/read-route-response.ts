import { randomUUID } from "node:crypto";

import {
  renderReadDocument,
  renderReadStatusPage,
} from "@/lib/read-status-page";

const READ_RESPONSE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "private, no-store, max-age=0",
  pragma: "no-cache",
  expires: "0",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
} as const;

export function readHtmlResponse(html: string, status = 200): Response {
  return new Response(html, { status, headers: READ_RESPONSE_HEADERS });
}

export function readPageResponse({
  title,
  bodyHtml,
  readUrl,
}: {
  title: string;
  bodyHtml: string;
  readUrl?: string;
}): Response {
  return readHtmlResponse(renderReadDocument({ title, bodyHtml, readUrl }));
}

export function readNotFoundResponse(): Response {
  const traceId = randomUUID().slice(0, 12);
  console.warn(`[read] not-found ${traceId}`);
  return readHtmlResponse(
    renderReadStatusPage({
      title: "内容不存在或未公开",
      message: "该内容可能已被删除、下线，或不在当前公开范围内。",
      traceId,
    }),
    404,
  );
}

export function readUnavailableResponse({
  retryHref,
  scope,
  error,
}: {
  retryHref: string;
  scope: string;
  error: unknown;
}): Response {
  const traceId = randomUUID().slice(0, 12);
  console.error(`[read] ${scope} ${traceId}`, error);
  return readHtmlResponse(
    renderReadStatusPage({
      title: "内容暂时无法读取",
      message: "内容服务暂时不可用。本页不展示缓存或替代数据，请稍后重试。",
      retryHref,
      traceId,
    }),
    503,
  );
}
