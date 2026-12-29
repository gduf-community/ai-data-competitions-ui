import { redirect } from "next/navigation";

import { AwardReport } from "@/components/admin/official-awards/report-view";
import { listOfficialAwardCompetitions } from "@/lib/data/competitions";
import type { ReportTarget } from "@/lib/official-awards/report-query";
import { WebApiError } from "@/lib/web-api";
import { getWebSession } from "@/lib/web-session";

export async function AdminAwardReport({ target }: { target: Exclude<ReportTarget, { kind: "me" }> }) {
  const session = await getWebSession();
  if (!session) return null;
  const capabilities = session.user.capabilities;
  const ids = capabilities?.officialAwardsCompetitionIds;
  if (capabilities?.canReadOfficialAwards !== true || (ids !== null && (!Array.isArray(ids) || !ids.length))) {
    redirect("/errors/forbidden");
  }

  let competitions;
  try {
    competitions = await listOfficialAwardCompetitions(ids);
  } catch (error) {
    if (error instanceof WebApiError && error.status === 403) redirect("/errors/forbidden");
    return <p role="alert" className="px-4">授权赛事加载失败，请刷新页面后重试。</p>;
  }
  return <div className="min-w-0 px-3 pb-8 sm:px-4 lg:px-6">
    <AwardReport target={target} ownerId={session.user.id} competitions={competitions} />
  </div>;
}
