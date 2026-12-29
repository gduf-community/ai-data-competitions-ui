import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ResolutionWorkbench } from "@/components/admin/official-awards/resolution-workbench";
import { getWebSession } from "@/lib/web-session";

export default async function OfficialAwardResolutionPage({ params }: { params: Promise<{ batchId: string }> }) {
  const session = await getWebSession();
  if (!session) return null;
  const capabilities = session.user.capabilities;
  const ids = capabilities?.officialAwardsCompetitionIds;
  if (capabilities?.canManageOfficialAwards !== true || (ids !== null && !ids?.length)) redirect("/errors/forbidden");
  const { batchId } = await params;
  if (!z.uuid().safeParse(batchId).success) notFound();
  // 批次所属赛事由 API 查库后按当前授权核对，不能信任客户端提供的赛事参数。
  return <ResolutionWorkbench key={batchId} batchId={batchId} />;
}
