import { z } from "zod";
import { AWARD_LEVEL_CODES } from "@/lib/contracts/official-awards";

const positive = z.number().int().positive();
const index = z.number().int().nonnegative();
const text = z.string().nullish();
const recipient = z.object({
  officialName: z.string(), studentNoMasked: z.string().optional(),
  school: text, college: text, major: text, grade: text,
});
const pointer = z.object({
  registrationId: z.uuid(), revisionNo: positive, memberKind: z.enum(["applicant", "team_member"]),
  memberPosition: index, historical: z.boolean(),
});
const advisorSelection = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("manual"), sourceAdvisorIndex: index.nullish(), displayName: z.string(), college: text, major: text }),
  z.object({ decision: z.literal("choose_candidate"), sourceAdvisorIndex: index.nullish(), candidate: pointer }),
]);
const recipientSelection = z.object({
  recipientIndex: index, sourceRecipientIndex: index.nullable(), selectedCandidate: pointer.nullable(),
  verificationMethod: z.enum(["account", "student_no"]).nullable(),
});
const rowStatus = z.enum(["pending", "suggested", "ambiguous", "unmatched", "ready", "confirmed", "ignored"]);
const matchStatus = z.enum(["suggested", "ambiguous", "unmatched", "conflict"]);

// 预览和工作台只保留公开 DTO 中的掩码字段，补录的学号只随本次命令发送。
export const awardDraftPreview = recipient.omit({ school: true }).partial().extend({
  subTrack: text, teamName: text, groupKey: text, awardKind: z.enum(["individual", "team"]).nullish(),
  awardTitleRaw: text, levelRaw: text, levelCode: z.enum(AWARD_LEVEL_CODES).optional(),
  awardYear: z.number().int().nullish(), awardDate: text, externalAwardNo: text,
  advisorNames: z.array(z.string()).max(20).optional(), recipients: z.array(recipient).min(1).max(100).optional(),
});
export const awardRowPreview = z.object({
  rowId: z.uuid(), rowNo: positive, version: positive, rowStatus, groupKey: z.string().nullable(),
  fields: awardDraftPreview, errors: z.array(z.string()), warnings: z.array(z.string()),
  originalFields: awardDraftPreview.optional(), recipientSelections: z.array(recipientSelection).optional(),
  advisorSelections: z.array(advisorSelection).optional(),
  matchStatuses: z.array(matchStatus).max(100).optional(),
});
export const awardBatchPreview = z.object({
  batchId: z.uuid(), competitionId: z.uuid(), version: positive, sourceLabel: z.string(),
  sourceKind: z.enum(["csv", "xlsx", "paste", "manual", "reference"]),
  rowLayout: z.enum(["award_per_row", "member_per_row"]),
  status: z.enum(["draft", "partially_confirmed", "confirmed", "voided"]),
  counts: z.record(z.string(), index), rows: z.array(awardRowPreview),
  nextCursor: index.nullable(), duplicateBatchIds: z.array(z.uuid()),
});
export const awardCandidates = recipientSelection.extend({
  rowId: z.uuid(), rowVersion: positive, batchVersion: positive,
  rowStatus: matchStatus,
  official: recipient.nullable(), corrected: recipient,
  candidates: z.array(pointer.extend({
    name: z.string(), subTrack: text, school: text, college: text, major: text, grade: text, studentNoMasked: text, conflicts: z.array(z.string()),
  })),
  advisorCandidates: z.array(z.object({
    registrationId: z.uuid(), revisionNo: positive, memberPosition: index, name: z.string(), college: text, major: text,
  })),
  advisorSelections: z.array(advisorSelection),
});
export const awardPatchResult = z.object({ rowId: z.uuid(), version: positive, rowStatus, batchVersion: positive });
export const awardCommitResult = z.object({
  createdAwardIds: z.array(z.uuid()), skippedRows: z.array(z.uuid()), batchVersion: positive, remainingUnresolved: index,
});

export type AwardBatch = z.infer<typeof awardBatchPreview>;
export type ImportRow = z.infer<typeof awardRowPreview>;
export type AwardDraft = z.infer<typeof awardDraftPreview>;
export type Recipient = z.infer<typeof recipient>;
export type Pointer = z.infer<typeof pointer> & { historyReason?: string };
export type Advisor = z.infer<typeof advisorSelection>;
export type Candidates = z.infer<typeof awardCandidates>;

export const statusLabel = {
  pending: "待处理", suggested: "唯一推荐", ambiguous: "同名歧义", unmatched: "未匹配",
  conflict: "信息冲突", ready: "待确认", confirmed: "已确认", ignored: "已排除",
};
const hints: Record<string, string> = {
  EMPTY_ROW: "空行", OFFICIAL_NAME_REQUIRED: "缺少学生姓名", GROUP_KEY_REQUIRED: "请填写组号",
  AWARD_KIND_REQUIRED: "请核实奖项类型", AWARD_YEAR_UNKNOWN: "获奖年份未知", LEVEL_REVIEW_REQUIRED: "请核实奖项等级",
  ADVISOR_REVIEW_REQUIRED: "请核实指导老师", DUPLICATE_ROW: "可能重复的行",
  NAME_CONFLICT: "姓名冲突", STUDENT_NO_CONFLICT: "学号冲突", SCHOOL_CONFLICT: "学校冲突",
};
export const importColumnLabels = {
  official_name: "姓名", student_no: "学号", recipients: "获奖成员", college: "学院", major: "专业", grade: "年级",
  sub_track: "赛道", team_name: "团队", group_key: "组号", award_title_raw: "奖项名称", level_raw: "等级原文",
  award_year: "获奖年份", award_date: "获奖日期", advisor_names: "指导老师", external_award_no: "官方奖项编号",
};
export function awardImportHint(code: string) {
  const key = code.replace(/^(INVALID_|DEFAULT_CONFLICT_)/, "").replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
  const field = importColumnLabels[key as keyof typeof importColumnLabels];
  if (field) return field + (code.startsWith("INVALID_") ? "格式错误" : "与默认值冲突");
  return hints[code] ?? code;
}
