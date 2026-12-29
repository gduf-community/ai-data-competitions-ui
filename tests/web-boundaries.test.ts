import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { scanWebBoundaries } from "../scripts/check-web-boundaries.mjs";
import { checkDocs, pageFacts } from "../scripts/check-docs.mjs";

test("page facts derive URLs from source and reject ambiguous or intercepted routes", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "competition-web-page-facts-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (name: string) => {
    const target = path.join(root, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, 'throw new Error("never import a page to index it")');
  };
  write("src/app/page.tsx");
  write("src/app/(dashboard)/items/[id]/page.tsx");
  assert.deepEqual(pageFacts(root).map(page => page.url), ["/", "/items/[id]"]);
  write("src/app/(other)/items/[id]/page.tsx");
  assert.throws(() => pageFacts(root), /Duplicate page URL/);
  fs.rmSync(path.join(root, "src/app/(other)"), { recursive: true });
  write("src/app/@modal/(.)items/page.tsx");
  assert.throws(() => pageFacts(root), /Parallel\/intercepted/);
});

test("documentation checks reject broken/encoded links, unknown commands and unindexed files", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "competition-web-docs-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file: string, text: string) => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  };
  write("package.json", '{"scripts":{"check:docs":"node scripts/check-docs.mjs"}}');
  write("README.md", "[docs](docs/README.md)");
  write("docs/README.md", "[guide](<guide (中文).md>)\n[asset][image]\n[image]: asset.svg\n`[example](missing.md)`\n```md\n[example](missing.md)\n```");
  write("docs/guide (中文).md", "pnpm run check:docs");
  write("docs/asset.svg", "<svg/>");
  assert.deepEqual(checkDocs(root), []);
  write("docs/orphan.md", "pnpm run nonexistent\n[broken](missing.md)\n[encoded](%ZZ.md)");
  const errors = checkDocs(root);
  for (const reason of ["unknown package script", "broken link", "invalid URL encoding", "not reachable"]) assert.ok(errors.some(message => message.includes(reason)), errors.join("\n"));
  write("AGENTS.md", "x".repeat(513));
  write(".cursor/rules/example.mdc", "extra instructions");
  write("src/archive/AGENTS.md", "source folders are not historical docs");
  const contextErrors = checkDocs(root);
  assert.ok(contextErrors.some(message => message.includes("context budget exceeds")));
  assert.ok(contextErrors.some(message => message.includes("additional agent text")));
  assert.ok(contextErrors.some(message => message.includes("src/archive/AGENTS.md")));
});

test("Web checker follows aliases, static imports, re-exports and config/build edges", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "competition-web-boundary-"));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const write = (file: string, text: string) => {fs.mkdirSync(path.dirname(path.join(root,file)), {recursive:true}); fs.writeFileSync(path.join(root,file),text);};
  write("package.json", "{}");
  write("tsconfig.json", JSON.stringify({compilerOptions:{baseUrl:".",paths:{"@/*":["src/*"],"hidden":["support/implementation.ts"]}}}));
  write("src/app/(dashboard)/admin/security/actions/page.tsx", 'export default function Page(){return null}');
  write("src/page.tsx", 'import {value} from "@/dto"; export default function Page(){return value}');
  write("src/dto.ts", 'export const value = "actions"');
  write("src/contexts/portal-session.tsx", "export function usePortalSession(){}");
  write("src/lib/web-api.ts", "export function readAPI(){} export class WebApiError extends Error {}");
  write("src/lib/data/teams.ts", 'import { readAPI } from "../web-api"; export const read = readAPI;');
  write("src/app/teams/page.tsx", 'import { WebApiError } from "@/lib/web-api"; import { read } from "@/lib/data/teams";');
  assert.deepEqual(scanWebBoundaries(root, {dependencies:false}), []);
  const cases = [
    ["src/app/teams/detail.tsx", 'import { readAPI as load } from "@/lib/web-api"'],
    ["src/components/teams/card.tsx", 'const load = import("../../lib/web-api")'],
    ["src/lib/data/records.ts", 'import "@/app/teams/page"'],
    ["src/lib/data/records.ts", 'import "@/contexts/portal-session"'],
    ["src/page.tsx", 'import "hidden"'],
    ["src/page.tsx", 'export * from "hidden"'],
    ["src/page.tsx", 'const data=import("hidden")'],
    ["src/page.tsx", 'const name="hidden"; import(name)'],
    ["src/page.tsx", 'const data=require("pg")'],
    ["next.config.ts", 'import "hidden"; export default {}'],
    ["scripts/build.mjs", 'export * from "hidden"'],
    ["src/page.tsx", '"use server"; export async function action(){}'],
    ["src/page.tsx", 'const secret=process.env.AUTH_SECRET'],
    ["src/page.tsx", 'export type Secret=import("next-auth/jwt").JWT'],
    ["src/actions/task.ts", 'export const value=1'],
    ["src/components/admin/sql-console/query.tsx", 'export const value=1'],
  ];
  for (const [file, source] of cases) {
    write("support/implementation.ts", source.includes('"hidden"') ? 'import "drizzle-orm"' : 'export const value=1');
    write(file, source);
    assert.ok(scanWebBoundaries(root, {dependencies:false}).length, file + ": " + source);
    fs.rmSync(path.join(root,file));
  }
  // A file outside src is reachable through an otherwise innocent alias.
  fs.rmSync(path.join(root,"support/implementation.ts"));
  write("src/page.tsx", 'export * from "../../outside"');
  assert.ok(scanWebBoundaries(root, {dependencies:false}).some((message: string) => /unresolved|escapes/.test(message)));
});

test("service credential transport cannot enter a client graph through a re-export", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "competition-web-service-"));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  const write = (name: string, source: string) => {const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,source);};
  write("package.json", "{}");
  write("tsconfig.json", JSON.stringify({compilerOptions:{baseUrl:".",paths:{"@/*":["src/*"]}}}));
  write("src/lib/web-transport.ts", 'export const config = () => process.env.API_SERVICE_TOKEN;');
  write("src/lib/bridge.ts", 'export * from "@/lib/web-transport";');
  write("src/view.tsx", '"use client"; import "@/lib/bridge";');
  assert.ok(scanWebBoundaries(root,{dependencies:false}).some((message: string) => /client graph imports service credentials/.test(message)));
});

test("installed dependency graph rejects hidden backend dependencies and development adapters", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "competition-web-dependency-"));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const write = (file: string, value: object) => {fs.mkdirSync(path.dirname(path.join(root,file)), {recursive:true}); fs.writeFileSync(path.join(root,file),JSON.stringify(value));};
  write("tsconfig.json", {}); write("package.json", {dependencies:{safe:"1"}});
  write("node_modules/safe/package.json", {name:"safe",dependencies:{nested:"1"}});
  write("node_modules/nested/package.json", {name:"nested"});
  assert.deepEqual(scanWebBoundaries(root), []);
  write("node_modules/nested/package.json", {name:"nested", dependencies:{pg:"1"}});
  write("node_modules/pg/package.json", {name:"pg"});
  assert.ok(scanWebBoundaries(root).some((message: string) => /transitive backend dependency: pg/.test(message)));
  write("package.json", {devDependencies:{"@auth/drizzle-adapter":"1"}});
  assert.ok(scanWebBoundaries(root, {dependencies:false}).some((message: string) => /backend dependency/.test(message)));
});

test("resolved local modules cannot escape the Web checkout", t => {
  const temporary=fs.mkdtempSync(path.join(os.tmpdir(),"competition-web-escape-"));
  t.after(()=>fs.rmSync(temporary,{recursive:true,force:true}));
  const root=path.join(temporary,"web");fs.mkdirSync(path.join(root,"src"),{recursive:true});
  fs.writeFileSync(path.join(root,"package.json"),"{}");fs.writeFileSync(path.join(root,"tsconfig.json"),"{}");
  fs.writeFileSync(path.join(temporary,"backend.ts"),'export const secret=1');
  fs.writeFileSync(path.join(root,"src/page.tsx"),'export * from "../../backend"');
  assert.ok(scanWebBoundaries(root,{dependencies:false}).some((message: string)=>/resolved module escapes/.test(message)));
});
