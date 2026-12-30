import assert from "node:assert/strict";
import { test } from "node:test";
import { forwardedHeaders, permittedPublicServerRead, permittedBrowserRequest, type TransportConfig, getTransportConfig, validOfficialAwardDownload, publicAssetServerTiming } from "../src/lib/web-transport";

const config: TransportConfig = {api:new URL("http://127.0.0.1:3001"),web:new URL("https://business.example.invalid"),business:true,clientIpHeader:undefined,serviceToken:"a".repeat(64)};

test("asset validation headers and bodyless file lengths survive the actual BFF", async () => {
  const values = { API_ORIGIN: config.api.origin, WEB_TRUSTED_ORIGIN: config.web.origin, WEB_RELEASE_MODE: "trusted", API_SERVICE_TOKEN: config.serviceToken, WEB_CLIENT_IP_HEADER: "x-real-ip" };
  const previous = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]));
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, values);
  try {
    const { GET, HEAD } = await import("../src/app/api/[...path]/route");
    globalThis.fetch = async (_url, options) => {
      assert.equal(new Headers(options?.headers).get("if-none-match"), 'W/"synthetic"');
      return new Response(null, { status: options?.method === "HEAD" ? 200 : 304,
        headers: { "etag": 'W/"synthetic"', "content-length": "12345", "cache-control": "public, max-age=0, must-revalidate",
          "server-timing": 'api;dur=12, storage;dur=2, secret;dur=1, query;dur=4;desc="private SQL"' } });
    };
    for (const method of ["GET", "HEAD"] as const) {
      const response = await (method === "HEAD" ? HEAD : GET)(new Request(config.web.origin + "/api/portal/assets?key=synthetic&version=" + "a".repeat(64), {
        method, headers: { host: config.web.host, "x-real-ip": "127.0.0.1", "if-none-match": 'W/"synthetic"' },
      }));
      assert.equal(response.status, method === "HEAD" ? 200 : 304);
      assert.equal(response.headers.get("etag"), 'W/"synthetic"');
      assert.match(response.headers.get("server-timing") ?? "", /^api;dur=12, storage;dur=2, bff;dur=\d+(?:\.\d+)?$/);
      assert.equal(response.headers.get("content-length"), method === "HEAD" ? "12345" : null);
      assert.equal((await response.arrayBuffer()).byteLength, 0);
    }
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries(previous)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});

test("calendar only allows public GET and HEAD and does not expose the server team directory", () => {
  for (const business of [true, false]) {
    for (const path of ["/api/competitions/calendar?month=2027-01", "/api/competitions/calendar/extra", "/api/profiles/site-team"]) {
      for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]) {
        const request = new Request(config.web.origin + path, { method, headers: { host: config.web.host, origin: config.web.origin } });
        assert.equal(permittedBrowserRequest(request, { ...config, business }),
          path.includes("calendar?") && (method === "GET" || method === "HEAD"), method + " " + path);
      }
    }
  }
});

test("public attachment BFF capability is exactly scoped to competition GET/HEAD", () => {
  const competitionId = "00000000-0000-4000-8000-000000000019";
  const attachmentId = "11111111-1111-4111-8111-111111111111";
  const path = `/api/portal/competitions/${competitionId}/attachments/${attachmentId}`;
  for (const business of [true, false]) {
    for (const method of ["GET", "HEAD", "POST", "PATCH", "DELETE"]) {
      const request = new Request(config.web.origin + path, {
        method,
        headers: { host: config.web.host, origin: config.web.origin },
      });
      assert.equal(
        permittedBrowserRequest(request, { ...config, business }),
        ["GET", "HEAD"].includes(method),
        `${business}:${method}`,
      );
    }
  }
  for (const neighbor of [
    `/api/portal/competitions/${competitionId}/attachments`,
    `/api/portal/competitions/${competitionId}/attachments/${attachmentId}/x`,
    `/api/portal/competitions/not.a.uuid/attachments/${attachmentId}`,
  ]) {
    assert.equal(
      permittedBrowserRequest(
        new Request(config.web.origin + neighbor, {
          headers: { host: config.web.host, origin: config.web.origin },
        }),
        { ...config, business: false },
      ),
      false,
      neighbor,
    );
  }
});

test("official awards restrict roster methods and validate the file protocol", () => {
  const competitionId = "00000000-0000-4000-8000-000000000135";
  const base = `/api/admin/official-awards/competitions/${competitionId}`;
  for (const path of [base, base + '/export?format=xlsx&view=member']) for (const business of [true, false]) for (const method of ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE']) {
    assert.equal(permittedBrowserRequest(new Request(config.web.origin + path, { method, headers: { host: config.web.host, origin: config.web.origin } }), { ...config, business }), business && method === 'GET');
  }
  for (const path of ['/api/admin/official-awards/imports', base + '/unknown', '/api/admin/official-awards/summary/all']) assert.equal(permittedBrowserRequest(new Request(config.web.origin + path, { headers: { host: config.web.host } }), config), false);
  const url = new URL(config.web.origin + base + '/export?format=xlsx&view=member');
  const filename = `official-awards-${competitionId}-member.xlsx`;
  const headers = new Headers({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${filename}"; filename*=UTF-8''${filename}` });
  assert.equal(validOfficialAwardDownload(url, headers), true);
  for (const mime of ['application/octet-stream', 'application/json', 'text/html']) { const invalid = new Headers(headers); invalid.set('Content-Type', mime); assert.equal(validOfficialAwardDownload(url, invalid), false); }
  for (const disposition of ['', 'inline', 'attachment; filename="../../evil.xlsx"', `attachment; filename="${filename}"`]) { const invalid = new Headers(headers); invalid.set('Content-Disposition', disposition); assert.equal(validOfficialAwardDownload(url, invalid), false); }
});

test("the BFF streams valid official files and rejects invalid successful file headers before body release", async () => {
  const values = { API_ORIGIN: config.api.origin, WEB_TRUSTED_ORIGIN: config.web.origin, WEB_RELEASE_MODE: 'trusted', API_SERVICE_TOKEN: config.serviceToken, WEB_CLIENT_IP_HEADER: 'x-real-ip' };
  const previous = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]));
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, values);
  try {
    const { GET } = await import('../src/app/api/[...path]/route');
    const id = '00000000-0000-4000-8000-000000000135', filename = `official-awards-${id}-award.csv`;
    const url = config.web.origin + `/api/admin/official-awards/competitions/${id}/export?format=csv&view=award`;
    const bytes = new TextEncoder().encode('\uFEFF"合成名单"\r\n"甲"');
    for (const valid of [true, false]) {
      let cancelled = false;
      globalThis.fetch = async (_url, init) => {
        assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer ' + config.serviceToken);
        return new Response(new ReadableStream({ start(controller) { controller.enqueue(bytes); }, cancel() { cancelled = true; }, pull(controller) { controller.close(); } }), { headers: { 'Content-Type': valid ? 'text/csv; charset=utf-8' : 'application/octet-stream', 'Content-Disposition': `attachment; filename="${filename}"; filename*=UTF-8''${filename}`, 'Cache-Control': 'public, max-age=3600' } });
      };
      const response = await GET(new Request(url, { headers: { host: config.web.host, 'x-real-ip': '127.0.0.1' } }));
      assert.equal(response.status, valid ? 200 : 502); assert.ok(response.headers.get('cache-control')?.includes('private, no-store'));
      if (valid) assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
      else { assert.equal(cancelled, true); assert.equal(response.headers.get('content-disposition'), null); assert.ok(!(await response.text()).includes('合成名单')); }
    }
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries(previous)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});
test("award relay bounds streamed file and envelope bytes, preserves multipart, and rejects stale or malformed downloads", async () => {
  const values = { API_ORIGIN: config.api.origin, WEB_TRUSTED_ORIGIN: config.web.origin, WEB_RELEASE_MODE: "trusted", API_SERVICE_TOKEN: config.serviceToken, WEB_CLIENT_IP_HEADER: "x-real-ip" };
  const previous = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]));
  const original = globalThis.fetch;
  Object.assign(process.env, values);
  try {
    const { GET, POST } = await import("../src/app/api/[...path]/route");
    const url = config.web.origin + "/api/admin/official-awards/imports";
    const headers = { host: config.web.host, origin: config.web.origin, "x-real-ip": "127.0.0.1", "x-csrf-token": "synthetic", "idempotency-key": "synthetic" };
    let calls = 0;
    globalThis.fetch = async (target, init) => {
      calls++;
      const sent = new Request(target, init);
      assert.equal(sent.headers.get("x-csrf-token"), "synthetic");
      assert.equal(sent.headers.get("idempotency-key"), "synthetic");
      assert.equal((await sent.formData().then(data => data.get("file") as File)).size, 5 * 1024 * 1024);
      return Response.json({}, { headers: { "cache-control": "public" } });
    };
    for (const excess of [1, 0]) {
      const data = new FormData();
      data.set("metadata", "{}");
      data.set("file", new File([new Uint8Array(5 * 1024 * 1024 + excess)], "list.csv"));
      const response = await POST(new Request(url, { method: "POST", headers, body: data }));
      assert.equal(response.status, excess ? 413 : 200); assert.match(response.headers.get("cache-control")!, /private, no-store/);
    }
    const body = new ReadableStream({ start(c) { for (let i = 0; i < 6; i++) c.enqueue(new Uint8Array(1024 * 1024)); c.close(); } });
    const over = await POST(new Request(url + "/preview", { method: "POST", headers: { ...headers, "content-length": "1" }, body, duplex: "half" } as RequestInit));
    assert.equal(over.status, 413); assert.equal(calls, 1);
    const version = "a".repeat(32);
    for (const mode of ["me", "summary"]) for (const fault of ["version", "filename", "signature", "none"]) {
      globalThis.fetch = async () => new Response(fault === "signature" ? "oops" : "\ufeff合成", { headers: {
        "content-disposition": "attachment; filename=official-awards-" + (fault === "filename" ? "unexpected" : mode) + ".csv",
        "content-type": "text/csv; charset=utf-8", "cache-control": "public", "x-award-dataset-version": fault === "version" ? "b".repeat(32) : version,
      } });
      const path = mode === "me" ? "/api/me/official-awards" : "/api/admin/official-awards/summary";
      const response = await GET(new Request(config.web.origin + path + "/export?format=csv&expectedVersion=" + version, { headers }));
      assert.equal(response.status, fault === "none" ? 200 : 502);
      assert.match(response.headers.get("cache-control")!, /private, no-store/);
      if (fault === "none") assert.equal(response.headers.get("x-award-dataset-version"), version);
    }
  } finally {
    globalThis.fetch = original;
    for (const [name, value] of Object.entries(previous)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
  }
});

test("foreign authority cannot be promoted by browser forwarding headers",()=>{
  const request=new Request("https://business.example.invalid/api/applications",{method:"POST",headers:{host:config.web.host,origin:"https://attacker.example.invalid","x-forwarded-host":"business.example.invalid","x-forwarded-proto":"https"}});
  assert.equal(permittedBrowserRequest(request,config),false);
  const headers=forwardedHeaders(request.headers,config);
  assert.equal(headers.get("x-forwarded-host"),config.web.host);
  assert.equal(headers.get("origin"),"https://attacker.example.invalid");
});
test("basic user profile reads require the trusted host and one user id", () => {
  const path = "/api/admin/users/11111111-1111-4111-8111-111111111111";
  const get = (url: string) => new Request(config.web.origin + url, { headers: { host: config.web.host } });
  assert.equal(permittedBrowserRequest(get(path), config), true);
  assert.equal(permittedBrowserRequest(get(path), { ...config, business: false }), false);
  for (const url of [path + "/extra", "/api/admin/users/all", path.replace("/users/", "/notices/")]) {
    assert.equal(permittedBrowserRequest(get(url), config), false);
  }
});

test("public preview cannot forward cookies or access private reads and writes",()=>{
  const preview={...config,business:false};
  const headers=forwardedHeaders(new Headers({cookie:"authjs.session-token=synthetic","x-forwarded-host":"attacker.invalid"}),preview);
  assert.equal(headers.get("cookie"),null);
  for(const [method,path] of [["GET","/api/me/session"],["GET","/api/admin/users"],["POST","/api/questions/commands"]]) assert.equal(permittedBrowserRequest(new Request(config.web.origin+path,{method}),preview),false);
  assert.equal(permittedPublicServerRead("/api/homepage"),true);
  assert.equal(permittedBrowserRequest(new Request(config.web.origin+"/api/homepage"),preview),false);
});
test("only the explicitly selected ingress IP header is relayed",()=>{
  const headers=forwardedHeaders(new Headers({"cf-connecting-ip":"spoofed","x-forwarded-for":"192.0.2.25","forwarded":"host=spoofed;proto=http"}),{...config,clientIpHeader:"x-forwarded-for"});
  assert.equal(headers.get("x-forwarded-for"),"192.0.2.25");
  assert.equal(headers.get("cf-connecting-ip"),null);
  assert.equal(headers.get("forwarded"),null);
});

test("malformed and multi-hop client IPs cannot select a trusted identity",()=>{
  for(const ip of ["127.0.0.1, 203.0.113.42","unknown","999.2.3.4","[::1]:443"]) assert.throws(()=>forwardedHeaders(new Headers({"x-real-ip":ip}),{...config,clientIpHeader:"x-real-ip"}),/one valid IP/);
  assert.equal(forwardedHeaders(new Headers({"x-real-ip":"2001:db8::1","x-forwarded-for":"127.0.0.1","x-geo-province":"GD"}),{...config,clientIpHeader:"x-real-ip"}).get("x-forwarded-for"),"2001:db8::1");
});

test("preview relays versioned assets and public legacy references without admitting private file routes",()=>{
  const preview={...config,business:false};
  for (const path of ["/api/portal/assets?key=uploads/public/award/test/file.png&version="+"a".repeat(64),"/api/uploads?key=uploads%2Fpublic%2Fclub%2Ftest%2Ffile.png"]) {
    assert.equal(permittedBrowserRequest(new Request(config.web.origin+path),preview),true);
  }
  for (const path of ["/api/uploads","/api/uploads/public/file.png","/api/uploads?key=uploads/private/avatar/user-test/file.png","/api/uploads?key=uploads/public/club/test/../file.png","/api/uploads?key=uploads/public/club/test/file.png&key=other"]) assert.equal(permittedBrowserRequest(new Request(config.web.origin+path),preview),false);
});

test("public DTOs, SQL and unknown endpoints are never browser capabilities in either release", () => {
  const paths = ["/api/competitions", "/api/homepage", "/api/portal/competitions/id", "/api/awards", "/api/awards/id", "/api/hall-of-fame", "/api/profiles/id", "/api/clubs/id/contents", "/api/questions", "/api/questions/id", "/api/admin/analytics/schema", "/api/admin/analytics/sql/run", "/api/admin/analytics/sql/validate", "/api/admin/unknown", "/api/health", "/api/web/access", "/api/security/events/server", "/api/auth/unknown"];
  for (const business of [false, true]) for (const pathname of paths) for (const method of ["GET", "HEAD", "OPTIONS", "POST"]) {
    assert.equal(permittedBrowserRequest(new Request(config.web.origin+pathname, {method, headers:{host:config.web.host,origin:config.web.origin}}), {...config,business}), false, method+" "+pathname);
  }
});

test("explicit public notice capability is read-only and does not open nearby DTOs", () => {
  for (const business of [false, true]) for (const method of ["GET", "HEAD", "OPTIONS", "POST", "PUT", "DELETE"]) {
    const request = new Request(config.web.origin + "/api/notices/published?limit=20", {
      method, headers: { host: config.web.host, origin: config.web.origin },
    });
    assert.equal(permittedBrowserRequest(request, { ...config, business }), method === "GET" || method === "HEAD", method);
  }
  for (const path of ["/api/notices", "/api/notices/draft", "/api/notices/published/1", "/api/notices/published-extra"]) {
    assert.equal(permittedBrowserRequest(new Request(config.web.origin + path, { headers: {host: config.web.host} }), config), false, path);
  }
});

test("interaction paths allow only their declared methods and preserve origin checks", () => {
  for (const [path, method] of [["/api/applications", "POST"], ["/api/questions/commands", "POST"], ["/api/notices/notice-test/open", "POST"], ["/api/admin/security/situation/live", "GET"], ["/api/auth/callback/credentials", "POST"], ["/api/me/competition-options", "GET"], ["/api/uploads", "POST"]]) {
    assert.equal(permittedBrowserRequest(new Request(config.web.origin+path,{method,headers:{host:config.web.host,origin:config.web.origin}}),config),true);
  }
  for (const [path, method] of [["/api/applications", "GET"], ["/api/questions/commands", "GET"], ["/api/admin/analytics", "POST"], ["/api/admin/security/situation/live", "DELETE"]]) {
    assert.equal(permittedBrowserRequest(new Request(config.web.origin+path,{method,headers:{host:config.web.host,origin:config.web.origin}}),config),false);
  }
});

test("Web creates service authorization and rejects missing or malformed configuration", () => {
  const outgoing = forwardedHeaders(new Headers({authorization:"Bearer attacker",cookie:"session=synthetic"}),config);
  assert.equal(outgoing.get("authorization"),"Bearer "+config.serviceToken);
  assert.equal(forwardedHeaders(new Headers({authorization:"Basic attacker"}), {...config,business:false}).get("authorization"),"Bearer "+config.serviceToken);
  const previous = process.env.API_SERVICE_TOKEN;
  try {
    for (const value of ["", "short", "g".repeat(64), "a".repeat(63)]) {
      process.env.API_SERVICE_TOKEN=value;
      assert.throws(getTransportConfig,/API_SERVICE_TOKEN/);
    }
  } finally { if(previous===undefined) delete process.env.API_SERVICE_TOKEN; else process.env.API_SERVICE_TOKEN=previous; }
});

test("official downloads verify fragmented signatures, preserve bytes and propagate cancellation", async () => {
  const values = { API_ORIGIN: config.api.origin, WEB_TRUSTED_ORIGIN: config.web.origin, WEB_RELEASE_MODE: "trusted", API_SERVICE_TOKEN: config.serviceToken, WEB_CLIENT_IP_HEADER: "x-real-ip" };
  const previous = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]));
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, values);
  const id = "10000000-0000-4000-8000-000000000001";
  try {
    const { GET } = await import("../src/app/api/[...path]/route");
    for (const format of ["csv", "xlsx"]) {
      const prefix = format === "csv" ? [239, 187, 191] : [80, 75, 3, 4];
      const headers = { "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="official-awards-${id}-award.${format}"; filename*=UTF-8''official-awards-${id}-award.${format}`, "X-Request-Id": "synthetic-request" };
      const request = (signal?: AbortSignal) => new Request(`${config.web.origin}/api/admin/official-awards/competitions/${id}/export?view=award&format=${format}`, { headers: { host: config.web.host }, signal });
      for (const bytes of [prefix.concat([1, 2, 3]), [123, 34, 101, 34], [60, 104, 116, 109], prefix.slice(0, -1)]) {
        globalThis.fetch = async () => new Response(new ReadableStream({ start(c) { for (const byte of bytes) c.enqueue(Uint8Array.of(byte)); c.close(); } }), { headers });
        const response = await GET(request());
        if (bytes.length === prefix.length + 3) {
          assert.equal(response.status, 200); assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], bytes);
          assert.equal(response.headers.get("x-request-id"), "synthetic-request"); assert.match(response.headers.get("cache-control")!, /private, no-store/);
        } else { assert.equal(response.status, 502); await response.text(); }
      }
      let canceled = false;
      globalThis.fetch = async () => new Response(new ReadableStream({ start(c) { c.enqueue(Uint8Array.from(prefix)); }, cancel() { canceled = true; } }), { headers });
      const response = await GET(request()); await response.body!.cancel(); assert.equal(canceled, true);
      const controller = new AbortController(); canceled = false;
      const reading = Promise.withResolvers<void>();
      globalThis.fetch = async () => new Response(new ReadableStream({ start(c) { c.enqueue(Uint8Array.of(prefix[0])); }, pull() { reading.resolve(); }, cancel() { canceled = true; } }), { headers });
      const pending = GET(request(controller.signal));
      await reading.promise; controller.abort();
      await assert.rejects(pending); assert.equal(canceled, true);
    }
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries(previous)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});

test("the actual BFF rejects undeclared paths and methods before contacting the API", async () => {
  const values = { API_ORIGIN: config.api.origin, WEB_TRUSTED_ORIGIN: config.web.origin, WEB_RELEASE_MODE: "trusted", API_SERVICE_TOKEN: config.serviceToken, WEB_CLIENT_IP_HEADER: "x-real-ip" };
  const previous = Object.fromEntries(Object.keys(values).map(name => [name,process.env[name]]));
  const originalFetch = globalThis.fetch;
  let requests = 0;
  Object.assign(process.env,values);
  globalThis.fetch = async () => { requests++; return Response.json({unexpected:true}); };
  try {
    const { GET, POST, OPTIONS } = await import("../src/app/api/[...path]/route");
    for (const [method, handler, path] of [["GET",GET,"/api/competitions"],["POST",POST,"/api/admin/analytics/sql/run"],["OPTIONS",OPTIONS,"/api/me/session"]] as const) {
      const denied = await handler(new Request(config.web.origin+path,{method,headers:{host:config.web.host,origin:config.web.origin}}));
      assert.equal(denied.status,404);
      assert.ok(denied.headers.get("cache-control")?.includes("no-store"));
    }
    assert.equal(requests,0);
  } finally {
    globalThis.fetch=originalFetch;
    for(const [name,value] of Object.entries(previous)) if(value===undefined) delete process.env[name]; else process.env[name]=value;
  }
});

test("hall of fame BFF capabilities allow only declared methods and reject public or private-preview leaks", () => {
  const entryId = "20000000-0000-4000-8000-000000000205";
  const requestId = "30000000-0000-4000-8000-000000000301";
  const trustedAllowed: Array<[string, string]> = [
    ["/api/admin/hall-of-fame/candidates?q=张", "GET"],
    ["/api/admin/hall-of-fame/candidates?q=张", "HEAD"],
    [`/api/admin/hall-of-fame/${entryId}/milestones`, "POST"],
    ["/api/admin/hall-of-fame/photo-requests?status=pending", "GET"],
    ["/api/admin/hall-of-fame/photo-requests", "HEAD"],
    [`/api/admin/hall-of-fame/photo-requests/${requestId}/preview`, "GET"],
    [`/api/admin/hall-of-fame/photo-requests/${requestId}/preview`, "HEAD"],
    [`/api/admin/hall-of-fame/photo-requests/${requestId}/review`, "POST"],
    ["/api/me/hall-of-fame/photo-requests", "GET"],
    ["/api/me/hall-of-fame/photo-requests", "HEAD"],
    ["/api/me/hall-of-fame/photo-requests", "POST"],
    [`/api/me/hall-of-fame/photo-requests/${requestId}`, "DELETE"],
  ];

  for (const [path, method] of trustedAllowed) {
    assert.equal(
      permittedBrowserRequest(
        new Request(config.web.origin + path, {
          method,
          headers: { host: config.web.host, origin: config.web.origin },
        }),
        config,
      ),
      true,
      `expected trusted ${method} ${path} to be allowed`,
    );
    assert.equal(
      permittedBrowserRequest(
        new Request(config.web.origin + path, {
          method,
          headers: { host: config.web.host, origin: config.web.origin },
        }),
        { ...config, business: false },
      ),
      false,
      `expected public ${method} ${path} to be rejected`,
    );
  }

  const deniedInTrusted: Array<[string, string]> = [
    ["/api/admin/hall-of-fame/candidates", "POST"],
    ["/api/admin/hall-of-fame/candidates", "PUT"],
    ["/api/admin/hall-of-fame/candidates", "DELETE"],
    ["/api/admin/hall-of-fame/photo-requests", "POST"],
    ["/api/admin/hall-of-fame/photo-requests", "PUT"],
    ["/api/admin/hall-of-fame/photo-requests", "DELETE"],
    [`/api/admin/hall-of-fame/${entryId}/milestones`, "GET"],
    [`/api/admin/hall-of-fame/${entryId}/milestones`, "DELETE"],
    ["/api/admin/hall-of-fame/photo-requests/not-a-uuid/preview", "GET"],
    [`/api/admin/hall-of-fame/photo-requests/${requestId}/preview`, "POST"],
    [`/api/admin/hall-of-fame/photo-requests/${requestId}/review`, "GET"],
    ["/api/admin/hall-of-fame/photo-requests/not-a-uuid/review", "POST"],
    [`/api/me/hall-of-fame/photo-requests/${requestId}`, "GET"],
    [`/api/me/hall-of-fame/photo-requests/${requestId}`, "POST"],
    ["/api/me/hall-of-fame/photo-requests/not-a-uuid", "DELETE"],
  ];

  for (const [path, method] of deniedInTrusted) {
    assert.equal(
      permittedBrowserRequest(
        new Request(config.web.origin + path, {
          method,
          headers: { host: config.web.host, origin: config.web.origin },
        }),
        config,
      ),
      false,
      `expected trusted ${method} ${path} to be rejected`,
    );
  }

  assert.equal(
    permittedBrowserRequest(
      new Request(
        config.web.origin +
          "/api/uploads?key=uploads/private/hall_portrait/user-test/photo.webp",
      ),
      { ...config, business: false },
    ),
    false,
  );
  assert.equal(permittedPublicServerRead("/api/hall-of-fame?view=names"), true);
  assert.equal(
    permittedPublicServerRead("/api/hall-of-fame?view=level&level=1"),
    true,
  );
});
test("actual proxy preserves public denial, access failures, CSRF cookies and successful page handoff", async () => {
  const values = { API_ORIGIN: config.api.origin, WEB_TRUSTED_ORIGIN: config.web.origin, WEB_RELEASE_MODE: "trusted", API_SERVICE_TOKEN: config.serviceToken, WEB_CLIENT_IP_HEADER: "x-real-ip" };
  const previous = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]));
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, values);
  try {
    const { NextRequest } = await import("next/server");
    const { proxy } = await import("../src/proxy");
    const { CSRF_COOKIE_NAME } = await import("../src/lib/security/csrf-shared");
    const request = (path: string, cookie?: string) => new NextRequest(config.web.origin + path, { headers: { host: config.web.host, "x-real-ip": "127.0.0.1", ...(cookie ? { cookie } : {}) } });
    let requests = 0;
    globalThis.fetch = async () => { requests++; throw new Error("must not contact API"); };
    process.env.WEB_RELEASE_MODE = "public";
    for (const path of ["/me", "/admin/official-awards", "/sign-in", "/competitions/test/apply"]) {
      const response = await proxy(request(path));
      assert.equal(response.status, 503); assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
      assert.equal(response.headers.has("set-cookie"), false);
    }
    assert.equal(requests, 0);
    process.env.WEB_RELEASE_MODE = "trusted";
    for (const path of ["/login", "/register"]) {
      const response = await proxy(request(path));
      assert.equal(response.status, 307); assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
      assert.equal(new URL(response.headers.get("location")!).pathname, path === "/login" ? "/sign-in" : "/sign-up");
      const cookie = response.cookies.get(CSRF_COOKIE_NAME)!;
      assert.match(cookie.value, /^[A-Za-z0-9_-]{43}$/); assert.equal(cookie.secure, true); assert.equal(cookie.sameSite, "strict"); assert.equal(cookie.httpOnly, false);
      const existing = await proxy(request(path, `${CSRF_COOKIE_NAME}=existing`));
      assert.equal(existing.headers.has("set-cookie"), false);
    }
    assert.equal(requests, 0);
    for (const status of [403, 503]) {
      globalThis.fetch = async () => new Response("untrusted gate body", { status });
      const response = await proxy(request("/competitions?year=2026"));
      assert.equal(response.status, status === 403 ? 307 : 503); assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
      if (status === 403) assert.equal(new URL(response.headers.get("location")!).pathname, "/errors/forbidden");
      assert.equal(response.headers.has("set-cookie"), false); assert.ok(!(await response.text()).includes("untrusted gate body"));
    }
    globalThis.fetch = async () => { throw new Error("API unavailable"); };
    const failed = await proxy(request("/competitions"));
    assert.equal(failed.status, 503); assert.equal(failed.headers.get("cache-control"), "private, no-store, max-age=0");
    globalThis.fetch = async (url, options) => {
      assert.equal(String(url), config.api.origin + "/api/web/access?path=%2Fcompetitions");
      assert.equal(new Headers(options?.headers).get("authorization"), "Bearer " + config.serviceToken);
      assert.equal(new Headers(options?.headers).get("cookie"), "session=synthetic");
      assert.equal(options?.redirect, "manual");
      return new Response(null, { status: 200 });
    };
    const success = await proxy(request("/competitions?year=2026", "session=synthetic"));
    assert.equal(success.status, 200); assert.equal(success.headers.get("x-middleware-next"), "1");
    assert.equal(success.headers.get("x-middleware-request-x-web-current-path"), "/competitions?year=2026");
    assert.equal(success.headers.has("cache-control"), false); assert.equal(await success.text(), "");
    assert.equal(success.cookies.has(CSRF_COOKIE_NAME), true);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries(previous)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});

test("actual BFF keeps private failures and upstream public asset cache semantics", async () => {
  const values = { API_ORIGIN: config.api.origin, WEB_TRUSTED_ORIGIN: config.web.origin, WEB_RELEASE_MODE: "trusted", API_SERVICE_TOKEN: config.serviceToken, WEB_CLIENT_IP_HEADER: "x-real-ip" };
  const previous = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]));
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, values);
  try {
    const { GET, POST } = await import("../src/app/api/[...path]/route");
    globalThis.fetch = async () => { throw new Error("API unavailable"); };
    const response = await GET(new Request(config.web.origin + "/api/me/session", { headers: { host: config.web.host } }));
    assert.equal(response.status, 502); assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
    const foreign = await POST(new Request(config.web.origin + "/api/applications", { method: "POST", headers: { host: config.web.host, origin: "https://foreign.invalid" } }));
    assert.equal(foreign.status, 403); assert.equal(foreign.headers.get("cache-control"), "private, no-store, max-age=0");
    globalThis.fetch = async () => new Response("private photo preview", { headers: { "Cache-Control": "public, max-age=3600" } });
    const preview = await GET(new Request(config.web.origin + "/api/admin/hall-of-fame/photo-requests/30000000-0000-4000-8000-000000000301/preview", { headers: { host: config.web.host } }));
    assert.equal(preview.status, 200); assert.equal(preview.headers.get("cache-control"), "private, no-store, max-age=0"); assert.equal(await preview.text(), "private photo preview");
    process.env.WEB_RELEASE_MODE = "public";
    globalThis.fetch = async () => new Response("public asset", { headers: { "Cache-Control": "public, max-age=3600" } });
    const asset = await GET(new Request(config.web.origin + "/api/portal/assets?key=synthetic"));
    assert.equal(asset.status, 200); assert.equal(asset.headers.get("cache-control"), "public, max-age=3600"); assert.equal(await asset.text(), "public asset");
    globalThis.fetch = async () => new Response("uncached asset");
    const uncached = await GET(new Request(config.web.origin + "/api/portal/assets?key=synthetic"));
    assert.equal(uncached.headers.get("cache-control"), "private, no-store, max-age=0"); assert.equal(await uncached.text(), "uncached asset");
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries(previous)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});

test("asset diagnostics reject descriptions, unknown metrics, invalid durations and oversized headers", () => {
  assert.equal(publicAssetServerTiming(new Headers({ "server-timing": 'api;dur=1, SQL;dur=2, assets;dur=-1, storage;dur=NaN, query;dur=2;desc="private"' })), "api;dur=1");
  assert.equal(publicAssetServerTiming(new Headers({ "server-timing": "api;dur=" + "9".repeat(1100) })), null);
  assert.equal(publicAssetServerTiming(new Headers({ "server-timing": "unknown;dur=1" })), null);
  assert.equal(forwardedHeaders(new Headers({ "if-none-match": 'W/"identity"' }), config).get("if-none-match"), null);
});

test("conditional tags stay confined to asset GET or HEAD and errors keep status, retry and safe timings", async () => {
  const values = { API_ORIGIN: config.api.origin, WEB_TRUSTED_ORIGIN: config.web.origin, WEB_RELEASE_MODE: "trusted", API_SERVICE_TOKEN: config.serviceToken, WEB_CLIENT_IP_HEADER: "x-real-ip" };
  const previous = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]));
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, values);
  try {
    const { GET } = await import("../src/app/api/[...path]/route");
    let upstreamStatus = 429;
    globalThis.fetch = async (url, options) => {
      const asset = new URL(String(url)).pathname === "/api/portal/assets";
      assert.equal(new Headers(options?.headers).get("if-none-match"), asset ? 'W/"synthetic"' : null);
      return Response.json({ code: "fixture-failure" }, { status: upstreamStatus, headers: {
        "retry-after": "3", "cache-control": "private, no-store", "server-timing": "api;dur=1, policy;dur=2",
      } });
    };
    for (const status of [429, 503]) for (const endpoint of ["/api/portal/assets", "/api/notices/published", "/api/me/session"]) {
      upstreamStatus = status;
      const response = await GET(new Request(config.web.origin + endpoint, { headers: {
        host: config.web.host, "x-real-ip": "127.0.0.1", "if-none-match": 'W/"synthetic"',
      } }));
      assert.equal(response.status, status);
      assert.equal(response.headers.get("retry-after"), "3");
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      if (endpoint === "/api/portal/assets") assert.match(response.headers.get("server-timing") ?? "", /^api;dur=1, bff;dur=\d+(?:\.\d+)?$/);
      assert.deepEqual(await response.json(), { code: "fixture-failure" });
    }
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries(previous)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});

test("public read BFF diagnostics finish before a stalled body and retain only numeric timings and an API response id", async () => {
  const values={API_ORIGIN:config.api.origin,WEB_TRUSTED_ORIGIN:config.web.origin,WEB_RELEASE_MODE:"trusted",API_SERVICE_TOKEN:config.serviceToken,WEB_CLIENT_IP_HEADER:"x-real-ip"};
  const previous=Object.fromEntries(Object.keys(values).map(name=>[name,process.env[name]])),originalFetch=globalThis.fetch,originalInfo=console.info,logs:string[]=[];
  Object.assign(process.env,values);console.info=(...args:unknown[])=>{logs.push(args.join(" "));};
  let response:Response|undefined,cancelled=false;
  try {
    const {GET}=await import("../src/app/api/[...path]/route");
    globalThis.fetch=async (_url,init)=>{
      assert.equal(new Headers(init?.headers).has("x-request-id"),false);
      return new Response(new ReadableStream({cancel(){cancelled=true;}}),{headers:{"content-type":"image/png","server-timing":'api;dur=2, query;dur=9;desc="synthetic-private-sql"',"x-request-id":"00000000-0000-4000-8000-000000000148","cache-control":"public, max-age=0, must-revalidate"}});
    };
    response=await GET(new Request(config.web.origin+"/api/portal/assets?key=synthetic-private-key",{headers:{host:config.web.host,"x-real-ip":"127.0.0.1","x-request-id":"synthetic-caller-id"}}));
    assert.equal(response.status,200);
    assert.match(response.headers.get("server-timing")??"",/^api;dur=2, bff;dur=\d+(?:\.\d+)?$/);
    assert.ok(logs.some(line=>line.includes('"phase":"bff"')&&line.includes('"apiRequestId":"00000000-0000-4000-8000-000000000148"')));
    assert.doesNotMatch(logs.join("\n"),/synthetic-(private|caller)|Bearer|serviceToken/);
  }finally{
    await response?.body?.cancel();globalThis.fetch=originalFetch;console.info=originalInfo;
    for(const[name,value]of Object.entries(previous))if(value===undefined)delete process.env[name];else process.env[name]=value;
  }
  assert.equal(cancelled,true);
});

test("gate diagnostics retain API response ids and failures without logging caller data", async () => {
  const values = { API_ORIGIN: config.api.origin, WEB_TRUSTED_ORIGIN: config.web.origin, WEB_RELEASE_MODE: "trusted", API_SERVICE_TOKEN: config.serviceToken, WEB_CLIENT_IP_HEADER: "x-real-ip" };
  const previous = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]));
  const originalFetch = globalThis.fetch, originalInfo = console.info, logs: string[] = [];
  Object.assign(process.env, values);
  console.info = (...args: unknown[]) => { logs.push(args.join(" ")); };
  try {
    const { NextRequest } = await import("next/server");
    const { proxy } = await import("../src/proxy");
    for (const status of [204, 403, 502, 503, 504, null]) {
      logs.length = 0;
      globalThis.fetch = async (_url, init) => {
        assert.equal(new Headers(init?.headers).has("x-request-id"), false);
        assert.equal(init?.cache, "no-store");
        assert.equal(init?.redirect, "manual");
        assert.ok(init?.signal);
        if (status === null) throw new DOMException("synthetic-private-timeout", "TimeoutError");
        return new Response(null, { status, headers: { "x-request-id": "00000000-0000-4000-8000-000000000148" } });
      };
      const response = await proxy(new NextRequest(config.web.origin + "/awards?synthetic-private-query", { headers: {
        host: config.web.host, "x-real-ip": "127.0.0.1", cookie: "session=synthetic-private-cookie", "x-request-id": "synthetic-caller-id",
      } }));
      assert.equal(response.status, status === 204 ? 200 : status === 403 ? 307 : 503);
      assert.equal(logs.length, 1);
      const record = JSON.parse(logs[0].slice("[web:public-read] ".length));
      assert.equal(record.phase, "gate");
      assert.equal(record.upstreamStatus, status);
      assert.equal(record.apiRequestId, status === null ? null : "00000000-0000-4000-8000-000000000148");
      assert.equal(record.failed, status === null);
      assert.ok(Number.isFinite(record.totalMs));
      assert.doesNotMatch(logs.join("\n"), /synthetic-(private|caller)|Bearer|127\.0\.0\.1/);
    }
  } finally {
    globalThis.fetch = originalFetch; console.info = originalInfo;
    for (const [name, value] of Object.entries(previous)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});
