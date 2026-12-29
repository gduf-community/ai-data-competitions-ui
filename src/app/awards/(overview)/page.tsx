import { honorSearch, type HonorParams } from "@/components/marketing/award-gallery/search";
import { GalleryFrame } from "@/components/marketing/award-gallery/frame";
import { AwardOverview } from "@/components/marketing/award-gallery/overview";
import { listAwardYearSummaries } from "@/lib/data/honors";

export default async function AwardsGalleryPage({ searchParams }: { searchParams: Promise<HonorParams> }) {
  const search = await honorSearch(await searchParams);
  if (search.active) return <GalleryFrame stage={0} title="荣誉搜索" description="全部年份和赛事的公开证书。">{search.panel}</GalleryFrame>;
  return <AwardOverview search={search.panel} data={await listAwardYearSummaries()} />;
}
