import { honorSearch, type HonorParams } from "@/components/marketing/award-gallery/search";
import { GalleryFrame } from "@/components/marketing/award-gallery/frame";
import { notFound } from "next/navigation";
import { AwardYear } from "@/components/marketing/award-gallery/year";
import { parseAwardYear } from "@/lib/contracts/award-gallery";
import { listAwardCompetitionsByYear } from "@/lib/data/honors";

export default async function AwardYearPage({ params, searchParams }: { searchParams: Promise<HonorParams>; params: Promise<{ year: string }> }) {
  const year = parseAwardYear((await params).year);
  if (year === null) notFound();
  const search = await honorSearch(await searchParams, { year });
  if (search.active) return <GalleryFrame stage={1} year={year} title={`${year} 年荣誉搜索`} description="在本年度全部赛事中查找公开证书。">{search.panel}</GalleryFrame>;
  const data = await listAwardCompetitionsByYear(year);
  if (!data) notFound();
  return <AwardYear search={search.panel} data={data} />;
}
