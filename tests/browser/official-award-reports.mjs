// Paired local fixture only. The caller owns browser contexts, sign-in and screenshots.
import assert from "node:assert/strict";

const summaryPath = "/admin/official-awards/summary";
const mePath = "/me/official-awards";
const single = { awardCount: 1, memberCount: 1, verifiedPersonCount: 1, unverifiedMemberCount: 0 };
const both = { awardCount: 2, memberCount: 2, verifiedPersonCount: 1, unverifiedMemberCount: 1 };

async function read(page, path, filters, open) {
  const [response] = await Promise.all([
    page.waitForResponse(response => {
      const url = new URL(response.url());
      return response.request().method() === "GET" && url.pathname === "/api" + path &&
        Object.entries(filters).every(([key, value]) => url.searchParams.get(key) === value);
    }),
    open(),
  ]);
  assert.equal(response.status(), 200, "Official award read failed at " + path);
  assert.deepEqual(Object.fromEntries(new URL(response.url()).searchParams), filters);
  assert.match(response.headers()["cache-control"], /no-store/);
  return response.json();
}

async function checkTotals(page, data, expected) {
  const totals = page.locator('aside[aria-label="当前筛选总计"]');
  await totals.waitFor();
  assert.deepEqual(data.totals, expected);
  assert.deepEqual(await totals.locator("dd").allTextContents(), Object.values(expected).map(String));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Report page overflow");
}

async function checkDownloads(page, path, filters, data) {
  const summary = path === summaryPath;
  for (const format of ["csv", "xlsx"]) {
    const filename = `official-awards-${summary ? "summary" : "me"}.${format}`;
    if (!page.listenerCount("dialog") && !page.context().listenerCount("dialog")) {
      page.once("dialog", dialog => dialog.accept());
    }
    const [download, response] = await Promise.all([
      page.waitForEvent("download"),
      page.waitForResponse(response => new URL(response.url()).pathname === "/api" + path + "/export"),
      page.getByRole("button", { name: "导出 " + format.toUpperCase(), exact: true }).click(),
    ]);
    assert.equal(response.status(), 200);
    assert.equal(response.request().method(), "GET");
    assert.deepEqual(Object.fromEntries(new URL(response.url()).searchParams), {
      ...filters, format, expectedVersion: data.datasetVersion,
    });
    assert.equal(response.headers()["x-award-dataset-version"], data.datasetVersion);
    assert.match(response.headers()["cache-control"], /no-store/);
    assert.equal(download.suggestedFilename(), filename);
    assert.equal(await download.failure(), null);
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    await compareDownload(bytes, response, format);
    if (format === "csv") {
      const lines = bytes.toString("utf8").split("\r\n");
      assert.ok(lines[0].startsWith("\ufeff"));
      assert.equal(lines.length, 1 + data.total);
      for (const [index, row] of data.items.entries()) {
        const line = lines[index + 1];
        if (summary) {
          assert.ok(line.includes(`"${row.label}"`));
          assert.ok(line.endsWith(`,"${row.awardCount}","${row.memberCount}","${row.verifiedPersonCount}","${row.unverifiedMemberCount}"`));
        } else {
          assert.ok(line.includes(row.awardId) && line.includes(row.memberId) && line.includes("合成队长"));
        }
      }
    } else {
      assert.equal(bytes.subarray(0, 4).toString("hex"), "504b0304");
      assert.ok(bytes.includes(Buffer.from("xl/worksheets/sheet1.xml")));
    }
  }
}

export async function compareDownload(bytes, response, format) {
  // Chromium may decode text/csv and strip its BOM in the DevTools protocol.
  const wire = await response.body();
  if (format === "csv") assert.equal(bytes.subarray(0, 3).toString("hex"), "efbbbf");
  assert.ok(bytes.equals(wire) || (format === "csv" && bytes.subarray(3).equals(wire)),
    `Download mismatch (${format}, ${bytes.length} versus ${wire.length} bytes)`);
}

export async function verifyReports(page, origin, competitionId, capture) {
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname));
  const viewport = page.viewportSize();
  await page.goto(new URL("/admin/official-awards", origin).href);
  await page.getByRole("link", { name: "跨赛事获奖汇总", exact: true }).click();
  await page.getByRole("heading", { name: "跨赛事获奖汇总", exact: true }).waitFor();
  const form = page.getByRole("form", { name: "筛选获奖记录" });
  const competition = form.locator('select[name="competitionId"]');
  await competition.selectOption(competitionId);

  const nav = page.getByRole("navigation", { name: "汇总维度" });
  for (const [dimension, label] of Object.entries({ college: "学院", major: "专业", grade: "年级", year: "获奖年", person: "个人" })) {
    const link = nav.getByRole("link", { name: label, exact: true });
    const data = await read(page, summaryPath, { dimension, competitionId }, () => dimension === "college"
      ? form.getByRole("button", { name: "应用筛选" }).click() : link.press("Enter"));
    assert.equal(data.dimension, dimension);
    await page.getByRole("table", { name: (dimension === "major" ? "学院 / 专业" : label) + "获奖汇总", exact: true }).waitFor();
    assert.equal(await link.getAttribute("aria-current"), "page");
    assert.equal(await competition.inputValue(), competitionId);
    await checkTotals(page, data, both);
    assert.equal(await page.locator('table[aria-label$="获奖汇总"] tbody tr').count(), data.total);
  }

  const filters = { dimension: "person", competitionId };
  await page.setViewportSize({ width: 375, height: 812 });
  const people = await read(page, summaryPath, filters, () => page.reload());
  await checkTotals(page, people, both);
  const table = page.getByRole("table", { name: "个人获奖汇总" });
  assert.equal(await table.getByRole("link").count(), 1);
  await table.getByRole("rowheader", { name: "未知身份", exact: true }).waitFor();
  const person = people.items.find(item => item.key[0] !== null);
  assert.equal(person.label, "合成队长");
  if (viewport) await page.setViewportSize(viewport);
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture("summary");
  await checkDownloads(page, summaryPath, filters, people);

  const path = "/admin/official-awards/persons/" + person.key[0];
  const details = await read(page, path, { competitionId }, () => table.getByRole("link", { name: /合成队长/ }).click());
  await page.getByRole("heading", { name: "个人获奖档案", exact: true }).waitFor();
  await checkTotals(page, details, single);
  assert.equal(details.personId, person.key[0]);
  assert.equal(details.items[0].competitionId, competitionId);
  const list = page.getByRole("list", { name: "获奖记录" });
  assert.match(await list.innerText(), /合成队长/);
  const awardId = details.items[0].awardId;
  const roster = await read(page, "/admin/official-awards/competitions/" + competitionId,
    { q: awardId, limit: "20" }, () => list.getByRole("link", { name: "查看来源奖项" }).click());
  assert.deepEqual(roster.items.map(item => item.awardId), [awardId]);
  await page.getByRole("button", { name: /^(展开成员|1 人)$/ }).click();
  await page.getByText("合成队长", { exact: true }).filter({ visible: true }).first().waitFor();
}

export async function verifySelf(page, origin, competitionId, capture) {
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname));
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(new URL("/me/profile", origin).href);
  const menu = page.getByRole("navigation", { name: "个人中心导航" });
  const entry = menu.getByRole("link", { name: "官方获奖", exact: true });
  const data = await read(page, mePath, {}, () => entry.press("Enter"));
  await page.getByRole("heading", { name: "我的官方获奖", exact: true }).waitFor();
  assert.equal(await entry.getAttribute("aria-current"), "page");
  await checkTotals(page, data, single);
  assert.equal(data.total, 1);
  assert.equal(data.items[0].competitionId, competitionId);
  assert.equal(data.items[0].displayName, "合成队长");
  const list = page.getByRole("list", { name: "获奖记录" });
  assert.equal(await list.getByRole("listitem").count(), 1);
  assert.equal(await list.locator('a[href*="/admin/"]').count(), 0);
  const mine = await read(page, mePath, { competitionId }, () => list.getByRole("link", { name: "只看该赛事" }).click());
  await page.getByRole("link", { name: "查看全部赛事" }).waitFor();
  await checkTotals(page, mine, single);
  assert.equal(mine.items[0].awardId, data.items[0].awardId);
  if (viewport) await page.setViewportSize(viewport);
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture("self");
  await checkDownloads(page, mePath, { competitionId }, mine);
  await page.goBack();
  await page.waitForURL(url => url.pathname === mePath && !url.search);
  await list.getByRole("link", { name: "只看该赛事" }).waitFor();
}
