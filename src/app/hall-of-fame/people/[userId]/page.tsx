import { notFound } from "next/navigation";
import { z } from "zod";

import { HallOfFamePersonProfile } from "@/components/marketing/hall-of-fame-person-profile";
import { PortalFooter } from "@/components/marketing/portal-footer";
import { PortalNavbar } from "@/components/marketing/portal-navbar";
import { isHallOfFameHierarchyEnabled } from "@/lib/hall-of-fame";
import { getPublicProfile } from "@/lib/web-data";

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

  return (
    <div className="min-h-screen bg-[#f4f6f6]">
      <PortalNavbar />
      <HallOfFamePersonProfile profile={profile} />
      <PortalFooter separated={false} />
    </div>
  );
}
