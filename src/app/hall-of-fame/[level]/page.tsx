import { notFound, redirect } from "next/navigation";

import {
  getHallOfFameLevelHref,
  isHallOfFameHierarchyEnabled,
  parseHallOfFameLevelSegment,
} from "@/lib/hall-of-fame";

export default async function HallOfFameLevelPage({
  params,
}: {
  params: Promise<{ level: string }>;
}) {
  if (!isHallOfFameHierarchyEnabled()) notFound();
  const level = parseHallOfFameLevelSegment((await params).level);
  if (level === null) notFound();
  redirect(getHallOfFameLevelHref(level));
}
