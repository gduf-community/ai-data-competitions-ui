import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { AdminDataTable } from "@/components/admin/admin-data-table";
import { ApplicationReviewDialog } from "@/components/admin/application-review-dialog";
import AdminApplicationsPage from "../src/app/(dashboard)/admin/applications/page";
import AdminAwardReviewsPage from "../src/app/(dashboard)/admin/award-reviews/page";
import AdminExperienceReviewsPage from "../src/app/(dashboard)/admin/experience-reviews/page";
import {
  applicationBulkErrorMessage,
  applicationCompetitionScopeLabel,
  applicationDetailFailure,
  applicationDetailTeamSummary,
  applicationExportHref,
  applicationExportPlan,
  applicationPageSelectionIds,
  applicationReviewBlockedReason,
  applicationSelectionSummary,
  bulkCommitUncertainMessage,
  bulkReviewPrompt,
  bulkReviewResult,
  isApplicationDetail,
  isApplicationPageSelected,
  shouldRefreshAfterReviewError,
} from "@/lib/admin-applications";
import type { ApplicationRecord } from "@/lib/types";

const source = (path: string) => readFileSync(path, "utf8");

test("compact rows use the same TanStack row model as the desktop table", () => {
  const html = renderToStaticMarkup(createElement(AdminDataTable<{ id: string }>, {
    data: [{ id: "record-0" }, { id: "record-1" }],
    columns: [{ accessorKey: "id", header: "记录" }],
    searchPlaceholder: "搜索",
    pageSize: 1,
    getRowId: (row) => row.id,
    tableLabel: "合成记录",
    renderCompactRow: (row) => createElement("p", null, `摘要 ${row.original.id} / ${row.id}`),
  }));

  assert.match(html, /摘要 record-0 \/ record-0/);
  assert.doesNotMatch(html, /摘要 record-1/);
  assert.doesNotMatch(html, />record-1</);
  assert.match(html, /hidden xl:block/);
  assert.match(html, /xl:hidden/);
  assert.match(html, /aria-label="合成记录"/);
  assert.match(html, /aria-label="合成记录（可横向滚动）"/);
  assert.match(html, /aria-label="合成记录（窄屏摘要）"/);
  assert.match(html, /role="region"/);
  assert.match(html, /tabindex="0"/);
});

test("compact rendering is opt-in and leaves the default table unchanged", () => {
  const html = renderToStaticMarkup(createElement(AdminDataTable<{ id: string }>, {
    data: [{ id: "record-0" }],
    columns: [{ accessorKey: "id", header: "记录" }],
    searchPlaceholder: "搜索",
  }));

  assert.doesNotMatch(html, /hidden xl:block/);
  assert.doesNotMatch(html, /xl:hidden/);
  assert.doesNotMatch(html, /role="region"/);
  assert.match(html, />record-0</);
});

test("compact rows follow the external server page instead of the raw data array", () => {
  const html = renderToStaticMarkup(createElement(AdminDataTable<{ id: string }>, {
    data: [{ id: "server-page-record" }],
    columns: [{ accessorKey: "id", header: "记录" }],
    searchPlaceholder: "搜索",
    pagination: { pageIndex: 1, pageSize: 10 },
    rowCount: 31,
    onPaginationChange: () => undefined,
    getRowId: (row) => row.id,
    tableLabel: "合成记录",
    renderCompactRow: (row) => createElement("p", null, `摘要 ${row.original.id}`),
  }));

  assert.match(html, /摘要 server-page-record/);
  assert.match(html, /第 2 页 \/ 共 4 页/);
  assert.doesNotMatch(html, /暂无记录/);
});

test("award and experience reviews start with all statuses selected", () => {
  for (const Page of [AdminAwardReviewsPage, AdminExperienceReviewsPage]) {
    const html = renderToStaticMarkup(createElement(Page));
    assert.match(html, /aria-pressed="true"[^>]*>全部<\/button>/);
    assert.match(html, /aria-pressed="false"[^>]*>待审核<\/button>/);
  }
});

test("applications page first paint exposes the selection and export scope", () => {
  const html = renderToStaticMarkup(createElement(AdminApplicationsPage));

  assert.match(html, /报名审核/);
  assert.match(html, /已选 0 条/);
  assert.match(html, /全选当前页/);
  assert.match(html, /批量通过/);
  assert.match(html, /所选比赛去重后待审核和已通过的报名/);
  assert.doesNotMatch(html, /导出包含所选比赛的全部报名/);
  assert.match(html, /正在加载/);
  assert.match(html, /aria-label="按比赛、申请人、学院筛选"/);
  assert.match(html, /aria-label="状态筛选"/);
  assert.match(html, /aria-label="比赛筛选"/);
  assert.match(html, /aria-label="刷新报名数据"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /aria-controls="application-filter-fields"/);
  assert.match(html, /aria-label="展开筛选（0 项已启用）：全部状态 · 全部比赛"/);
  assert.match(html, /id="application-filter-fields"/);
  assert.match(html, /class="hidden sm:contents"/);
});

test("compact view distinguishes loading, failure and empty results", () => {
  const props = {
    data: [],
    columns: [{ accessorKey: "id" as const }],
    searchPlaceholder: "搜索",
    tableLabel: "合成记录",
    renderCompactRow: () => createElement("p", null, "摘要"),
  };
  const loading = renderToStaticMarkup(createElement(AdminDataTable, { ...props, loading: true }));
  assert.ok((loading.match(/正在加载…/g) ?? []).length >= 2);
  assert.match(loading, /xl:hidden/);

  const error = renderToStaticMarkup(createElement(AdminDataTable, {
    ...props,
    error: "服务不可用",
    onRetry: () => undefined,
  }));
  assert.ok((error.match(/role="alert"/g) ?? []).length >= 2);
  assert.ok((error.match(/重试/g) ?? []).length >= 2);

  const empty = renderToStaticMarkup(createElement(AdminDataTable, { ...props, emptyLabel: "暂无合成记录" }));
  assert.ok((empty.match(/暂无合成记录/g) ?? []).length >= 2);
});

test("failed or unloaded details lock review actions", () => {
  assert.match(applicationReviewBlockedReason({ loadingDetail: true, detailError: null, detailLoaded: false }) ?? "", /加载/);
  assert.match(applicationReviewBlockedReason({ loadingDetail: false, detailError: "失败", detailLoaded: false }) ?? "", /锁定|无法确认/);
  assert.match(applicationReviewBlockedReason({ loadingDetail: false, detailError: null, detailLoaded: false }) ?? "", /尚未读取/);
  assert.equal(applicationReviewBlockedReason({ loadingDetail: false, detailError: null, detailLoaded: true }), null);
});

test("detail failures name retryable and non-retryable statuses", () => {
  for (const [status, retryable] of [[401, false], [403, false], [404, false], [429, true], [500, true], [0, true]] as const) {
    const result = applicationDetailFailure(status);
    assert.equal(result.retryable, retryable, `HTTP ${status}`);
    assert.ok(result.message.length > 0);
  }
  assert.match(applicationDetailFailure(401).message, /登录/);
  assert.match(applicationDetailFailure(403).message, /无权/);
  assert.match(applicationDetailFailure(0).message, /未加载/);
});

test("unloaded details never produce an empty-team conclusion", () => {
  assert.equal(applicationDetailTeamSummary({ mode: "team", teamMembers: [] }).kind, "team-empty");
  assert.match(applicationDetailTeamSummary({ mode: "team", teamMembers: [] }).text, /未返回队员记录/);
  assert.match(applicationDetailTeamSummary({ mode: "individual", teamMembers: [] }).text, /个人报名，无队员/);
  assert.match(
    applicationDetailTeamSummary({
      mode: "individual",
      teamMembers: [{ name: "异常队员", college: "测试学院", major: "测试专业", grade: "2023级" }],
    }).text,
    /个人报名却返回了队员记录/,
  );
  assert.match(
    applicationDetailTeamSummary({
      mode: "team",
      teamMembers: [
        { name: "合成队员一", college: "测试学院", major: "测试专业", grade: "2023级" },
        { name: "合成队员二", college: "测试学院", major: "测试专业", grade: "2023级" },
      ],
    }).text,
    /2 名队员/,
  );
});

test("selection toolbar states count, page scope and filters", () => {
  const summary = applicationSelectionSummary({
    count: 2,
    page: 2,
    pageCount: 3,
    total: 60,
    competitionTitle: "合成比赛",
    statusLabel: "待审核",
  });
  assert.match(summary, /已选 2 条/);
  assert.match(summary, /当前页 2\/3/);
  assert.match(summary, /共 60 条/);
  assert.match(summary, /比赛：合成比赛/);
  assert.match(summary, /状态：待审核/);

  const prompt = bulkReviewPrompt("reject", { count: 2, competitionTitle: "合成比赛", statusLabel: "待审核" });
  assert.match(prompt, /已选 2 条/);
  assert.match(prompt, /驳回补充/);
  assert.match(prompt, /合成比赛/);
  assert.match(prompt, /备注/);
});

test("page selection helpers operate on the current page only", () => {
  assert.deepEqual(applicationPageSelectionIds([{ id: "a" }, { id: "b" }]), ["a", "b"]);
  assert.equal(isApplicationPageSelected([{ id: "a" }], ["a", "b"]), true);
  assert.equal(isApplicationPageSelected([{ id: "a" }], ["b"]), false);
  assert.equal(isApplicationPageSelected([], []), false);
});

test("competition scope never falls back to all when an id is selected", () => {
  assert.equal(applicationCompetitionScopeLabel("all", "合成比赛"), "全部");
  assert.equal(applicationCompetitionScopeLabel("c1", "合成比赛"), "合成比赛");
  assert.equal(applicationCompetitionScopeLabel("missing-id", undefined), "所选比赛");
});

test("detail validator rejects partial payloads before enabling review", () => {
  const base = {
    id: "detail-1",
    mode: "team",
    teamMembers: [{ name: "合成队员", college: "测试学院", major: "测试专业", grade: "2023级" }],
  };
  assert.equal(isApplicationDetail(base), true);
  assert.equal(isApplicationDetail({}), false);
  assert.equal(isApplicationDetail({ ...base, teamMembers: undefined }), false);
  assert.equal(isApplicationDetail({ ...base, teamMembers: "not-an-array" }), false);
  assert.equal(isApplicationDetail({ ...base, teamMembers: [{ name: 1 }] }), false);
  assert.equal(isApplicationDetail({ ...base, advisors: {} }), false);
  assert.equal(isApplicationDetail({ ...base, advisors: [{ name: "老师" }] }), false);
  assert.equal(isApplicationDetail({ ...base, statement: { html: "<p>x</p>" } }), false);
  assert.equal(isApplicationDetail({ ...base, statement: "合成备注" }), true);
  assert.equal(isApplicationDetail(base, "detail-1"), true);
  assert.equal(isApplicationDetail(base, "other-application"), false);
  assert.equal(isApplicationDetail({
    ...base,
    teamMembers: [{ name: "队员", college: null, major: null, grade: null }],
  }), true);
});

test("export plan enforces the single-competition rule and title fallback", () => {
  const blocked = applicationExportPlan({ competitionId: "all", format: "csv" });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.match(blocked.message, /单个比赛/);

  const single = applicationExportPlan({ competitionId: "c1", format: "xlsx" });
  assert.equal(single.ok, true);
  if (single.ok) {
    assert.match(single.href, /format=xlsx/);
    assert.match(single.href, /competitionId=c1/);
    assert.equal(single.title, "所选比赛");
  }
  const titled = applicationExportPlan({ competitionId: "c1", competitionTitle: "合成比赛", format: "csv" });
  if (titled.ok) assert.equal(titled.title, "合成比赛");
});

test("partial bulk results stay explicit instead of reporting full success", () => {
  assert.equal(bulkReviewResult(2, 2).partial, false);
  const partial = bulkReviewResult(2, 3);
  assert.equal(partial.partial, true);
  assert.match(partial.message, /2\/3/);
  assert.match(partial.message, /刷新列表并清空选择/);

  const anomaly = bulkReviewResult(3, 2);
  assert.equal(anomaly.partial, true);
  assert.match(anomaly.message, /多于请求的 2 条/);
  assert.equal(bulkReviewResult(-1, 2).partial, true);
});

test("commit-uncertain reports confirmedUpdated and 409 refreshes without replay", () => {
  assert.match(bulkCommitUncertainMessage(2), /已确认更新 2 条/);
  assert.match(bulkCommitUncertainMessage(), /提交结果未确认/);
  assert.equal(shouldRefreshAfterReviewError(409, ""), true);
  assert.equal(shouldRefreshAfterReviewError(400, "非法状态流转: approved -> approved"), true);
  assert.equal(shouldRefreshAfterReviewError(400, "请先按比赛筛选，再执行批量审核"), false);
  assert.equal(shouldRefreshAfterReviewError(401, ""), false);
  assert.equal(shouldRefreshAfterReviewError(403, ""), false);
});

test("401/403 bulk errors keep filters and avoid a retry loop", () => {
  assert.match(applicationBulkErrorMessage(401, "ignored"), /登录/);
  assert.match(applicationBulkErrorMessage(403, "ignored"), /无权/);
  assert.match(applicationBulkErrorMessage(500, "服务不可用"), /服务不可用/);
  for (const status of [401, 403]) {
    assert.match(applicationBulkErrorMessage(status, "ignored"), /筛选条件已保留/);
  }
});

test("export fallback link stays on the same origin and keeps the single-competition scope", () => {
  const href = applicationExportHref("xlsx", "11111111-1111-4111-8111-111111111111");
  assert.equal(href.startsWith("/api/admin/applications/export?"), true);
  assert.match(href, /format=xlsx/);
  assert.match(href, /competitionId=11111111-1111-4111-8111-111111111111/);
});

test("review dialog keeps a focusable busy trigger and names the visible action", () => {
  const application: ApplicationRecord = {
    id: "application-1",
    competitionId: "competition-1",
    competitionTitle: "合成比赛",
    applicantName: "合成学生",
    college: "测试学院",
    major: "测试专业",
    grade: "2023级",
    submittedAt: "2026-01-01T00:00:00.000Z",
    mode: "team",
    status: "submitted",
    reviewer: "",
    note: "",
  };
  const html = renderToStaticMarkup(createElement(ApplicationReviewDialog, {
    application,
    busy: true,
    triggerLabel: "详情 / 审核",
  }));

  assert.match(html, /aria-disabled="true"/);
  assert.match(html, /data-busy="true"/);
  assert.match(html, /审核 合成比赛 \/ 合成学生（详情 \/ 审核）/);
});

test("review dialog separates header, scrolling body and stable footer", () => {
  const dialog = source("src/components/admin/application-review-dialog.tsx");
  assert.match(dialog, /shrink-0 .*border-b/);
  assert.match(dialog, /min-h-20 flex-1 .*overflow-y-auto/);
  assert.match(dialog, /shrink-0 flex-col .*border-t/);
  assert.match(dialog, /safe-area-inset-bottom/);
  assert.match(dialog, /报名详情未加载/);
  assert.match(dialog, /重试加载详情/);
  assert.match(dialog, /applicationReviewBlockedReason/);
  assert.match(dialog, /{blockedReason \?\? "审核操作会写入审计记录。"}/);
});

test("club content list stays on direct publish actions with narrow-screen tap targets", () => {
  const list = source("src/components/clubs-admin/club-content-manage-list.tsx");
  assert.match(list, /aria-pressed=/);
  assert.match(list, /min-h-11 sm:min-h-8/);
  assert.match(list, /直接发布/);
  assert.match(list, /编辑/);
  assert.match(list, /下线/);
  assert.doesNotMatch(list, /["'`]submit["'`]/);
});
