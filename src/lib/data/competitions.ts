import "server-only";
import { cache } from "react";
import { z } from "zod";
import { readAPI, readOptionalAPI } from "@/lib/web-api";
import type { Competition, CompetitionStatus } from "@/lib/types";
import type { PublicCompetitionDetail, PublicCompetitionSummary } from "@/lib/contracts/public-portal";
import type { PublicHallOfFameEntry, PublishedExperiencePostByCompetitionRow } from "@/lib/contracts/profiles";
import type { QuestionDetailResponse, QuestionListResponse, QuestionWithAuthor } from "@/lib/contracts/questions";
import type { SearchQuery, SearchResult } from "@/lib/search";

export function searchCompetitions(search: SearchQuery, status: CompetitionStatus | "all", year: number | null) {
  const query = new URLSearchParams({
    search: "1", q: search.q, mode: search.mode, page: String(search.page), pageSize: String(search.pageSize),
  });
  if (status !== "all") query.set("status", status);
  if (year !== null) query.set("year", String(year));
  else query.set("defaultYear", "latest");

  return readAPI<{
    competitions: PublicCompetitionSummary[]; total: number; years: Array<{ year: number; total: number }>;
    resolvedYear: number | null; searchCapabilities?: { regex: boolean };
  }>("/api/competitions?" + query);
}

export async function listOfficialAwardCompetitions(competitionIds: string[] | null) {
  const payload = await readAPI<unknown>("/api/admin/competitions?projection=options");
  const { competitions } = z.object({
    competitions: z.array(z.object({ id: z.uuid(), title: z.string().trim().min(1) })),
  }).parse(payload);
  // 管理台可能还有其他角色授予的赛事，不能把这些选项直接交给浏览器。
  if (competitionIds === null) return competitions;
  const allowed = new Set(competitionIds);
  return competitions.filter(item => allowed.has(item.id));
}

export async function getPublicCompetition(
  competitionId: string,
  options: { trackView?: boolean } = {},
) {
  const suffix = options.trackView === false ? "?trackView=0" : "";
  return (
    await readOptionalAPI<{ competition: PublicCompetitionDetail }>(
      "/api/portal/competitions/" + encodeURIComponent(competitionId) + suffix,
    )
  )?.competition ?? null;
}

export async function listReadableCompetitionPage(limit: number, offset: number) {
  return readAPI<{ competitions: PublicCompetitionSummary[]; total: number }>(
    `/api/competitions?limit=${limit}&offset=${offset}`,
  );
}

export async function getRegistrationCompetition(competitionId: string) {
  return (await readOptionalAPI<{ competition: Competition & { teamRegistration: "required" | "closed" | "manual" } }>(
    "/api/competitions/" + encodeURIComponent(competitionId),
  ))?.competition ?? null;
}

export async function listScheduleCompetitions() {
  const { competitions } = await readAPI<{ competitions: Pick<Competition, "id" | "title" | "timeline">[] }>(
    "/api/admin/competitions?projection=schedule",
  );
  return competitions;
}

export const getCompetitionShowcase = cache((competitionId: string) =>
  readAPI<{ posts: PublishedExperiencePostByCompetitionRow[]; entries: PublicHallOfFameEntry[] }>(
    "/api/competitions/" + encodeURIComponent(competitionId) + "/showcase",
  ),
);

export async function getQuestionSummaryByCompetition(competitionId: string, limit: number) {
  const { questions } = await readAPI<{ questions: QuestionWithAuthor[] }>(
    "/api/questions?competitionId=" + encodeURIComponent(competitionId) + "&pageSize=" + limit,
  );
  return questions;
}

export async function listQuestionPage(competitionId: string, query: SearchQuery, status?: "open" | "closed") {
  const params = new URLSearchParams({ search: "1", competitionId, q: query.q, mode: query.mode, page: String(query.page), pageSize: String(query.pageSize) });
  if (status) params.set("status", status);
  return readAPI<QuestionListResponse & SearchResult<QuestionWithAuthor>>("/api/questions?" + params);
}

export async function getQuestionDetail(competitionId: string, questionId: string, options: {
  answerPage?: number; commentPage?: number; commentAnswerId?: string; commentParentId?: string;
} = {}) {
  const params = new URLSearchParams({ competitionId, paged: "1" });
  for (const [key, value] of Object.entries(options)) if (value !== undefined) params.set(key, String(value));
  return readOptionalAPI<QuestionDetailResponse>("/api/questions/" + encodeURIComponent(questionId) + "?" + params);
}
