import { z } from "zod";
import { applicationAdvisorSchema, MAX_APPLICATION_ADVISORS } from "./applications";

export const teamStatuses = ["recruiting", "closed", "frozen", "dissolved"] as const;
export const teamApplicationStatuses = ["pending_leader_review", "pending_admin_review", "rejected_by_leader", "rejected_by_admin", "approved", "cancelled", "expired"] as const;
export const teamStatusLabels: Record<(typeof teamStatuses)[number], string> = {
  recruiting: "招募中", closed: "已停止招募", frozen: "报名名单已冻结", dissolved: "已解散",
};
export const teamApplicationStatusLabels: Record<(typeof teamApplicationStatuses)[number], string> = {
  pending_leader_review: "待队长审核", pending_admin_review: "待队长确认", rejected_by_leader: "队长已拒绝",
  rejected_by_admin: "管理员已驳回", approved: "已确认加入", cancelled: "已取消", expired: "已过期",
};
export const teamSummarySchema = z.object({
  id: z.string(), competitionId: z.string(), competitionTitle: z.string(), selectedSubTrack: z.string().nullable(),
  name: z.string(), description: z.string(), recruitmentText: z.string(), capacity: z.number().int().positive(),
  effectiveCapacity: z.number().int().positive().optional(),
  memberCount: z.number().int().nonnegative(), status: z.enum(teamStatuses), version: z.number().int().positive(), createdAt: z.string(),
});
export const teamApplicationSchema = z.object({
  id: z.string(), teamId: z.string(), teamName: z.string(), competitionId: z.string(), competitionTitle: z.string(),
  applicantName: z.string(), status: z.enum(teamApplicationStatuses), message: z.string(), version: z.number().int().positive(),
  createdAt: z.string(), updatedAt: z.string(),
});
export const teamLogSchema = z.object({
  id: z.string(), applicationId: z.string().nullable(), action: z.string(), fromStatus: z.string().nullable(),
  toStatus: z.string().nullable(), reason: z.string().nullable(), actorName: z.string(), createdAt: z.string(),
});
const teamActionLabels: Record<string, string> = {
  "team.create": "创建队伍", "team.update": "修改招募", "membership.leave": "退出队伍",
  "team.dissolve": "解散队伍", "registration.freeze": "报名名单已冻结",
};

export function formatTeamLog(log: Pick<z.infer<typeof teamLogSchema>, "action" | "toStatus">) {
  if (log.toStatus === "pending_admin_review") return "队长已通过初审（历史记录）";
  const status = teamApplicationStatuses.find(value => value === log.toStatus);
  return status ? teamApplicationStatusLabels[status] : teamActionLabels[log.action] ?? "队伍状态已更新";
}

export const teamListSchema = z.object({
  items: z.array(teamSummarySchema.extend({ isCaptain: z.boolean().optional() })), total: z.number().int().nonnegative(), page: z.number().int().positive(),
  pageSize: z.number().int().positive(), enabled: z.boolean(),
});
export function verifiedTeamFormSchema(advisorsRequired: boolean, maxAdvisors: number) {
  return z.object({
    statement: z.string().trim().max(10000),
    advisors: z.array(applicationAdvisorSchema).min(advisorsRequired ? 1 : 0, "本比赛要求至少一位指导老师").max(Math.min(maxAdvisors, MAX_APPLICATION_ADVISORS), "指导老师人数超过比赛上限"),
  });
}
const registrationDraftSchema = verifiedTeamFormSchema(false, MAX_APPLICATION_ADVISORS);
export const teamDetailSchema = z.object({
  acceptsMessages: z.boolean().optional(),
  enabled: z.boolean(), inWindow: z.boolean(), profileComplete: z.boolean(), registrationDraft: registrationDraftSchema.optional(),
  team: teamSummarySchema, members: z.array(z.object({ id: z.string(), name: z.string(), role: z.enum(["captain", "member"]) })),
  isCaptain: z.boolean(), isMember: z.boolean(), applications: z.array(teamApplicationSchema), logs: z.array(teamLogSchema),
});
export const myTeamsSchema = z.object({
  teams: z.array(teamSummarySchema), profileComplete: z.boolean(), enabled: z.boolean(),
});
export const teamCompetitionOptionsSchema = z.object({
  items: z.array(z.object({ id: z.string(), title: z.string(), subTracks: z.array(z.string()), maxTeamSize: z.number().int().positive(),
    minTeamSize: z.number().int().positive().optional(), advisorsRequired: z.boolean(), maxAdvisors: z.number().int().nonnegative() })),
  enabled: z.boolean(),
});
export const createTeamSchema = z.object({
  ...registrationDraftSchema.shape,
  competitionId: z.string().min(1, "请选择比赛"), selectedSubTrack: z.string().nullable().optional(),
  name: z.string().trim().min(1, "请输入队伍名称").max(80),
  description: z.string().trim().max(2000), recruitmentText: z.string().trim().max(2000),
  capacity: z.number().int().min(1, "队伍至少 1 人").max(100),
}).strict();
export type TeamSummary = z.infer<typeof teamSummarySchema>;
export type TeamApplication = z.infer<typeof teamApplicationSchema>;
export type TeamDetail = z.infer<typeof teamDetailSchema>;
export function teamSeats(team: TeamSummary) {
  const limit = team.effectiveCapacity ?? team.capacity;
  return { limit, full: team.memberCount >= limit };
}
export function canApplyToTeam({ team, enabled, inWindow, isMember }: TeamDetail) {
  return !isMember && enabled && inWindow && team.status === "recruiting" && !teamSeats(team).full;
}
export function canRegisterTeam({ team, enabled, inWindow, isCaptain, members }: TeamDetail) {
  return isCaptain && enabled && inWindow && (team.status === "recruiting" || team.status === "closed") &&
    members.length >= 2 && members.length <= teamSeats(team).limit;
}
export type MyTeams = z.infer<typeof myTeamsSchema>;
export type TeamCompetitionOption = z.infer<typeof teamCompetitionOptionsSchema>["items"][number];

export const personalTeamApplicationListSchema = z.object({
  items: z.array(teamApplicationSchema), total: z.number().int().nonnegative(), page: z.number().int().positive(),
  pageSize: z.number().int().positive(), enabled: z.boolean(),
});

export const teamNotificationListSchema = z.object({ items: z.array(z.object({
  id: z.string(), teamId: z.string(), applicationId: z.string(), eventType: z.string(),
  status: z.enum(teamApplicationStatuses), version: z.number().int().positive(), createdAt: z.string(), readAt: z.string().nullable(),
})) });

// A fixed display zone keeps Server Component and browser hydration text identical.
export function formatTeamTime(value: string) {
  const instant = new Date(value).getTime();
  return Number.isFinite(instant) ? new Date(instant + 8 * 60 * 60 * 1000).toISOString().slice(0, 16).replace("T", " ") + "（北京时间）" : "时间不可用";
}
