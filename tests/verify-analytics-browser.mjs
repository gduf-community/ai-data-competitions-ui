import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const api = process.env.TEST_API_DIRECTORY;
const executablePath = process.env.TEST_BROWSER_EXECUTABLE;
if (!api || !isAbsolute(api) || !executablePath || !isAbsolute(executablePath) || !process.env.TEST_DATABASE_URL) {
  throw Error("Build both checkouts, then set TEST_API_DIRECTORY, loopback TEST_DATABASE_URL and TEST_BROWSER_EXECUTABLE.");
}
const directory = await mkdtemp(join(tmpdir(), "analytics-browser-"));
const fixture = join(directory, "fixture.json"), done = join(directory, "done");
const child = spawn(process.execPath, [
  "--import", "tsx", "--test", "--test-name-pattern", "^analytics browser verification fixture$", "tests/runtime/participation-http.ts",
], {
  cwd: api, windowsHide: true, stdio: "ignore", env: { ...process.env, TEST_WEB_DIRECTORY: process.cwd(),
    TEST_BROWSER_DONE_FILE: done, TEST_ANALYTICS_BROWSER_FIXTURE: fixture },
});
const exited = new Promise(resolve => {
  child.once("error", () => resolve(-1));
  child.once("exit", resolve);
});

let browser;
try {
  let data;
  for (let attempt = 0; attempt < 900; attempt++) {
    if (child.exitCode !== null) throw Error("API browser fixture exited before publishing the test origin.");
    try { data = JSON.parse(await readFile(fixture, "utf8")); break; } catch { await delay(100); }
  }
  assert.ok(data, "Timed out waiting for the paired browser fixture.");
  const { origin, one, two, empty } = data;
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(15_000);
  const base = origin + "/admin/analytics";
  const endpoint = "/api/admin/analytics/competitions";
  const detail = base + "/competitions/" + one;
  const student = "synthetic-analytics-student";
  const button = name => page.getByRole("button", { name, exact: true });
  const tab = name => page.getByRole("navigation", { name: "单赛分析标签" }).getByRole("link", { name, exact: true });
  const table = name => page.getByRole("table", { name });
  const roster = table(/每名学生在本赛只占一行/);
  const checkWidth = async () => assert.ok(await page.evaluate(() =>
    document.documentElement.scrollWidth <= window.innerWidth + 1), "Page should scroll long tables locally.");
  let failures = 0, privateRequests = 0, privateURLs = 0;
  page.on("pageerror", error => {
    failures++;
    console.log("Browser exception", error.message.match(/Minified React error #\d+/)?.[0] ?? "uncaught error");
  });
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname.includes("/participants")) privateRequests++;
    if ((url.pathname.startsWith("/api/admin/analytics/") || url.pathname.startsWith("/admin/analytics")) &&
      (url.searchParams.has("name") || url.searchParams.has("participantId") || url.searchParams.has("cursor"))) privateURLs++;
    if (url.href.includes(student) || (url.pathname === "/api/security/events/client" && request.postData()?.includes(student))) privateURLs++;
  });
  await page.goto(origin + "/sign-in");
  await page.getByLabel("邮箱", { exact: true }).fill("browser-admin@example.invalid");
  await page.locator('input[name="password"]').fill("synthetic-browser-password-99");
  await button("登录").click();
  await page.waitForURL(url => !url.pathname.includes("sign-in"));

  // The shared browser fixture also creates open competitions that can push the empty event off page one.
  await page.goto(base + "?competitionStatus=finished");
  const item = id => page.locator('a[href*="/competitions/' + id + '?"]');
  await item(one).waitFor();
  for (const [id, count] of [[one, 1], [empty, 0]]) {
    const row = page.getByRole("row").filter({ has: item(id) });
    assert.equal(await row.locator("td").nth(1).innerText(), count + " 条 / " + count + " 人");
  }
  assert.ok((await page.screenshot()).length > 1000);
  await item(one).focus();
  await page.keyboard.press("Enter");
  await page.locator('[data-slot="card"]').filter({ hasText: "已识别学生" }).getByText("1 人", { exact: true }).waitFor();
  await page.getByText("报名记录", { exact: true }).waitFor();
  await page.locator('[data-slot="card"]').filter({ hasText: "报名记录" }).getByText("1 条", { exact: true }).waitFor();
  await tab("趋势").click();
  const daily = table(/逐日首次提交人数/);
  await daily.waitFor();
  assert.equal(await daily.locator("tbody tr").last().locator("td").nth(1).innerText(), "1");
  assert.equal(await page.locator('select[name="countingBasis"]').inputValue(), "ever-submitted");
  await button("生命周期").click();
  await table(/按已观察的生命周期/).waitFor();
  await button("实际时间").click();
  await daily.getByRole("link", { name: "1", exact: true }).click();
  await roster.waitFor();
  assert.equal(await roster.locator("tbody tr").count(), 1);
  const time = new URL(page.url()).searchParams;
  assert.ok(time.has("snapshotToken") && time.has("firstFrom") && time.has("firstTo"));
  await page.goBack();
  await daily.waitFor();
  console.log("Passed list, overview, keyboard navigation, daily/lifecycle and snapshot drilldown.");

  await page.setViewportSize({ width: 375, height: 850 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(detail + "?tab=distribution");
  await page.locator("html.dark").waitFor();
  const joint = table(/年级 × 专业/);
  await joint.waitFor();
  await checkWidth();
  assert.ok((await page.screenshot()).length > 1000);
  assert.equal(await joint.getByRole("link", { name: /2024.*数学.*报名人员，1$/ }).count(), 1);
  await button("平台学生报名率").click();
  await joint.getByRole("link", { name: /2024.*数学.*平台注册报名人员，1 \/ [1-9]/ }).click();
  await roster.waitFor();
  await checkWidth();
  const group = new URL(page.url()).searchParams;
  assert.equal(group.get("populationGroup"), "true");
  assert.equal(group.get("grade"), "2024");
  assert.equal(group.get("major"), "数学");
  await page.getByLabel("姓名（精确匹配）").fill(student);
  const [response] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith("/participants/query")), button("筛选人员").click(),
  ]);
  assert.equal(response.status(), 200);
  assert.equal(response.request().method(), "POST");
  const filter = response.request().postDataJSON();
  assert.ok(filter.name === student && filter.snapshotToken === group.get("snapshotToken"));
  await roster.getByRole("button").first().click();
  await page.getByRole("heading", { name: /获授权的报名关联/ }).waitFor();
  assert.equal(await page.locator('section[aria-live="polite"] li').count(), 2);
  const [file, fileResponse] = await Promise.all([
    page.waitForEvent("download"), page.waitForResponse(response => response.url().endsWith("/participants/export")),
    button("导出当前筛选的学生").click(),
  ]);
  assert.equal(fileResponse.status(), 200);
  const fileFilter = fileResponse.request().postDataJSON();
  for (const field of ["name", "snapshotToken", "grade", "major", "populationGroup", "countingBasis"]) {
    assert.ok(fileFilter[field] === filter[field], "Export must preserve " + field);
  }
  assert.equal(await file.failure(), null);
  assert.equal((await readFile(await file.path())).subarray(0, 4).toString("hex"), "504b0304");
  await file.delete();
  for (const [code, message] of [[413, "请求超过"], [429, "请求过于频繁"], [503, "统计服务暂不可用"]]) {
    await page.route("**/participants/export", route => route.fulfill({ status: code, json: {} }), { times: 1 });
    await button("导出当前筛选的学生").click();
    await page.getByRole("alert").filter({ hasText: message }).waitFor();
  }
  await page.route("**/participants/export", route => route.fulfill({ status: 409, json: {} }), { times: 1 });
  await button("导出当前筛选的学生").click();
  await page.getByRole("alert").filter({ hasText: "统计快照已变化" }).waitFor();
  assert.equal(await roster.count(), 0);
  assert.equal(privateURLs, 0);
  console.log("Passed 375px dark layout, joint groups, rate numerator, private search, detail and XLSX.");

  if (process.env.TEST_ANALYTICS_COMPARE === "1") {
    await page.goto(base + "/compare?ids=" + [one, two].join(","));
    const comparison = table(/平台学生报名率按同一总体时点计算/);
    await comparison.waitFor();
    assert.equal(await comparison.locator("tbody tr").count(), 2);
    await checkWidth();
    await page.getByLabel("使用最终比例 F").check();
    await page.getByLabel("按平台学生报名率").check();
    await page.locator("summary").filter({ hasText: "个观察点" }).first().click();
    await table(/的已观察进度/).waitFor();
    console.log("Passed multi-competition comparison.");
  }
  if (process.env.TEST_ANALYTICS_RELATIONS === "1") {
    await page.goto(base + "/relations?ids=" + [one, two, empty].join(","));
    const matrix = table(/行与列均为已选比赛/);
    await matrix.waitFor();
    await checkWidth();
    const cells = matrix.locator("tbody td");
    assert.equal(await cells.count(), 9);
    assert.match(await cells.nth(1).innerText(), /1 人\s+100\.0%/);
    assert.equal(await cells.nth(1).innerText(), await cells.nth(3).innerText());
    assert.match(await cells.last().innerText(), /0 人\s+不适用/);
    await page.getByRole("img", { name: /共同报名关联网络/ }).waitFor();
    await button("查看共同人员").click();
    await table(/共同人员，共 1 人/).waitFor();
    await page.getByLabel("最少共同人数").fill("2");
    await button("更新网络").click();
    await page.getByText("没有达到该阈值的关联。").waitFor();
    assert.match(await cells.nth(1).innerText(), /1 人\s+100\.0%/);
    console.log("Passed matrix, Jaccard, empty union, shared roster and graph threshold.");
  }

  // Intercept only these UI checks. The other steps run against the paired HTTP harness.
  const lists = url => url.pathname === endpoint;
  await page.route(lists, route => route.fulfill({ status: 429, json: {} }), { times: 1 });
  await page.goto(base);
  await page.getByRole("alert").filter({ hasText: "请求过于频繁" }).waitFor();
  await page.route(lists, route => route.fulfill({ status: 503, json: {} }), { times: 1 });
  await button("重试").click();
  await page.getByRole("alert").filter({ hasText: "统计服务暂不可用" }).waitFor();
  assert.equal(await item(one).count(), 0);
  await button("重试").click();
  await item(one).waitFor();
  await checkWidth();
  const hold = url => lists(url) && url.searchParams.get("q") === "held";
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route(hold, async route => { await pending; await route.continue().catch(() => {}); }, { times: 1 });
  await page.locator('input[name="q"]').fill("held");
  const [deferred] = await Promise.all([
    page.waitForRequest(request => hold(new URL(request.url()))), button("应用筛选").click(),
  ]);
  await page.locator('input[name="q"]').fill("no-such-competition");
  await Promise.all([
    page.waitForEvent("requestfailed", request => request === deferred),
    button("应用筛选").click().then(async () => {
      await page.getByText("当前筛选没有赛事，请调整条件。").waitFor();
      assert.equal(await item(one).count(), 0);
    }).finally(release),
  ]);
  await page.reload();
  await page.getByText("当前筛选没有赛事，请调整条件。").waitFor();
  console.log("Passed injected 429/503, retry, in-flight filter change and empty result refresh.");

  await page.goto(detail + "?tab=participants");
  await roster.waitFor();
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === "competition_csrf_token");
  assert.ok(csrf, "Synthetic sign-in should issue CSRF protection.");
  const status = await page.evaluate(async token => {
    const { user } = await (await fetch("/api/me/session")).json();
    const update = await fetch("/api/admin/users/" + user.id, {
      method: "PATCH", headers: { "content-type": "application/json", "x-csrf-token": token },
      body: JSON.stringify({ roleAssignments: [{ role: "analytics_viewer" }] }),
    });
    return update.status;
  }, csrf.value);
  assert.ok(status >= 200 && status < 300, "The disposable administrator must lose access.");
  const [forbidden] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith("/participants/detail")), roster.getByRole("button").first().click(),
  ]);
  assert.equal(forbidden.status(), 403);
  await page.getByRole("alert").filter({ hasText: "旧结果已清除" }).waitFor();
  assert.equal(await roster.count(), 0);
  const beforeReload = privateRequests;
  await page.reload();
  await page.getByText("当前仅有聚合统计权限，无法查看或导出人员。").waitFor();
  assert.equal(await button("导出当前筛选的学生").count(), 0);
  assert.equal(privateRequests, beforeReload);
  assert.equal(privateURLs, 0);
  assert.equal(failures, 0);
  console.log("Passed real revocation, private result removal and aggregate-only reload in Chromium " + browser.version());
} finally {
  await writeFile(done, "done\n");
  await browser?.close().catch(() => {});
  const code = await Promise.race([exited, delay(45_000, -2, { ref: false })]);
  if (code === -2) {
    child.kill();
    throw Error("Timed out waiting for the paired fixture to clean up.");
  }
  await rm(fixture, { force: true });
  await rm(done);
  await rmdir(directory);
  if (code !== 0) throw Error("The paired fixture failed; check the API build and disposable database.");
}
