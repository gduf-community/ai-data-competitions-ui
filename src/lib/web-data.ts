import "server-only";
import { cache } from "react";
import { readAPI } from "@/lib/web-api";
import type { PublicCompetitionSummary } from "@/lib/contracts/public-portal";
import type { PublishedNoticeRecord } from "@/lib/contracts/portal";
import {
  awardShowcaseRowSchema,
} from "@/lib/contracts/profiles";
import type {
  PublicHallOfFameEntry,
} from "@/lib/contracts/profiles";
export const getHomepagePortalData = cache(async () => {
  const payload = await readAPI<{ featuredCompetitions: PublicCompetitionSummary[]; awardShowcaseEntries: unknown[]; hallOfFameEntries: PublicHallOfFameEntry[] }>("/api/homepage");
  return { ...payload, awardShowcaseEntries: payload.awardShowcaseEntries.map((row) => awardShowcaseRowSchema.parse(row)) };
});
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
