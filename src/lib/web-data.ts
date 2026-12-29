import "server-only";
import { cache } from "react";
import { readAPI, readOptionalAPI } from "@/lib/web-api";
import type { ApplicationRecord } from "@/lib/types";
import type { PublicCompetitionSummary } from "@/lib/contracts/public-portal";
import type { ApplicationDetailForReview, ApplicationForEdit, ApplicationAuditLog } from "@/lib/contracts/applications";
import type { PublishedNoticeRecord } from "@/lib/contracts/portal";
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
  MeProfileData,
  TitleInfo,
} from "@/lib/contracts/profiles";
const id = encodeURIComponent;
export const getHomepagePortalData = cache(async () => {
  const payload = await readAPI<{ featuredCompetitions: PublicCompetitionSummary[]; awardShowcaseEntries: unknown[]; hallOfFameEntries: PublicHallOfFameEntry[] }>("/api/homepage");
  return { ...payload, awardShowcaseEntries: payload.awardShowcaseEntries.map((row) => awardShowcaseRowSchema.parse(row)) };
});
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
