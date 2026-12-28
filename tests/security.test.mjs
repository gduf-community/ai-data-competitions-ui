import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { test } from "node:test";
import { controls, matrix, revisionFiles, sourceGraph, checkInheritance, checkAudit, checkSarif } from "../scripts/check-security.mjs";

test("security baseline reads real git blobs and refuses option-like revisions", () => {
  const root = process.cwd(), head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const files = revisionFiles(root, head);
  assert.ok(files.size > 0);
  const first = files.keys().next().value;
  assert.equal(files.get(first), execFileSync("git", ["show", `${head}:${first}`], { encoding: "utf8" }).replaceAll("\r\n", "\n"));
  assert.throws(() => revisionFiles(root, "--output=unsafe"), /complete commit SHA/);
});

const entry = "src/app/api/sample/route.ts";
const guard = "src/lib/security/api-guard.ts#withApiGuard";
const negative = { file: "tests/unit/sample.test.ts", name: "denies anonymous and foreign objects" };
const waiver = "not-applicable: This isolated read-only synthetic fixture has no business data or state to mutate.";
function fixture(route = 'import { withApiGuard as guarded } from "@/lib/security/api-guard"; export async function POST(request) { return guarded(request,{auth:true},async()=>new Response("ok")); }') {
  const files = new Map([[entry, route], ["src/lib/security/api-guard.ts", "export async function withApiGuard(request, options, handler) { return handler(); }"], [negative.file, `import {test} from "node:test"; test(${JSON.stringify(negative.name)},()=>{});`]]);
  const proof = { controls: { ...Object.fromEntries(controls.map(name => [name, waiver])), authentication: guard } };
  const policy = { version: 1, unit: "api", baseline: {}, regressionMatrix: Object.fromEntries(matrix.api.map(name => [name, [negative]])), reviews: [{ entry, sha256: sourceGraph(files).entries.get(entry).digest, handlers: { POST: proof }, negativeTests: [negative] }] };
  return { files, policy, proof };
}

test("security inheritance rejects uncovered entries and self-approved baselines", () => {
  const { files, policy } = fixture();
  policy.reviews = [];
  policy.baseline = Object.fromEntries([...sourceGraph(files).entries].map(([name, value]) => [name, value.digest]));
  assert.ok(checkInheritance(files, policy, {}, "api").some(message => /needs current security evidence/.test(message)));
});

test("security inheritance follows actual imported aliases and delegated wrappers", () => {
  const { files, policy } = fixture();
  assert.deepEqual(checkInheritance(files, policy, {}, "api"), []);
  files.set("src/app/api/command.ts", 'import {withApiGuard} from "@/lib/security/api-guard"; export function clubContentCommand(){return async request=>withApiGuard(request,{auth:true},async()=>new Response("ok"));}');
  files.set(entry, 'import {clubContentCommand as command} from "../command"; export const POST=command();');
  policy.reviews[0].sha256 = sourceGraph(files).entries.get(entry).digest;
  policy.reviews[0].handlers.POST.controls.authentication = "src/app/api/command.ts#clubContentCommand";
  assert.ok(checkInheritance(files, policy, {}, "api").some(message => /authentication evidence/.test(message)));
  policy.reviews[0].handlers.POST.controls.authentication = guard;
  assert.deepEqual(checkInheritance(files, policy, {}, "api"), []);
});

test("ordinary entry and helper symbols cannot prove any security control", () => {
  for (const proof of [entry + "#POST", "src/app/api/helper.ts#assertCanReadOfficialAwards"]) {
    const { files, policy } = fixture('import {assertCanReadOfficialAwards} from "../helper"; export function POST(){assertCanReadOfficialAwards(); return Response.json({secret:"private"});}');
    files.set("src/app/api/helper.ts", "export function assertCanReadOfficialAwards(){return true;}");
    policy.reviews[0].sha256 = sourceGraph(files).entries.get(entry).digest;
    policy.reviews[0].handlers.POST.controls = Object.fromEntries(controls.map(control => [control, proof]));
    const errors = checkInheritance(files, policy, {}, "api");
    for (const control of controls) assert.ok(errors.some(message => message.includes(control + " evidence")), control);
  }
  const { files, policy } = fixture();
  policy.reviews[0].handlers.POST.controls.authorization = guard;
  assert.ok(checkInheritance(files, policy, {}, "api").some(message => /authorization evidence/.test(message)));
});

test("Web origin and private-cache mechanisms prove only their own reachable controls", () => {
  const transport = "src/lib/web-transport.ts", origin = transport + "#permittedBrowserRequest", cache = transport + "#privateNoStoreHeaders";
  const { files, policy, proof } = fixture('import {permittedBrowserRequest,privateNoStoreHeaders} from "@/lib/web-transport"; export function POST(request){if(!permittedBrowserRequest(request,{}))return new Response(null,{status:403,headers:privateNoStoreHeaders()}); return new Response("ok",{headers:privateNoStoreHeaders()});}');
  files.set(transport, fs.readFileSync(transport, "utf8"));
  proof.controls = { ...Object.fromEntries(controls.map(name => [name, waiver])), origin, cache };
  policy.reviews[0].sha256 = sourceGraph(files).entries.get(entry).digest;
  assert.deepEqual(checkInheritance(files, policy, {}, "api"), []);
  for (const control of ["authentication", "authorization", "currentPermissions"]) {
    proof.controls[control] = cache;
    assert.ok(checkInheritance(files, policy, {}, "api").some(message => message.includes(control + " evidence")));
    proof.controls[control] = origin;
    assert.ok(checkInheritance(files, policy, {}, "api").some(message => message.includes(control + " evidence")));
    proof.controls[control] = waiver;
  }
  proof.controls.cache = transport + "#forwardedHeaders";
  assert.ok(checkInheritance(files, policy, {}, "api").some(message => /cache evidence/.test(message)));
  proof.controls.cache = cache;
  files.set(entry, 'import {permittedBrowserRequest} from "@/lib/web-transport"; export function POST(request){permittedBrowserRequest(request,{});return new Response("ok");}');
  policy.reviews[0].sha256 = sourceGraph(files).entries.get(entry).digest;
  assert.ok(checkInheritance(files, policy, {}, "api").some(message => /cache evidence/.test(message)));
  proof.controls.cache = waiver;
  files.set(entry, 'export function POST(){return new Response("ok");}');
  policy.reviews[0].sha256 = sourceGraph(files).entries.get(entry).digest;
  assert.ok(checkInheritance(files, policy, {}, "api").some(message => /origin evidence/.test(message)));
});

test("Web origin credit requires a direct negative predicate with unconditional denial", () => {
  const transport = "src/lib/web-transport.ts", origin = transport + "#permittedBrowserRequest";
  const imports = 'import {permittedBrowserRequest as allowed} from "@/lib/web-transport"; ';
  const check = body => {
    const { files, policy, proof } = fixture(imports + `export function POST(request){${body}}`);
    files.set(transport, fs.readFileSync(transport, "utf8"));
    proof.controls = { ...Object.fromEntries(controls.map(name => [name, waiver])), origin };
    policy.reviews[0].sha256 = sourceGraph(files).entries.get(entry).digest;
    return checkInheritance(files, policy, {}, "api");
  };
  for (const body of [
    'if(!allowed(request,{})) return new Response(null,{status:403});return new Response("ok");',
    'if(!allowed(request,{})){return Response.json({message:"denied"},{status:404});}return new Response("ok");',
    'if(!allowed(request,{})) throw new Error("denied");return new Response("ok");',
  ]) assert.deepEqual(check(body), [], body);
  for (const body of [
    'allowed(request,{});return new Response("ok");',
    'if(allowed(request,{}))return new Response(null,{status:403});return new Response("ok");',
    'if(!allowed(request,{}) && false)return new Response(null,{status:403});return new Response("ok");',
    'if(!allowed(request,{})){if(request.deny)return new Response(null,{status:403});}return new Response("ok");',
    'if(request.enabled){if(!allowed(request,{}))return new Response(null,{status:403});}return new Response("ok");',
    'if(!allowed(request,{}))return new Response("ok");return new Response("ok");',
    'if(!allowed(request,{}))return new Response(null,{status:200});return new Response("ok");',
    'if(!allowed(request,{}))return new Response(null,{status:403,...unknown});return new Response("ok");',
    'if(!allowed(request,{})){return request.deny?new Response(null,{status:403}):new Response("ok");}return new Response("ok");',
    'function guarded(){if(!allowed(request,{}))return new Response(null,{status:403});}if(request.enabled)guarded();return new Response("ok");',
    'const allowed=()=>true;if(!allowed(request,{}))return new Response(null,{status:403});return new Response("ok");',
    'const Response={json:()=>({status:200})};if(!allowed(request,{}))return Response.json(null,{status:403});return Response.json(null);',
  ]) assert.ok(check(body).some(message => /origin evidence/.test(message)), body);
});

test("guard options fail closed across aliases, overrides and mixed calls", () => {
  for (const options of ["{auth:false}", "{auth:true,...unknown}", "{auth:true,[key]:false}", "{auth:true,auth:false}"]) {
    const { files, policy } = fixture(`import {guarded} from "@/lib/security/barrel"; export function POST(request){return guarded(request,${options},()=>new Response("ok"));}`);
    files.set("src/lib/security/barrel.ts", 'export {withApiGuard as guarded} from "./api-guard";');
    policy.reviews[0].sha256 = sourceGraph(files).entries.get(entry).digest;
    assert.ok(checkInheritance(files, policy, {}, "api").some(message => /authentication evidence/.test(message)), options);
  }
  const { files } = fixture('import {withApiGuard as guard} from "@/lib/security/barrel"; export function POST(request){return guard(request,{auth:true},()=>new Response("ok"));}');
  files.set("src/lib/security/barrel.ts", 'export {withApiGuard} from "./api-guard";');
  assert.ok(sourceGraph(files).witnesses(entry, "POST").get(guard)?.has("authentication"));
  files.set(entry, 'import {withApiGuard} from "@/lib/security/api-guard"; export function POST(request){if(request.url)return withApiGuard(request,{auth:false},()=>new Response("public")); return withApiGuard(request,{auth:true},()=>new Response("ok"));}');
  assert.equal(sourceGraph(files).witnesses(entry, "POST").get(guard)?.has("authentication"), false);
  files.set(entry, 'import {withApiGuard} from "@/lib/security/api-guard"; export function POST(request){const unused=()=>withApiGuard(request,{auth:true},()=>{}); return new Response("public");}');
  assert.equal(sourceGraph(files).witnesses(entry, "POST").get(guard)?.has("authentication") ?? false, false);
  files.set(entry, 'import {withApiGuard} from "@/lib/security/api-guard"; export function POST(request){return withApiGuard(request,{auth:true,bypassOriginCheck(){return true;}},()=>new Response("ok"));}');
  const witnesses = sourceGraph(files).witnesses(entry, "POST");
  assert.equal(witnesses.get(guard).has("origin"), false);
  assert.equal(witnesses.has("src/lib/security/origin-guard.ts#assertSameOrigin"), false);
});

test("security inheritance rejects commented guards, unused functions and auth false", () => {
  for (const route of [
    `// ${guard}\nexport function POST(){return new Response("ok");}`,
    'import {withApiGuard} from "@/lib/security/api-guard"; function unused(){return withApiGuard(null,{auth:true},()=>{});} export function POST(){return new Response("ok");}',
    'import {withApiGuard} from "@/lib/security/api-guard"; export function POST(request){return withApiGuard(request,{auth:false},()=>new Response("ok"));}',
  ]) {
    const { files, policy } = fixture(route);
    assert.ok(checkInheritance(files, policy, {}, "api").some(message => /authentication evidence/.test(message)));
  }
});

test("security inheritance checks each HTTP method and changed helper closure", () => {
  const { files, policy, proof } = fixture();
  const baseline = Object.fromEntries([...sourceGraph(files).entries].map(([name, state]) => [name, state.digest]));
  files.set("src/lib/security/api-guard.ts", files.get("src/lib/security/api-guard.ts") + "\n// changed authorization");
  assert.ok(checkInheritance(files, policy, baseline, "api").some(message => /needs current/.test(message)));
  files.set(entry, files.get(entry) + '\nexport function GET(){return new Response("unguarded");}');
  policy.reviews[0].sha256 = sourceGraph(files).entries.get(entry).digest;
  policy.reviews[0].handlers.GET = proof;
  assert.ok(checkInheritance(files, policy, {}, "api").some(message => /#GET: authentication/.test(message)));
});

test("barrel re-exports retain HTTP methods, guards and transitive invalidation", () => {
  const { files } = fixture();
  files.set("src/app/api/implementation.ts", files.get(entry));
  files.set("src/app/api/barrel.ts", 'export * from "./implementation";');
  files.set(entry, 'export * from "../barrel";');
  const graph = sourceGraph(files);
  assert.deepEqual(graph.entries.get(entry).methods, ["POST"]);
  assert.ok(graph.witnesses(entry, "POST").get(guard)?.has("authentication"));
  files.set("src/lib/security/api-guard.ts", "export function withApiGuard(){throw new Error('changed');}");
  assert.notEqual(sourceGraph(files).entries.get(entry).digest, graph.entries.get(entry).digest);
});

test("security inheritance rejects missing tests, skipped evidence and Server Actions", () => {
  for (const replacement of ["", `test(${JSON.stringify(negative.name)},{skip:true},()=>{});`, `test(${JSON.stringify(negative.name)},{skip:"later"},()=>{});`]) {
    const { files, policy } = fixture(); files.set(negative.file, replacement);
    assert.ok(checkInheritance(files, policy, {}, "api").some(message => /regression|test evidence/.test(message)));
  }
  const { files, policy } = fixture('"use server"; export async function POST(){}');
  assert.ok(checkInheritance(files, policy, {}, "api").some(message => /Server Actions/.test(message)));
});

test("dependency gate fails closed and exceptions bind advisory, package, version and expiry", () => {
  const report = { metadata: { vulnerabilities: {} }, advisories: { one: { github_advisory_id: "GHSA-test-case-only", module_name: "synthetic", severity: "high", findings: [{ version: "1.0.0" }] } } };
  assert.ok(checkAudit({ error: "offline" }, {}).length);
  assert.ok(checkAudit({ metadata: { vulnerabilities: { high: 1 } }, advisories: {} }, {}).length);
  assert.ok(checkAudit({ metadata: { vulnerabilities: {} }, advisories: { one: { severity: "high" } } }, {}).length);
  assert.ok(checkAudit(report, {}).length);
  const policy = { auditExceptions: [{ id: "GHSA-test-case-only", package: "synthetic", version: "1.0.0", expires: "2026-11-26", reason: "Synthetic existing dependency tracked for a controlled compatibility replacement." }] };
  assert.deepEqual(checkAudit(report, policy, "2026-10-26"), []);
  report.advisories.one.findings[0].version = "1.0.1";
  assert.ok(checkAudit(report, policy, "2026-10-26").length);
  assert.ok(checkAudit(report, policy, "2026-12-26").some(message => /Expired/.test(message)));
});

test("SAST gate rejects high findings, failed analysis and malformed reports", () => {
  assert.ok(checkSarif({}, {}).length);
  assert.ok(checkSarif({ runs: [{}] }, {}).length);
  const report = { runs: [{ tool: { driver: { name: "CodeQL", rules: [{ id: "js/synthetic", properties: { "security-severity": "8.1" } }] } }, results: [{ ruleId: "js/synthetic", level: "warning", locations: [{ physicalLocation: { artifactLocation: { uri: "src/sample.ts" }, region: { startLine: 3 } } }] }] }] };
  assert.ok(checkSarif(report, {}).some(message => /Unaccepted SAST/.test(message)));
  report.runs[0].results = [];
  assert.deepEqual(checkSarif(report, {}), []);
  report.runs[0].invocations = [{ executionSuccessful: false }];
  assert.ok(checkSarif(report, {}).length);
});

test("PR security workflow has isolated credentials, immutable scanners and required failures", () => {
  const workflow = fs.readFileSync(".github/workflows/ci.yml", "utf8");
  assert.match(workflow, /pull_request:/);
  assert.doesNotMatch(workflow, /pull_request_target|secrets\.|contents: write|id-token: write|self-hosted/);
  assert.match(workflow, /security-events: write/);
  assert.match(workflow, /git fetch [^\n]*origin "\$SECURITY_BASE_SHA"[\s\S]*?run: pnpm run security:check/);
  assert.match(workflow, /gitleaks_8\.30\.1_linux_x64/);
  assert.match(workflow, /551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb/);
  for (const [, ref] of workflow.matchAll(/uses:\s+[^\s@]+@([^\s#]+)/g)) assert.match(ref, /^[a-f0-9]{40}$/);
});

test("security categories run independently and every job is required even after a failure", () => {
  const workflow = fs.readFileSync(".github/workflows/ci.yml", "utf8").replaceAll("\r\n", "\n");
  const source = workflow.slice(workflow.indexOf("\njobs:\n"));
  const starts = [...source.matchAll(/^  ([\w-]+):\n/gm)];
  const jobs = Object.fromEntries(starts.map((match, index) => [match[1], source.slice(match.index, starts[index + 1]?.index)]));
  for (const id of ["security-inheritance", "dependency-audit", "secret-scanning", "sast"]) {
    assert.ok(jobs[id], id);
    assert.doesNotMatch(jobs[id], /needs:/);
    assert.doesNotMatch(jobs[id], /continue-on-error:\s*true/);
  }
  assert.match(jobs["security-inheritance"], /run: pnpm run security:check/);
  assert.doesNotMatch(jobs["security-inheritance"], /pnpm audit|gitleaks|codeql-action/);
  assert.match(jobs["dependency-audit"], /pnpm audit --json[\s\S]*?status > 1[\s\S]*?exit "\$status"[\s\S]*?pnpm run security:audit/);
  assert.doesNotMatch(jobs["dependency-audit"], /run security:check|gitleaks|codeql-action/);
  assert.match(jobs["secret-scanning"], /gitleaks.*git \. --log-opts="--diff-merges=first-parent \$range" --redact/);
  assert.doesNotMatch(jobs["secret-scanning"], /pnpm|setup-node|codeql-action/);
  assert.match(jobs.sast, /codeql-action\/analyze[\s\S]*?upload: never[\s\S]*?pnpm run security:sast/);
  assert.doesNotMatch(workflow, /inputs\.base_sha/);
  assert.match(jobs["security-inheritance"], /&security-base[\s\S]*?github\.event\.pull_request\.base\.sha[\s\S]*?github\.event\.before/);
  assert.match(jobs["security-inheritance"], /&checkout-history[\s\S]*?github\.event\.pull_request\.head\.sha[\s\S]*?fetch-depth: 0[\s\S]*?&restore-base/);
  assert.match(jobs["secret-scanning"], /env: \*security-base[\s\S]*?- \*checkout-history\s+- \*restore-base/);
  assert.match(jobs["dependency-audit"], /github\.event\.pull_request\.head\.sha/);
  assert.doesNotMatch(jobs.check + jobs.sast, /pull_request\.head\.sha|\*checkout-history/);
  assert.ok(jobs.required.includes("if: ${{ always() }}"));
  assert.match(jobs.required, /name: Web quality and runtime artifact/);
  const requiredIds = jobs.required.match(/needs: \[([^\]]+)\]/)[1].split(",").map(id => id.trim()).sort();
  assert.deepEqual(requiredIds, Object.keys(jobs).filter(id => id !== "required").sort());
  assert.doesNotMatch(jobs.required, /continue-on-error/);
  assert.ok(jobs.required.includes("JOBS: ${{ toJSON(needs) }}"));
  const gate = jobs.required.match(/node <<'NODE'\n([\s\S]*?)\n +NODE/)[1];
  for (const result of ["success", "failure", "skipped", "cancelled"]) {
    const needs = { first: { result: "success" }, second: { result } };
    const run = spawnSync(process.execPath, [], { input: gate, env: { JOBS: JSON.stringify(needs) } });
    assert.equal(run.status, result === "success" ? 0 : 1, result);
  }
});

test("agent guidance opt-out preserves configured browser security headers", async t => {
  const config = createRequire(import.meta.url)("../next.config.ts").default;
  const previous = process.env.NODE_ENV;
  t.after(() => { if (previous === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous; });
  assert.equal(config.agentRules, false);
  assert.equal(config.poweredByHeader, false);
  for (const environment of ["production", "development"]) {
    process.env.NODE_ENV = environment;
    const rule = (await config.headers()).find(item => item.source === "/(.*)");
    assert.ok(rule, "security headers must cover every route");
    const headers = new Headers(rule.headers.map(({ key, value }) => [key, value]));
    assert.equal(headers.get("x-frame-options"), "DENY");
    assert.equal(headers.get("x-content-type-options"), "nosniff");
    assert.equal(headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.equal(headers.get("x-permitted-cross-domain-policies"), "none");
    assert.match(headers.get("permissions-policy"), /camera=\(\)/);
    assert.equal(headers.get("cache-control"), null, "global config must leave business cache policies to response adapters");
    const csp = new Map(headers.get("content-security-policy").split(";").map(directive => {
      const [name, ...values] = directive.trim().split(/\s+/);
      return [name, values];
    }));
    for (const directive of ["default-src", "base-uri", "form-action"]) assert.deepEqual(csp.get(directive), ["'self'"]);
    for (const directive of ["object-src", "frame-src", "frame-ancestors"]) assert.deepEqual(csp.get(directive), ["'none'"]);
    assert.equal(csp.get("script-src").includes("'unsafe-eval'"), environment !== "production");
    if (environment === "production") {
      const hsts = headers.get("strict-transport-security");
      assert.ok(Number(/max-age=(\d+)/.exec(hsts)?.[1]) >= 31536000);
      assert.match(hsts, /includeSubDomains/);
    } else assert.equal(headers.get("strict-transport-security"), null);
  }
});
