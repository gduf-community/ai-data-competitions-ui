import { z } from "zod";

import { AWARD_LEVEL_CODES, type ExportFormat } from "@/lib/contracts/official-awards";

export const reportDimensions = { college: "学院", major: "专业", grade: "年级", person: "个人", year: "获奖年" };
export const summaryPath = "/admin/official-awards/summary";
export const mePath = "/me/official-awards";
export type ReportTarget = { kind: "summary" } | { kind: "person"; personId: string } | { kind: "me" };

const dimension = z.enum(Object.keys(reportDimensions) as (keyof typeof reportDimensions)[]);
const page = z.number().int().min(1).max(100000);
const pageSize = z.number().int().min(1).max(100);
const digits = z.string().regex(/^\d+$/).transform(Number);
const querySchema = z.strictObject({
  dimension: dimension.optional(), competitionId: z.uuid().optional(),
  awardYear: digits.pipe(z.number().min(1950).max(2200)).optional(),
  levelCode: z.enum(AWARD_LEVEL_CODES).optional(), subTrack: z.string().max(120).optional(),
  q: z.string().max(100).optional(), college: z.string().max(120).optional(),
  major: z.string().max(120).optional(), grade: z.string().max(64).optional(),
  page: digits.pipe(page).default(1), pageSize: digits.pipe(pageSize).default(50),
});
export type ReportQuery = z.infer<typeof querySchema>;

// Never forward arbitrary URL parameters (especially identity selectors) to personal reads or downloads.
export function parseReportQuery(kind: ReportTarget["kind"], search: string) {
  const params = new URLSearchParams(search);
  if ([...params.keys()].some(key => params.getAll(key).length !== 1)) return null;
  if (kind !== "summary" && params.has("dimension")) return null;
  if (kind === "summary" && !params.has("dimension")) params.set("dimension", "college");
  const query = querySchema.safeParse(Object.fromEntries(params));
  return query.success ? query.data : null;
}

export function reportSearch(query: ReportQuery, download?: { format: ExportFormat; datasetVersion: string }) {
  const { page, pageSize, ...filters } = query;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) params.set(key, String(value));
  }
  if (download) {
    params.set("format", download.format);
    params.set("expectedVersion", download.datasetVersion);
  } else {
    if (page !== 1) params.set("page", String(page));
    if (pageSize !== 50) params.set("pageSize", String(pageSize));
  }
  return params.size ? "?" + params : "";
}

const count = z.number().int().nonnegative();
const totals = z.strictObject({ awardCount: count, memberCount: count, verifiedPersonCount: count, unverifiedMemberCount: count });
const text = z.string().nullable();
const base = z.strictObject({ page, pageSize, total: count, totals, datasetVersion: z.string().regex(/^[0-9a-f]{32}$/) });
const summary = base.extend({
  dimension, items: z.array(totals.extend({ key: z.array(text), label: z.string() })).max(100),
});
const details = base.extend({
  personId: z.uuid().nullable(),
  items: z.array(z.strictObject({
    awardId: z.uuid(), competitionId: z.uuid(), competitionTitle: z.string(), version: z.number().int().positive(),
    awardYear: z.number().int().nullable(), awardDate: text, subTrack: text, awardKind: z.enum(["individual", "team"]),
    teamName: text, awardTitle: text, levelCode: z.enum(AWARD_LEVEL_CODES), memberId: z.uuid(),
    displayName: z.string(), college: text, major: text, grade: text,
  })).max(100),
});
export type ReportSummary = z.infer<typeof summary>;
export type ReportDetails = z.infer<typeof details>;

export function parseAwardReport(raw: unknown, target: ReportTarget, query: ReportQuery) {
  const parsed = (target.kind === "summary" ? summary : details).safeParse(raw);
  const data = parsed.data;
  if (!data || data.page !== query.page || data.pageSize !== query.pageSize ||
    data.items.length !== Math.min(data.pageSize, Math.max(0, data.total - (data.page - 1) * data.pageSize))) {
    throw new Error("获奖数据格式或分页不一致，请刷新后重试。");
  }
  if ("dimension" in data) {
    if (data.dimension !== query.dimension || data.items.some(row =>
      row.key.length !== (data.dimension === "major" ? 2 : 1) ||
      (data.dimension === "person" && row.key[0] !== null && (!z.uuid().safeParse(row.key[0]).success || row.verifiedPersonCount !== 1))
    )) throw new Error("获奖分组与筛选不一致，请刷新后重试。");
  } else if ((target.kind === "person" && data.personId !== target.personId) ||
    data.total !== data.totals.memberCount || data.totals.unverifiedMemberCount !== 0 ||
    data.totals.verifiedPersonCount !== (data.total ? 1 : 0) || (data.total > 0 && !data.personId) ||
    data.items.some(row => query.competitionId && row.competitionId !== query.competitionId)) {
    throw new Error("获奖记录与当前查看范围不一致，请刷新后重试。");
  }
  return data;
}

export function groupHref(query: ReportQuery, row: ReportSummary["items"][number]) {
  const [value, major] = row.key;
  const next: ReportQuery = { ...query, page: 1, dimension: "person" };
  switch (query.dimension) {
    case "person":
      if (!value) return null;
      return "/admin/official-awards/persons/" + value + reportSearch({ ...next, dimension: undefined });
    case "year":
      if (!value) return null; // API only accepts numeric year filters.
      next.awardYear = Number(value);
      break;
    case "major":
      next.college = value ?? "unknown";
      next.major = major ?? "unknown";
      break;
    case "college":
    case "grade":
      next[query.dimension] = value ?? "unknown";
      break;
  }
  return summaryPath + reportSearch(next);
}
