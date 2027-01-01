// Run after both local builds. The API harness creates a disposable loopback database for each case.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const api = process.env.TEST_API_DIRECTORY;
const executablePath = process.env.TEST_BROWSER_EXECUTABLE;
if (!api || !isAbsolute(api) || !executablePath || !process.env.TEST_DATABASE_URL) {
  throw Error("Set TEST_API_DIRECTORY, TEST_BROWSER_EXECUTABLE and a disposable loopback TEST_DATABASE_URL.");
}

async function run(scenario) {
  const output = resolve(".verification", "hall-photos", scenario);
  await mkdir(output, { recursive: true });
  const session = await mkdtemp(join(output, "session-"));
  const fixture = join(session, "fixture.json");
  const done = join(session, "done");
  const child = spawn(process.execPath, ["--import", "tsx", "--test", "--test-name-pattern",
    "^hall photo browser verification fixture$", "tests/runtime/security-http.test.ts"], {
    cwd: api, windowsHide: true, stdio: "inherit",
    env: { ...process.env, TEST_WEB_DIRECTORY: process.cwd(), TEST_BROWSER_DONE_FILE: done,
      TEST_HALL_PHOTO_BROWSER_FIXTURE: fixture, HALL_OF_FAME_LEVELS_ENABLED: "1" },
  });
  const exited = new Promise(resolveExit => {
    child.once("error", resolveExit);
    child.once("exit", resolveExit);
  });
  let browser;
  try {
    let data;
    for (let i = 0; i < 600 && child.exitCode === null; i++) {
      try { data = JSON.parse(await readFile(fixture, "utf8")); break; } catch { await delay(100); }
    }
    assert.ok(data, "Paired fixture did not start");
    assert.match(data.origin, /^http:\/\/127\.0\.0\.1:\d+$/);
    browser = await chromium.launch({ headless: true, executablePath });
    await verify(browser, data.origin, scenario, output);
    console.log("PASSED", scenario, "student, reviewer and public page all retain A");
  } finally {
    await browser?.close();
    await writeFile(done, "done");
    const result = await Promise.race([exited, delay(30000, "timeout", { ref: false })]);
    if (result === "timeout") child.kill();
    assert.equal(result, 0, "Paired fixture failed");
  }
}

async function verify(browser, origin, scenario, output) {
  const errors = [];
  const watch = page => page.on("pageerror", error => errors.push(error.message));
  const button = (page, name) => page.getByRole("button", { name, exact: true });
  const login = async email => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    watch(page);
    await page.goto(origin + "/sign-in");
    await page.getByLabel("邮箱", { exact: true }).fill(email);
    await page.locator('input[name="password"]').fill("synthetic-browser-password-99");
    await button(page, "登录").click();
    await page.waitForURL(url => !url.pathname.includes("sign-in"));
    return page;
  };
  const admin = await login("browser-admin@example.invalid");
  const old = await login("hall-browser-student@example.invalid");
  const ownPath = origin + "/api/me/hall-of-fame";
  const own = async () => (await (await old.request.get(ownPath)).json()).entry;
  const adminPath = origin + "/api/admin/hall-of-fame";
  const queue = adminPath + "/photo-requests";
  const change = async (page, name, method, url, status) => {
    const waiting = page.waitForResponse(r => r.request().method() === method && r.url() === url);
    await button(page, name).click();
    const response = await waiting;
    assert.equal(response.status(), status);
    return response.request().postDataJSON();
  };
  const bytes = async (page, path) => {
    const url = new URL(path, origin);
    assert.equal(url.origin, origin);
    const res = await page.request.get(url.href);
    assert.equal(res.status(), 200);
    return res.body();
  };

  if (scenario === "stale") await old.setViewportSize({ width: 375, height: 885 });
  await old.goto(origin + "/me/hall-of-fame");
  await old.locator("#hof-first-photo-input").waitFor({ state: "attached" });
  const invited = await own();
  assert.equal(invited.revision, 0);
  const entryUrl = adminPath + "/" + invited.id;
  const pending = async () => {
    const response = await admin.request.get(queue + "?status=pending&pageSize=10");
    return (await response.json()).data.find(row => row.entryId === invited.id);
  };
  admin.on("dialog", dialog => dialog.accept());
  await admin.goto(origin + "/admin/hall-of-fame");
  const dialog = admin.getByRole("dialog");
  const crossYear = scenario === "stale";
  if (crossYear) {
    await button(admin, "调整等级").click();
    await dialog.getByLabel(/正式调级/).check();
    await admin.locator("#hof-promote-target").selectOption("2");
    await admin.locator("#hof-promote-achievement-year").fill("2024");
    await admin.locator("#hof-promote-event-year").fill("2025");
    await admin.locator("#hof-promote-reason").fill("合成竞赛调级");
    await change(admin, "确认正式调级", "POST", entryUrl + "/milestones", 201);
    await dialog.waitFor({ state: "hidden" });
    await admin.reload();
  }
  await change(admin, "撤回邀请", "DELETE", entryUrl, 200);
  await button(admin, "重新邀请").click();
  await dialog.getByRole("checkbox").check();
  await admin.locator("#hof-invite-achievement-year").fill("2025");
  await admin.locator("#hof-invite-event-year").fill("2026");
  await admin.locator("#hof-invite-reason").fill("合成账号重新邀请");
  await change(admin, "确认重新邀请", "PUT", entryUrl, 200);
  await dialog.waitFor({ state: "hidden" });
  const revision = crossYear ? 3 : 2;
  const reinvited = await own();
  assert.deepEqual([reinvited.revision, reinvited.eventYear, reinvited.inductionReason],
    [revision, 2026, "合成账号重新邀请"]);

  const current = await old.context().newPage();
  watch(current);
  await current.goto(origin + "/me/hall-of-fame");
  assert.match(await current.getByText("本轮入选年份").locator("..").innerText(), /2026 年/);
  const a = await choose(current, "A", "#185ea6");
  assert.equal(await pending(), undefined);
  await current.locator("#hof-public-consent").click();
  const first = await change(current, "提交资料进入审核", "PUT", ownPath, 200);
  assert.deepEqual([first.expectedRevision, first.photoKey, first.publicConsent], [revision, a.photoKey, true]);
  const row = await pending();
  assert.equal(row.expectedRevision, revision + 1);
  const original = await bytes(current, "/api/uploads?key=" + encodeURIComponent(a.photoKey));
  const thumb = await bytes(current, a.previewUrl);
  const writes = [];
  old.on("request", request => {
    if (request.url() === ownPath && request.method() === "PUT") writes.push(request.postDataJSON().expectedRevision);
  });
  const b = await choose(old, "B", "#b23744");
  assert.notEqual(b.photoKey, a.photoKey);
  assert.equal((await admin.request.get(origin + b.previewUrl)).status(), 403);
  await old.locator('form img[src^="blob:"]').evaluate(async img => {
    await img.decode();
    img.scrollIntoView({ block: "center", behavior: "instant" });
  });
  await old.screenshot({ path: join(output, "staged-B.png"), animations: "disabled" });
  if (scenario === "close") {
    await old.close();
  } else {
    await old.locator("#hof-public-consent").click();
    const stale = await change(old, "提交资料进入审核", "PUT", ownPath, 409);
    assert.equal(stale.photoKey, b.photoKey);
    await button(old, "修改待审资料").waitFor();
    const preview = old.getByAltText(/待审照片预览/);
    assert.equal(await preview.getAttribute("src"), a.previewUrl);
    assert.ok(await old.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await preview.scrollIntoViewIfNeeded();
    await old.screenshot({ path: join(output, "conflict-A.png"), animations: "disabled" });
  }
  assert.deepEqual(await pending(), row);
  assert.ok((await bytes(admin, row.previewUrl)).equals(thumb));
  await current.reload();
  assert.equal(await current.getByAltText(/待审照片预览/).getAttribute("src"), a.previewUrl);
  const editBio = async (status, expectedRevision) => {
    await button(current, "修改待审资料").click();
    const consent = current.locator("#hof-public-consent");
    assert.equal(await consent.getAttribute("aria-checked"), "false");
    const bio = "合成资料修订 " + expectedRevision;
    await current.locator("#hof-bio").fill(bio);
    if (status === "pending") {
      await current.locator("form img").evaluate(img => img.decode());
      const viewport = current.viewportSize();
      await current.setViewportSize({ width: 1280, height: 1600 });
      await current.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await current.locator('[data-slot="card"]').filter({ has: consent }).last().screenshot({
        path: join(output, "candidate.png"), animations: "disabled",
      });
      await current.setViewportSize(viewport);
    }
    await consent.click();
    const edit = await change(current, "保存待审资料", "PUT", ownPath, 200);
    assert.deepEqual([edit.expectedRevision, edit.keepPhotoRequestId, edit.publicConsent], [expectedRevision, row.id, true]);
    assert.ok(!("photoKey" in edit || "photoThumbKey" in edit));
    await current.getByText(bio, { exact: true }).waitFor();
    const updated = await own();
    assert.deepEqual([updated.bio, updated.revision, updated.currentPhotoRequestId, updated.photoReviewStatus,
      updated.pendingPortraitPreviewUrl], [bio, expectedRevision + 1, row.id, status, a.previewUrl]);
  };
  if (scenario === "stale") {
    await editBio("pending", revision + 1);
    assert.equal((await pending()).id, row.id);
  }
  await admin.getByRole("tab", { name: /照片申请/ }).click();
  await button(admin, "对比审核").click();
  const review = dialog.locator('img[alt*="申请替换"]');
  await review.evaluate(img => img.decode());
  assert.ok((await bytes(admin, await review.getAttribute("src"))).equals(thumb));
  await dialog.screenshot({ path: join(output, "review-A.png"), animations: "disabled" });
  await change(admin, "通过照片", "POST", queue + "/" + row.id + "/review", 200);
  await dialog.waitFor({ state: "hidden" });
  if (scenario === "stale") {
    await current.reload();
    await editBio("approved", revision + 2);
  }
  await admin.reload();
  await change(admin, "通过并发布", "PUT", entryUrl, 200);
  const visitor = await browser.newPage();
  watch(visitor);
  await visitor.goto(origin + "/hall-of-fame/people/" + row.userId);
  await visitor.getByText("本地验收成员", { exact: true }).first().waitFor();
  const firstYear = visitor.getByText("首次入选年份", { exact: true }).locator("..");
  assert.match(await firstYear.innerText(), crossYear ? /2024/ : /2026/);
  if (crossYear) {
    const history = visitor.getByRole("list").filter({ hasText: "合成竞赛调级" });
    assert.match(await history.innerText(), /首次入选.*2024.*等级调整.*2025.*再次入选.*2026/s);
  }
  const published = visitor.locator('img[src*="/api/portal/assets"]').first();
  await published.evaluate(img => img.decode());
  const image = await bytes(visitor, await published.getAttribute("src"));
  assert.ok(image.equals(original) || image.equals(thumb));
  await visitor.setViewportSize({ width: 1280, height: 900 });
  await visitor.screenshot({ path: join(output, "published-A.png"), animations: "disabled" });
  assert.deepEqual(writes, scenario === "close" ? [] : [0]);
  assert.deepEqual(errors, []);
}

async function choose(page, letter, color) {
  const fields = { "display-name": "本地验收成员", "display-grade": "2024", "display-college": "合成学院",
    "display-major": "合成专业", tag: "合成标签", bio: letter === "A" ? "本人简介" : "旧页草稿" };
  for (const [field, value] of Object.entries(fields)) await page.locator("#hof-" + field).fill(value);
  const png = await page.evaluate(({ letter, color }) => {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 640;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 480, 640);
    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.font = "bold 220px Arial";
    ctx.fillText(letter, 240, 381);
    return canvas.toDataURL().split(",")[1];
  }, { letter, color });
  const consent = page.locator("#hof-public-consent");
  await consent.click();
  const waiting = page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/uploads");
  await page.locator("#hof-first-photo-input").setInputFiles({
    name: letter + ".png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
  });
  const uploaded = await waiting;
  assert.equal(uploaded.status(), 201);
  await page.getByText(/已上传待提交/).first().waitFor();
  assert.equal(await consent.getAttribute("aria-checked"), "false");
  return (await uploaded.json()).files[0];
}

for (const scenario of ["close", "stale"]) await run(scenario);
