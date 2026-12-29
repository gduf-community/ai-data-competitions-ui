import "server-only";
import { readAPI } from "@/lib/web-api";
import type { PublishedNoticeRecord } from "@/lib/contracts/portal";
import type { PublicCompetitionSummary } from "@/lib/contracts/public-portal";
import { awardShowcaseRowSchema, type PublicHallOfFameEntry } from "@/lib/contracts/profiles";

export async function getHomepagePortalData() {
  const payload = await readAPI<{
    featuredCompetitions: PublicCompetitionSummary[];
    awardShowcaseEntries: unknown[];
    hallOfFameEntries: PublicHallOfFameEntry[];
  }>("/api/homepage");
  return { ...payload, awardShowcaseEntries: payload.awardShowcaseEntries.map(row => awardShowcaseRowSchema.parse(row)) };
}

type PublishedNoticePage = {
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
