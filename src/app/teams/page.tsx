import Link from "next/link";
import { ListPagination } from "@/components/shared/list-pagination";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { TeamCard } from "@/components/teams/team-card";
import { readAPI, WebApiError } from "@/lib/web-api";
import { teamListSchema, teamCompetitionOptionsSchema } from "@/lib/contracts/teams";

export const dynamic = "force-dynamic";
export default async function TeamsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  const errorHeader = <PageHeader eyebrow="Teams" title="队伍广场" />;
  for (const key of ["competitionId", "selectedSubTrack", "page"]) {
    const value = params[key];
    if (Array.isArray(value)) return <div role="alert" className="space-y-4">
      {errorHeader}
      <p>筛选参数重复。<Button asChild variant="link"><Link href="/teams">重置筛选</Link></Button></p>
    </div>;
    if (value) query.set(key, value);
  }
  let result, options;
  try {
    const [list, choices] = await Promise.all([readAPI("/api/teams?" + query), readAPI("/api/teams/competition-options")]);
    result = teamListSchema.parse(list); options = teamCompetitionOptionsSchema.parse(choices);
  } catch (error) {
    if (!(error instanceof WebApiError)) throw error;
    return <div className="space-y-4" role="alert">
      {errorHeader}
      <p>{error.status === 422 ? "筛选条件无效，请重新选择。" : error.publicMessage}</p>
      <Button asChild><Link href={"/teams?" + query}>重试读取</Link></Button>
      <Button asChild variant="link"><Link href="/teams">重置筛选</Link></Button>
    </div>;
  }
  const competition = options.items.find(item => item.id === query.get("competitionId"));
  const href = (page: number) => { const next = new URLSearchParams(query); next.set("page", String(page)); return "/teams?" + next; };
  return <div className="space-y-8">
    <PageHeader
      eyebrow="Teams"
      title="队伍广场"
      description="这里只展示正在招募且有空位的队伍。队长通过申请后，你就成为正式成员。"
      actions={<Button asChild className="min-h-11"><Link href="/me/teams">我的队伍 / 创建队伍</Link></Button>}
    />
    {!result.enabled && <Card role="status" className="p-4">组队暂未开放，已加入的队伍可在「我的队伍」中查看。</Card>}
    <Card asChild className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]">
      <form method="GET" action="/teams">
        <label className="grid min-w-0 gap-2 text-sm">比赛
          <NativeSelect name="competitionId" defaultValue={query.get("competitionId") ?? ""} className="min-h-11">
            <option value="">全部比赛</option>
            {options.items.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </NativeSelect>
        </label>
        <label className="grid min-w-0 gap-2 text-sm">子赛道
          <Input name="selectedSubTrack" defaultValue={query.get("selectedSubTrack") ?? ""} list="team-subtracks" placeholder="选择或输入子赛道" className="min-h-11" />
        </label>
        <datalist id="team-subtracks">{(competition?.subTracks ?? []).map(track => <option key={track} value={track} />)}</datalist>
        <Button className="min-h-11 self-end" type="submit">筛选队伍</Button>
      </form>
    </Card>
    {result.items.length ? (
      <div className="grid gap-4 md:grid-cols-2">
        {result.items.map(team => <TeamCard key={team.id} team={team} filters={query.toString()} contact={!team.isCaptain} />)}
      </div>
    ) : <EmptyState title="暂无符合条件的招募队伍" description="可以更换筛选条件，或到「我的队伍」查看已有队伍。" />}
    <ListPagination
      label="队伍分页"
      totalLabel={`共 ${result.total} 队`}
      page={result.page}
      pages={Math.max(1, Math.ceil(result.total / result.pageSize))}
      href={href}
    />
  </div>;
}
