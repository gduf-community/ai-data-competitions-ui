// Run only with the disposable paired fixture. Never read service credentials or a database.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { chromium } from "playwright-core";
import { verifyImport } from "../tests/browser/official-award-import.mjs";
import { verifyGroup, verifyResolution } from "../tests/browser/official-award-resolution.mjs";
import { compareDownload, verifyReports, verifySelf } from "../tests/browser/official-award-reports.mjs";

const { TEST_OFFICIAL_AWARDS_BROWSER_FIXTURE: file, TEST_BROWSER_DONE_FILE: done, TEST_BROWSER_EXECUTABLE: executablePath, TEST_SCREENSHOT_DIRECTORY: screenshots } = process.env;
assert.ok([file, done, executablePath].every(value => value && isAbsolute(value)));
const fixture = JSON.parse(await readFile(file, "utf8"));
const { origin, competitionId, xlsxPath } = fixture;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(competitionId, /^[a-f0-9-]{36}$/);
assert.ok(isAbsolute(xlsxPath) && xlsxPath.endsWith("synthetic.xlsx"));
const entry = "/admin/official-awards";
const browser = await chromium.launch({ headless: true, executablePath });
const errors = [];
async function signIn(email, password, path) {
  assert.ok(email.endsWith("@example.invalid"));
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: "zh-CN", reducedMotion: "reduce" });
  page.setDefaultTimeout(15000);
  page.on("pageerror", error => errors.push(error.name));
  await page.goto(origin + "/sign-in?callbackUrl=" + encodeURIComponent(path));
  await page.waitForLoadState("networkidle");
  await page.getByLabel("邮箱", { exact: true }).fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForURL(url => url.pathname === path);
  return page;
}
const capture = page => async name => {
  if (screenshots) await page.screenshot({ path: join(screenshots, name + ".png"), fullPage: name !== "self", animations: "disabled" });
};
async function verifyRoster(page) {
  const roster = entry + "/competitions/" + competitionId;
  const [response] = await Promise.all([
    page.waitForResponse(res => new URL(res.url()).pathname === "/api" + roster),
    page.getByRole("link", { name: "查看正式名单", exact: true }).click(),
  ]);
  assert.equal(response.status(), 200);
  const data = await response.json();
  assert.deepEqual(data.summary, { awardCount: 2, memberCount: 2, verifiedPersonCount: 1, unverifiedMemberCount: 1 });
  for (const view of ["award", "member"]) {
    if (view === "member") {
      await page.getByLabel("选择导出视图").selectOption("member");
    }
    for (const format of ["csv", "xlsx"]) {
      page.once("dialog", dialog => dialog.accept());
      const [download, result] = await Promise.all([
        page.waitForEvent("download"),
        page.waitForResponse(res => new URL(res.url()).pathname === "/api" + roster + "/export"),
        page.getByRole("button", { name: "导出 " + format.toUpperCase() }).click(),
      ]);
      assert.equal(new URL(result.url()).searchParams.get("view"), view);
      assert.equal(result.status(), 200);
      assert.match(result.headers()["cache-control"], /private, no-store/);
      const bytes = await readFile(await download.path());
      await compareDownload(bytes, result, format);
      if (format === "csv") {
        assert.equal(bytes.subarray(0, 3).toString("hex"), "efbbbf");
        for (const name of ["合成队长", "合成无账号"]) assert.ok(bytes.includes(name));
      } else assert.equal(bytes.subarray(0, 4).toString("hex"), "504b0304");
      await download.delete();
    }
  }
}
try {
  const page = await signIn(fixture.admin, fixture.adminPassword, entry);
  const event = page.getByRole("list", { name: "赛事列表" }).getByRole("listitem").filter({ hasText: "合成组队挑战赛" });
  const search = async () => {
    await page.goto(origin + entry + "?q=" + encodeURIComponent("合成组队挑战赛"));
    await event.waitFor();
  };
  await search();
  await event.getByText(/已确认 0 项 · 待处理 0 行/).waitFor();
  await event.getByRole("link", { name: "导入名单" }).press("Enter");
  await page.waitForURL(url => url.pathname === entry + "/import" && url.searchParams.get("competitionId") === competitionId);
  const { batchId, groupId } = await verifyImport(page, origin, competitionId, capture(page), xlsxPath);
  console.log("PASS five sources, two layouts, mapping, file/row limits and draft creation");
  await search();
  await event.getByText(/已确认 0 项 · 待处理 7 行/).waitFor();
  await event.getByRole("link", { name: "继续草稿" }).click();
  const draft = event.getByRole("link", { name: /合成公示名单 paste/ });
  await draft.waitFor();
  assert.equal(await draft.getAttribute("href"), entry + "/imports/" + batchId);
  await capture(page)("progress");
  await draft.click();
  await page.waitForURL(url => url.pathname === entry + "/imports/" + batchId);
  await verifyResolution(page, origin, batchId, capture(page));
  console.log("PASS ambiguous candidates, verified account, unknown identity, reload and partial confirmation");
  await verifyRoster(page);
  await search();
  await event.getByText(/已确认 2 项 · 待处理 5 行/).waitFor();
  console.log("PASS progress, roster totals, award/member CSV and XLSX");
  await verifyReports(page, origin, competitionId, capture(page));
  console.log("PASS five dimensions, scoped downloads, person and source award");
  const student = await signIn(fixture.captain, fixture.password, "/me/profile");
  await verifySelf(student, origin, competitionId, capture(student));
  await verifyGroup(page, origin, competitionId, groupId, capture(page));
  await search();
  await event.getByText(/已确认 3 项 · 待处理 3 行/).waitFor();
  console.log("PASS corrected group, partial-group denial, two advisors and cross-college counts");
  await student.goto(origin + entry);
  await student.waitForURL(url => url.pathname === "/errors/forbidden");
  assert.deepEqual(errors, []);
  console.log("PASS self-only binding, CSV, XLSX and admin denial", browser.version());
} finally {
  await browser.close();
  await writeFile(done, "done", { flag: "wx" });
}
