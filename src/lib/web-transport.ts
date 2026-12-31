import { isIP } from "node:net";
import { z } from "zod";

// Transport policy only. Identity, authorization and transactions remain in the API.
export function getTransportConfig() {
  const api = new URL(process.env.API_ORIGIN || "http://127.0.0.1:3001");
  const web = new URL(process.env.WEB_TRUSTED_ORIGIN || "http://localhost:3000");
  if ([api, web].some(url => !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash)) throw new Error("Invalid transport origin");
  const business = process.env.WEB_RELEASE_MODE === "trusted";
  const serviceToken = process.env.API_SERVICE_TOKEN;
  if (!serviceToken || !/^[a-f0-9]{64}$/.test(serviceToken)) throw new Error("API_SERVICE_TOKEN must be 64 lowercase hex characters");
  if (business && (!process.env.API_ORIGIN || !process.env.WEB_TRUSTED_ORIGIN)) throw new Error("Trusted release requires explicit origins");
  const clientIpHeader = process.env.WEB_CLIENT_IP_HEADER;
  if (clientIpHeader && !["x-forwarded-for", "x-real-ip", "cf-connecting-ip"].includes(clientIpHeader)) throw new Error("Invalid client IP header");
  if (business && process.env.NODE_ENV === "production" && !clientIpHeader) throw new Error("Trusted production requires a verified ingress client IP header");
  return { api, web, business, clientIpHeader, serviceToken };
}
export type TransportConfig = ReturnType<typeof getTransportConfig>;
/** Private transport responses use this exact policy; public upstream caching stays separate. */
export function privateNoStoreHeaders() {
  return { "Cache-Control": "private, no-store, max-age=0" };
}
export function permittedPublicServerRead(pathname: string) {
  const url = new URL(pathname, "http://web.invalid");
  const path = url.pathname;
  return path === "/api/teams" || path === "/api/teams/competition-options" || /^\/api\/teams\/[0-9a-f-]{36}$/.test(path) || path === "/api/competitions" || path === "/api/homepage" || path === "/api/hall-of-fame" || path === "/api/awards" || path === "/api/notices/published" ||
    /^\/api\/portal\/competitions\/[^/]+$/.test(path) ||
    /^\/api\/competitions\/[^/]+\/(showcase|official-link)$/.test(path) ||
    /^\/api\/awards\/[^/]+$/.test(path) ||
    /^\/api\/profiles\/[^/]+(?:\/(?:experiences\/[^/]+|awards))?$/.test(path) ||
    /^\/api\/clubs\/[^/]+(?:\/contents(?:\/[^/]+)?)?$/.test(path) ||
    /^\/api\/questions(?:\/[^/]+)?$/.test(path);
}
// Browser capabilities are separate from server-only public DTO reads. Every method is explicit.
// 官方获奖名单的动态段按 UUID 校验，锚定路径且只放开表中方法（#138 修订后的白名单）。
// API 使用 z.uuid()；复用其公开正则，移除首尾锚点后嵌入已有锚定路径。
const AWARD_UUID = z.regexes.uuid().source.slice(1, -1);
const HOF_UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ANALYTICS_UUID = HOF_UUID;
const browserApiPolicy: Array<{ path: RegExp; methods: string[]; public?: boolean }> = [
  { path: /^\/api\/me\/messages\/(?:unread|threads)$/, methods: ["GET"] },
  { path: /^\/api\/me\/messages\/(?:resolve|send|report|preferences)$/, methods: ["POST"] },
  { path: /^\/api\/me\/messages\/reports$/, methods: ["GET", "POST"] },
  { path: new RegExp(`^/api/me/messages/threads/${AWARD_UUID}$`), methods: ["GET"] },
  { path: new RegExp(`^/api/me/messages/threads/${AWARD_UUID}/(?:read|settings)$`), methods: ["POST"] },
  { path: /^\/api\/teams$/, methods: ["GET", "HEAD", "POST"] },
  { path: /^\/api\/teams\/competition-options$/, methods: ["GET", "HEAD"] },
  { path: new RegExp(`^/api/teams/${AWARD_UUID}$`), methods: ["GET", "HEAD", "PATCH"] },
  { path: new RegExp(`^/api/teams/${AWARD_UUID}/applications$`), methods: ["GET", "HEAD", "POST"] },
  { path: new RegExp(`^/api/teams/${AWARD_UUID}/(?:leave|dissolve)$`), methods: ["POST"] },
  { path: /^\/api\/me\/(?:teams|team-applications|team-notifications)$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/me\/team-notifications\/read$/, methods: ["POST"] },
  { path: new RegExp(`^/api/team-applications/${AWARD_UUID}/(?:cancel|leader-review)$`), methods: ["POST"] },
  { path: /^\/api\/notices\/published$/, methods: ["GET", "HEAD"], public: true },
  { path: /^\/api\/competitions\/calendar$/, methods: ["GET", "HEAD"], public: true },
  { path: /^\/api\/portal\/assets$/, methods: ["GET", "HEAD"], public: true },
  { path: /^\/api\/portal\/competitions\/[A-Za-z0-9_-]+\/attachments\/[A-Za-z0-9_-]+$/, methods: ["GET", "HEAD"], public: true },
  { path: /^\/api\/uploads$/, methods: ["GET", "HEAD", "POST"], public: true },
  { path: /^\/api\/competitions\/[A-Za-z0-9_-]+\/official-link$/, methods: ["GET", "HEAD"], public: true },
  { path: /^\/api\/notices\/[A-Za-z0-9_-]+\/open$/, methods: ["GET", "HEAD"], public: true },
  { path: /^\/api\/notices\/[A-Za-z0-9_-]+\/open$/, methods: ["POST"] },
  { path: /^\/api\/auth\/(?:csrf|session|providers|signin|error)$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/auth\/(?:callback\/credentials|signout)$/, methods: ["POST"] },
  { path: /^\/api\/auth\/(?:register(?:\/(?:teacher|send-code))?|forgot-password|reset-password)$/, methods: ["POST"] },
  { path: /^\/api\/applications$/, methods: ["POST"] },
  { path: /^\/api\/applications\/[A-Za-z0-9_-]+$/, methods: ["PUT"] },
  { path: /^\/api\/applications\/[A-Za-z0-9_-]+\/withdraw$/, methods: ["POST"] },
  { path: /^\/api\/questions\/commands$/, methods: ["POST"] },
  { path: /^\/api\/me\/session$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/me\/applications$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/me\/applications\/[A-Za-z0-9_-]+$/, methods: ["GET", "HEAD", "DELETE"] },
  { path: /^\/api\/me\/profile$/, methods: ["GET", "HEAD", "PUT"] },
  { path: /^\/api\/me\/avatar$/, methods: ["POST"] },
  { path: /^\/api\/me\/notices\/read$/, methods: ["GET", "HEAD", "POST"] },
  { path: /^\/api\/me\/competition-options$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/me\/award-certificates$/, methods: ["GET", "HEAD", "POST"] },
  { path: /^\/api\/me\/award-certificates\/[A-Za-z0-9_-]+$/, methods: ["PATCH", "DELETE"] },
  { path: /^\/api\/me\/award-certificates\/member-search$/, methods: ["GET", "HEAD"] },
  { path: new RegExp(`^/api/me/award-certificates/${AWARD_UUID}/members$`), methods: ["GET", "HEAD", "POST"] },
  { path: new RegExp(`^/api/me/award-certificates/${AWARD_UUID}/members/${AWARD_UUID}$`), methods: ["DELETE"] },
  { path: /^\/api\/me\/hall-of-fame$/, methods: ["GET", "HEAD", "POST", "PUT", "DELETE"] },
  { path: /^\/api\/me\/hall-of-fame\/photo-requests$/, methods: ["GET", "HEAD", "POST"] },
  { path: new RegExp(`^/api/me/hall-of-fame/photo-requests/${HOF_UUID}$`), methods: ["DELETE"] },
  { path: /^\/api\/me\/experience-posts$/, methods: ["GET", "HEAD", "POST"] },
  { path: /^\/api\/me\/experience-posts\/[A-Za-z0-9_-]+$/, methods: ["GET", "HEAD", "PUT", "DELETE"] },
  { path: /^\/api\/me\/experience-posts\/[A-Za-z0-9_-]+\/(?:submit|withdraw|offline)$/, methods: ["POST"] },
  { path: /^\/api\/me\/clubs$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/me\/clubs\/[A-Za-z0-9_-]+\/contents$/, methods: ["GET", "HEAD", "POST"] },
  { path: /^\/api\/me\/clubs\/[A-Za-z0-9_-]+\/contents\/[A-Za-z0-9_-]+$/, methods: ["GET", "HEAD", "PATCH", "DELETE"] },
  { path: /^\/api\/me\/clubs\/[A-Za-z0-9_-]+\/contents\/[A-Za-z0-9_-]+\/(?:submit|withdraw|offline)$/, methods: ["POST"] },
  { path: /^\/api\/security\/events\/client$/, methods: ["POST"] },
  { path: /^\/api\/admin\/(?:dashboard|search|analytics|users|award-certificates|experience-posts|clubs)$/, methods: ["GET", "HEAD"] },
  { path: new RegExp(`^/api/admin/analytics/competitions/${ANALYTICS_UUID}/participants/(?:query|detail|export)$`), methods: ["POST"] },
  { path: /^\/api\/admin\/analytics\/relations\/participants$/, methods: ["POST"] },
  { path: /^\/api\/admin\/analytics\/(?:compare|relations)$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/admin\/analytics\/competitions$/, methods: ["GET", "HEAD"] },
  { path: new RegExp(`^/api/admin/analytics/competitions/${ANALYTICS_UUID}/(?:overview|trend|distribution|participants)$`), methods: ["GET", "HEAD"] },
  { path: /^\/api\/admin\/(?:competitions|applications|notices|hall-of-fame)$/, methods: ["GET", "HEAD", "POST"] },
  { path: /^\/api\/admin\/competitions\/[A-Za-z0-9_-]+$/, methods: ["GET", "HEAD", "PATCH", "DELETE"] },
  { path: /^\/api\/admin\/(?:users|award-certificates|notices)\/[A-Za-z0-9_-]+$/, methods: ["PATCH", "DELETE"] },
  { path: new RegExp(`^/api/admin/users/${HOF_UUID}$`, "i"), methods: ["GET"] },
  { path: /^\/api\/admin\/hall-of-fame\/(?!candidates$|photo-requests$)[A-Za-z0-9_-]+$/, methods: ["GET", "HEAD", "PUT", "DELETE"] },
  { path: /^\/api\/admin\/hall-of-fame\/candidates$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/admin\/hall-of-fame\/(?!candidates$|photo-requests$)[A-Za-z0-9_-]+\/milestones$/, methods: ["POST"] },
  { path: /^\/api\/admin\/hall-of-fame\/photo-requests$/, methods: ["GET", "HEAD"] },
  { path: new RegExp(`^/api/admin/hall-of-fame/photo-requests/${HOF_UUID}/preview$`), methods: ["GET", "HEAD"] },
  { path: new RegExp(`^/api/admin/hall-of-fame/photo-requests/${HOF_UUID}/review$`), methods: ["POST"] },
  { path: /^\/api\/admin\/applications\/(?:export|[A-Za-z0-9_-]+)$/, methods: ["GET", "HEAD"] },
  { path: new RegExp(`^/api/admin/official-awards/competitions/${AWARD_UUID}$`), methods: ["GET"] },
  { path: /^\/api\/admin\/official-awards\/imports(?:\/preview)?$/, methods: ["POST"] },
  { path: new RegExp(`^/api/admin/official-awards/imports/${AWARD_UUID}$`), methods: ["GET"] },
  { path: new RegExp(`^/api/admin/official-awards/imports/${AWARD_UUID}/rows/${AWARD_UUID}/candidates$`), methods: ["GET"] },
  { path: new RegExp(`^/api/admin/official-awards/imports/${AWARD_UUID}/rows/${AWARD_UUID}$`), methods: ["PATCH"] },
  { path: new RegExp(`^/api/admin/official-awards/imports/${AWARD_UUID}/commit$`), methods: ["POST"] },
  { path: /^\/api\/admin\/official-awards\/summary(?:\/export)?$/, methods: ["GET"] },
  { path: new RegExp(`^/api/admin/official-awards/persons/${AWARD_UUID}$`), methods: ["GET"] },
  { path: /^\/api\/me\/official-awards(?:\/export)?$/, methods: ["GET"] },
  { path: new RegExp(`^/api/admin/official-awards/competitions/${AWARD_UUID}/export$`), methods: ["GET"] },
  { path: new RegExp(`^/api/admin/official-awards/${AWARD_UUID}$`), methods: ["PATCH"] },
  { path: new RegExp(`^/api/admin/official-awards/${AWARD_UUID}/void$`), methods: ["POST"] },
  { path: /^\/api\/admin\/(?:applications|award-certificates|experience-posts)\/[A-Za-z0-9_-]+\/review$/, methods: ["POST"] },
  { path: /^\/api\/admin\/experience-posts\/invite$/, methods: ["POST"] },
  { path: /^\/api\/admin\/clubs\/[A-Za-z0-9_-]+\/contacts$/, methods: ["GET", "HEAD", "PUT"] },
  { path: /^\/api\/admin\/clubs\/[A-Za-z0-9_-]+\/admins$/, methods: ["GET", "HEAD", "POST"] },
  { path: /^\/api\/admin\/clubs\/[A-Za-z0-9_-]+\/admins\/[A-Za-z0-9_-]+$/, methods: ["DELETE"] },
  { path: /^\/api\/admin\/clubs\/[A-Za-z0-9_-]+\/contents$/, methods: ["GET", "HEAD", "POST"] },
  { path: /^\/api\/admin\/clubs\/[A-Za-z0-9_-]+\/contents\/[A-Za-z0-9_-]+$/, methods: ["GET", "HEAD", "PATCH", "DELETE"] },
  { path: /^\/api\/admin\/clubs\/[A-Za-z0-9_-]+\/contents\/[A-Za-z0-9_-]+\/(?:publish|offline|archive)$/, methods: ["POST"] },
  { path: /^\/api\/admin\/clubs\/contents$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/admin\/clubs\/contents\/[A-Za-z0-9_-]+\/(?:review|offline|archive)$/, methods: ["POST"] },
  { path: /^\/api\/admin\/security\/(?:events|alerts)$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/admin\/security\/(?:events|alerts|actions)\/[A-Za-z0-9_-]+$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/admin\/security\/alerts\/[A-Za-z0-9_-]+\/(?:ack|resolve|ignore)$/, methods: ["POST"] },
  { path: /^\/api\/admin\/security\/(?:actions|ip-whitelist)$/, methods: ["GET", "HEAD", "POST"] },
  { path: /^\/api\/admin\/security\/actions\/[A-Za-z0-9_-]+\/(?:execute|rollback)$/, methods: ["POST"] },
  { path: /^\/api\/admin\/security\/ip-whitelist\/[A-Za-z0-9_-]+$/, methods: ["DELETE"] },
  { path: /^\/api\/admin\/security\/access-policy$/, methods: ["GET", "HEAD", "PATCH"] },
  { path: /^\/api\/admin\/security\/situation\/(?:overview|map|events|live)$/, methods: ["GET", "HEAD"] },
];
export function hasBrowserApiCapability(request: Request, config: TransportConfig) {
  const url = new URL(request.url);
  if (!config.business && !["GET", "HEAD"].includes(request.method)) return false;
  if (!browserApiPolicy.some(rule => rule.path.test(url.pathname) && rule.methods.includes(request.method) && (config.business || rule.public))) return false;
  if (!config.business && url.pathname === "/api/uploads") {
    return ["GET", "HEAD"].includes(request.method) && url.searchParams.size === 1 && /^[a-z0-9_-]+\/(?:public\/)?(?:award|club|competition|notice)\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(url.searchParams.get("key") ?? "");
  }
  return true;
}
const forwarded = ["accept", "accept-language", "content-type", "origin", "referer", "user-agent", "range", "if-range", "last-event-id", "x-csrf-token", "x-auth-return-redirect", "idempotency-key"];
export function forwardedHeaders(incoming: Headers, config: TransportConfig) {
  const outgoing = new Headers();
  for (const name of forwarded) { const value = incoming.get(name); if (value) outgoing.set(name, value); }
  if (config.clientIpHeader) {
    const raw = incoming.get(config.clientIpHeader)?.trim();
    if (raw && !isIP(raw)) throw new Error("Ingress must overwrite the selected header with one valid IP");
    if (!raw && config.business && process.env.NODE_ENV === "production") throw new Error("Verified ingress client IP is missing");
    if (raw) outgoing.set("x-forwarded-for", raw);
  }
  // Authority comes from deployment configuration, never browser-controlled forwarded headers.
  outgoing.set("x-forwarded-host", config.web.host);
  outgoing.set("x-forwarded-proto", config.web.protocol.slice(0, -1));
  // Never forward the browser's Authorization, even for an otherwise permitted route.
  outgoing.set("authorization", "Bearer " + config.serviceToken);
  if (config.business && incoming.get("cookie")) outgoing.set("cookie", incoming.get("cookie")!);
  return outgoing;
}
export function permittedBrowserRequest(request: Request, config: TransportConfig) {
  if (!hasBrowserApiCapability(request, config)) return false;
  if (!config.business) return ["GET", "HEAD"].includes(request.method);
  // Host is checked against the canonical release. Proxy header spoofing cannot select a different origin.
  if (request.headers.get("host") !== config.web.host) return false;
  if (["GET", "HEAD"].includes(request.method)) return true;
  const origin = request.headers.get("origin");
  if (origin) return origin === config.web.origin;
  try { return new URL(request.headers.get("referer") || "").origin === config.web.origin; } catch { return false; }
}

/** Official-award downloads have a fixed file protocol, checked before relaying any bytes. */
export function validOfficialAwardDownload(url: URL, headers: Pick<Headers, "get">) {
  const match = url.pathname.match(/^\/api\/admin\/official-awards\/competitions\/([a-fA-F0-9-]{36})\/export$/);
  const report = url.pathname === "/api/admin/official-awards/summary/export" ? "summary" : url.pathname === "/api/me/official-awards/export" ? "me" : null;
  if (!match && !report) return true;
  const format = url.searchParams.get("format"), view = url.searchParams.get("view");
  if (!["csv", "xlsx"].includes(format ?? "") || (match && !["award", "member"].includes(view ?? ""))) return false;
  const contentType = headers.get("content-type") ?? "";
  if (format === "xlsx" ? contentType.toLowerCase() !== "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : !/^text\/csv;\s*charset=utf-8$/i.test(contentType)) return false;
  if (!match) {
    const version = headers.get("x-award-dataset-version");
    return !!version && /^[a-f0-9]{32}$/.test(version) &&
      (!url.searchParams.has("expectedVersion") || url.searchParams.get("expectedVersion") === version) &&
      headers.get("content-disposition") === `attachment; filename=official-awards-${report}.${format}`;
  }
  const filename = `official-awards-${match[1]}-${view}.${format}`;
  return headers.get("content-disposition") === `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/** Asset diagnostics are a finite numeric contract, never an arbitrary upstream description. */
export function publicAssetServerTiming(headers: Pick<Headers, "get">) {
  const value = headers.get("server-timing");
  if (!value || value.length > 1024) return null;
  const allowed = new Set(["api", "data", "query", "assets", "eligibility", "storage"]);
  const phases = new Map<string, number>();
  for (const field of value.split(",")) {
    const match = /^[ \t]*([a-z]+);dur=(\d+(?:\.\d+)?)[ \t]*$/.exec(field);
    if (match && allowed.has(match[1]) && Number.isFinite(Number(match[2]))) phases.set(match[1], Number(match[2]));
  }
  return [...phases].map(([name, duration]) => `${name};dur=${duration}`).join(", ") || null;
}

/** Correlate one Web read with the API-generated response id. No request headers or credentials enter this record. */
export function recordPublicRead(input: {
  phase: "gate" | "ssr" | "bff";
  upstream: { status: number; headers: Pick<Headers, "get"> } | null;
  started: number;
  headersAt: number | null;
  failed: boolean;
}) {
  const apiId = input.upstream?.headers.get("x-request-id");
  const elapsed = (at: number) => Math.round(Math.max(0, at - input.started) * 10) / 10;
  console.info("[web:public-read]", JSON.stringify({
    phase: input.phase,
    apiRequestId: apiId && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(apiId) ? apiId : null,
    upstreamStatus: input.upstream?.status ?? null,
    headersMs: input.headersAt === null ? null : elapsed(input.headersAt),
    totalMs: elapsed(performance.now()),
    failed: input.failed,
  }));
}
