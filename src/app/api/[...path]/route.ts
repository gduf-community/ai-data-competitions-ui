// Browser capability policy lives in web-transport.ts; recompile chain on policy edits.
import { relayUpload } from "@/lib/upload-relay";
import { getTransportConfig, forwardedHeaders, permittedBrowserRequest, hasBrowserApiCapability, validOfficialAwardDownload, privateNoStoreHeaders, publicAssetServerTiming, recordPublicRead } from "@/lib/web-transport";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const hop = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade", "content-length", "content-encoding", "set-cookie"]);
async function checkedDownloadBody(body: ReadableStream<Uint8Array> | null, format: string | null, signal: AbortSignal) {
  if (!body) throw new Error("Missing download body");
  const signature = format === "csv" ? [0xef, 0xbb, 0xbf] : [0x50, 0x4b, 0x03, 0x04];
  const reader = body.getReader(), buffered: Uint8Array[] = [];
  const abort = () => { void reader.cancel(signal.reason).catch(() => {}); };
  const close = () => { signal.removeEventListener("abort", abort); reader.releaseLock(); };
  signal.addEventListener("abort", abort, { once: true });
  try {
    let offset = 0;
    while (offset < signature.length) {
      signal.throwIfAborted();
      const chunk = await reader.read();
      if (chunk.done) throw new Error("Truncated download signature");
      for (const byte of chunk.value) {
        if (offset === signature.length) break;
        if (byte !== signature[offset++]) throw new Error("Invalid download signature");
      }
      if (chunk.value.byteLength) buffered.push(chunk.value);
    }
    signal.throwIfAborted();
    return new ReadableStream<Uint8Array>({
      start(controller) { for (const chunk of buffered) controller.enqueue(chunk); },
      async pull(controller) {
        try { const chunk = await reader.read(); if (chunk.done) { close(); controller.close(); } else controller.enqueue(chunk.value); }
        catch (error) { close(); controller.error(error); }
      },
      async cancel(reason) { try { await reader.cancel(reason); } finally { close(); } },
    });
  } catch (error) {
    try { await reader.cancel(error); } finally { close(); }
    throw error;
  }
}
// Bound the real incoming bytes, then replay the original multipart envelope byte for byte.
async function readAwardImport(request: Request) {
  const fileLimit = 5 * 1024 * 1024;
  const reject = (status: number) => Response.json(status === 413
    ? { code: "BODY_LIMIT", message: "导入文件或正文超出限额。" }
    : { code: "INVALID_BODY", message: "无法读取导入内容，请检查文件和表单。" },
  { status, headers: privateNoStoreHeaders() });
  if (!request.body) return reject(400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > fileLimit + 64 * 1024) {
        await reader.cancel().catch(() => {});
        return reject(413);
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const body = Buffer.concat(chunks, size);
  const type = request.headers.get("content-type") ?? "";
  if (/^multipart\/form-data\s*;/i.test(type)) {
    const form = await new Response(body, { headers: { "content-type": type } }).formData().catch(() => null);
    const files = form?.getAll("file");
    if (!files || files.length !== 1 || typeof files[0] === "string") return reject(400);
    if (files[0].size > fileLimit) return reject(413);
  }
  return body;
}
async function relay(request: Request) {
  const config = getTransportConfig();
  if (!hasBrowserApiCapability(request, config)) return Response.json({ message: "接口不存在。" }, { status: 404, headers: privateNoStoreHeaders() });
  if (!permittedBrowserRequest(request, config)) return Response.json({ message: "当前来源不能访问业务接口。" }, { status: 403, headers: privateNoStoreHeaders() });
  const target = new URL(request.url); target.protocol = config.api.protocol; target.host = config.api.host;
  const measured = target.pathname === "/api/portal/assets" && ["GET", "HEAD"].includes(request.method);
  const started = measured ? performance.now() : 0;
  let responseForLog: Parameters<typeof recordPublicRead>[0]["upstream"] = null, headersAt: number | null = null;
  let failed = false;
  try {
    const requestHeaders = forwardedHeaders(request.headers, config);
    // An account precondition for old tabs, never an authentication credential.
    const expectedUser = request.headers.get("x-messaging-user-id");
    if (target.pathname.startsWith("/api/me/messages/") && expectedUser) {
      requestHeaders.set("x-messaging-user-id", expectedUser);
    }
    if (target.pathname === "/api/portal/assets" && ["GET", "HEAD"].includes(request.method)) {
      const condition = request.headers.get("if-none-match");
      if (condition) requestHeaders.set("if-none-match", condition);
    }
    const options: RequestInit & { duplex?: "half" } = {
      method: request.method, headers: requestHeaders, redirect: "manual",
      cache: "no-store", signal: request.signal,
    };
    if (!["GET", "HEAD"].includes(request.method)) { options.body = request.body; options.duplex = "half"; }
    if (request.method === "POST" && /^\/api\/admin\/official-awards\/imports(?:\/preview)?$/.test(target.pathname)) {
      const input = await readAwardImport(request);
      if (input instanceof Response) return input;
      options.body = input;
    }
    const upstream = request.method === "POST" && target.pathname === "/api/uploads"
      ? await relayUpload(target, request, options.headers as Headers)
      : await fetch(target, options);
    if (measured) { responseForLog = upstream; headersAt = performance.now(); }
    if (upstream.ok && !validOfficialAwardDownload(target, upstream.headers)) {
      await upstream.body?.cancel();
      return Response.json({ message: "下载文件协议不合法，请稍后重试。" }, { status: 502, headers: privateNoStoreHeaders() });
    }
    const official = target.pathname.startsWith("/api/admin/official-awards/") || target.pathname.startsWith("/api/me/official-awards");
    const body = upstream.ok && official && target.pathname.endsWith("/export")
      ? await checkedDownloadBody(upstream.body as ReadableStream<Uint8Array> | null, target.searchParams.get("format"), request.signal) : upstream.body;
    const responseHeaders = new Headers();
    upstream.headers.forEach((value, name) => { if (!hop.has(name)) responseHeaders.set(name, value); });
    if (target.pathname === "/api/portal/assets") {
      const timing = publicAssetServerTiming(upstream.headers);
      responseHeaders.delete("server-timing");
      if (timing) responseHeaders.set("server-timing", timing);
    }
    // Fetch decodes upstream GET bodies. Only bodyless file metadata can retain
    // the trusted representation length without risking a compressed mismatch.
    if (request.method === "HEAD" && ["/api/uploads", "/api/portal/assets"].includes(target.pathname)) {
      const length = upstream.headers.get("content-length");
      if (length && /^\d+$/.test(length) && !upstream.headers.has("content-encoding")) responseHeaders.set("content-length", length);
    }
    const forcePrivateNoStore =
      target.pathname.startsWith("/api/me/messages/") ||
      official ||
      target.pathname.startsWith("/api/admin/hall-of-fame/photo-requests/");
    responseHeaders.set(
      "Cache-Control",
      forcePrivateNoStore
        ? privateNoStoreHeaders()["Cache-Control"]
        : upstream.headers.get("cache-control") ?? privateNoStoreHeaders()["Cache-Control"],
    );
    if (config.business) for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append("set-cookie", cookie);
    const location = responseHeaders.get("location");
    if (location) {
      const redirect = new URL(location, target);
      if (redirect.origin === config.api.origin) responseHeaders.set("location", config.web.origin + redirect.pathname + redirect.search + redirect.hash);
    }
    if (measured) responseHeaders.append("server-timing", `bff;dur=${Math.round((performance.now() - started) * 10) / 10}`);
    return new Response(body as ReadableStream<Uint8Array> | null, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    failed = true;
    if (request.signal.aborted) throw error;
    return Response.json({ message: "服务暂不可用，请稍后重试。" }, { status: 502, headers: privateNoStoreHeaders() });
  } finally {
    if (measured) recordPublicRead({ phase: "bff", upstream: responseForLog, started, headersAt, failed });
  }
}
export { relay as GET, relay as HEAD, relay as POST, relay as PUT, relay as PATCH, relay as DELETE, relay as OPTIONS };
