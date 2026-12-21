// Real browser against the paired, disposable loopback services. No production credentials.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const fixtureFile = process.env.TEST_MESSAGING_BROWSER_FIXTURE;
const doneFile = process.env.TEST_BROWSER_DONE_FILE;
const executablePath = process.env.TEST_BROWSER_EXECUTABLE;
assert.ok([fixtureFile, doneFile, executablePath].every(file => file && isAbsolute(file)) && fixtureFile !== doneFile,
  "Supply distinct disposable TEST_MESSAGING_BROWSER_FIXTURE and TEST_BROWSER_DONE_FILE, and TEST_BROWSER_EXECUTABLE.");
let fixture;
for (let attempt = 0; attempt < 300; attempt++) {
  try { fixture = JSON.parse(await readFile(fixtureFile, "utf8")); break; }
  catch (error) { if (error.code !== "ENOENT") throw error; await delay(250); }
}
assert.ok(fixture, "Missing disposable browser fixture");
const origin = new URL(fixture.origin);
assert.equal(origin.protocol, "http:");
assert.equal(origin.hostname, "127.0.0.1");
assert.equal(origin.origin, fixture.origin);
assert.match(fixture.teamId, /^[0-9a-f-]{36}$/i);
const roles = ["captain", "member", "admin"];
for (const role of roles) assert.ok(fixture[role]?.endsWith("@example.invalid"), "Only synthetic accounts are accepted");
assert.ok(typeof fixture.password === "string" && fixture.password.length >= 8);

const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const chat = page => page.getByRole("dialog", { name: "私聊", exact: true });
const history = page => page.getByRole("log", { name: "聊天记录" });
async function closeChat(page) {
  await button(chat(page), "Close").click();
  await chat(page).waitFor({ state: "hidden" });
}
async function submit(page, target, route, status = 200) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === route),
    target.click(),
  ]);
  assert.equal(response.status(), status, "Unexpected response for " + route);
  return response.json();
}
async function layout(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Page width exceeds viewport");
  if (await history(page).isVisible()) {
    assert.ok(await history(page).evaluate(node => node.scrollWidth <= node.clientWidth + 1), "Chat content overflows");
  }
}
async function send(page, text) {
  await page.getByLabel("消息内容", { exact: true }).fill(text);
  const result = await submit(page, button(page, "发送"), "/api/me/messages/send");
  await history(page).getByText(text, { exact: true }).waitFor();
  await layout(page);
  return result.threadId;
}
const errors = [];
let browser, step = "launch", checks = 0;
async function check(name, run) {
  step = name;
  await run();
  checks++;
  console.log("[PASS] " + name);
}
try {
  browser = await chromium.launch({ headless: true, executablePath });
  const pages = {};
  for (const role of roles) {
    await check(role + " signs in through Web", async () => {
      const context = await browser.newContext({
        viewport: { width: role === "member" ? 360 : 1366, height: 900 },
        baseURL: origin.origin, locale: "zh-CN", reducedMotion: "reduce",
      });
      const page = pages[role] = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on("pageerror", error => errors.push({ step, name: error.name }));
      await page.goto("/sign-in?callbackUrl=%2Fme%2Fteams");
      await page.waitForLoadState("networkidle");
      await page.getByLabel("邮箱", { exact: true }).fill(fixture[role]);
      await page.locator('input[name="password"]').fill(fixture.password);
      await button(page, "登录").click();
      await page.waitForURL(url => url.pathname === "/me/teams");
      await page.getByRole("heading", { name: "我的队伍", exact: true }).waitFor();
    });
  }

  const { member, captain, admin } = pages;
  await check("navigation and tab focus never flash a guest login during slow session refresh", async () => {
    await captain.goto("/teams");
    const nav = captain.getByRole("navigation").filter({ has: captain.getByRole("link", { name: "比赛列表", exact: true }) });
    await nav.getByRole("link", { name: "个人中心", exact: true }).waitFor();
    let resume;
    const blocked = new Promise(resolve => { resume = resolve; });
    const slowSession = async route => { await blocked; await route.continue(); };
    await captain.route("**/api/me/session", slowSession);
    try {
      await nav.getByRole("link", { name: "比赛列表", exact: true }).click();
      await captain.getByRole("heading", { name: "比赛列表", exact: true }).waitFor();
      await captain.evaluate(() => window.dispatchEvent(new Event("focus")));
      await captain.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await nav.getByRole("link", { name: "登录", exact: true }).count(), 0);
      assert.ok(await nav.getByRole("link", { name: "个人中心", exact: true }).isVisible());
    } finally {
      resume();
      await captain.unrouteAll({ behavior: "wait" });
    }
  });
  const teamPath = "/teams/" + fixture.teamId;
  const question = "周六可以参加吗？" + "SyntheticLongToken".repeat(12);
  const reply = "周六下午可以一起看数据";
  const official = "请确认报名赛道";
  const direct = "请确认展示时间";
  let teamThread, registrationThread, directThread;

  await check("captain can pause and resume new inquiries without changing recruitment", async () => {
    await captain.goto(teamPath);
    const setting = captain.getByRole("switch", { name: "接受新组队咨询" });
    for (const enabled of [false, true]) {
      await submit(captain, setting, "/api/me/messages/preferences");
      await captain.reload();
      await setting.waitFor();
      assert.equal(await setting.isChecked(), enabled);
      await button(captain, "停止招募").waitFor();
    }
  });
  await check("360px consultation precedes joining without creating an application", async () => {
    await member.goto(teamPath);
    await button(member, "联系队长").click();
    await chat(member).waitFor();
    teamThread = await send(member, question);
    await closeChat(member);
    const response = await member.request.get("/api/teams/" + fixture.teamId);
    assert.equal(response.status(), 200);
    const detail = await response.json();
    assert.equal(detail.team.memberCount, 1);
    assert.deepEqual(detail.applications, []);
    await member.getByLabel("申请加入", { exact: true }).fill("合成申请");
    await submit(member, button(member, "提交入队申请"), "/api" + teamPath + "/applications");
    await layout(member);
  });
  await check("captain replies from an application and sees the same member conversation after approval", async () => {
    await captain.goto(teamPath);
    await button(captain, "私聊申请人").click();
    await history(captain).getByText(question, { exact: true }).waitFor();
    assert.equal(await send(captain, reply), teamThread);
    await closeChat(captain);
    await button(captain, "确认加入队伍").click();
    await button(captain, "私聊队员").click();
    await history(captain).getByText(reply, { exact: true }).waitFor();
    await closeChat(captain);
    await button(captain, "确认组队，前往报名").click();
    await captain.getByRole("heading", { name: "确认队伍名单并报名" }).waitFor();
    await submit(captain, button(captain, "确认名单并提交报名"), "/api/applications", 201);
    await captain.waitForURL(url => url.pathname.startsWith("/me/applications/"));
  });
  await check("mobile inbox receives the reply and returns to the list", async () => {
    await member.goto("/me/messages");
    await member.getByRole("heading", { name: "我的私信", exact: true }).waitFor();
    const list = member.getByRole("region", { name: "会话列表" });
    await list.getByRole("button").filter({ hasText: reply }).click();
    await history(member).getByText(reply, { exact: true }).waitFor();
    await layout(member);
    await button(member, "返回会话列表").click();
    await list.waitFor();
    await layout(member);
  });
  await check("mobile user mutes, blocks, unblocks and reports a single received message", async () => {
    const settings = "/api/me/messages/threads/" + teamThread + "/settings";
    await member.getByRole("region", { name: "会话列表" }).getByRole("button").filter({ hasText: reply }).click();
    await submit(member, button(member, "免打扰"), settings);
    await button(member, "取消免打扰").waitFor();
    member.once("dialog", dialog => dialog.accept());
    await submit(member, button(member, "拉黑"), settings);
    await button(member, "取消拉黑").waitFor();
    await member.getByLabel("消息内容", { exact: true }).waitFor({ state: "hidden" });
    await submit(member, button(member, "取消拉黑"), settings);
    await member.getByLabel("消息内容", { exact: true }).waitFor();
    await button(history(member), "举报").click();
    const report = member.getByRole("dialog", { name: "举报私信", exact: true });
    await report.getByText(reply, { exact: true }).waitFor();
    await report.getByLabel("举报原因", { exact: true }).fill("合成举报");
    await submit(member, button(report, "提交举报"), "/api/me/messages/report");
    await report.waitFor({ state: "hidden" });
    await member.getByRole("status").filter({ hasText: "举报已提交。" }).waitFor();
    await layout(member);
  });
  await check("independent moderator sees the reported message alone and dismisses it", async () => {
    await admin.goto("/me/messages");
    await button(admin, "举报处理").click();
    const reports = admin.getByRole("region", { name: "举报处理" });
    await reports.getByText(reply, { exact: true }).waitFor();
    assert.equal(await reports.getByText(question, { exact: true }).count(), 0);
    await submit(admin, button(reports, "忽略"), "/api/me/messages/reports");
    await reports.getByText("暂无待处理举报。", { exact: true }).waitFor();
  });
  await check("registration contact preserves the unsubmitted review comment", async () => {
    await admin.goto("/admin/applications");
    const review = admin.getByRole("button", { name: /^审核 合成组队挑战赛 \/ 合成队长/ }).first();
    await review.waitFor();
    const reviewHeight = await review.evaluate(node => node.offsetHeight);
    await review.click();
    const notes = admin.getByLabel("审核意见", { exact: true });
    await notes.fill("保持审核草稿");
    const contact = button(admin, "联系报名人");
    await contact.waitFor();
    assert.equal(await contact.evaluate(node => node.offsetHeight), reviewHeight);
    await contact.click();
    registrationThread = await send(admin, official);
    await closeChat(admin);
    assert.equal(await notes.inputValue(), "保持审核草稿");
  });
  await check("same administrator and recipient have a separate personal thread", async () => {
    await admin.goto("/admin/users");
    const row = admin.getByRole("row").filter({ hasText: "合成队长" });
    const contact = button(row, "私聊此人");
    await contact.waitFor();
    assert.equal(await contact.evaluate(node => node.offsetHeight), await button(row, "编辑").evaluate(node => node.offsetHeight));
    await contact.click();
    directThread = await send(admin, direct);
    assert.equal(new Set([registrationThread, directThread, teamThread]).size, 3);
    assert.equal(await history(admin).getByText(official, { exact: true }).count(), 0);
    assert.equal(await history(admin).getByText(question, { exact: true }).count(), 0);
  });
  await check("student can reply and the administrator receives it without refreshing", async () => {
    await captain.goto("/me/messages");
    const list = captain.getByRole("region", { name: "会话列表" });
    await list.getByRole("button").filter({ hasText: official }).click();
    await history(captain).getByText(official, { exact: true }).waitFor();
    assert.equal(await history(captain).getByText(direct, { exact: true }).count(), 0);
    await list.getByRole("button").filter({ hasText: direct }).click();
    await history(captain).getByText(direct, { exact: true }).waitFor();
    const answer = "确认参加合成展示";
    assert.equal(await send(captain, answer), directThread);
    await admin.bringToFront();
    await history(admin).getByText(answer, { exact: true }).waitFor();
    await layout(admin);
  });
  assert.deepEqual(errors, [], "Uncaught page error");
  console.log(JSON.stringify({ result: "PASS", checks, syntheticData: true, widths: [360, 1366] }));
} catch (error) {
  let message = error instanceof Error ? error.message : String(error);
  for (const value of Object.values(fixture)) if (typeof value === "string") message = message.replaceAll(value, "[fixture]");
  console.error("[FAIL] " + step + ": " + message);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await writeFile(doneFile, "completed", { flag: "wx", mode: 0o600 });
}
