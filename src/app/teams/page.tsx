import Link from "next/link";
import { NewNavbar } from "@/components/marketing/new-navbar";
import { NewFooter } from "@/components/marketing/new-footer";
import { TeamCard } from "@/components/teams/team-card";
import { readAPI, WebApiError } from "@/lib/web-api";
import { teamListSchema, teamCompetitionOptionsSchema } from "@/lib/contracts/teams";

export const dynamic = "force-dynamic";
export default async function TeamsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ["competitionId", "selectedSubTrack", "recruiting", "page"]) {
    const value = params[key];
    if (Array.isArray(value)) return <main className="safe-nav-pt p-6" role="alert">筛选参数重复。<Link href="/teams">重置筛选</Link></main>;
    if (value) query.set(key, value);
  }
  let result, options;
  try {
    const [list, choices] = await Promise.all([readAPI("/api/teams?" + query), readAPI("/api/teams/competition-options")]);
    result = teamListSchema.parse(list); options = teamCompetitionOptionsSchema.parse(choices);
  } catch (error) {
    if (!(error instanceof WebApiError)) throw error;
    return <main className="safe-nav-pt mx-auto max-w-5xl space-y-4 p-6" role="alert"><h1 className="text-2xl font-semibold">队伍广场</h1>
      <p>{error.status === 422 ? "筛选条件无效，请重新选择。" : error.publicMessage}</p><Link className="underline" href={"/teams?" + query}>重试读取</Link> · <Link href="/teams">重置筛选</Link></main>;
  }
  const competition = options.items.find(item => item.id === query.get("competitionId"));
  const href = (page: number) => { const next = new URLSearchParams(query); next.set("page", String(page)); return "/teams?" + next; };
  return <div className="min-h-screen bg-background"><NewNavbar /><main className="safe-nav-pt mx-auto max-w-6xl space-y-6 px-4 pb-12">
    <div className="flex flex-wrap items-center justify-between gap-4"><h1 className="text-3xl font-semibold">队伍广场</h1>
      <Link className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-primary-foreground" href="/me/teams">我的队伍 / 创建队伍</Link></div>
    <p className="text-muted-foreground">找到一起参赛的伙伴。申请需经队长初审、管理员复审后才成为成员，待审核不预留名额。</p>
    {!result.enabled ? <p role="status" className="rounded-lg border p-4">组队功能尚未开放。你可以查看已公开的队伍。</p> : null}
    <form method="GET" action="/teams" className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label className="grid min-w-0 gap-2 text-sm">比赛<select name="competitionId" defaultValue={query.get("competitionId") ?? ""} className="h-11 min-w-0 rounded-md border bg-background px-2">
        <option value="">全部比赛</option>{options.items.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>
      <label className="grid min-w-0 gap-2 text-sm">子赛道<input name="selectedSubTrack" defaultValue={query.get("selectedSubTrack") ?? ""} list="team-subtracks" placeholder="选择或输入子赛道" className="h-11 min-w-0 rounded-md border px-3" /></label>
      <datalist id="team-subtracks">{(competition?.subTracks ?? []).map(track => <option key={track} value={track} />)}</datalist>
      <label className="flex min-h-11 items-center gap-2 self-end text-sm"><input type="checkbox" name="recruiting" value="1" defaultChecked={query.get("recruiting") === "1"} />仅看招募中</label>
      <button className="min-h-11 self-end rounded-md border px-4" type="submit">筛选队伍</button>
    </form>
    {result.items.length ? <div className="grid gap-4 md:grid-cols-2">{result.items.map(team => <TeamCard key={team.id} team={team} filters={query.toString()} />)}</div> : <p className="rounded-xl border p-8">没有符合条件的队伍，可以更换筛选或创建新队伍。</p>}
    <nav aria-label="队伍分页" className="flex flex-wrap justify-between gap-4 text-sm">
      <span>共 {result.total} 队 · 第 {result.page} 页 / {Math.max(1, Math.ceil(result.total / result.pageSize))} 页</span>
      <div className="flex gap-4">{result.page > 1 ? <Link href={href(result.page - 1)}>上一页</Link> : null}{result.page * result.pageSize < result.total ? <Link href={href(result.page + 1)}>下一页</Link> : null}</div>
    </nav>
  </main><NewFooter /></div>;
}
