import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { z } from "zod";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MultiSelectFilter } from "@/components/admin/multi-select-filter";
import { AWARD_LEVEL_OPTIONS, AWARD_YEAR_OPTIONS, displayAwardLevel } from "@/lib/award-level";
import { AWARD_LEVEL_MAX_LENGTH, AWARD_LEVEL_TEXT_MAX_LENGTH, MAX_AWARD_YEAR, MIN_AWARD_YEAR } from "@/lib/contracts/profiles";

import {
  awardGalleryRowSchema,
  awardMemberCandidateSchema,
  awardMemberRowSchema,
  awardMembersResponseSchema,
  awardShowcaseRowSchema,
  memberSearchResponseSchema,
  myAwardRowSchema,
  publicAwardDetailSchema,
} from "@/lib/contracts/profiles";

// 与 API 仓实际返回形状一致的夹具：id 均为 UUID，日期均为 ISO 字符串。
function memberRowFixture(overrides: Record<string, unknown> = {}) {
  return {
    userId: randomUUID(),
    name: "张三",
    college: "计算机学院",
    ...overrides,
  };
}

test("award display preserves custom and historical grades without equating medals", () => {
  assert.equal(AWARD_LEVEL_TEXT_MAX_LENGTH, 120);
  assert.equal(AWARD_LEVEL_MAX_LENGTH, 120);
  for (const level of ["特等奖", "金奖", "银奖", "铜奖", "优秀奖", "入围"]) {
    assert.ok((AWARD_LEVEL_OPTIONS as readonly string[]).includes(level));
    assert.equal(displayAwardLevel({ awardScope: "国家级", awardLevel: level }), `国家级${level}`);
  }
  assert.equal(displayAwardLevel({ awardScope: "其他", awardLevel: "市级优胜奖" }), "市级优胜奖");
  assert.equal(displayAwardLevel({ awardScope: "省级", awardLevel: "金奖", awardLevelText: "省级 金奖" }), "省级 金奖");
});

test("award year options mirror the API's 1900–2100 contract", () => {
  assert.equal(MIN_AWARD_YEAR, 1900);
  assert.equal(MAX_AWARD_YEAR, 2100);
  assert.equal(AWARD_YEAR_OPTIONS[0], 2100);
  assert.equal(AWARD_YEAR_OPTIONS.at(-1), 1900);
  assert.ok(AWARD_YEAR_OPTIONS.includes(1999));
  assert.equal(AWARD_YEAR_OPTIONS.length, MAX_AWARD_YEAR - MIN_AWARD_YEAR + 1);
});

test("missing filter options remain visible and removable after a list refresh", () => {
  const html = renderToStaticMarkup(createElement(MultiSelectFilter, {
    value: ["历史比赛"], options: [], placeholder: "筛选比赛", onChange: () => undefined,
  }));
  assert.match(html, /历史比赛/);
  assert.match(html, /aria-label="移除 历史比赛"/);
  assert.match(html, /aria-label="筛选比赛"/);
});

function candidateFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    name: "李四",
    college: "信息学院",
    emailMasked: "l***@example.com",
    studentNoMasked: "2021****01",
    ...overrides,
  };
}

function showcaseRowFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    userId: randomUUID(),
    userName: "王五",
    memberNames: ["王五", "张三"],
    competitionId: randomUUID(),
    competitionTitle: "程序设计竞赛",
    awardScope: "国家级",
    awardLevel: "一等奖",
    awardLevelText: null,
    awardYear: 2025,
    imageUrl: "/api/uploads?key=uploads/awards/a.png",
    ...overrides,
  };
}

function expectReject(schema: z.ZodType, payload: unknown, path: string) {
  const result = schema.safeParse(payload);
  assert.equal(result.success, false);
  assert.ok(
    result.error?.issues.some((issue) => issue.path.includes(path)),
    `期望在 ${path} 处校验失败，实际 issues: ${JSON.stringify(result.error?.issues)}`,
  );
}

test("奖状成员行契约：解析真实形状、允许空学院、剥离未知字段", () => {
  const row = memberRowFixture();
  assert.deepEqual(awardMemberRowSchema.parse(row), row);

  const withoutCollege = awardMemberRowSchema.parse(memberRowFixture({ college: null }));
  assert.equal(withoutCollege.college, null);

  const stripped = awardMemberRowSchema.parse(memberRowFixture({ extra: "未知" }));
  assert.equal(Object.hasOwn(stripped, "extra"), false);
});

test("奖状成员行契约拒绝畸形负载：非 UUID、类型错误、缺失字段", () => {
  expectReject(awardMemberRowSchema, memberRowFixture({ userId: "not-a-uuid" }), "userId");
  expectReject(awardMemberRowSchema, memberRowFixture({ name: 123 }), "name");
  expectReject(awardMemberRowSchema, {}, "userId");
});

test("成员搜索候选契约：解析真实形状、nullable 掩码、剥离未知字段", () => {
  const candidate = candidateFixture();
  assert.deepEqual(awardMemberCandidateSchema.parse(candidate), candidate);

  const masked = awardMemberCandidateSchema.parse(
    candidateFixture({ emailMasked: null, studentNoMasked: null }),
  );
  assert.equal(masked.emailMasked, null);
  assert.equal(masked.studentNoMasked, null);

  const stripped = awardMemberCandidateSchema.parse(candidateFixture({ extra: "未知" }));
  assert.equal(Object.hasOwn(stripped, "extra"), false);
});

test("成员搜索候选契约拒绝非 UUID id 与错误类型", () => {
  expectReject(awardMemberCandidateSchema, candidateFixture({ id: "not-a-uuid" }), "id");
  expectReject(awardMemberCandidateSchema, candidateFixture({ college: 7 }), "college");
  expectReject(awardMemberCandidateSchema, {}, "id");
});

test("成员搜索/成员列表响应契约：校验 users 与 members 数组结构", () => {
  const search = memberSearchResponseSchema.parse({ users: [candidateFixture()] });
  assert.equal(search.users.length, 1);
  assert.deepEqual(Object.keys(search), ["users"]);

  assert.equal(
    awardMembersResponseSchema.parse({ members: [memberRowFixture()] }).members.length,
    1,
  );

  expectReject(memberSearchResponseSchema, {}, "users");
  expectReject(memberSearchResponseSchema, { users: "不是数组" }, "users");
  expectReject(memberSearchResponseSchema, { users: [{ id: "bad" }] }, "users");
  expectReject(awardMembersResponseSchema, {}, "members");
  expectReject(awardMembersResponseSchema, { members: [{ userId: "bad" }] }, "members");
});

test("我的奖状行契约：owner/member 角色、members 数组、日期与数字类型锁定", () => {
  const ownerRow = {
    id: randomUUID(),
    userId: randomUUID(),
    competitionId: randomUUID(),
    competitionYear: null,
    competitionHref: null,
    competitionTitle: "程序设计竞赛",
    awardScope: "国家级",
    awardLevel: "一等奖",
    awardLevelText: null,
    awardYear: 2025,
    imageUrl: "/api/uploads?key=uploads/awards/a.png",
    imageLargeUrl: null,
    status: "approved",
    showOnHomepage: true,
    reviewComment: "首次通过",
    displayOrder: 2,
    createdAt: "2025-06-01T00:00:00.000Z",
    role: "owner",
    members: [memberRowFixture()],
  };
  assert.deepEqual(myAwardRowSchema.parse(ownerRow), ownerRow);
  expectReject(myAwardRowSchema, { ...ownerRow, competitionHref: "https://example.invalid/" }, "competitionHref");

  const memberRow = myAwardRowSchema.parse({ ...ownerRow, role: "member", members: [] });
  assert.equal(memberRow.role, "member");
  assert.equal(memberRow.members.length, 0);

  // 日期必须是字符串：API 序列化后的 ISO 字符串，而非 Date 对象。
  expectReject(myAwardRowSchema, { ...ownerRow, createdAt: new Date() }, "createdAt");
  expectReject(myAwardRowSchema, { ...ownerRow, displayOrder: "2" }, "displayOrder");
  expectReject(myAwardRowSchema, { ...ownerRow, showOnHomepage: "true" }, "showOnHomepage");
});

test("我的奖状行契约拒绝 role=admin、缺失 members 与非 UUID 主键", () => {
  const base = {
    id: randomUUID(),
    userId: randomUUID(),
    competitionId: randomUUID(),
    competitionYear: null,
    competitionHref: null,
    competitionTitle: "程序设计竞赛",
    awardScope: null,
    awardLevel: null,
    awardLevelText: null,
    awardYear: null,
    imageUrl: "/api/uploads?key=uploads/awards/a.png",
    imageLargeUrl: null,
    status: "pending",
    showOnHomepage: false,
    reviewComment: null,
    displayOrder: 0,
    createdAt: "2025-06-01T00:00:00.000Z",
    role: "owner",
  };
  expectReject(myAwardRowSchema, { ...base, role: "admin", members: [] }, "role");
  expectReject(myAwardRowSchema, { ...base, id: "not-a-uuid", members: [] }, "id");
  // 历史 competitionId 允许非 UUID（后端 varchar(64)），仅拒绝空字符串。
  assert.equal(
    myAwardRowSchema.parse({ ...base, competitionId: "legacy-id", members: [] }).competitionId,
    "legacy-id",
  );
  expectReject(myAwardRowSchema, { ...base, competitionId: "", members: [] }, "competitionId");
  expectReject(myAwardRowSchema, base, "members");
});

test("公开展示行契约：解析、剥离未知字段、memberNames 锁定为字符串数组", () => {
  const row = showcaseRowFixture();
  assert.deepEqual(awardShowcaseRowSchema.parse(row), row);

  const stripped = awardShowcaseRowSchema.parse(showcaseRowFixture({ extra: "未知" }));
  assert.equal(Object.hasOwn(stripped, "extra"), false);

  expectReject(awardShowcaseRowSchema, showcaseRowFixture({ id: "not-a-uuid" }), "id");
  expectReject(awardShowcaseRowSchema, showcaseRowFixture({ userId: "not-a-uuid" }), "userId");
  // 历史 competitionId 允许非 UUID（后端 varchar(64)），仅拒绝空字符串。
  assert.equal(
    awardShowcaseRowSchema.parse(showcaseRowFixture({ competitionId: "legacy-id" })).competitionId,
    "legacy-id",
  );
  expectReject(awardShowcaseRowSchema, showcaseRowFixture({ competitionId: "" }), "competitionId");
  expectReject(awardShowcaseRowSchema, showcaseRowFixture({ memberNames: "王五、张三" }), "memberNames");
  expectReject(awardShowcaseRowSchema, showcaseRowFixture({ memberNames: [1, 2] }), "memberNames");
});

test("公开详情契约扩展 imageLargeUrl/createdAt；图库契约扩展 competitionYear", () => {
  const detail = {
    ...showcaseRowFixture(),
    imageLargeUrl: null,
    createdAt: "2025-06-01T00:00:00.000Z",
  };
  assert.deepEqual(publicAwardDetailSchema.parse(detail), detail);

  const { imageLargeUrl, ...withoutLarge } = detail;
  void imageLargeUrl;
  expectReject(publicAwardDetailSchema, withoutLarge, "imageLargeUrl");
  expectReject(publicAwardDetailSchema, { ...detail, createdAt: new Date() }, "createdAt");

  const galleryRow = awardGalleryRowSchema.parse({ ...detail, competitionYear: 2025 });
  assert.equal(galleryRow.competitionYear, 2025);
  expectReject(awardGalleryRowSchema, { ...detail, competitionYear: "2025" }, "competitionYear");
  expectReject(awardGalleryRowSchema, detail, "competitionYear");
});
