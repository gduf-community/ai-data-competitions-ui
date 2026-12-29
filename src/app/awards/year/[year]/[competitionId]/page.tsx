import { honorSearch, type HonorParams } from "@/components/marketing/award-gallery/search";
import { GalleryFrame } from "@/components/marketing/award-gallery/frame";
import { notFound } from "next/navigation";
import { AwardCompetition } from "@/components/marketing/award-gallery/competition";
import { awardCursorPattern, parseAwardLevelFilters, parseAwardPageNumber } from "@/lib/award-gallery";
import { parseAwardYear, parseAwardCompetitionId } from "@/lib/contracts/award-gallery";
import { listAwardsByCompetition } from "@/lib/data/honors";
import { WebApiError } from "@/lib/web-api";

export default async function AwardCompetitionPage({ params, searchParams }: {
  params: Promise<{ year: string; competitionId: string }>;
  searchParams: Promise<HonorParams>;
}) {
  const input = await params;
  const year = parseAwardYear(input.year);
  const competitionId = parseAwardCompetitionId(input.competitionId);
  const query = await searchParams;
  const cursor = query.cursor;
  const requestedPage = parseAwardPageNumber(query.page);
  const levels = parseAwardLevelFilters(query.levels);
  const excludeLevels = parseAwardLevelFilters(query.excludeLevels);
  if (year === null || competitionId === null || Array.isArray(cursor) || requestedPage === null ||
    levels === null || excludeLevels === null || (levels && excludeLevels) ||
    (cursor !== undefined && !awardCursorPattern.test(cursor)) || (cursor !== undefined && requestedPage !== undefined)) notFound();
  const search = await honorSearch(query, { year, competition: competitionId });
  if (search.active) return <GalleryFrame stage={2} year={year} title={`${year} 年赛事证书搜索`} description="仅在当前赛事与年度中查找公开证书。">{search.panel}</GalleryFrame>;
  // Numbered navigation is the default; legacy cursor links keep working.
  const page = cursor === undefined ? requestedPage ?? 1 : undefined;
  const data = await listAwardsByCompetition(year, competitionId, { cursor, page, levels, excludeLevels }).catch((error: unknown) => {
    if (error instanceof WebApiError && error.status === 400) notFound();
    throw error;
  });
  if (!data) notFound();
  if (page !== undefined && data.page.pageCount != null && page > data.page.pageCount) notFound();
  return <AwardCompetition search={search.panel} data={data} selectedLevels={levels} excludedLevels={excludeLevels} />;
}
