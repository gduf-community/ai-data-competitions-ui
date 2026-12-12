import Link from "next/link";
import { getWebSession } from "@/lib/web-session";
import { notFound } from "next/navigation";
import { NewNavbar } from "@/components/marketing/new-navbar";
import { NewFooter } from "@/components/marketing/new-footer";
import { TeamCard } from "@/components/teams/team-card";
import { TeamDetailActions } from "@/components/teams/team-workspace";
import { teamDetailSchema, teamApplicationStatusLabels, formatTeamTime, type TeamApplication } from "@/lib/contracts/teams";
import { readOptionalAPI } from "@/lib/web-api";

export const dynamic = "force-dynamic";
export default async function TeamPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const filters = new URLSearchParams();
  for (const key of ["competitionId", "selectedSubTrack", "recruiting", "page"]) {
    const value = query[key];
    if (typeof value === "string" && value) filters.set(key, value);
  }
  const suffix = filters.size ? "?" + filters : "";
  const payload = await readOptionalAPI("/api/teams/" + encodeURIComponent(id));
  if (!payload) notFound();
  const detail = teamDetailSchema.parse(payload);
  const session = process.env.WEB_RELEASE_MODE === "trusted" ? await getWebSession() : null;
  return <div className="min-h-screen bg-background"><NewNavbar /><main className="safe-nav-pt mx-auto max-w-4xl space-y-6 px-4 pb-12">
    <nav className="flex flex-wrap gap-4 text-sm"><Link className="underline" href={"/teams" + suffix}>返回广场</Link><Link className="underline" href="/me/teams">我的队伍与完整申请队列</Link></nav>
    <h1 className="text-3xl font-semibold">队伍详情</h1><TeamCard team={detail.team} filters={filters.toString()} />
    <p className="text-sm text-muted-foreground">初审及复审前不占名额；成员确认不等于报名审核通过。报名后名单冻结，历史报名资料按提交时保存。</p>
    {detail.members.length ? <section className="space-y-3 rounded-xl border p-5"><h2 className="font-semibold">已确认成员</h2><ul className="space-y-2">{detail.members.map(member => <li className="break-words" key={member.id}>{member.name} · {member.role === "captain" ? "队长（创建者）" : "成员（复审确认）"}</li>)}</ul></section> : null}
    {session?.user?.id ? <TeamDetailActions detail={detail} /> : <p><Link className="underline" href={"/sign-in?callbackUrl=" + encodeURIComponent("/teams/" + encodeURIComponent(id) + suffix)}>登录后创建队伍或申请加入</Link></p>}
    {detail.logs.length ? <section className="space-y-3 rounded-xl border p-5"><h2 className="font-semibold">审核与操作记录（最近 100 条）</h2>
      <ol className="space-y-4">{detail.logs.map(log => <li key={log.id} className="break-words border-b pb-3 text-sm last:border-0">
        <p>{log.actorName} · {formatTeamTime(log.createdAt)}</p>
        <p>{teamApplicationStatusLabels[log.toStatus as TeamApplication["status"]] ?? ({ create: "创建队伍", update: "修改招募", leave: "退出队伍", dissolve: "解散队伍" }[log.action] ?? "队伍状态已更新")}</p>
        {log.reason ? <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{log.reason}</p> : null}
      </li>)}</ol>
    </section> : null}
  </main><NewFooter /></div>;
}
