// Manual consumer verification against a disposable paired Web/API fixture.
// No database access, account values, service credentials or private test code belong here.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { chromium } from "playwright-core";
import { setTimeout as delay } from "node:timers/promises";

const fixtureFile = process.env.TEST_TEAM_BROWSER_FIXTURE;
const doneFile = process.env.TEST_BROWSER_DONE_FILE;
const executablePath = process.env.TEST_BROWSER_EXECUTABLE;
if (!fixtureFile || !doneFile || !executablePath || ![fixtureFile, doneFile, executablePath].every(isAbsolute)) {
  throw new Error("Set absolute TEST_TEAM_BROWSER_FIXTURE, TEST_BROWSER_DONE_FILE and TEST_BROWSER_EXECUTABLE for a disposable local fixture.");
}
let fixture;
for (let attempt = 0; attempt < 480; attempt++) {
  try { fixture = JSON.parse(await readFile(fixtureFile, "utf8")); break; }
  catch (error) { if (error.code !== "ENOENT") throw error; await delay(250); }
}
if (!fixture) throw new Error("The disposable fixture did not become ready.");
const origin = new URL(fixture.origin);
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname), "Only loopback test origins are accepted.");
assert.match(fixture.competitionId, /^[0-9a-f-]{36}$/i);
assert.match(fixture.individualCompetitionId, /^[0-9a-f-]{36}$/i);
assert.match(fixture.captainStudentNo, /^[A-Za-z0-9]{9}$/);
for (const role of ["captain", "member", "reviewer"]) assert.ok(typeof fixture[role] === "string" && fixture[role].endsWith("@example.invalid"), "Only explicit synthetic accounts are accepted.");
assert.ok(typeof fixture.password === "string" && fixture.password.length >= 8);
let browser, step = "launch";
const contexts = [], errors = [], checks = [];
const check = async (name, run) => { step = name; await run(); checks.push(name); console.log("[PASS] " + name); };
const responseFor = (page, path, method) => page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === method);
const noOverflow = async page => {
  const geometry = await page.evaluate(() => ({
    viewport: innerWidth, document: document.documentElement.scrollWidth,
    overflowing: [...document.querySelectorAll("body *")].filter(node => node.getBoundingClientRect().right > innerWidth + 1)
      .slice(0, 8).map(node => ({ tag: node.tagName, className: String(node.className), right: Math.round(node.getBoundingClientRect().right) })),
  }));
  assert.ok(geometry.document <= geometry.viewport + 1, "The 360px page must not overflow horizontally: " + JSON.stringify(geometry));
};
const get = async (context, path) => {
  const response = await context.request.get(new URL(path, origin).href);
  assert.equal(response.status(), 200, "A fixture read must succeed.");
  return response.json();
};
try {
  browser = await chromium.launch({ headless: true, executablePath });
  const pages = {};
  for (const role of ["captain", "member", "reviewer"]) {
    const context = await browser.newContext({ viewport: { width: 360, height: 900 }, locale: "zh-CN", reducedMotion: "reduce" });
    contexts.push(context);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on("pageerror", error => errors.push({ step, path: new URL(page.url()).pathname, message: error.message }));
    pages[role] = { page, context };
    await check(role + " signs in through the real Web form", async () => {
      const response = await page.goto(new URL("/sign-in?callbackUrl=%2Fme%2Fteams", origin).href);
      assert.equal(response.status(), 200, "The real sign-in page must be available.");
      await page.waitForLoadState("networkidle");
      const labels = await page.locator("label").allTextContents();
      if (!labels.some(label => label.trim() === "邮箱")) throw new Error("Sign-in render: " + JSON.stringify({ path: new URL(page.url()).pathname, labels, headings: await page.locator("h1,h2").allTextContents(), body: (await page.locator("body").innerText()).slice(0, 700) }));
      await page.getByLabel("邮箱", { exact: true }).fill(fixture[role]);
      await page.locator('input[name="password"]').fill(fixture.password);
      await page.getByRole("button", { name: "登录", exact: true }).click();
      await page.waitForURL(url => url.pathname === "/me/teams");
      await page.getByRole("heading", { name: "我的队伍", exact: true }).waitFor();
      await noOverflow(page);
    });
  }
  const captain = pages.captain, member = pages.member, reviewer = pages.reviewer;
  await check("competition reviewer opens only the authorized official roster from the sidebar", async () => {
    const { page } = reviewer;
    const entry = "/admin/official-awards";
    const detail = entry + "/competitions/" + fixture.competitionId;
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(new URL("/admin/applications", origin).href);
      if (width === 360) await page.getByRole("button", { name: "切换侧边栏" }).click();
      await page.getByRole("link", { name: "官方获奖名单", exact: true }).click();
      await page.waitForURL(url => url.pathname === entry);
      if (width === 360) await page.getByRole("dialog", { name: "侧边栏" }).waitFor({ state: "hidden" });
      await page.getByRole("heading", { name: "官方获奖名单", exact: true }).waitFor();
      const links = page.getByRole("list", { name: "赛事列表" }).getByRole("link", { name: "查看名单" });
      assert.equal(await links.count(), 1);
      assert.equal(await links.first().getAttribute("href"), detail);
      await noOverflow(page);
      const roster = responseFor(page, "/api" + detail, "GET");
      await links.first().press("Enter");
      assert.equal((await roster).status(), 200);
      await page.waitForURL(url => url.pathname === detail);
      await page.getByText(width === 360 ? "暂无获奖事实" : "该比赛在当前筛选下还没有已确认的获奖事实。").waitFor();
    }
    await page.goto(new URL(entry + "/competitions/" + fixture.individualCompetitionId, origin).href);
    await page.getByText("没有查看该比赛获奖名单的权限").waitFor();
  });
  let teamId;
  const teamName = "浏览器合成长名称-" + "TeamName".repeat(8);
  const statement = "组队时填写的合成报名说明";
  const advisor = { name: "合成导师", college: "测试学院", major: "数学", phone: "13800001009", email: "advisor@example.invalid" };
  const applicationMessage = "保留的合成申请说明".repeat(60) + "LongApplicationToken".repeat(30);
  const rejectionReason = "请补充合成技能说明".repeat(40) + "ReviewReason".repeat(20);
  await check("captain creates a long-name team by keyboard Enter at 360px", async () => {
    await captain.page.getByLabel("比赛", { exact: true }).selectOption(fixture.competitionId);
    await captain.page.getByLabel("队伍名称", { exact: true }).fill(teamName);
    await captain.page.getByLabel("人数上限（含队长）", { exact: true }).fill("3");
    await captain.page.getByLabel("队伍简介", { exact: true }).fill("浏览器合成简介");
    await captain.page.getByLabel("招募要求", { exact: true }).fill("一起完成合成任务");
    await captain.page.getByLabel("报名说明", { exact: true }).fill(statement);
    await captain.page.getByRole("button", { name: "添加指导老师", exact: true }).click();
    for (const [field, value] of Object.entries(advisor)) {
      await captain.page.locator('input[name="advisors.0.' + field + '"]').fill(value);
    }
    await noOverflow(captain.page);
    const pending = responseFor(captain.page, "/api/teams", "POST");
    await captain.page.getByLabel("队伍名称", { exact: true }).press("Enter");
    const response = await pending; assert.equal(response.status(), 200);
    teamId = (await response.json()).teamId;
    await captain.page.waitForURL(url => url.pathname === "/teams/" + teamId);
    await captain.page.getByText("已确认 1 / 3 人", { exact: true }).waitFor();
    await noOverflow(captain.page);
  });
  const teamPath = "/teams/" + teamId;
  await check("anonymous summary and HTML omit private roster and application data", async () => {
    const context = await browser.newContext({ viewport: { width: 360, height: 900 }, locale: "zh-CN" }); contexts.push(context);
    const data = await get(context, "/api/teams/" + teamId);
    assert.deepEqual(data.members, []); assert.deepEqual(data.applications, []); assert.deepEqual(data.logs, []);
    assert.equal(data.registrationDraft, undefined);
    const page = await context.newPage();
    const filters = new URLSearchParams({ competitionId: fixture.competitionId });
    await page.goto(new URL("/teams?" + filters, origin).href);
    await page.getByRole("link", { name: teamName, exact: true }).click();
    await page.waitForURL(url => url.pathname === teamPath);
    const back = page.getByRole("link", { name: "返回广场", exact: true });
    const returnUrl = new URL(await back.getAttribute("href"), origin);
    assert.equal(returnUrl.pathname, "/teams");
    assert.equal(returnUrl.searchParams.get("competitionId"), fixture.competitionId);
    assert.ok(!returnUrl.searchParams.has("recruiting"));
    await back.click();
    await page.waitForURL(url => url.pathname === "/teams" && url.searchParams.get("competitionId") === fixture.competitionId);
    await page.getByRole("link", { name: teamName, exact: true }).click();
    await page.waitForURL(url => url.pathname === teamPath);
    const html = await page.content();
    for (const value of [statement, advisor.name, advisor.phone, advisor.email]) assert.ok(!html.includes(value));
    for (const role of ["captain", "member", "reviewer"]) assert.ok(!html.includes(fixture[role]));
    await noOverflow(page);
  });
  await member.page.goto(new URL(teamPath, origin).href);
  await member.page.getByLabel("申请加入", { exact: true }).fill(applicationMessage);
  await check("a stale team version refreshes while preserving the join draft", async () => {
    await captain.page.getByRole("button", { name: "修改招募信息", exact: true }).click();
    await captain.page.getByLabel("队伍简介", { exact: true }).fill("更新后的合成简介");
    const saved = responseFor(captain.page, "/api/teams/" + teamId, "PATCH");
    await captain.page.getByRole("button", { name: "保存修改", exact: true }).click();
    assert.equal((await saved).status(), 200);
    const pending = responseFor(member.page, "/api/teams/" + teamId + "/applications", "POST");
    await member.page.getByRole("button", { name: "提交入队申请", exact: true }).click();
    assert.equal((await pending).status(), 409);
    await member.page.getByText("更新后的合成简介", { exact: true }).waitFor();
    assert.equal(await member.page.getByLabel("申请加入", { exact: true }).inputValue(), applicationMessage);
  });
  await check("applicant submits cancels and opens a fresh attempt", async () => {
    let pending = responseFor(member.page, "/api/teams/" + teamId + "/applications", "POST");
    await member.page.getByRole("button", { name: "提交入队申请", exact: true }).click();
    assert.equal((await pending).status(), 200);
    const cancel = member.page.getByRole("button", { name: "取消申请", exact: true });
    await cancel.waitFor();
    pending = member.page.waitForResponse(response => /\/api\/team-applications\/[^/]+\/cancel$/.test(new URL(response.url()).pathname) && response.request().method() === "POST");
    await cancel.click(); assert.equal((await pending).status(), 200);
    await cancel.waitFor({ state: "hidden" });
    assert.equal(await member.page.getByText("已取消", { exact: true }).count(), 0);
    pending = responseFor(member.page, "/api/teams/" + teamId + "/applications", "POST");
    await member.page.getByRole("button", { name: "提交入队申请", exact: true }).click();
    assert.equal((await pending).status(), 200);
    await noOverflow(member.page);
  });
  await check("rejection allows a fresh attempt without exposing the internal review", async () => {
    await captain.page.reload();
    const card = captain.page.getByRole("article").filter({ has: captain.page.getByRole("button", { name: "驳回申请", exact: true }) }).first();
    await card.getByLabel("审核说明（仅内部留存，驳回必填）", { exact: true }).fill(rejectionReason);
    const pending = captain.page.waitForResponse(response => /\/api\/team-applications\/[^/]+\/leader-review$/.test(new URL(response.url()).pathname) && response.request().method() === "POST");
    await card.getByRole("button", { name: "驳回申请", exact: true }).click();
    assert.equal((await pending).status(), 200);
    await member.page.reload();
    await member.page.getByLabel("申请加入", { exact: true }).waitFor();
    assert.ok(!(await member.page.content()).includes("ReviewReason"));
    await noOverflow(member.page);
    const rejected = await get(member.context, "/api/teams/" + teamId);
    assert.deepEqual([rejected.applications, rejected.logs], [[], []]);
    await member.page.getByLabel("申请加入", { exact: true }).fill(applicationMessage);
    const fresh = responseFor(member.page, "/api/teams/" + teamId + "/applications", "POST");
    await member.page.getByRole("button", { name: "提交入队申请", exact: true }).click();
    assert.equal((await fresh).status(), 200);
    await noOverflow(member.page);
  });
  await check("captain approval adds the member immediately", async () => {
    await captain.page.goto(new URL("/me/teams", origin).href);
    await captain.page.getByText("已确认 1 / 3 人", { exact: true }).waitFor();
    await captain.page.getByRole("tab", { name: "队长审核" }).click();
    const pending = captain.page.waitForResponse(response => /\/api\/team-applications\/[^/]+\/leader-review$/.test(new URL(response.url()).pathname) && response.request().method() === "POST");
    await captain.page.getByRole("button", { name: "确认加入队伍", exact: true }).waitFor();
    await noOverflow(captain.page);
    await captain.page.getByRole("button", { name: "确认加入队伍", exact: true }).click();
    assert.equal((await pending).status(), 200);
    await captain.page.getByRole("tab", { name: "我的队伍" }).click();
    await captain.page.getByText("已确认 2 / 3 人", { exact: true }).waitFor();
    await captain.page.goto(new URL(teamPath, origin).href);
    const data = await get(captain.context, "/api/teams/" + teamId);
    assert.equal(data.team.memberCount, 2);
    assert.deepEqual([data.applications, data.logs], [[], []]);
    for (const actor of [member, reviewer]) {
      const detail = await get(actor.context, "/api/teams/" + teamId);
      assert.equal(detail.registrationDraft, undefined);
      if (actor === reviewer) assert.deepEqual([detail.members, detail.applications, detail.logs], [[], [], []]);
    }
  });
  await check("closed teams leave the lobby but remain available for registration", async () => {
    const patch = responseFor(captain.page, "/api/teams/" + teamId, "PATCH");
    await captain.page.getByRole("button", { name: "停止招募", exact: true }).click();
    assert.equal((await patch).status(), 200);
    await captain.page.getByText("已停止招募", { exact: true }).waitFor();
    const list = await get(member.context, "/api/teams?competitionId=" + fixture.competitionId);
    assert.equal(list.total, 0);
    assert.deepEqual(list.items, []);
    await captain.page.reload();
    assert.equal((await get(captain.context, "/api/me/teams")).teams[0].id, teamId);
    await captain.page.getByRole("button", { name: "前往报名", exact: true }).waitFor();
    const reopen = responseFor(captain.page, "/api/teams/" + teamId, "PATCH");
    await captain.page.getByRole("button", { name: "恢复招募", exact: true }).click();
    assert.equal((await reopen).status(), 200);
    await captain.page.getByText("招募中", { exact: true }).waitFor();
    assert.equal((await get(member.context, "/api/teams?competitionId=" + fixture.competitionId)).total, 1);
  });
  await check("member receives a private durable notification and can mark it read", async () => {
    await member.page.goto(new URL("/me/teams", origin).href);
    const section = member.page.locator("section").filter({ has: member.page.getByRole("heading", { name: "未读组队通知", exact: true }) });
    const row = section.getByRole("listitem").filter({ has: member.page.getByRole("link", { name: teamName + " · 已确认加入", exact: true }) });
    const pending = responseFor(member.page, "/api/me/team-notifications/read", "POST");
    await row.getByRole("button", { name: "标为已读", exact: true }).click();
    assert.equal((await pending).status(), 200);
    await section.getByText("暂无未读组队通知。", { exact: true }).waitFor();
    const data = await get(member.context, "/api/me/team-notifications");
    assert.deepEqual(data.items, []);
  });
  let registrationNo, submittedRoster;
  await check("verified submission displays a read-only roster and sends only membership references", async () => {
    await captain.page.reload();
    await captain.page.getByRole("button", { name: "确认组队，前往报名", exact: true }).click();
    await captain.page.getByRole("heading", { name: "确认队伍名单并报名", exact: true }).waitFor();
    assert.equal((await get(member.context, "/api/teams?competitionId=" + fixture.competitionId)).total, 0);
    assert.equal((await get(captain.context, "/api/teams/" + teamId)).team.status, "closed");
    await noOverflow(captain.page);
    assert.equal(await captain.page.getByLabel("姓名", { exact: true }).count(), 1);
    assert.equal(await captain.page.getByLabel("报名说明", { exact: true }).inputValue(), statement);
    for (const [field, value] of Object.entries(advisor)) {
      assert.equal(await captain.page.locator('input[name="advisors.0.' + field + '"]').inputValue(), value);
    }
    const pending = responseFor(captain.page, "/api/applications", "POST");
    await captain.page.getByRole("button", { name: "确认名单并提交报名", exact: true }).click();
    const response = await pending; assert.equal(response.status(), 201);
    const body = response.request().postDataJSON();
    assert.equal(body.statement, statement);
    assert.deepEqual(body.advisors, [advisor]);
    for (const field of ["teamMembers", "applicantName", "studentId", "phone", "email", "teamName"]) assert.equal(field in body, false);
    registrationNo = (await response.json()).application.id;
    await captain.page.waitForURL(url => url.pathname === "/me/applications/" + registrationNo);
    await captain.page.getByText(/成员来源：本人申请，队长确认入队/).waitFor();
    assert.equal((await get(captain.context, "/api/teams/" + teamId)).team.status, "frozen");
    submittedRoster = (await get(captain.context, "/api/me/applications/" + registrationNo)).application.teamMembers.map(item => item.name);
    await noOverflow(captain.page);
  });
  await check("confirmed member can read the submitted record without owner actions", async () => {
    await member.page.goto(new URL("/me/applications/" + registrationNo, origin).href);
    await member.page.getByText("当前报名由队长提交，你作为组员仅可查看，不能修改、撤回或取消。", { exact: true }).waitFor();
    assert.equal(await member.page.getByRole("link", { name: "修改报名", exact: true }).count(), 0);
    await noOverflow(member.page);
  });
  await check("administrator returns registration materials for correction at 360px", async () => {
    await reviewer.page.goto(new URL("/admin/applications", origin).href);
    await reviewer.page.getByRole("button", { name: /^审核 合成组队挑战赛 \/ 合成队长/ }).first().click();
    const dialog = reviewer.page.getByRole("dialog", { name: "审核报名记录", exact: true });
    await dialog.getByLabel("审核意见", { exact: true }).fill("请补充合成报名说明");
    const contact = dialog.getByRole("button", { name: "联系报名人", exact: true });
    await contact.waitFor();
    assert.equal(await contact.evaluate(node => node.offsetHeight),
      await dialog.getByRole("button", { name: "驳回补充", exact: true }).evaluate(node => node.offsetHeight));
    await contact.click();
    const chat = reviewer.page.getByRole("dialog", { name: "私聊", exact: true });
    await chat.getByLabel("消息内容", { exact: true }).fill("请核对比赛信息");
    const sent = responseFor(reviewer.page, "/api/me/messages/send", "POST");
    await chat.getByRole("button", { name: "发送", exact: true }).click();
    assert.equal((await sent).status(), 200);
    await chat.getByText("请核对比赛信息", { exact: true }).waitFor();
    await noOverflow(reviewer.page);
    await chat.getByRole("button", { name: "Close", exact: true }).click();
    await chat.waitFor({ state: "hidden" });
    assert.equal(await dialog.getByLabel("审核意见", { exact: true }).inputValue(), "请补充合成报名说明");
    await dialog.getByRole("button", { name: "驳回补充", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    await noOverflow(reviewer.page);
  });
  await check("resubmission preserves the frozen roster and creates revision two", async () => {
    await captain.page.goto(new URL("/me/applications/" + registrationNo + "/edit", origin).href);
    await captain.page.getByRole("heading", { name: "修改已确认队伍的报名", exact: true }).waitFor();
    assert.equal(await captain.page.getByLabel("姓名", { exact: true }).count(), 1);
    await captain.page.getByLabel("报名说明", { exact: true }).fill("补充后的浏览器报名说明");
    const pending = responseFor(captain.page, "/api/applications/" + registrationNo, "PUT");
    await captain.page.getByRole("button", { name: "重新提交报名", exact: true }).click();
    assert.equal((await pending).status(), 200);
    await captain.page.waitForURL(url => url.pathname === "/me/applications/" + registrationNo);
    const data = await get(captain.context, "/api/me/applications/" + registrationNo);
    assert.equal(data.application.revisionNo, 2);
    assert.equal(data.application.membershipSource, "verified_team");
    assert.equal(data.application.teamId, teamId);
    assert.equal(data.application.teamMembers.length, 2);
    assert.deepEqual(data.application.teamMembers.map(item => item.name), submittedRoster);
    await noOverflow(captain.page);
  });
  await check("individual registration still submits through the original mobile form", async () => {
    await captain.page.goto(new URL("/competitions/" + fixture.individualCompetitionId + "/apply", origin).href);
    await captain.page.getByText("收集校内报名信息", { exact: true }).waitFor();
    await captain.page.waitForLoadState("networkidle");
    const fields = { applicantName: "合成个人报名者", studentId: fixture.captainStudentNo, college: "合成学院", major: "数学", grade: "2026", phone: "13800009999", email: fixture.captain };
    for (const [name, value] of Object.entries(fields)) {
      const input = captain.page.locator('input[name="' + name + '"]');
      if (!(await input.inputValue()).trim()) await input.fill(value);
    }
    await captain.page.getByLabel("备注（选填）", { exact: true }).fill("个人报名移动端兼容回归");
    await noOverflow(captain.page);
    const pending = responseFor(captain.page, "/api/applications", "POST");
    await captain.page.getByRole("button", { name: "提交报名", exact: true }).click();
    const response = await pending; assert.equal(response.status(), 201);
    const body = response.request().postDataJSON();
    assert.equal(body.mode, "individual"); assert.equal("teamId" in body, false);
    assert.equal(body.studentId, fixture.captainStudentNo);
    const registration = (await response.json()).application.id;
    await captain.page.goto(new URL("/me/applications/" + registration, origin).href);
    const data = await get(captain.context, "/api/me/applications/" + registration);
    await captain.page.getByRole("main").getByText(data.application.applicantName, { exact: true }).first().waitFor();
    assert.equal(data.application.mode, "individual");
    assert.equal(data.application.teamId ?? null, null);
    assert.equal(data.application.membershipSource, "legacy_manual");
    assert.equal(data.application.revisionNo, 1);
    assert.equal((await get(captain.context, "/api/teams/" + teamId)).team.status, "frozen");
    await noOverflow(captain.page);
  });
  assert.deepEqual(errors, [], "No uncaught browser or hydration errors are allowed.");
  console.log(JSON.stringify({ result: "PASS", viewport: { width: 360, height: 900 }, checks: checks.length, realWebApi: true, syntheticData: true }));
} catch (error) {
  let message = error instanceof Error ? error.message : String(error);
  for (const value of [fixture.password, fixture.captain, fixture.member, fixture.reviewer, fixture.captainStudentNo]) message = message.replaceAll(value, "[synthetic credential]");
  console.error("[FAIL] " + step + ": " + message);
  process.exitCode = 1;
} finally {
  await Promise.all(contexts.map(context => context.close().catch(() => {})));
  await browser?.close().catch(() => {});
  await writeFile(doneFile, "completed");
}
