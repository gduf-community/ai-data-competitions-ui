import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { getEventListeners } from "node:events";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { CLIENT_SESSION_EVENT } from "../src/lib/auth/client-session";
import { historySchema, mergeMessages, okSchema, peerLabel, reportsSchema, resolveSchema, threadsSchema } from "../src/lib/contracts/messages";
import { messageRequest } from "../src/lib/messages";
import { permittedBrowserRequest, permittedPublicServerRead, type TransportConfig } from "../src/lib/web-transport";

const config: TransportConfig = {
  api: new URL("http://127.0.0.1:3001"), web: new URL("https://web.example.invalid"),
  business: true, serviceToken: "a".repeat(64), clientIpHeader: "x-real-ip",
};
const user = "11111111-1111-4111-8111-111111111111";
const id = "22222222-2222-4222-8222-222222222222";
const createdAt = "2026-12-19T00:00:00.000Z";
const thread = {
  id, kind: "registration", sourceId: "REG-20261219", peer: { role: "admin", name: "合成管理员" },
  title: "合成赛事", canSend: true, reason: null, remaining: null, blocked: false, muted: false,
  unread: 0, readSeq: 0, peerReadSeq: 0, updatedAt: createdAt, lastText: "消息",
};
const message = { id, seq: 1, mine: false, text: "消息", createdAt };
const base = "/api/me/messages/";

test("messages strip unrelated private fields and reject incomplete or oversized pages", () => {
  const raw = { ...thread, email: "PRIVATE-FIELD", peer: { ...thread.peer, phone: "PRIVATE-FIELD" } };
  const parsed = historySchema.parse({ thread: raw, items: [{ ...message, senderId: "PRIVATE-FIELD" }], hasMore: false });
  assert.doesNotMatch(JSON.stringify(parsed), /PRIVATE-FIELD/);
  assert.equal(peerLabel(parsed.thread), "赛事管理员");
  assert.equal(peerLabel({ ...parsed.thread, kind: "admin" }), "平台管理员");
  const site = resolveSchema.parse({ thread: { ...thread, kind: "site", sourceId: user, peer: { role: "staff", name: "成员" } } }).thread;
  assert.equal(peerLabel(site), "网站团队");
  assert.equal(peerLabel({ ...site, peer: { role: "student", name: "甲" } }), "咨询人");
  assert.equal(peerLabel({ ...parsed.thread, peer: { role: "student", name: "甲" } }), "报名人");
  assert.equal(resolveSchema.parse({ thread: { ...thread, id: null } }).thread.id, null);
  assert.equal(historySchema.safeParse({ ...parsed, thread: { ...thread, id: null } }).success, false);
  assert.equal(historySchema.safeParse({ ...parsed, items: [{ ...message, seq: 0 }] }).success, false);
  assert.equal(historySchema.safeParse({ ...parsed, items: Array(51).fill(message) }).success, false);
  assert.equal(threadsSchema.safeParse({ items: Array(21).fill(thread), hasMore: true }).success, false);
  const report = { id, createdAt, reason: "原因", text: "消息", history: "PRIVATE-FIELD" };
  assert.doesNotMatch(JSON.stringify(reportsSchema.parse({ items: [report] })), /PRIVATE-FIELD/);
});

test("inbox accepts summaries without private thread state and keeps message details separate", () => {
  const { kind, title, peer, updatedAt, lastText } = thread;
  const summary = { id, kind, title, peer, muted: true, unread: 2, updatedAt, lastText };
  const page = threadsSchema.parse({ items: [summary], hasMore: false });
  assert.deepEqual(page.items, [summary]);
  assert.equal(peerLabel(page.items[0]), "赛事管理员");
  const extra = { ...thread, ...summary, peer: { ...peer, phone: "PRIVATE-FIELD" } };
  assert.deepEqual(threadsSchema.parse({ items: [extra], hasMore: false }), page);
  assert.equal(historySchema.safeParse({ thread: summary, items: [], hasMore: false }).success, false);
  assert.equal(resolveSchema.safeParse({ thread: summary }).success, false);
});

test("inbox preserves a precise page cursor without accepting arbitrary strings", () => {
  const nextCursor = id + "~2026-12-01T00:00:00.123980Z";
  const page = { items: [thread], hasMore: true, nextCursor };
  assert.equal(threadsSchema.parse(page).nextCursor, nextCursor);
  assert.equal(threadsSchema.safeParse({ ...page, nextCursor: "not-a-cursor" }).success, false);
});

test("message retries and overlapping history do not duplicate or reorder messages", () => {
  const newer = { ...message, id: user, seq: 3, text: "最新" };
  const current = [newer];
  assert.equal(mergeMessages(current, []), current);
  const merged = mergeMessages(current, [message, newer, { ...message, seq: 2, id: crypto.randomUUID() }]);
  assert.deepEqual(merged.map(item => item.seq), [1, 2, 3]);
  assert.deepEqual(current, [newer]);
});

test("message paths reject preview, public reads, wrong methods, unrelated origins and adjacent paths", () => {
  const methods = new Map<string, string[]>([
    ["unread", ["GET"]], ["threads", ["GET"]], ["threads/" + id, ["GET"]], ["reports", ["GET", "POST"]],
    ["resolve", ["POST"]], ["send", ["POST"]], ["report", ["POST"]], ["preferences", ["POST"]],
    ["threads/" + id + "/read", ["POST"]], ["threads/" + id + "/settings", ["POST"]],
    ["threads/not-a-uuid", []], ["threads/" + id + "/read/extra", []], ["threads/" + id + "%2Fsettings", []],
    ["threads/" + id + "/members", []], ["reports/export", []], ["", []],
  ]);
  for (const [path, allowed] of methods) {
    assert.equal(permittedPublicServerRead(base + path), false);
    for (const method of ["GET", "HEAD", "POST", "OPTIONS", "PUT", "PATCH", "DELETE"]) {
      const request = (host: string, origin: string) => new Request(config.web.origin + base + path, { method, headers: { host, origin } });
      const valid = request(config.web.host, config.web.origin);
      assert.equal(permittedBrowserRequest(valid, config), allowed.includes(method), method + " " + path);
      assert.equal(permittedBrowserRequest(valid, { ...config, business: false }), false);
      assert.equal(permittedBrowserRequest(request("other.example.invalid", config.web.origin), config), false);
      if (method === "POST") assert.equal(permittedBrowserRequest(request(config.web.host, "https://other.example.invalid"), config), false);
    }
  }
});

test("message BFF enforces private no-store and confines account preconditions to allowed paths", async () => {
  const env = { API_ORIGIN: config.api.origin, WEB_TRUSTED_ORIGIN: config.web.origin, WEB_RELEASE_MODE: "trusted",
    API_SERVICE_TOKEN: config.serviceToken, WEB_CLIENT_IP_HEADER: "x-real-ip" };
  const previous = Object.fromEntries(Object.keys(env).map(name => [name, process.env[name]]));
  const original = globalThis.fetch;
  Object.assign(process.env, env);
  try {
    const { GET, POST } = await import("../src/app/api/[...path]/route");
    const headers = { host: config.web.host, origin: config.web.origin, "x-real-ip": "127.0.0.1",
      "x-messaging-user-id": user, "idempotency-key": id, "x-csrf-token": "synthetic", authorization: "Bearer synthetic" };
    let calls = 0;
    globalThis.fetch = async (url, options) => {
      calls++;
      const outgoing = new Headers(options?.headers);
      assert.equal(outgoing.get("authorization"), "Bearer " + config.serviceToken);
      assert.equal(outgoing.get("x-messaging-user-id"), new URL(String(url)).pathname.startsWith(base) ? user : null);
      assert.equal(options?.cache, "no-store");
      if (options?.method === "POST") {
        assert.equal(outgoing.get("idempotency-key"), id);
        assert.equal(outgoing.get("x-csrf-token"), "synthetic");
      }
      return Response.json({}, { status: options?.method === "POST" ? 409 : 200, headers: { "cache-control": "public, max-age=600" } });
    };
    const denied = await POST(new Request(config.web.origin + base + "send", { method: "POST",
      headers: { ...headers, origin: "https://other.example.invalid" } }));
    assert.equal(denied.status, 403);
    assert.equal((await GET(new Request(config.web.origin + base + "send", { headers }))).status, 404);
    assert.equal(calls, 0);
    for (const method of ["GET", "POST"]) {
      const get = method === "GET";
      const result = await (get ? GET : POST)(new Request(config.web.origin + base + (get ? "threads" : "send"), { method, headers }));
      assert.equal(result.status, get ? 200 : 409);
      assert.equal(result.headers.get("cache-control"), "private, no-store, max-age=0");
    }
    assert.equal((await GET(new Request(config.web.origin + "/api/me/session", { headers }))).status, 200);
    assert.equal(calls, 3);
  } finally {
    globalThis.fetch = original;
    for (const [name, value] of Object.entries(previous)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});

test("message polling works without AbortSignal.any and releases the page signal on success and cancellation", async t => {
  t.mock.method(AbortSignal, "any", () => { throw new Error("AbortSignal.any unavailable"); });
  const page = new AbortController();
  const requests: AbortSignal[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    const signal = init.signal!;
    requests.push(signal);
    if (requests.length === 1) return Response.json({ ok: true });
    signal.throwIfAborted();
    return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  });
  const poll = () => messageRequest(user, "unread", okSchema, { signal: page.signal });
  assert.deepEqual(await poll(), { ok: true });
  assert.equal(getEventListeners(page.signal, "abort").length, 0);
  const pending = poll();
  page.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(requests[1].aborted, true);
  await assert.rejects(poll(), { name: "AbortError" });
  assert.equal(getEventListeners(page.signal, "abort").length, 0);
});

test("message client sends the account precondition and invalidates a changed identity", async () => {
  const original = globalThis.fetch;
  const eventTarget = new EventTarget();
  let resets = 0;
  eventTarget.addEventListener(CLIENT_SESSION_EVENT, () => { resets++; });
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: eventTarget });
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, base + "send");
      const headers = new Headers(options?.headers);
      assert.equal(headers.get("x-messaging-user-id"), user);
      assert.equal(headers.get("idempotency-key"), id);
      assert.equal(options?.cache, "no-store");
      return Response.json({ code: "ACCOUNT_CHANGED", message: "身份变化" }, { status: 409 });
    };
    await assert.rejects(messageRequest(user, "send", okSchema, { key: id, json: { threadId: id, text: "合成" } }), /身份变化/);
    assert.equal(resets, 1);
  } finally {
    globalThis.fetch = original;
    if (oldWindow) Object.defineProperty(globalThis, "window", oldWindow); else Reflect.deleteProperty(globalThis, "window");
  }
});

test("messaging browser runner rejects non-loopback and non-synthetic fixtures before launch", () => {
  const dir = mkdtempSync(join(tmpdir(), "messaging-fixture-"));
  const path = join(dir, "test.json");
  const done = join(dir, "done");
  try {
    for (const [origin, expected] of [["http://other.invalid", /127\.0\.0\.1/], ["http://127.0.0.1", /Only synthetic accounts/]] as const) {
      writeFileSync(path, JSON.stringify({ origin, teamId: id, captain: "test@other.invalid" }));
      const result = spawnSync(process.execPath, ["scripts/verify-messaging-flow.mjs"], {
        encoding: "utf8", timeout: 15_000, windowsHide: true,
        env: { ...process.env, TEST_MESSAGING_BROWSER_FIXTURE: path, TEST_BROWSER_DONE_FILE: done,
          TEST_BROWSER_EXECUTABLE: join(dir, "not-a-browser") },
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
      assert.equal(existsSync(done), false);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
