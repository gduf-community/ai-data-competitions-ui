import "server-only";
import { cache } from "react";
import { readAPI, readOptionalAPI } from "@/lib/web-api";
import type { Competition, ApplicationRecord, ClubContentType } from "@/lib/types";
import type { PublicCompetitionDetail, PublicCompetitionSummary } from "@/lib/contracts/public-portal";
import type { ApplicationDetailForReview, ApplicationForEdit, ApplicationAuditLog } from "@/lib/contracts/applications";
import type { QuestionWithAuthor } from "@/lib/contracts/questions";
import type { PublishedNoticeRecord } from "@/lib/contracts/portal";
import type { PublicClubContent, ClubContentSummaryRow, ClubContactRow } from "@/lib/contracts/clubs";
import {
  awardGalleryRowSchema,
  awardShowcaseRowSchema,
  meHallOfFameEntrySchema,
  myAwardRowSchema,
  publicAwardDetailSchema,
  publicHallOfFameLevelDetailSchema,
  publicHallOfFameNamesOverviewSchema,
  publicProfileSchema,
} from "@/lib/contracts/profiles";
import { awardYearSummariesSchema, awardYearCompetitionsSchema, awardCompetitionCertificatesSchema, awardUserCertificatesSchema } from "@/lib/award-gallery";
import { deriveReadableExcerpt } from "@/lib/public-readable";
import type { HallOfFameLevel } from "@/lib/hall-of-fame";
import type {
  PublicHallOfFameEntry,
  PublicExperiencePost,
  ExperiencePostRow,
  PublishedExperiencePostByCompetitionRow,
  MeProfileData,
  TitleInfo,
} from "@/lib/contracts/profiles";
const id = encodeURIComponent;
export const getHomepagePortalData = cache(async () => {
  const payload = await readAPI<{ featuredCompetitions: PublicCompetitionSummary[]; awardShowcaseEntries: unknown[]; hallOfFameEntries: PublicHallOfFameEntry[] }>("/api/homepage");
  return { ...payload, awardShowcaseEntries: payload.awardShowcaseEntries.map((row) => awardShowcaseRowSchema.parse(row)) };
});
export async function getPublicCompetition(
  competitionId: string,
  options: { trackView?: boolean } = {},
) {
  const suffix = options.trackView === false ? "?trackView=0" : "";
  return (
    await readOptionalAPI<{ competition: PublicCompetitionDetail }>(
      "/api/portal/competitions/" + id(competitionId) + suffix,
    )
  )?.competition ?? null;
}
export async function listReadableCompetitionPage(limit: number, offset: number) {
  return readAPI<{ competitions: PublicCompetitionSummary[]; total: number }>(
    `/api/competitions?limit=${limit}&offset=${offset}`,
  );
}
export async function getCompetitionById(competitionId: string) {
  return (await readOptionalAPI<{ competition: Competition & { teamRegistration: "required" | "closed" | "manual" } }>(
    "/api/competitions/" + id(competitionId),
  ))?.competition ?? null;
}
const applicationRead = cache((applicationId: string) => readOptionalAPI<{application: ApplicationDetailForReview; logs: ApplicationAuditLog[]; editData: ApplicationForEdit | null}>("/api/me/applications/" + id(applicationId)));
export async function getApplicationDetailForUser(applicationId: string) { return (await applicationRead(applicationId))?.application ?? null; }
export async function listRegistrationAuditLogsByApplicationIds(ids: string[]) { return (await Promise.all(ids.map(applicationRead))).flatMap(data => data?.logs ?? []); }
export async function getApplicationForEdit(applicationId: string) { return (await applicationRead(applicationId))?.editData ?? null; }
export async function listApplicationsVisibleToUser() { return (await readAPI<{applications: ApplicationRecord[]}>("/api/me/applications")).applications; }
const profileRead = cache(() => readAPI<{data: MeProfileData; titles: TitleInfo[]}>("/api/me/profile"));
export async function getMeProfile() { return (await profileRead()).data; }
export async function resolveUserTitles() { return (await profileRead()).titles; }
export async function listMyAwards() { return (await readAPI<{awards: unknown[]}>("/api/me/award-certificates")).awards.map((row) => myAwardRowSchema.parse(row)); }
type Wire<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K] };
function experience(row: Wire<ExperiencePostRow>): ExperiencePostRow { return {...row, createdAt: new Date(row.createdAt), updatedAt: new Date(row.updatedAt), publishedAt: row.publishedAt ? new Date(row.publishedAt) : null}; }
export async function listMyExperiencePosts() { return (await readAPI<{data: Wire<import("@/lib/contracts/profiles").ExperiencePostSummaryRow>[]}>("/api/me/experience-posts")).data.map(row => ({...row, createdAt: new Date(row.createdAt), updatedAt: new Date(row.updatedAt), publishedAt: row.publishedAt ? new Date(row.publishedAt) : null})); }
export async function getMyExperiencePost(postId: string) { const payload = await readOptionalAPI<{data: Wire<ExperiencePostRow>}>("/api/me/experience-posts/" + id(postId)); return payload ? experience(payload.data) : null; }
export async function getForUser() {
  const payload = await readAPI<{ entry: unknown | null }>("/api/me/hall-of-fame");
  return payload.entry ? meHallOfFameEntrySchema.parse(payload.entry) : null;
}
export async function getHallOfFameEntries() { return (await readAPI<{entries: PublicHallOfFameEntry[]}>("/api/hall-of-fame")).entries; }
export async function getHallOfFameNamesOverview() {
  return publicHallOfFameNamesOverviewSchema.parse(
    await readAPI("/api/hall-of-fame?view=names"),
  );
}
export async function getHallOfFameLevelDetail(level: HallOfFameLevel) {
  const payload = await readOptionalAPI(`/api/hall-of-fame?view=level&level=${level}`);
  if (!payload) return null;
  const data = publicHallOfFameLevelDetailSchema.parse(payload);
  if (data.level !== level) throw new Error("Invalid hall-of-fame level response");
  return data;
}
export async function getPublicProfile(userId: string) {
  const payload = await readOptionalAPI<{ profile: unknown }>("/api/profiles/" + id(userId));
  if (!payload?.profile) return null;
  const profile = publicProfileSchema.parse(payload.profile);
  return {
    ...profile,
    experiencePosts: profile.experiencePosts.map((post) => ({
      ...post,
      excerpt: deriveReadableExcerpt(post.content, post.excerpt),
    })),
  };
}
export async function getPublishedExperiencePost(userId: string, postId: string) { return (await readOptionalAPI<{post: PublicExperiencePost}>("/api/profiles/" + id(userId) + "/experiences/" + id(postId)))?.post ?? null; }
export async function listApprovedAwardsForGallery() { return (await readAPI<{awards: unknown[]}>("/api/awards")).awards.map((row) => awardGalleryRowSchema.parse(row)); }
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
export async function listAwardsByCompetition(year: number, competitionId: string, options: { cursor?: string; page?: number; levels?: string[]; excludeLevels?: string[] } = {}) {
  const params = new URLSearchParams();
  if (options.cursor !== undefined) params.set("cursor", options.cursor);
  else if (options.page !== undefined) params.set("page", String(options.page));
  for (const level of options.levels ?? []) params.append("levels", level);
  for (const level of options.excludeLevels ?? []) params.append("excludeLevels", level);
  const payload = await readOptionalAPI(`/api/awards/years/${year}/${id(competitionId)}${params.size ? `?${params}` : ""}`);
  if (!payload) return null;
  const data = awardCompetitionCertificatesSchema.parse(payload);
  if (data.year !== year || data.competitionId !== competitionId) throw new Error("Invalid award competition response");
  return data;
}
export async function listAwardsForUser(userId: string, options: { page?: number; limit?: number; levels?: string[]; excludeLevels?: string[] } = {}) {
  const params = new URLSearchParams();
  if (options.page !== undefined) params.set("page", String(options.page));
  if (options.limit !== undefined) params.set("limit", String(options.limit));
  for (const level of options.levels ?? []) params.append("levels", level);
  for (const level of options.excludeLevels ?? []) params.append("excludeLevels", level);
  const payload = await readOptionalAPI(`/api/profiles/${id(userId)}/awards${params.size ? `?${params}` : ""}`);
  if (!payload) return null;
  const data = awardUserCertificatesSchema.parse(payload);
  if (data.userId !== userId) throw new Error("Invalid user award response");
  return data;
}
export async function getVisibleAwardById(awardId: string) { const payload = await readOptionalAPI<{award: unknown}>("/api/awards/" + id(awardId)); return payload ? publicAwardDetailSchema.parse(payload.award) : null; }
export type PublishedNoticePage = {
  notices: PublishedNoticeRecord[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
};

export async function listPublishedNoticePage(limit: number, offset = 0) {
  return readAPI<PublishedNoticePage>(
    `/api/notices/published?limit=${limit}&offset=${offset}`,
  );
}

export async function listPublishedNotices(limit: number) {
  return (await listPublishedNoticePage(limit)).notices;
}
export const getCompetitionShowcase = cache((competitionId: string) => readAPI<{posts: PublishedExperiencePostByCompetitionRow[]; entries: PublicHallOfFameEntry[]}>("/api/competitions/" + id(competitionId) + "/showcase"));
export async function listPublishedPostsByCompetition(competitionId: string, limit: number) { return (await getCompetitionShowcase(competitionId)).posts.slice(0, limit); }
export async function getQuestionSummaryByCompetition(competitionId: string, limit: number) { return (await readAPI<{questions: QuestionWithAuthor[]}>("/api/questions?competitionId=" + id(competitionId) + "&pageSize=" + limit)).questions; }
export async function getClubContacts(slug: string): Promise<Pick<ClubContactRow, "contactType" | "label" | "value">[]> { return (await readAPI<{data: {contacts: Pick<ClubContactRow, "contactType" | "label" | "value">[]}}>("/api/clubs/" + id(slug))).data.contacts; }
function clubDates<T extends ClubContentSummaryRow>(row: Wire<T>): T {
  const value = {...row} as unknown as T;
  for (const field of ["recruitmentStartAt", "recruitmentEndAt", "eventStartAt", "eventEndAt", "publishedAt", "createdAt", "updatedAt"] as const) {
    Object.assign(value, {[field]: row[field] ? new Date(String(row[field])) : null});
  }
  return value;
}
export async function listPublishedClubContents(slug: string, type: ClubContentType, limit: number) { return (await readAPI<{data: Wire<ClubContentSummaryRow>[]}>("/api/clubs/" + id(slug) + "/contents?type=" + type + "&limit=" + limit)).data.map(clubDates); }
export async function getClubContentPage(slug: string, type: ClubContentType, limit: number, offset: number) {
  const result = await readAPI<{
    data: Wire<ClubContentSummaryRow>[]; counts: Record<ClubContentType, number>;
    contacts: Pick<ClubContactRow, "contactType" | "label" | "value">[];
    pagination: { total: number; limit: number; offset: number };
  }>(`/api/clubs/${id(slug)}/contents?overview=1&type=${type}&limit=${limit}&offset=${offset}`);
  return { ...result, data: result.data.map(clubDates) };
}
export async function getPublishedClubContentById(contentId: string, slug: string) { const payload = await readOptionalAPI<{data: Wire<PublicClubContent>}>("/api/clubs/" + id(slug) + "/contents/" + id(contentId)); return payload ? clubDates<PublicClubContent>(payload.data) : null; }

export async function listQuestionPage(competitionId: string, query: import("@/lib/search").SearchQuery, status?: "open" | "closed") {
  const params = new URLSearchParams({ search: "1", competitionId, q: query.q, mode: query.mode, page: String(query.page), pageSize: String(query.pageSize) });
  if (status) params.set("status", status);
  return readAPI<import("@/lib/contracts/questions").QuestionListResponse & import("@/lib/search").SearchResult<import("@/lib/contracts/questions").QuestionWithAuthor>>("/api/questions?" + params);
}
export async function getQuestionDetail(competitionId: string, questionId: string, options: {
  answerPage?: number; commentPage?: number; commentAnswerId?: string; commentParentId?: string;
} = {}) {
  const params = new URLSearchParams({ competitionId, paged: "1" });
  for (const [key, value] of Object.entries(options)) if (value !== undefined) params.set(key, String(value));
  return readOptionalAPI<import("@/lib/contracts/questions").QuestionDetailResponse>("/api/questions/" + id(questionId) + "?" + params);
}

export const getManagedClubs = cache(async () => (await readAPI<{data: {slug: string; name: string; shortName: string; canManageContent: boolean}[]}>("/api/admin/clubs")).data.filter(club => club.canManageContent));
function managedContent(row: Wire<import("@/lib/contracts/clubs").ClubContentRow>) {
  return {...clubDates(row), reviewedAt: row.reviewedAt ? new Date(row.reviewedAt) : null, archivedAt: row.archivedAt ? new Date(row.archivedAt) : null};
}
export async function listManagedClubContents(slug: string) { return (await readAPI<{data: Wire<import("@/lib/contracts/clubs").ManagedClubContentSummary>[]}>("/api/admin/clubs/" + id(slug) + "/contents")).data.map(clubDates); }
export async function getManagedClubContent(slug: string, contentId: string) { const result = await readOptionalAPI<{data: Wire<import("@/lib/contracts/clubs").ClubContentRow>; canEdit: boolean}>("/api/admin/clubs/" + id(slug) + "/contents/" + id(contentId)); return result ? {...result, data: managedContent(result.data)} : null; }
export async function getAdminClubContacts(slug: string) { return (await readAPI<{data: ClubContactRow[]}>("/api/admin/clubs/" + id(slug) + "/contacts")).data; }
export async function listClubAdmins(slug: string) { return (await readAPI<{data: Wire<import("@/lib/contracts/clubs").ClubAdminRow>[]}>("/api/admin/clubs/" + id(slug) + "/admins")).data.map(row => ({...row, createdAt: new Date(row.createdAt)})); }
export async function listCompetitions() { return (await readAPI<{competitions: Pick<Competition, "id" | "title" | "timeline">[]}>("/api/admin/competitions?projection=schedule")).competitions; }
