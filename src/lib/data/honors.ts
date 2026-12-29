import "server-only";
import { readAPI, readOptionalAPI } from "@/lib/web-api";
import { serializeSearchQuery, type SearchQuery } from "@/lib/search";
import { honorSearchResultSchema } from "@/lib/contracts/award-gallery";
import {
  meHallOfFameEntrySchema, myAwardRowSchema, publicAwardDetailSchema,
  publicHallOfFameLevelDetailSchema, type PublicHallOfFameEntry,
} from "@/lib/contracts/profiles";
import type { HallOfFameLevel } from "@/lib/hall-of-fame";
import {
  awardYearSummariesSchema, awardYearCompetitionsSchema,
  awardCompetitionCertificatesSchema, awardUserCertificatesSchema,
} from "@/lib/award-gallery";

export async function searchHonors(
  query: SearchQuery,
  filters: URLSearchParams,
  scope: { year?: number; competition?: string; hall?: boolean },
) {
  const request = serializeSearchQuery(query, filters);
  request.set("search", "1");
  if (scope.year) request.set("year", String(scope.year));
  if (scope.competition) request.set("competitionId", scope.competition);
  const endpoint = scope.hall ? "/api/hall-of-fame" : "/api/awards";
  const data = honorSearchResultSchema.parse(await readAPI(endpoint + "?" + request));
  if (data.items.length > query.pageSize || data.items.some(({ item }) => scope.hall
    ? !("name" in item) : !("names" in item) || (scope.year && scope.year !== item.year)
      || (scope.competition && scope.competition !== item.competitionId))) throw new Error("Invalid search scope");
  return data;
}

export async function listMyAwards() {
  const { awards } = await readAPI<{ awards: unknown[] }>("/api/me/award-certificates");
  return awards.map(row => myAwardRowSchema.parse(row));
}

export async function getMyHallOfFameEntry() {
  const payload = await readAPI<{ entry: unknown | null }>("/api/me/hall-of-fame");
  return payload.entry ? meHallOfFameEntrySchema.parse(payload.entry) : null;
}

export async function getHallOfFameEntries() {
  const { entries } = await readAPI<{ entries: PublicHallOfFameEntry[] }>("/api/hall-of-fame");
  return entries;
}

export async function getHallOfFameLevelDetail(level: HallOfFameLevel) {
  const payload = await readOptionalAPI(`/api/hall-of-fame?view=level&level=${level}`);
  if (!payload) return null;
  const data = publicHallOfFameLevelDetailSchema.parse(payload);
  if (data.level !== level) throw new Error("Invalid hall-of-fame level response");
  return data;
}

export async function listAwardYearSummaries() {
  return awardYearSummariesSchema.parse(await readAPI("/api/awards/years"));
}

export async function listAwardCompetitionsByYear(year: number) {
  const payload = await readOptionalAPI(`/api/awards/years/${year}`);
  if (!payload) return null;
  const data = awardYearCompetitionsSchema.parse(payload);
  if (data.year !== year) throw new Error("Invalid award year response");
  return data;
}

type AwardFilters = { levels?: string[]; excludeLevels?: string[] };

function awardQuery(params: URLSearchParams, filters: AwardFilters) {
  for (const level of filters.levels ?? []) params.append("levels", level);
  for (const level of filters.excludeLevels ?? []) params.append("excludeLevels", level);
  return params.size ? `?${params}` : "";
}

export async function listAwardsByCompetition(year: number, competitionId: string, options: { cursor?: string; page?: number } & AwardFilters = {}) {
  const params = new URLSearchParams();
  if (options.cursor !== undefined) params.set("cursor", options.cursor);
  else if (options.page !== undefined) params.set("page", String(options.page));
  const payload = await readOptionalAPI(`/api/awards/years/${year}/${encodeURIComponent(competitionId)}${awardQuery(params, options)}`);
  if (!payload) return null;
  const data = awardCompetitionCertificatesSchema.parse(payload);
  if (data.year !== year || data.competitionId !== competitionId) throw new Error("Invalid award competition response");
  return data;
}

export async function listAwardsForUser(userId: string, options: { page?: number; limit?: number } & AwardFilters = {}) {
  const params = new URLSearchParams();
  if (options.page !== undefined) params.set("page", String(options.page));
  if (options.limit !== undefined) params.set("limit", String(options.limit));
  const payload = await readOptionalAPI(`/api/profiles/${encodeURIComponent(userId)}/awards${awardQuery(params, options)}`);
  if (!payload) return null;
  const data = awardUserCertificatesSchema.parse(payload);
  if (data.userId !== userId) throw new Error("Invalid user award response");
  return data;
}

export async function getVisibleAwardById(awardId: string) {
  const payload = await readOptionalAPI<{ award: unknown }>("/api/awards/" + encodeURIComponent(awardId));
  return payload ? publicAwardDetailSchema.parse(payload.award) : null;
}
