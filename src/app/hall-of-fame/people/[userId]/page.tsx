import { notFound } from "next/navigation";
import { z } from "zod";

import { HallOfFamePersonProfile } from "@/components/marketing/hall-of-fame-person-profile";
import { isHallOfFameHierarchyEnabled } from "@/lib/hall-of-fame";
import { getPublicProfile } from "@/lib/data/profiles";

export const dynamic = "force-dynamic";

export default async function HallOfFamePersonPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  if (!isHallOfFameHierarchyEnabled()) notFound();
  const parsed = z.uuid().safeParse((await params).userId);
  if (!parsed.success) notFound();
  const profile = await getPublicProfile(parsed.data);
  if (!profile?.hallOfFame.level) notFound();

  return <HallOfFamePersonProfile profile={profile} />;
}
