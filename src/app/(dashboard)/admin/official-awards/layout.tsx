import { redirect } from "next/navigation";
import { AwardSession } from "@/components/admin/official-awards/award-session";
import { getWebSession } from "@/lib/web-session";

export default async function OfficialAwardsLayout({ children }: { children: React.ReactNode }) {
  const session = await getWebSession();
  if (!session) return null;
  const capabilities = session.user.capabilities;
  const ids = capabilities?.officialAwardsCompetitionIds;
  if (capabilities?.canReadOfficialAwards !== true || (ids !== null && !ids?.length)) redirect("/errors/forbidden");
  return <AwardSession ownerId={session.user.id} competitionIds={ids} canManage={capabilities.canManageOfficialAwards === true}>
    {children}
  </AwardSession>;
}
