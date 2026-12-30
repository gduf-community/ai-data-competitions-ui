import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// The paired API fixture supplies an authorized operator, a private test competition and a two-sheet workbook.
export async function verifyImport(page, origin, competitionId, capture, xlsxPath) {
  const base = "/api/admin/official-awards/imports";
  const viewport = page.viewportSize();
  const control = (role, name) => page.getByRole(role, { name, exact: typeof name === "string" });
  const button = name => control("button", name);
  const select = (name, value) => control("combobox", name).selectOption(value);
  const fill = (name, value) => control("textbox", name).fill(value);
  const upload = (name, mimeType, buffer) => page.locator('input[type="file"]:visible').setInputFiles({ name, mimeType, buffer });
  const open = async kind => {
    await page.goto(origin + "/admin/official-awards/import?competitionId=" + competitionId);
    await page.waitForLoadState("networkidle");
    assert.equal(await control("combobox", "赛事").inputValue(), competitionId);
    await select("导入方式", kind);
    await fill("来源说明", "合成公示名单 " + kind);
  };
  const send = async (name, status = 200) => {
    const saving = name === "保存草稿";
    const response = page.waitForResponse(value => {
      const url = new URL(value.url());
      return value.request().method() === "POST" && url.origin === origin && url.pathname === base + (saving ? "" : "/preview")
        && url.searchParams.get("competitionId") === competitionId;
    });
    await button(name).press("Enter");
    const result = await response;
    assert.equal(result.status(), status, name + " HTTP " + result.status());
    assert.ok(await result.request().headerValue("x-csrf-token"));
    assert.equal(Boolean(await result.request().headerValue("idempotency-key")), saving);
    assert.match(result.headers()["cache-control"] ?? "", /no-store/);
    return result.json();
  };
  const save = async kind => {
    await control("list", "原始行预览").waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), kind + " overflows the viewport");
    const draft = await send("保存草稿", 201);
    assert.equal(draft.competitionId, competitionId);
    assert.equal(draft.sourceKind, kind);
    assert.equal(draft.status, "draft");
    assert.equal(draft.counts.confirmed, 0);
    await page.waitForURL(url => url.pathname === "/admin/official-awards/imports/" + draft.batchId);
    return draft;
  };

  await open("csv");
  await upload("超限.csv", "text/csv", Buffer.alloc(5 * 1024 * 1024 + 1, 65));
  await button("下一步").press("Enter");
  await page.getByText(/文件超过 5 MiB/).waitFor();
  await upload("名单.csv", "text/csv", Buffer.from("\uFEFF合成比赛\r\n官方姓名,学号,获奖年度,备注\r\n示例甲,0000123456,2025,忽略\r\n"));
  await control("spinbutton", "表头所在行").fill("2");
  await send("下一步");
  await select("1 · 官方姓名", "official_name");
  await control("spinbutton", "默认获奖年份").fill("2026");
  await select("获奖年份冲突时", "column");
  const csv = await send("预览名单");
  assert.equal(csv.rows[0].rowNo, 3);
  assert.ok(csv.rows[0].fields.studentNoMasked);
  assert.ok(!JSON.stringify(csv).includes("0000123456"));
  assert.equal((await save("csv")).rows[0].fields.awardYear, 2025);

  await open("xlsx");
  await select("行布局", "member_per_row");
  await upload("合成名单.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", await readFile(xlsxPath));
  const sheets = await send("下一步");
  assert.equal(sheets.sheet, null);
  assert.ok(sheets.sheets.length > 1);
  await select("工作表", "合成名单");
  await send("下一步");
  const workbook = await send("预览名单");
  assert.equal(workbook.sheet, "合成名单");
  assert.ok(workbook.rows[0].fields.groupKey);
  const group = await save("xlsx");
  assert.equal(group.rowLayout, "member_per_row");
  assert.ok(group.rows[1].warnings.includes("GROUP_KEY_REQUIRED"));

  await page.setViewportSize({ width: 375, height: 812 });
  await open("manual");
  await select("奖项类型", "team");
  await fill("团队名称", "合成团队");
  await fill("姓名", "合成成员甲");
  await button("添加成员").click();
  await control("textbox", "姓名").nth(1).fill("合成成员乙");
  await button("添加成员").click();
  await button("移除成员 3").click();
  await button("添加指导老师").click();
  await fill("指导老师 1", "合成老师甲");
  await button("添加指导老师").click();
  await button("移除老师 2").click();
  await button("下一步").press("Enter");
  await send("预览名单");
  const team = (await save("manual")).rows[0].fields;
  assert.equal(team.recipients.length, 2);
  assert.deepEqual(team.advisorNames, ["合成老师甲"]);

  await open("reference");
  await upload("合成凭证.png", "image/png", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"));
  await fill(/^人工转录/, "姓名\t学院\n合成转录\t合成学院");
  await send("下一步");
  await send("预览名单");
  assert.equal((await save("reference")).rows[0].fields.college, "合成学院");
  if (viewport) await page.setViewportSize(viewport);

  await open("paste");
  const tooMany = Array(1001).fill("合成超限").join("\n");
  await fill("粘贴名单", tooMany);
  await send("下一步", 413);
  await page.getByText(/超出导入限额/).waitFor();
  assert.equal(await control("textbox", "粘贴名单").inputValue(), tooMany);
  await fill("粘贴名单", "合成队长\n合成无账号");
  const names = await send("下一步");
  assert.equal(names.rows.length, 2);
  assert.ok(names.rows.every(row => !row.fields.awardKind && !row.fields.groupKey));
  await select("默认奖项类型", "individual");
  await select("默认规范等级", "first");
  await fill("默认等级原文", "一等奖");
  await control("spinbutton", "默认获奖年份").fill("2026");
  await send("预览名单");
  await control("list", "原始行预览").waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture("import");
  const paste = await save("paste");
  assert.equal(paste.rowLayout, "award_per_row");
  assert.deepEqual(paste.rows.map(row => row.fields.officialName), ["合成队长", "合成无账号"]);
  assert.ok(paste.rows.every(({ fields }) => fields.awardKind === "individual" && fields.awardYear === 2026
    && fields.levelCode === "first" && fields.levelRaw === "一等奖"));
  return { batchId: paste.batchId, groupId: group.batchId };
}
