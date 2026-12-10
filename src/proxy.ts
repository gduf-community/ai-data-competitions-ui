import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getTransportConfig, forwardedHeaders, privateNoStoreHeaders, recordPublicRead } from "@/lib/web-transport";
import { CSRF_COOKIE_NAME } from "@/lib/security/csrf-shared";
export async function proxy(request: NextRequest) {
  const config = getTransportConfig();
  const path = request.nextUrl.pathname;
  if (!config.business && (/^\/(me|admin|sign-in|sign-up|forgot-password|reset-password)(?:\/|$)/.test(path) || /\/apply$/.test(path))) return new NextResponse("公开预览不接入真实身份。", {status: 503, headers: privateNoStoreHeaders()});
  if (path === "/login" || path === "/register") {
    const response = NextResponse.redirect(new URL(path === "/login" ? "/sign-in" : "/sign-up", request.url));
    response.headers.set("Cache-Control", privateNoStoreHeaders()["Cache-Control"]);
    if (config.business && !request.cookies.has(CSRF_COOKIE_NAME)) response.cookies.set(CSRF_COOKIE_NAME, randomBytes(32).toString("base64url"), {httpOnly: false, secure: config.web.protocol === "https:", sameSite: "strict", path: "/"});
    return response;
  }
  if (!path.startsWith("/api/") && !path.startsWith("/errors/")) {
    const started = performance.now();
    let gate: Response | null = null, headersAt: number | null = null, failed = true;
    try {
      gate = await fetch(new URL("/api/web/access?path=" + encodeURIComponent(path), config.api), {headers: forwardedHeaders(request.headers, config), cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(10_000)});
      headersAt = performance.now(); failed = false;
      if (gate.status === 403) { const denied = NextResponse.redirect(new URL("/errors/forbidden?mode=regional-policy", request.url)); denied.headers.set("Cache-Control", privateNoStoreHeaders()["Cache-Control"]); return denied; }
      // Read pages have the same access-policy boundary as standard public
      // pages: an unavailable gate fails closed instead of being bypassed.
      if (!gate.ok) return new NextResponse("服务暂不可用，请稍后重试。",{status:503, headers:privateNoStoreHeaders()});
    } catch { return new NextResponse("服务暂不可用，请稍后重试。",{status:503, headers:privateNoStoreHeaders()}); }
    finally { recordPublicRead({ phase: "gate", upstream: gate, started, headersAt, failed }); }
  }
  const routeHeaders = new Headers(request.headers);
  routeHeaders.set("x-web-current-path", path + request.nextUrl.search);
  const response = NextResponse.next({ request: { headers: routeHeaders } });
  if (config.business && !path.startsWith("/api/") && !request.cookies.has(CSRF_COOKIE_NAME)) response.cookies.set(CSRF_COOKIE_NAME, randomBytes(32).toString("base64url"), {httpOnly: false, secure: config.web.protocol === "https:", sameSite: "strict", path: "/"});
  return response;
}
export const config = {matcher: ["/((?!_next/static|_next/image|favicon.ico|api/uploads/?$|(?!read/).*\\.[^/]+$).*)"]};
