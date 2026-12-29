import type { ApplicationDetailForReview } from "@/lib/contracts/applications";
import type { ApplicationRecord } from "@/lib/types";

export type ApplicationReviewAction = "approve" | "reject" | "withdraw" | "cancel";

export const APPLICATION_REVIEW_ACTION_LABEL: Record<ApplicationReviewAction, string> = {
  approve: "审核通过",
  reject: "驳回补充",
  withdraw: "撤回审核",
  cancel: "取消报名",
};

export const APPLICATION_STATUS_LABEL: Record<ApplicationRecord["status"], string> = {
  draft: "草稿",
  submitted: "待审核",
  approved: "已通过",
  rejected: "已驳回",
  withdrawn: "已撤回",
  cancelled: "已取消",
};

/** 详情未成功读取时锁定审批，避免把“尚未加载”当成“没有队员”。 */
export function applicationReviewBlockedReason(input: {
  loadingDetail: boolean;
  detailError: string | null;
  detailLoaded: boolean;
}): string | null {
  if (input.loadingDetail) return "正在加载报名详情，加载完成前不能执行审核。";
  if (input.detailError) {
    return "报名详情加载失败，无法确认队员与指导老师信息；为避免误审，已锁定审核操作。";
  }
  if (!input.detailLoaded) return "尚未读取报名详情，不能执行审核。";
  return null;
}

/** 详情读取失败的可操作文案；401/403/404 不提供无效重试。 */
export function applicationDetailFailure(status: number): { message: string; retryable: boolean } {
  if (status === 401) {
    return { message: "登录状态已失效，请重新登录后再查看报名详情。", retryable: false };
  }
  if (status === 403) {
    return { message: "当前账号无权读取该报名详情。", retryable: false };
  }
  if (status === 404) {
    return { message: "报名记录不存在或已被删除。", retryable: false };
  }
  if (status === 429) {
    return { message: "请求过于频繁，请稍后重试。", retryable: true };
  }
  if (!status) {
    return { message: "网络异常或服务暂不可用，报名详情未加载，请重试。", retryable: true };
  }
  return { message: `报名详情加载失败（HTTP ${status}），请重试。`, retryable: true };
}

/** 当前页全选/已选判断与 ID 取值，集中供页面和测试使用。 */
export function applicationPageSelectionIds(applications: Array<Pick<ApplicationRecord, "id">>): string[] {
  return applications.map((application) => application.id);
}

export function isApplicationPageSelected(
  applications: Array<Pick<ApplicationRecord, "id">>,
  selectedIds: string[],
): boolean {
  return applications.length > 0 && applications.every((application) => selectedIds.includes(application.id));
}

/** 比赛筛选未包含当前 ID 时，仍明确显示“所选比赛”，不能退化成“全部”。 */
export function applicationCompetitionScopeLabel(competitionId: string, competitionTitle?: string): string {
  return competitionId === "all" ? "全部" : competitionTitle ?? "所选比赛";
}

/**
 * 详情接口的最小结构校验。只读取展示所需字段，但必须保证数组字段可安全遍历；
 * `{}` 或缺失 teamMembers 不能被当作“已加载详情”。
 */
export function isApplicationDetail(value: unknown, expectedId?: string): value is ApplicationDetailForReview {
  if (!value || typeof value !== "object") return false;
  const detail = value as Record<string, unknown>;
  if (typeof detail.id !== "string") return false;
  if (expectedId && detail.id !== expectedId) return false;
  if (detail.mode !== "individual" && detail.mode !== "team") return false;
  if (!Array.isArray(detail.teamMembers)) return false;
  for (const field of ["selectedSubTrack", "teamName", "statement"] as const) {
    if (detail[field] != null && typeof detail[field] !== "string") return false;
  }
  const nullableString = (field: unknown) => field == null || typeof field === "string";
  const memberValid = detail.teamMembers.every((member) => {
    if (!member || typeof member !== "object") return false;
    const row = member as Record<string, unknown>;
    return typeof row.name === "string" && nullableString(row.college)
      && nullableString(row.major) && nullableString(row.grade);
  });
  if (!memberValid) return false;
  if (detail.advisors != null) {
    if (!Array.isArray(detail.advisors)) return false;
    const advisorValid = detail.advisors.every((advisor) => {
      if (!advisor || typeof advisor !== "object") return false;
      const row = advisor as Record<string, unknown>;
      return typeof row.name === "string" && typeof row.college === "string" && typeof row.major === "string";
    });
    if (!advisorValid) return false;
  }
  return true;
}

export const APPLICATION_DETAIL_PARSE_FAILURE = {
  message: "报名详情响应格式异常，请重试。",
  retryable: true,
} as const;

/** 批量工具条的作用范围文案；选择仅覆盖当前页，翻页或改筛选会清空。 */
export function applicationSelectionSummary(input: {
  count: number;
  page: number;
  pageCount: number;
  total: number;
  competitionTitle?: string;
  statusLabel?: string;
}): string {
  return [
    `已选 ${input.count} 条`,
    `作用范围：当前页 ${input.page}/${input.pageCount}（共 ${input.total} 条）`,
    `比赛：${input.competitionTitle || "全部"}`,
    `状态：${input.statusLabel || "全部"}`,
  ].join(" · ");
}

/** 危险动作确认中写清对象数、动作和备注用途。 */
export function bulkReviewPrompt(action: ApplicationReviewAction, input: {
  count: number;
  competitionTitle?: string;
  statusLabel?: string;
}): string {
  return [
    `将对已选 ${input.count} 条报名执行「${APPLICATION_REVIEW_ACTION_LABEL[action]}」。`,
    `范围：${input.competitionTitle || "全部比赛"} / ${input.statusLabel || "全部状态"} / 当前页。`,
    "请输入备注，备注会写入审核记录：",
  ].join("\n");
}

/** API 只返回 updated 总数；少于请求数时明确提示可能的状态冲突或无权记录。 */
export function bulkReviewResult(updated: number, requested: number): { partial: boolean; message: string } {
  const safeUpdated = Number.isFinite(updated) ? Math.max(0, updated) : 0;
  if (safeUpdated > requested) {
    return {
      partial: true,
      message: `批量处理返回 ${safeUpdated} 条，多于请求的 ${requested} 条，结果异常；已刷新列表并清空选择，请重新核对。`,
    };
  }
  if (safeUpdated === requested) {
    return { partial: false, message: `批量处理完成：${safeUpdated} 条。` };
  }
  return {
    partial: true,
    message: `批量处理完成：已更新 ${safeUpdated}/${requested} 条，其余记录可能状态冲突或无权处理；已刷新列表并清空选择，请重新核对后再操作。`,
  };
}

export function bulkCommitUncertainMessage(confirmedUpdated?: number): string {
  return typeof confirmedUpdated === "number"
    ? `提交结果未确认：已确认更新 ${confirmedUpdated} 条；已刷新列表并清空选择，请重新核对后再操作。`
    : "提交结果未确认，已刷新列表并清空选择；请重新核对后再操作。";
}

/** 现有审核接口也会用 400 返回状态流转冲突，不自动重放写请求。 */
export function shouldRefreshAfterReviewError(status: number, message: string): boolean {
  return status === 409 || status === 404 ||
    (status === 400 && /^(非法状态流转|当前状态不允许|报名记录不存在|比赛已归档)/.test(message));
}

export function applicationBulkErrorMessage(status: number, serverMessage: string): string {
  if (status === 401) return "登录状态已失效，请重新登录后重试；本次筛选条件已保留。";
  if (status === 403) return "当前账号无权执行该批量操作；本次筛选条件已保留。";
  return serverMessage;
}

export function applicationExportHref(format: "csv" | "xlsx", competitionId: string): string {
  const params = new URLSearchParams({ format, competitionId });
  return `/api/admin/applications/export?${params.toString()}`;
}

/** 导出前置决策：单比赛限制与标题回退，避免页面组件里散落两份规则。 */
export function applicationExportPlan(input: {
  competitionId: string;
  competitionTitle?: string;
  format: "csv" | "xlsx";
}): { ok: false; message: string } | { ok: true; href: string; title: string } {
  if (input.competitionId === "all") {
    return { ok: false, message: "请先选择单个比赛，再导出报名数据" };
  }
  return {
    ok: true,
    href: applicationExportHref(input.format, input.competitionId),
    title: input.competitionTitle ?? "所选比赛",
  };
}

/**
 * 只有详情成功读取后才给出队伍空态。未加载/失败时返回 null，
 * 调用方不得渲染“没有队员”之类的结论。
 */
export function applicationDetailTeamSummary(detail: Pick<ApplicationDetailForReview, "mode" | "teamMembers">): {
  kind: "individual" | "team-empty" | "team";
  text: string;
} {
  if (detail.mode === "individual") {
    if (detail.teamMembers.length > 0) {
      return { kind: "team-empty", text: "个人报名却返回了队员记录，请核对后再审核。" };
    }
    return { kind: "individual", text: "个人报名，无队员。" };
  }
  if (!detail.teamMembers || detail.teamMembers.length === 0) {
    return { kind: "team-empty", text: "团队报名未返回队员记录，请核对后再审核。" };
  }
  return { kind: "team", text: `团队报名，共 ${detail.teamMembers.length} 名队员。` };
}
