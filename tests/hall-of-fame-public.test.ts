import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { AdminHallOfFameMilestoneHistory } from "../src/components/admin/hall-of-fame-milestone-history";
import { HallOfFameLevelsOverview } from "../src/components/marketing/hall-of-fame-level-section";
import { HallOfFameLevelDetailView } from "../src/components/marketing/hall-of-fame-member-card";
import { HallOfFamePersonProfile } from "../src/components/marketing/hall-of-fame-person-profile";
import { HallOfFameWall } from "../src/components/marketing/hall-of-fame-wall";
import {
  HallOfFameMilestoneList,
  PublicProfileContent,
  isLegacyUnmigratedHallOfFameEntry,
  resolvePublicHallOfFamePortraitSrc,
} from "../src/components/profile/hall-of-fame-milestone-list";
import {
  publicHallOfFameNamesOverviewSchema,
  publicProfileSchema,
} from "../src/lib/contracts/profiles";
import {
  isHallOfFameHierarchyEnabled,
  parseHallOfFameLevelSegment,
  sanitizePublicPortraitSrc,
} from "../src/lib/hall-of-fame";
import {
  SYNTHETIC_ENTRY_IDS,
  SYNTHETIC_PORTRAIT_URL,
  SYNTHETIC_USER_IDS,
  syntheticPublicLevel2Detail,
  syntheticPublicNamesOverview,
  syntheticPublicProfile,
} from "./fixtures/hall-of-fame";

test("W4 overview contract rejects missing or duplicate levels instead of rendering empty groups", () => {
  const { levels } = syntheticPublicNamesOverview;
  for (const missing of [1, 2, 3]) {
    assert.throws(() => publicHallOfFameNamesOverviewSchema.parse({
      levels: levels.filter((group) => group.level !== missing),
    }));
  }
  for (const duplicate of levels) {
    assert.throws(() => publicHallOfFameNamesOverviewSchema.parse({
      levels: [duplicate, duplicate, duplicate],
    }));
    assert.throws(() => publicHallOfFameNamesOverviewSchema.parse({
      levels: [...levels, duplicate],
    }));
  }
  for (const malformed of [null, {}, { levels: [] }, { levels: null }]) {
    assert.throws(() => publicHallOfFameNamesOverviewSchema.parse(malformed));
  }
  assert.throws(() => publicHallOfFameNamesOverviewSchema.parse({
    levels: [{ ...levels[0], level: 4 }, levels[1], levels[2]],
  }));
});

test("W4 overview accepts explicit empty levels and preserves API group order", () => {
  const levels = [3, 1, 2].map((level) => ({ level, totalCount: 0, members: [] }));
  const parsed = publicHallOfFameNamesOverviewSchema.parse({ levels });
  assert.deepEqual(parsed.levels.map((group) => group.level), [3, 1, 2]);
  const html = renderToStaticMarkup(
    React.createElement(HallOfFameLevelsOverview, { overview: parsed }),
  );
  assert.equal((html.match(/该等级暂未公布成员/g) ?? []).length, 3);
  assert.equal((html.match(/共 0 人/g) ?? []).length, 3);
  assert.deepEqual(
    publicHallOfFameNamesOverviewSchema.parse(syntheticPublicNamesOverview),
    syntheticPublicNamesOverview,
  );
});

test("W4 overview renders >20 members per level without truncation, keeps duplicates distinct by userId, and omits photos", () => {
  const overviewHtml = renderToStaticMarkup(
    React.createElement(HallOfFameLevelsOverview, {
      overview: syntheticPublicNamesOverview,
    }),
  );

  // 三个等级全部展示；天骄超过 20 人（25 人）全部保留且同名同存在
  assert.match(overviewHtml, /天骄/);
  assert.match(overviewHtml, /地英/);
  assert.match(overviewHtml, /人杰/);
  assert.match(overviewHtml, /共 25 人/);
  assert.match(overviewHtml, /天骄25/);
  assert.match(overviewHtml, /超长姓名欧阳合成测试同学/);
  assert.match(overviewHtml, /该等级暂未公布成员/);
  assert.match(overviewHtml, /href="\/hall-of-fame#tianjiao"/);
  assert.match(overviewHtml, /href="\/hall-of-fame#diying"/);
  assert.match(overviewHtml, /href="\/hall-of-fame#renjie"/);

  // 同名“合成成员甲”均链接到各自真实 userId
  const duplicateNameMatches = overviewHtml.match(/合成成员甲/g) ?? [];
  assert.equal(duplicateNameMatches.length, 2);
  assert.match(overviewHtml, /href="\/profile\/user-level1-1"/);
  assert.match(overviewHtml, /href="\/profile\/user-level1-2"/);

  // 严禁用 entry.id 替代 userId 构造人物详情链接
  assert.match(
    overviewHtml,
    new RegExp(`href="/profile/${SYNTHETIC_USER_IDS.wangActive}"`),
  );
  assert.doesNotMatch(
    overviewHtml,
    new RegExp(`href="/profile/${SYNTHETIC_ENTRY_IDS.wangActive}"`),
  );

  // 总览不加载图片
  assert.doesNotMatch(overviewHtml, /<img\b/i);
});

test("W4 validates level route segments and keeps hierarchy toggle off by default", () => {
  assert.equal(parseHallOfFameLevelSegment("1"), 1);
  assert.equal(parseHallOfFameLevelSegment("2"), 2);
  assert.equal(parseHallOfFameLevelSegment("3"), 3);
  for (const invalid of ["0", "-1", "4", "01", "level-1", "abc", ""]) {
    assert.equal(parseHallOfFameLevelSegment(invalid), null);
  }

  assert.equal(isHallOfFameHierarchyEnabled({}), false);
  assert.equal(
    isHallOfFameHierarchyEnabled({ HALL_OF_FAME_HIERARCHY_ENABLED: "false" }),
    false,
  );
  assert.equal(
    isHallOfFameHierarchyEnabled({ HALL_OF_FAME_HIERARCHY_ENABLED: "1" }),
    true,
  );
  assert.equal(
    isHallOfFameHierarchyEnabled({ HALL_OF_FAME_HIERARCHY_ENABLED: "true" }),
    true,
  );
});

test("W4 level detail view renders accurate counts, serving/honorary badges, and fallback without photos", () => {
  const detailHtml = renderToStaticMarkup(
    React.createElement(HallOfFameLevelDetailView, {
      detail: syntheticPublicLevel2Detail,
    }),
  );

  assert.match(detailHtml, /共 2 人/);
  assert.match(detailHtml, /现役成员 1 人/);
  assert.match(detailHtml, /荣誉成员 1 人/);
  assert.match(detailHtml, /现役成员<\/span>/);
  assert.match(detailHtml, /荣誉成员<\/span>/);
  assert.match(detailHtml, /王现役/);
  assert.match(detailHtml, /孙荣誉/);
  assert.match(detailHtml, /href="\/hall-of-fame\/people\/user-level2-2"/);

  const emptyDetailHtml = renderToStaticMarkup(
    React.createElement(HallOfFameLevelDetailView, {
      detail: {
        level: 3,
        counts: { total: 0, serving: 0, honorary: 0 },
        members: [],
      },
    }),
  );
  assert.match(emptyDetailHtml, /该等级当前暂无公开成员/);
});

test("new hall wall renders compact certificate-style cards with title, project and person links", () => {
  const wallHtml = renderToStaticMarkup(
    React.createElement(HallOfFameWall, {
      levels: [syntheticPublicLevel2Detail],
    }),
  );

  assert.match(wallHtml, /名人堂/);
  assert.match(wallHtml, /天骄/);
  assert.match(wallHtml, /地英/);
  assert.match(wallHtml, /人杰/);
  assert.match(wallHtml, /王现役/);
  assert.match(wallHtml, /25-01-001/);
  assert.match(wallHtml, /ACM 程序设计竞赛省级金奖/);
  assert.doesNotMatch(wallHtml, /长期参与算法设计与数据建模赛事/);
  assert.match(
    wallHtml,
    new RegExp(`href="/hall-of-fame/people/${SYNTHETIC_USER_IDS.wangActive}"`),
  );
  assert.match(wallHtml, /公开成员/);
  assert.doesNotMatch(wallHtml, /看见学院竞赛者|长期投入|人物照片待展示/);
  assert.doesNotMatch(wallHtml, /算法竞赛一等奖/);
  assert.equal((wallHtml.match(/该等级暂未公布公开成员/g) ?? []).length, 2);
  assert.match(wallHtml, /data-level="2"/);
  assert.match(wallHtml, /href="#diying"/);
  assert.doesNotMatch(wallHtml, /名人堂第二等级|收录经正式核验/);
  const emptyWall = renderToStaticMarkup(React.createElement(HallOfFameWall, { levels: [] }));
  assert.match(emptyWall, /名人堂暂未公布公开成员/);
  assert.doesNotMatch(emptyWall, /该等级暂未公布公开成员/);
});

test("new hall person page shows full profile, testimonial and safe return link", () => {
  const profileHtml = renderToStaticMarkup(
    React.createElement(HallOfFamePersonProfile, {
      profile: syntheticPublicProfile,
    }),
  );

  assert.match(profileHtml, /href="\/hall-of-fame#diying"/);
  assert.match(profileHtml, /返回地英光荣榜/);
  assert.match(profileHtml, /王现役/);
  assert.match(profileHtml, /25-01-001/);
  assert.match(profileHtml, /ACM 程序设计竞赛省级金奖/);
  assert.match(profileHtml, /代表获奖项目/);
  assert.match(profileHtml, /获奖感言/);
  assert.match(profileHtml, /长期参与算法设计与数据建模赛事/);
  assert.match(profileHtml, /名人堂履历/);
  assert.doesNotMatch(profileHtml, /算法竞赛一等奖/);

  const wallSource = readFileSync(
    "src/components/marketing/hall-of-fame-wall.tsx",
    "utf8",
  );
  assert.match(wallSource, /min-w-0/);
  assert.match(wallSource, /grid-cols-2/);
  assert.match(wallSource, /xl:grid-cols-4/);
  assert.match(wallSource, /AvatarImage/);
  assert.match(wallSource, /size-12 shrink-0 sm:size-14/);
  assert.match(wallSource, /break-words/);
});

test("W5 profile view distinguishes achievement/event years, renders honorary members, escapes HTML, and handles missing milestones", () => {
  const profileHtml = renderToStaticMarkup(
    React.createElement(PublicProfileContent, {
      profile: {
        ...syntheticPublicProfile,
        hallOfFame: {
          ...syntheticPublicProfile.hallOfFame,
          memberStatus: "honorary",
          milestones: [
            ...(syntheticPublicProfile.hallOfFame.milestones ?? []),
            {
              id: "40000000-0000-4000-8000-000000000403",
              eventType: "promoted",
              fromLevel: 2,
              toLevel: 3,
              achievementYear: 2026,
              eventYear: 2026,
              reason: '长理由文本<script>alert("xss")</script>',
            },
          ],
        },
      },
    }),
  );

  // 阅读顺序：返回链接 -> 正式资料 -> 入选与等级调整经历 -> 经验展示
  const backIdx = profileHtml.indexOf("返回名人堂");
  const profileIdx = profileHtml.indexOf("王现役");
  const milestoneIdx = profileHtml.indexOf("入选与等级调整经历");
  const experienceIdx = profileHtml.indexOf("经验展示");
  assert.ok(backIdx >= 0 && profileIdx > backIdx);
  assert.ok(milestoneIdx > profileIdx);
  assert.ok(experienceIdx > milestoneIdx);

  // honorary 正式成员照常展示，明确区分成绩年份与入选/调整年份并安全转义 HTML
  assert.match(profileHtml, /荣誉成员/);
  assert.match(profileHtml, /首次入选/);
  assert.match(profileHtml, /等级调整/);
  assert.match(profileHtml, /取得成绩年份：2024 年/);
  assert.match(profileHtml, /入选年份：2025 年/);
  assert.match(profileHtml, /取得成绩年份：2026 年/);
  assert.match(profileHtml, /调整年份：2026 年/);
  assert.match(profileHtml, /天骄 → 地英/);
  assert.doesNotMatch(profileHtml, /<script>/);
  assert.match(profileHtml, /&lt;script&gt;/);
  assert.match(profileHtml, /数学建模团队分工与时间管理复盘/);

  // 缺失历史履历时明确提示待补录而不编造
  const emptyMilestonesHtml = renderToStaticMarkup(
    React.createElement(HallOfFameMilestoneList, { milestones: [] }),
  );
  assert.match(emptyMilestonesHtml, /入选与等级调整履历待补录/);
});

test("W5 schemas and portrait sanitizer strip PII, internal review fields, and non-public/unversioned URLs", () => {
  const parsedProfile = publicProfileSchema.parse({
    ...syntheticPublicProfile,
    email: "secret-student@example.invalid",
    studentNo: "202399999",
    phone: "13800000000",
    hallOfFame: {
      ...syntheticPublicProfile.hallOfFame,
      adminBio: "管理员内部备忘",
      pendingPortraitUrl:
        "/api/admin/hall-of-fame/photo-requests/30000000-0000-4000-8000-000000000301/preview",
      photoKey: "uploads/private/hall_portrait/leak.webp",
    },
  });

  const serialized = JSON.stringify(parsedProfile);
  assert.doesNotMatch(
    serialized,
    /secret-student@example\.invalid|202399999|13800000000|管理员内部备忘|photo-requests|leak\.webp/,
  );

  // 合法版本化 /api/portal/assets 与旧公开 /api/uploads 放行；私密或伪路径一律拒收
  assert.equal(
    sanitizePublicPortraitSrc(SYNTHETIC_PORTRAIT_URL),
    SYNTHETIC_PORTRAIT_URL,
  );
  assert.equal(
    sanitizePublicPortraitSrc("/api/uploads?key=uploads/public/hof/a.webp"),
    "/api/uploads?key=uploads/public/hof/a.webp",
  );
  assert.equal(
    sanitizePublicPortraitSrc("uploads/private/hall_portrait/a.webp"),
    null,
  );
  assert.equal(
    sanitizePublicPortraitSrc("/api/uploads?key=uploads/private/hall_portrait/a.webp"),
    null,
  );
  assert.equal(
    sanitizePublicPortraitSrc("/api/portal/assets?key=uploads/private/a.webp"),
    null,
  );
  assert.equal(
    sanitizePublicPortraitSrc(
      "/api/admin/hall-of-fame/photo-requests/30000000-0000-4000-8000-000000000301/preview",
    ),
    null,
  );

  // 四个错误边界的刷新和重试顺序由 award-gallery.test.ts 直接执行验证。
  for (const path of ["hall-of-fame", "profile/[id]"]) {
    assert.match(readFileSync(`src/app/${path}/error.tsx`, "utf8"), /<PageLoadError\b[^>]*reset=\{reset\}/);
  }
});

test("F4 separates formal portraits from account avatars and limits avatar fallback to explicit legacy unmigrated entries", () => {
  // 1) 新体系成员缺失正式照片时，即使 profile.image 与 userImage 存在，也绝不渲染账号头像
  const migratedWithoutPortrait = {
    ...syntheticPublicProfile,
    image: "https://example.com/ACCOUNT_AVATAR_UNREVIEWED.webp",
    college: "可编辑账号学院不应回填",
    hallOfFame: {
      ...syntheticPublicProfile.hallOfFame,
      userImage: "https://example.com/ACCOUNT_AVATAR_UNREVIEWED.webp",
      portraitUrl: null,
      portraitThumbUrl: null,
      displayCollege: null,
    },
  };

  assert.equal(
    isLegacyUnmigratedHallOfFameEntry(migratedWithoutPortrait.hallOfFame),
    false,
  );
  assert.equal(
    resolvePublicHallOfFamePortraitSrc(
      migratedWithoutPortrait.hallOfFame,
      migratedWithoutPortrait.image,
    ),
    null,
  );

  const migratedMissingHtml = renderToStaticMarkup(
    React.createElement(PublicProfileContent, {
      profile: migratedWithoutPortrait,
    }),
  );
  assert.doesNotMatch(migratedMissingHtml, /ACCOUNT_AVATAR_UNREVIEWED/);
  assert.doesNotMatch(migratedMissingHtml, /可编辑账号学院不应回填/);

  // 2) 新体系成员修改账号头像后，正式人物页依然只显示审核通过的正式照片
  const migratedWithFormalPortrait = {
    ...syntheticPublicProfile,
    image: "https://example.com/NEW_UNAPPROVED_AVATAR.webp",
  };
  const formalHtml = renderToStaticMarkup(
    React.createElement(PublicProfileContent, {
      profile: migratedWithFormalPortrait,
    }),
  );
  assert.match(formalHtml, /\/api\/portal\/assets\?key=/);
  assert.doesNotMatch(formalHtml, /NEW_UNAPPROVED_AVATAR/);

  // 3) 明确的未迁移存量旧成员：允许按旧隐私开关兼容公开头像/学院，隐私关闭(null)时不强行渲染
  const legacyOpenProfile = {
    id: SYNTHETIC_USER_IDS.legacyActive,
    name: "陈历史",
    college: "统计与数学学院",
    grade: null,
    major: null,
    image: "https://example.com/LEGACY_PUBLIC_AVATAR.webp",
    hallOfFame: {
      id: SYNTHETIC_ENTRY_IDS.legacyActive,
      userId: SYNTHETIC_USER_IDS.legacyActive,
      userName: "陈历史",
      userImage: "https://example.com/LEGACY_PUBLIC_AVATAR.webp",
      college: "统计与数学学院",
      tag: "历史正式成员",
      bio: "早期入选成员，待补录等级与正式照片。",
      displayOrder: 10,
      level: null,
      memberStatus: null,
    },
    experiencePosts: [],
  };
  assert.equal(
    isLegacyUnmigratedHallOfFameEntry(legacyOpenProfile.hallOfFame),
    true,
  );
  const legacyOpenHtml = renderToStaticMarkup(
    React.createElement(PublicProfileContent, { profile: legacyOpenProfile }),
  );
  assert.match(legacyOpenHtml, /LEGACY_PUBLIC_AVATAR\.webp/);
  assert.match(legacyOpenHtml, /统计与数学学院/);

  const legacyPrivacyHidden = {
    ...legacyOpenProfile,
    college: null,
    image: null,
    hallOfFame: {
      ...legacyOpenProfile.hallOfFame,
      userImage: null,
      college: null,
    },
  };
  const legacyHiddenHtml = renderToStaticMarkup(
    React.createElement(PublicProfileContent, { profile: legacyPrivacyHidden }),
  );
  assert.doesNotMatch(legacyHiddenHtml, /<img\b/i);
  assert.doesNotMatch(legacyHiddenHtml, /统计与数学学院/);
});

test("reinvitation after promotion labels only the earliest induction as the first", () => {
  const milestones = [
    { id: "first", eventType: "inducted", fromLevel: null, toLevel: 3, achievementYear: 2023, eventYear: 2024, reason: "初次" },
    { id: "change", eventType: "promoted", fromLevel: 3, toLevel: 2, achievementYear: 2024, eventYear: 2025, reason: "获奖" },
    { id: "new", eventType: "inducted", fromLevel: null, toLevel: 1, achievementYear: 2025, eventYear: 2026, reason: "重邀" },
  ] as const;
  const profile = { ...syntheticPublicProfile, hallOfFame: { ...syntheticPublicProfile.hallOfFame, milestones: [...milestones] } };
  const person = renderToStaticMarkup(React.createElement(HallOfFamePersonProfile, { profile }));
  assert.match(person, /首次入选年份<\/dt><dd[^>]*>2024<\/dd>/);
  for (const html of [
    person,
    renderToStaticMarkup(React.createElement(HallOfFameMilestoneList, { milestones: [...milestones] })),
    renderToStaticMarkup(React.createElement(AdminHallOfFameMilestoneHistory, { milestones: [...milestones] })),
  ]) {
    assert.equal(html.match(/首次入选(?!年份)/g)?.length, 1);
    assert.equal(html.match(/再次入选/g)?.length, 1);
    assert.match(html, /首次入选.*2024.*等级调整.*2025.*再次入选.*2026/);
  }
});
