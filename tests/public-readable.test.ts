import assert from "node:assert/strict";
import { test } from "node:test";

import type { PublicClubContent } from "@/lib/contracts/clubs";
import type { PublicReadableClubContent } from "@/lib/contracts/public-readable";
import type { PublishedNoticeRecord } from "@/lib/contracts/portal";
import type { PublicExperiencePost, PublicProfile } from "@/lib/contracts/profiles";
import type { PublicCompetitionDetail } from "@/lib/contracts/public-portal";
import {
  renderClubContentRead,
  renderCompetitionRead,
  renderExperienceList,
  renderExperienceRead,
  renderNoticeList,
} from "@/lib/read-html";
import {
  deriveReadableExcerpt,
  isPublicCompetitionStatus,
  toReadableClubContent,
  toReadableCompetitionDetail,
  toReadableCompetitionSummary,
  toReadableExperience,
  toReadableExperienceSummary,
  toReadableNotice,
} from "@/lib/public-readable";
import {
  renderReadStatusPage,
  safeReadRetryHref,
} from "@/lib/read-status-page";
import { sanitizeRichTextHtml } from "@/lib/security/html-sanitize";

const summary: PublicCompetitionDetail = {
  id: "comp-1",
  title: "合成比赛",
  category: "数据分析",
  competitionYear: 2026,
  recognition: "unlisted",
  status: "registration_open",
  summary: "合成摘要",
  department: "合成学院",
  registrationMode: "team",
  maxTeamSize: 3,
  maxAdvisors: 2,
  registrationStartAt: "2026-03-01T00:00:00.000Z",
  registrationEndAt: "2026-03-31T00:00:00.000Z",
  eventStartAt: "2026-04-10T00:00:00.000Z",
  eventEndAt: "2026-04-12T00:00:00.000Z",
  officialUrl: null,
  wechatArticleUrl: null,
  ctaType: "internal_only",
  ctaLabelOverride: null,
  location: "合成楼 101",
  coverLabel: "合成封面",
  description:
    '<p>公开正文</p><script>window.__readXss = 1</script><a href="javascript:alert(1)">坏链接</a><img src="https://evil.example/x.png" alt="坏图">' +
    '<table><caption>合成表格</caption><thead><tr><th scope="col">项目</th><th>值</th></tr></thead><tbody><tr><td>Alpha</td><td>2026</td></tr></tbody></table>' +
    '<p><img src="/api/portal/assets?key=uploads%2Fpublic%2Fcompetition%2Fsynthetic%2Fread-image.png&version=' +
    "a".repeat(64) +
    '" alt="合成图片说明"></p>',
  highlights: ["公开亮点"],
  timeline: [{ label: "报名", date: "2026-03-01", description: "开始报名" }],
  faqs: [{ question: "如何报名？", answer: "请返回标准页面。" }],
  attachments: ["SECRET-ATTACHMENT-KEY"],
  attachmentLinks: [
    {
      id: "attachment-1",
      name: "公开附件.pdf",
      href: "/api/portal/competitions/comp-1/attachments/attachment-1",
    },
    {
      id: "attachment-2",
      name: "外链附件",
      href: "https://evil.example/file.pdf",
    },
  ],
  relatedQuestions: ["SECRET-RELATED-QUESTION"],
};

const publishedClubContent: PublicClubContent = {
  id: "club-entry",
  clubSlug: "quant-investment",
  authorId: "SECRET-AUTHOR-ID",
  contentType: "activity",
  title: "合成社团活动",
  content:
    '<p>公开社团正文</p><script>window.__readClubXss = 1</script><img src="https://evil.example/c.png" alt="坏图">',
  coverImage: null,
  coverImages: [],
  status: "published",
  revision: 3,
  recruitmentStartAt: null,
  recruitmentEndAt: null,
  registrationUrl: "https://secret.example/register",
  eventStartAt: new Date("2026-05-01T00:00:00.000Z"),
  eventEndAt: new Date("2026-05-02T00:00:00.000Z"),
  eventLocation: "合成活动室",
  reviewerId: "SECRET-REVIEWER-ID",
  reviewComment: "SECRET-REVIEW-COMMENT",
  reviewedAt: null,
  publishedAt: new Date("2026-04-20T00:00:00.000Z"),
  archivedAt: null,
  createdAt: new Date("2026-04-01T00:00:00.000Z"),
  updatedAt: new Date("2026-04-20T00:00:00.000Z"),
};

const notice: PublishedNoticeRecord = {
  id: "notice-1",
  competitionId: "SECRET-COMPETITION-ID",
  competitionTitle: "合成比赛",
  title: "公开通知",
  content:
    "<p>通知正文</p><script>window.__noticeXss = 1</script><table><tr><td>表格</td></tr></table>",
  priority: "important",
  deliveryScope: "global",
  allowPopup: true,
  publishedAt: "2026-06-01T00:00:00.000Z",
  expiresAt: null,
  updatedAt: "2026-06-01T00:00:00.000Z",
};

const experience: PublicExperiencePost = {
  id: "post-1",
  userId: "user-1",
  userName: "合成同学",
  competitionTitle: "合成比赛",
  title: "合成经验",
  content: "<p>经验正文</p><script>window.__experienceXss = 1</script>",
  awardLevel: "一等奖",
  coverImage: "/api/portal/assets?key=secret",
  publishedAt: "2026-06-02T00:00:00.000Z",
};

const SUMMARY_KEYS = [
  "kind",
  "id",
  "title",
  "status",
  "competitionYear",
  "category",
  "summary",
  "department",
  "registrationMode",
  "registrationStartAt",
  "registrationEndAt",
  "eventStartAt",
  "eventEndAt",
  "canonicalHref",
  "readHref",
].sort();

const DETAIL_KEYS = [
  ...SUMMARY_KEYS,
  "location",
  "descriptionHtml",
  "timeline",
  "faqs",
  "attachments",
].sort();

const CLUB_KEYS = [
  "kind",
  "id",
  "clubSlug",
  "clubName",
  "contentType",
  "title",
  "contentHtml",
  "publishedAt",
  "recruitmentStartAt",
  "recruitmentEndAt",
  "eventStartAt",
  "eventEndAt",
  "eventLocation",
  "canonicalHref",
  "readHref",
].sort();

test("only public competition statuses enter the readable projection", () => {
  for (const status of [
    "registration_open",
    "previous_recording",
    "upcoming",
    "in_progress",
    "finished",
  ]) {
    assert.equal(isPublicCompetitionStatus(status), true, status);
  }
  for (const status of ["draft", "archived", "unknown"]) {
    assert.equal(isPublicCompetitionStatus(status), false, status);
  }
});

test("readable competition summary uses an exact field whitelist", () => {
  const readable = toReadableCompetitionSummary(summary);
  assert.deepEqual(Object.keys(readable).sort(), SUMMARY_KEYS);
  assert.equal(readable.canonicalHref, "/competitions/comp-1");
  assert.equal(readable.readHref, "/read/competitions/comp-1");
  assert.equal("attachments" in readable, false);
  assert.equal("relatedQuestions" in readable, false);
  assert.equal("coverLabel" in readable, false);
});

test("readable competition detail sanitizes HTML and exposes only safe attachment links", () => {
  const readable = toReadableCompetitionDetail(summary);
  assert.ok(readable);
  assert.deepEqual(Object.keys(readable).sort(), DETAIL_KEYS);
  assert.match(readable.descriptionHtml, /公开正文/);
  assert.doesNotMatch(readable.descriptionHtml, /<script/i);
  assert.doesNotMatch(readable.descriptionHtml, /javascript:/i);
  assert.doesNotMatch(readable.descriptionHtml, /evil\.example/i);
  assert.equal(readable.timeline.length, 1);
  assert.equal(readable.faqs.length, 1);
  assert.deepEqual(readable.attachments, [
    {
      id: "attachment-1",
      name: "公开附件.pdf",
      href: "/api/portal/competitions/comp-1/attachments/attachment-1",
    },
  ]);
  assert.doesNotMatch(JSON.stringify(readable), /SECRET-ATTACHMENT-KEY|evil\.example/);

  const html = renderCompetitionRead(readable);
  assert.match(html, /公开附件\.pdf/);
  assert.match(html, /data-read-download/);
  assert.match(html, /\/api\/portal\/competitions\/comp-1\/attachments\/attachment-1/);
  assert.doesNotMatch(html, /SECRET-ATTACHMENT-KEY|evil\.example/);
  assert.doesNotMatch(html, /relatedQuestions/);
});

test("readable detail keeps public images with alt and semantic tables", () => {
  const readable = toReadableCompetitionDetail(summary);
  assert.ok(readable);
  assert.match(readable.descriptionHtml, /<table>/);
  assert.match(readable.descriptionHtml, /合成表格/);
  assert.match(readable.descriptionHtml, /合成图片说明/);
  assert.match(readable.descriptionHtml, /\/api\/portal\/assets\?key=/);
  assert.match(readable.descriptionHtml, /uploads%2Fpublic%2Fcompetition/);
  assert.doesNotMatch(readable.descriptionHtml, /evil\.example/i);
});

test("default sanitizer still drops tables and portal assets", () => {
  const html = sanitizeRichTextHtml(
    '<table><tr><td>表格</td></tr></table><img src="/api/portal/assets?key=uploads%2Fpublic%2Fcompetition%2Fsynthetic%2Fx.png&version=' +
      "a".repeat(64) +
      '" alt="说明">',
  );
  assert.doesNotMatch(html, /<table|<img/i);
  assert.match(html, /表格/);
});

test("read-only sanitizer preserves visible text for invalid links", () => {
  const defaultHtml = sanitizeRichTextHtml(
    '<p>before <a href="javascript:alert(1)">bad link</a> after</p>',
  );
  assert.doesNotMatch(defaultHtml, /bad link/);

  const html = sanitizeRichTextHtml(
    '<p>before <a href="javascript:alert(1)">bad link</a> after</p><p><a href="/clubs/x">relative link</a></p>',
    { preserveInvalidLinkText: true },
  );
  assert.match(html, /bad link/);
  assert.match(html, /relative link/);
  assert.doesNotMatch(html, /javascript:/i);
  assert.doesNotMatch(html, /<a[^>]*href="\/clubs/);
});

test("readable sanitizer rejects private or malformed portal assets", () => {
  const options = { allowPublicAssets: true, allowTables: true } as const;
  for (const src of [
    `/api/portal/assets?key=${encodeURIComponent("uploads/private/competition/x/y.png")}&version=${"a".repeat(64)}`,
    `/api/portal/assets?key=${encodeURIComponent("uploads/public/../admin/x.png")}&version=${"a".repeat(64)}`,
    `/api/portal/assets?key=${encodeURIComponent("uploads/public/competition/x/y.png")}&version=short`,
    `/api/portal/assets?key=${encodeURIComponent("uploads/public/competition/x/y.png")}&version=${"a".repeat(64)}&extra=1`,
  ]) {
    const html = sanitizeRichTextHtml(
      `<img src="${src}" alt="说明">`,
      options,
    );
    assert.doesNotMatch(html, /<img/i, src);
  }

  const valid = sanitizeRichTextHtml(
    `<img src="/api/portal/assets?key=${encodeURIComponent("uploads/public/competition/x/y.png")}&version=${"a".repeat(64)}" alt="说明">`,
    options,
  );
  assert.match(valid, /<img/);
  assert.match(valid, /alt="说明"/);

  const customPrefix = sanitizeRichTextHtml(
    `<img src="/api/portal/assets?key=${encodeURIComponent("media/public/competition/x/y.png")}&version=${"a".repeat(64)}" alt="非默认前缀">`,
    options,
  );
  assert.match(customPrefix, /<img/);
  assert.match(customPrefix, /media%2Fpublic%2Fcompetition%2Fx%2Fy\.png/);
});

test("read status page shows only a safe trace id", () => {
  const html = renderReadStatusPage({
    title: "内容暂时无法读取",
    message: "内容服务暂时不可用。",
    retryHref: "/read/competitions/comp-1",
    traceId: "abc123",
  });
  assert.match(html, /追踪号：abc123/);
  assert.match(html, /重新加载/);

  const unsafe = renderReadStatusPage({
    title: "内容暂时无法读取",
    message: "内容服务暂时不可用。",
    traceId: "<script>alert(1)</script>",
  });
  assert.doesNotMatch(unsafe, /追踪号/);
  assert.doesNotMatch(unsafe, /<script>alert/);
});

test("readable detail rejects draft, archived and unknown statuses", () => {
  for (const status of ["draft", "archived", "unknown"] as const) {
    assert.equal(
      toReadableCompetitionDetail({ ...summary, status }),
      null,
      status,
    );
  }
});

test("readable club content uses an exact whitelist and publication guard", () => {
  const readable = toReadableClubContent(
    publishedClubContent,
    "量化投资工作室",
  );
  assert.ok(readable);
  assert.deepEqual(Object.keys(readable).sort(), CLUB_KEYS);
  assert.equal(readable.clubName, "量化投资工作室");
  assert.equal(readable.canonicalHref, "/clubs/quant-investment/club-entry");
  assert.equal(readable.readHref, "/read/clubs/quant-investment/club-entry");
  assert.match(readable.contentHtml, /公开社团正文/);
  assert.doesNotMatch(readable.contentHtml, /<script/i);
  assert.doesNotMatch(readable.contentHtml, /evil\.example/i);
  assert.equal("authorId" in readable, false);
  assert.equal("reviewComment" in readable, false);
  assert.equal("registrationUrl" in readable, false);

  for (const status of ["draft", "pending_review", "offline", "archived"] as const) {
    assert.equal(
      toReadableClubContent(
        { ...publishedClubContent, status },
        "量化投资工作室",
      ),
      null,
      status,
    );
  }
});

test("readable notice projection keeps public notice fields only", () => {
  const readable = toReadableNotice(notice);
  assert.deepEqual(Object.keys(readable).sort(), [
    "canonicalHref",
    "competitionTitle",
    "contentHtml",
    "deliveryScope",
    "id",
    "kind",
    "priority",
    "publishedAt",
    "readHref",
    "title",
  ]);
  assert.equal(readable.canonicalHref, "/notifications");
  assert.equal(readable.readHref, "/read/notifications#notice-notice-1");
  assert.doesNotMatch(readable.contentHtml, /<script/i);
  assert.doesNotMatch(readable.contentHtml, /SECRET-COMPETITION-ID/);
  assert.match(readable.contentHtml, /通知正文/);
  assert.match(readable.contentHtml, /<table>/);
  assert.equal("allowPopup" in readable, false);
  assert.equal("expiresAt" in readable, false);
  assert.equal("competitionId" in readable, false);
});

test("readable experience projection keeps public article fields only", () => {
  const readable = toReadableExperience(experience);
  assert.deepEqual(Object.keys(readable).sort(), [
    "awardLevel",
    "canonicalHref",
    "competitionTitle",
    "contentHtml",
    "id",
    "kind",
    "publishedAt",
    "readHref",
    "title",
    "userId",
    "userName",
  ]);
  assert.equal(
    readable.canonicalHref,
    "/profile/user-1/experiences/post-1",
  );
  assert.equal(
    readable.readHref,
    "/read/profiles/user-1/experiences/post-1",
  );
  assert.doesNotMatch(readable.contentHtml, /<script/i);
  assert.match(readable.contentHtml, /经验正文/);
  assert.equal("coverImage" in readable, false);
});

test("readable experience list projects excerpts without cover or body", () => {
  const summary: PublicProfile["experiencePosts"][number] = {
    id: experience.id,
    userId: experience.userId,
    userName: experience.userName,
    competitionTitle: experience.competitionTitle,
    title: experience.title,
    awardLevel: experience.awardLevel,
    coverImage: experience.coverImage,
    publishedAt: experience.publishedAt,
    excerpt: "公开经验摘要",
  };
  const readable = toReadableExperienceSummary(summary);
  assert.deepEqual(Object.keys(readable).sort(), [
    "awardLevel",
    "canonicalHref",
    "competitionTitle",
    "excerpt",
    "id",
    "kind",
    "publishedAt",
    "readHref",
    "title",
    "userId",
    "userName",
  ]);
  assert.equal("coverImage" in readable, false);
  assert.equal("content" in readable, false);

  const html = renderExperienceList({
    userId: "user-1",
    userName: "合成同学",
    posts: [readable],
  });
  assert.match(html, /合成经验/);
  assert.match(html, /公开经验摘要/);
  assert.match(html, /\/read\/profiles\/user-1\/experiences\/post-1/);
  assert.match(html, /\/profile\/user-1\/experiences\/post-1/);
  assert.doesNotMatch(html, /secret|__experienceXss/);
});

test("readable notice/experience renderers keep readable text and links", () => {
  const noticeHtml = renderNoticeList([toReadableNotice(notice)]);
  assert.match(noticeHtml, /通知公告/);
  assert.match(noticeHtml, /公开通知/);
  assert.match(noticeHtml, /通知正文/);
  assert.match(noticeHtml, /标准通知中心/);
  assert.doesNotMatch(noticeHtml, /__noticeXss|SECRET-COMPETITION-ID/);

  const experienceHtml = renderExperienceRead(
    toReadableExperience(experience),
  );
  assert.match(experienceHtml, /经验分享/);
  assert.match(experienceHtml, /合成经验/);
  assert.match(experienceHtml, /经验正文/);
  assert.match(experienceHtml, /查看标准页面/);
  assert.doesNotMatch(experienceHtml, /__experienceXss|secret/);
});

test("readable HTML renderers include links and text without private fields", () => {
  const detail = toReadableCompetitionDetail(summary);
  assert.ok(detail);
  const html = renderCompetitionRead(detail);
  assert.match(html, /合成比赛/);
  assert.match(html, /比赛介绍/);
  assert.match(html, /时间安排/);
  assert.match(html, /常见问题/);
  assert.match(html, /查看标准页面/);
  assert.match(html, /返回公开比赛列表/);
  assert.doesNotMatch(html, /SECRET-/);

  const club = toReadableClubContent(
    publishedClubContent,
    "量化投资工作室",
  );
  assert.ok(club);
  const clubHtml = renderClubContentRead(club);
  assert.match(clubHtml, /量化投资工作室/);
  assert.match(clubHtml, /合成社团活动/);
  assert.match(clubHtml, /公开社团正文/);
  assert.doesNotMatch(clubHtml, /SECRET-/);
});

test("empty readable content renders an explicit empty state", () => {
  const readable = toReadableCompetitionDetail({
    ...summary,
    description: "",
    timeline: [],
    faqs: [],
  });
  assert.ok(readable);
  assert.match(renderCompetitionRead(readable), /暂无详细内容/);
});

test("read status pages are self-contained and escape HTML", () => {
  const notFound = renderReadStatusPage({
    title: "内容不存在或未公开",
    message: "该内容可能已被删除。",
  });
  assert.match(notFound, /^<!DOCTYPE html>/);
  assert.match(notFound, /内容不存在或未公开/);
  assert.match(notFound, /<style>/);
  assert.match(notFound, /返回公开比赛列表/);
  assert.doesNotMatch(notFound, /<script/);
  assert.doesNotMatch(notFound, /SECRET/);

  const unavailable = renderReadStatusPage({
    title: "内容暂时无法读取",
    message: "内容服务暂时不可用。",
    retryHref: "/read/competitions/comp-1",
  });
  assert.match(unavailable, /href="\/read\/competitions\/comp-1"/);
  assert.match(unavailable, /重新加载/);

  const escaped = renderReadStatusPage({
    title: '<script>alert("x")</script>',
    message: "正文",
  });
  assert.doesNotMatch(escaped, /<script>alert/);
  assert.match(escaped, /&lt;script&gt;/);
});

test("club renderer escapes unknown content types", () => {
  const content: PublicReadableClubContent = {
    kind: "club_content",
    id: "x",
    clubSlug: "quant-investment",
    clubName: "量化投资工作室",
    contentType: '<img src=x onerror="alert(1)">' as PublicReadableClubContent["contentType"],
    title: "社团活动",
    contentHtml: "<p>正文</p>",
    publishedAt: null,
    recruitmentStartAt: null,
    recruitmentEndAt: null,
    eventStartAt: null,
    eventEndAt: null,
    eventLocation: null,
    canonicalHref: "/clubs/quant-investment/x",
    readHref: "/read/clubs/quant-investment/x",
  };
  const html = renderClubContentRead(content);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x/);
});

test("experience excerpts derive from API content when excerpt is absent", () => {
  assert.equal(
    deriveReadableExcerpt("<p>公开经验正文</p>", undefined),
    "公开经验正文",
  );
  assert.equal(
    deriveReadableExcerpt("<p>正文</p>", "接口摘要"),
    "接口摘要",
  );
  assert.equal(
    deriveReadableExcerpt(`<p>${"长".repeat(220)}</p>`, undefined).length,
    201,
  );
});

test("notice list exposes pagination without a hard 100-item cap", () => {
  const notices = Array.from({ length: 20 }, (_, index) => ({
    id: `notice-${index}`,
    title: `通知 ${index}`,
    content: "",
    priority: "normal" as const,
    deliveryScope: "global" as const,
    competitionTitle: null,
    publishedAt: null,
  }));
  const html = renderNoticeList(
    notices.map((notice) => toReadableNotice(notice as PublishedNoticeRecord)),
    { page: 2, pages: 5, total: 100 },
  );
  assert.match(html, /当前第 2 \/ 5 页，共 100 条公开通知/);
  assert.match(html, /href="\/read\/notifications"/);
  assert.match(html, /href="\/read\/notifications\?page=3"/);
  assert.doesNotMatch(html, /仅显示最近 100 条/);
});

test("safeReadRetryHref accepts only same-site read paths", () => {
  for (const value of [
    "/read/competitions",
    "/read/competitions?page=2",
    "/read/competitions/comp-1",
    "/read/clubs/quant-investment/club-entry",
  ]) {
    assert.equal(safeReadRetryHref(value), value);
  }
  for (const value of [
    "https://evil.example/read/competitions",
    "//evil.example/read/competitions",
    "/admin",
    "javascript:alert(1)",
    "/read/\\evil",
    "/read/../../admin",
    "/read/%2e%2e/admin",
    "/read/%252e%252e/admin",
    "/read/%0d%0aX",
    "",
    null,
    undefined,
  ]) {
    assert.equal(safeReadRetryHref(value), "/read/competitions", String(value));
  }
});
