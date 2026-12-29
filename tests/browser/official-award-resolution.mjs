import assert from "node:assert/strict";

// Only the paired synthetic two-row paste fixture from verifyImport.
export async function verifyResolution(page, origin, batchId, capture) {
  const route = "/admin/official-awards/imports/" + batchId;
  const viewport = page.viewportSize();
  const button = name => page.getByRole("button", { name, exact: true });
  const checkbox = n => page.getByRole("checkbox", { name: `选择第 ${n} 行`, exact: true });
  const mutation = async (method, name) => {
    const pending = page.waitForResponse(res => res.request().method() === method &&
      new URL(res.url()).pathname.startsWith("/api" + route + "/"));
    await button(name).press("Enter");
    const response = await pending;
    assert.ok(await response.request().headerValue("x-csrf-token"));
    assert.match(response.headers()["cache-control"] ?? "", /no-store/);
    if (method === "POST") assert.ok(await response.request().headerValue("idempotency-key"));
    return response;
  };
  const save = async n => {
    await button("确认无老师").press("Enter");
    await page.getByLabel("核对说明（必填）").fill("合成公示与报名逐人对照");
    const response = await mutation("PATCH", "保存整行核对结果");
    assert.equal(response.status(), 200);
    const body = response.request().postDataJSON();
    assert.deepEqual(body.advisors, []);
    assert.equal(body.recipients.length, 1);
    assert.equal(body.recipients[0].decision, n === 1 ? "choose_candidate" : "manual");
    assert.equal(body.recipients[0].verification?.method, n === 1 ? "account" : undefined);
    await checkbox(n).waitFor();
    assert.ok(await checkbox(n).isEnabled());
  };
  const submit = async () => {
    await button("核对所选奖项").press("Enter");
    await page.getByRole("dialog").getByText(/1 项奖 · 1 学生人次 · 0 老师人次/).waitFor();
    return mutation("POST", "确认写入正式名单");
  };
  const commit = async n => {
    await checkbox(n).check();
    let response = await submit();
    if (response.status() === 409) {
      assert.equal((await response.json()).code, "POSSIBLE_DUPLICATE");
      await page.getByRole("textbox", { name: /独立新增理由/ }).fill("不同学生各获一项个人奖，合成公示已逐项核验");
      const previous = await response.request().headerValue("idempotency-key");
      response = await submit();
      assert.notEqual(await response.request().headerValue("idempotency-key"), previous);
    }
    assert.equal(response.status(), 200);
    const result = await response.json();
    assert.equal(result.createdAwardIds.length, 1);
    assert.equal(result.remainingUnresolved, 2 - n);
    await page.getByText(n === 1 ? "部分已确认" : "已处理完毕", { exact: true }).waitFor();
    assert.equal(await button(`核对第 ${n} 行`).count(), 0);
  };

  await page.goto(origin + route);
  await button("核对第 1 行").press("Enter");
  await page.getByText("同名歧义 · 2 位候选", { exact: true }).waitFor();
  const applicant = page.getByRole("complementary", { name: "同赛事报名候选" }).getByRole("listitem").filter({ hasText: "合成甲学院" });
  assert.equal(await applicant.count(), 1);
  await applicant.getByRole("button", { name: "选择此人" }).press("Enter");
  await page.getByRole("combobox", { name: "身份核验", exact: true }).selectOption("account");
  await page.getByLabel("本次身份核验依据").fill("合成申请人已核实");
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture("resolution");
  await save(1);
  await page.reload();
  await checkbox(1).waitFor();
  assert.ok(await checkbox(1).isEnabled());
  assert.ok(await checkbox(2).isDisabled());
  await commit(1);

  await page.setViewportSize({ width: 375, height: 812 });
  await button("核对第 2 行").press("Enter");
  await page.getByText("未匹配 · 0 位候选", { exact: true }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "resolution viewport overflow");
  await button("不采用报名，人工核实").press("Enter");
  await save(2);
  await commit(2);
  if (viewport) await page.setViewportSize(viewport);
  assert.ok(await page.getByRole("link", { name: "查看正式名单", exact: true }).isVisible());
}

export async function verifyGroup(page, origin, competitionId, batchId, capture) {
  const path = "/admin/official-awards/imports/" + batchId;
  const button = name => page.getByRole("button", { name, exact: true });
  const check = n => page.getByRole("checkbox", { name: "选择第 " + n + " 行", exact: true });
  await page.goto(origin + path);
  for (const n of [2, 3]) {
    await button("核对第 " + n + " 行").click();
    await page.getByLabel("奖项类型", { exact: true }).selectOption("team");
    await page.getByLabel("等级原文", { exact: true }).fill("二等奖");
    await page.getByLabel("团队", { exact: true }).fill("合成跨院组");
    if (n === 3) await page.getByLabel("组号", { exact: true }).fill("G1");
    await button("不采用报名，人工核实").click();
    await button(n === 2 ? "采用原文老师" : "确认无老师").click();
    await page.getByLabel("核对说明（必填）").fill("逐行对照合成分组，老师仅在首行登记");
    const [response] = await Promise.all([
      page.waitForResponse(res => res.request().method() === "PATCH" && new URL(res.url()).pathname.startsWith("/api" + path)),
      button("保存整行核对结果").click(),
    ]);
    assert.equal(response.status(), 200);
    await check(n).waitFor();
  }
  await check(2).check();
  await button("核对所选奖项").click();
  await page.getByText(/需要一次确认同组全部有效行/).waitFor();
  assert.equal(await page.getByRole("dialog").count(), 0);
  await check(3).check();
  await button("核对所选奖项").click();
  await page.getByRole("dialog").getByText("1 项奖 · 2 学生人次 · 2 老师人次").waitFor();
  await capture("group");
  const [response] = await Promise.all([
    page.waitForResponse(res => new URL(res.url()).pathname === "/api" + path + "/commit"),
    button("确认写入正式名单").click(),
  ]);
  assert.equal(response.status(), 200);
  assert.equal((await response.json()).createdAwardIds.length, 1);
  const result = await page.request.get(origin + "/api/admin/official-awards/summary?dimension=college&competitionId=" + competitionId);
  const summary = await result.json();
  assert.deepEqual(summary.totals, { awardCount: 3, memberCount: 4, verifiedPersonCount: 1, unverifiedMemberCount: 3 });
  assert.equal(summary.items.reduce((sum, group) => sum + group.awardCount, 0), 4);
}
