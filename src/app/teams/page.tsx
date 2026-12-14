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
  for (const key of ["competitionId", "selectedSubTrack", "recruiting", "page"]) {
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
      description="找到一起参赛的伙伴。申请需经队长初审、管理员复审后才成为成员，待审核不预留名额。"
      actions={<Button asChild className="min-h-11"><Link href="/me/teams">我的队伍 / 创建队伍</Link></Button>}
    />
    {!result.enabled && <Card role="status" className="p-4">组队功能尚未开放。你可以查看已公开的队伍。</Card>}
    <Card asChild className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto]">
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
        <label className="flex min-h-11 items-center gap-2 self-end text-sm">
          <input type="checkbox" name="recruiting" value="1" defaultChecked={query.get("recruiting") === "1"} className="size-4 accent-primary" />
          仅看招募中
        </label>
        <Button className="min-h-11 self-end" type="submit">筛选队伍</Button>
      </form>
    </Card>
    {result.items.length ? (
      <div className="grid gap-4 md:grid-cols-2">
        {result.items.map(team => <TeamCard key={team.id} team={team} filters={query.toString()} />)}
      </div>
    ) : <EmptyState title="没有符合条件的队伍" description="可以更换筛选或创建新队伍。" />}
    <ListPagination
      label="队伍分页"
      totalLabel={`共 ${result.total} 队`}
      page={result.page}
      pages={Math.max(1, Math.ceil(result.total / result.pageSize))}
      href={href}
    />
  </div>;
}
