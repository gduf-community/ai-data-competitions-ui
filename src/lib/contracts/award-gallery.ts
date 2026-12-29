import { z } from "zod";

export const awardImageSourcesSchema = z.array(z.object({
  maxDimension: z.union([z.literal(320), z.literal(960), z.literal(1920)]),
  imageUrl: z.string(),
})).max(3).refine(sources => new Set(sources.map(source => source.maxDimension)).size === sources.length);

/** Public, read-only contracts shared with the Web consumer. No identity or review fields. */
export interface AwardCompetitionSummary {
  competitionId: string;
  competitionTitle: string;
  certificateCount: number;
}
export interface AwardLevelSummary { level: string; certificateCount: number }
export interface AwardYearSummary {
  year: number;
  competitionCount: number;
  certificateCount: number;
  competitions: AwardCompetitionSummary[];
}
export interface AwardYearSummaries {
  totals: { yearCount: number; competitionCount: number; certificateCount: number };
  years: AwardYearSummary[];
}
export interface AwardYearCompetitions extends Omit<AwardYearSummary, "competitions"> {
  competitions: (AwardCompetitionSummary & { levels: AwardLevelSummary[] })[];
}
export interface PublicGalleryCertificate {
  id: string;
  userName: string;
  memberNames: string[];
  competitionTitle: string;
  awardLevel: string | null;
  level: string;
  imageUrl: string;
  imageSources?: { maxDimension: 320 | 960 | 1920; imageUrl: string }[];
}
export interface AwardCompetitionCertificates extends AwardCompetitionSummary {
  year: number;
  levels: AwardLevelSummary[];
  awards: PublicGalleryCertificate[];
  page: { limit: number; nextCursor: string | null; previousCursor: string | null; pageNumber?: number | null; pageCount?: number | null };
}

/** Public per-user award gallery used by the hall-of-fame profile page. */
export interface AwardUserCertificates {
  userId: string;
  userName: string;
  certificateCount: number;
  filteredCertificateCount: number;
  levels: AwardLevelSummary[];
  awards: PublicGalleryCertificate[];
  page: { limit: number; pageNumber: number; pageCount: number };
}

export function parseAwardYear(value: string): number | null {
  return /^[1-9]\d{3}$/.test(value) ? Number(value) : null;
}
export function parseAwardCompetitionId(value: string): string | null {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value.toLowerCase() : null;
}

const award = z.object({
  id: z.uuid(), year: z.number().int().min(1000).max(9999), competitionId: z.uuid(),
  currentTitle: z.string(), competitionTitle: z.string(), level: z.string(), awardLabel: z.string(),
  names: z.array(z.string()),
});
const person = z.object({ id: z.uuid(), userId: z.uuid(), name: z.string(), tag: z.string(),
  college: z.string().nullable(), bio: z.string() });
export const honorSearchResultSchema = z.object({
  total: z.number().int().nonnegative(), items: z.array(z.object({ item: z.union([award, person]) })).max(50),
});
