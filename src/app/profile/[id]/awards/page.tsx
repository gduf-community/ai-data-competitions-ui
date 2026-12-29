import { notFound } from "next/navigation";

import { UserAwardGallery } from "@/components/marketing/award-gallery/user";
import { parseAwardLevelFilters, parseAwardPageNumber } from "@/lib/award-gallery";
import { listAwardsForUser } from "@/lib/data/honors";

export default async function ProfileAwardsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    page?: string | string[];
    levels?: string | string[];
    excludeLevels?: string | string[];
  }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const page = parseAwardPageNumber(query.page);
  const levels = parseAwardLevelFilters(query.levels);
  const excludeLevels = parseAwardLevelFilters(query.excludeLevels);
  if (page === null || levels === null || excludeLevels === null || (levels && excludeLevels)) {
    notFound();
  }
  const data = await listAwardsForUser(id, {
    page: page ?? 1,
    levels,
    excludeLevels,
  });
  if (!data) notFound();
  if (data.page.pageNumber > data.page.pageCount) notFound();
  return (
    <UserAwardGallery
      data={data}
      selectedLevels={levels}
      excludedLevels={excludeLevels}
    />
  );
}
