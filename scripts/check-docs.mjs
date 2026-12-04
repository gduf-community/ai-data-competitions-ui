import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const walk = directory => fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
  const file = path.join(directory, entry.name);
  return entry.isDirectory() ? walk(file) : [file];
});

export function pageFacts(root) {
  const pages = walk(path.join(root, "src/app")).filter(file => /[/\\]page\.[jt]sx?$/.test(file)).map(file => {
    const source = path.relative(root, file).replaceAll("\\", "/");
    const segments = source.replace(/^src\/app\//, "").replace(/(?:^|\/)page\.[jt]sx?$/, "").split("/").filter(Boolean);
    if (segments.some(segment => segment.startsWith("@") || segment.startsWith("(") && !/^\([^)]*\)$/.test(segment))) throw new Error("Parallel/intercepted pages require an explicit route graph: " + source);
    return { url: "/" + segments.filter(segment => !/^\([^)]*\)$/.test(segment)).join("/"), source };
  }).sort((a, b) => a.url.localeCompare(b.url));
  if (new Set(pages.map(page => page.url)).size !== pages.length) throw new Error("Duplicate page URL in source facts");
  return pages;
}

export function checkDocs(root) {
  const errors = [], graph = new Map();
  const relative = file => path.relative(root, file).replaceAll("\\", "/");
  const fail = (file, message) => errors.push(relative(file) + ": " + message);
  const skippedAgentDirs = new Set([".git", "node_modules", ".next", "build", "dist", "coverage", ".audit"]);
  function checkAgentText(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory() && !skippedAgentDirs.has(entry.name) && relative(file) !== "docs/archive") checkAgentText(file);
      else if (entry.isFile() && (/^(?:AGENTS?|CLAUDE|GEMINI|SKILL)\.md$|^\.cursorrules$|^copilot-instructions\.md$|\.mdc$/i.test(entry.name))) {
        if (relative(file) !== "AGENTS.md") fail(file, "additional agent text requires a new ablation");
        else if (fs.statSync(file).size > 512) fail(file, "agent context budget exceeds 512 bytes");
      }
    }
  }
  checkAgentText(root);
  if (fs.existsSync(path.join(root, "src/app"))) pageFacts(root);
  const docs = walk(path.join(root, "docs"));
  const scripts = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).scripts ?? {};
  const markdown = [path.join(root, "README.md"), ...docs.filter(file => file.endsWith(".md"))];
  for (const file of markdown) {
    const text = fs.readFileSync(file, "utf8");
    if (!relative(file).startsWith("docs/archive/")) {
      for (const match of text.matchAll(/(?:pnpm|npm) run ([a-z][a-z0-9:-]*)/g)) {
        if (!(match[1] in scripts)) fail(file, "unknown package script " + match[1]);
      }
    }
    let fence;
    const clean = text.split(/\r?\n/).map(line => {
      const marker = line.match(/^\s*(`{3,}|~{3,})/);
      if (marker) { fence = fence === marker[1][0] ? undefined : fence ?? marker[1][0]; return ""; }
      return fence ? "" : line.replace(/(`+)[^\n]*?\1/g, "");
    }).join("\n").replace(/<!--[\s\S]*?-->/g, "");
    const links = [];
    for (const match of clean.matchAll(/\]\(/g)) {
      let start = match.index + 2, end = start, depth = 1;
      if (clean[start] === "<") {
        end = clean.indexOf(">", ++start);
        if (end >= 0) links.push(clean.slice(start, end));
        continue;
      }
      for (; end < clean.length; end++) {
        if (clean[end] === "\\") { end++; continue; }
        if (clean[end] === "(") depth++;
        if (clean[end] === ")" && --depth === 0) break;
        if (/\s/.test(clean[end]) && depth === 1) break;
      }
      if (end > start) links.push(clean.slice(start, end));
    }
    for (const match of clean.matchAll(/^\s{0,3}\[[^\]\n]+\]:\s*(?:<([^>]+)>|(\S+))/gm)) links.push(match[1] ?? match[2]);
    const targets = [];
    for (const destination of links) {
      if (/^[a-z][a-z\d+.-]*:|^\/\/|^#/i.test(destination)) continue;
      try {
        const target = path.resolve(path.dirname(file), decodeURIComponent(destination.split(/[?#]/)[0]).replace(/\\([()[\] ])/g, "$1"));
        if (!fs.existsSync(target)) fail(file, "broken link " + destination);
        else targets.push(target);
      } catch { fail(file, "invalid URL encoding " + destination); }
    }
    graph.set(file, targets);
  }
  const entry = path.join(root, "docs/README.md"), reached = new Set(), queue = [entry];
  if (!fs.existsSync(entry)) errors.push("docs/README.md: missing documentation index");
  while (queue.length) {
    const file = queue.pop();
    if (reached.has(file)) continue;
    reached.add(file);
    queue.push(...(graph.get(file) ?? []));
  }
  for (const file of docs) if (!reached.has(file)) fail(file, "not reachable from docs/README.md");
  return errors;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = path.resolve(args.find(value => !value.startsWith("--")) ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  if (args.includes("--facts")) {
    console.log(JSON.stringify({ pages: pageFacts(root) }, null, 2));
    process.exit(0);
  }
  const errors = checkDocs(root);
  if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; }
  else console.log("Documentation links, reachability and package commands passed.");
}
