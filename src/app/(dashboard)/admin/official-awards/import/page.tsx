import Link from "next/link";
import { redirect } from "next/navigation";

import { OfficialAwardImportWizard } from "@/components/admin/official-awards/import-wizard";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { listOfficialAwardCompetitions } from "@/lib/data/competitions";
import { WebApiError } from "@/lib/web-api";
import { getWebSession } from "@/lib/web-session";

export default async function OfficialAwardImportPage({ searchParams }: {
  searchParams: Promise<{ competitionId?: string | string[] }>;
}) {
  const session = await getWebSession();
  if (!session) return null;
  const capabilities = session.user.capabilities;
  const ids = capabilities?.officialAwardsCompetitionIds;
  const { competitionId } = await searchParams;
  if (capabilities?.canManageOfficialAwards !== true || (ids !== null && (!Array.isArray(ids) || !ids.length))
    || Array.isArray(competitionId) || (competitionId && ids !== null && !ids.includes(competitionId))) {
    redirect("/errors/forbidden");
  }
  let competitions;
  try {
    competitions = await listOfficialAwardCompetitions(ids);
  } catch (error) {
    if (error instanceof WebApiError && error.status === 403) redirect("/errors/forbidden");
    return <div role="alert" className="px-4 lg:px-6">暂时无法读取可导入的赛事，请稍后刷新重试。</div>;
  }
  if (competitionId !== undefined && !competitions.some(item => item.id === competitionId)) redirect("/errors/forbidden");

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 px-3 pb-8 sm:px-4 lg:px-6">
      <PageHeader title="导入官方获奖名单" description="先保存草稿，再核对成员和奖项。未确认的记录不纳入正式名单和统计。"
        actions={<Link href="/admin/official-awards" className="text-sm underline">返回赛事列表</Link>} />
      {competitions.length ? (
        <OfficialAwardImportWizard key={competitionId ?? ""} competitions={competitions} initialCompetitionId={competitionId ?? ""} />
      ) : <EmptyState title="暂无可导入的赛事" description="当前授权范围内没有赛事。" />}
    </div>
  );
}
