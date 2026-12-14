import Link from "next/link";
import { getWebSession } from "@/lib/web-session";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TeamCard } from "@/components/teams/team-card";
import { TeamDetailActions } from "@/components/teams/team-workspace";
import { teamDetailSchema, formatTeamLog, formatTeamTime } from "@/lib/contracts/teams";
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
  return <div className="mx-auto max-w-4xl space-y-6">
    <PageHeader
      eyebrow="Teams"
      title="队伍详情"
      description="初审及复审前不占名额。成员确认后仍需审核报名。报名后名单冻结，历史报名资料按提交时保存。"
      actions={<>
        <Button asChild variant="outline"><Link href={"/teams" + suffix}>返回广场</Link></Button>
        <Button asChild variant="outline"><Link href="/me/teams">我的队伍与完整申请队列</Link></Button>
      </>}
    />
    <TeamCard team={detail.team} filters={filters.toString()} />
    {detail.members.length ? <Card asChild className="gap-3 p-5"><section><h2 className="font-semibold">已确认成员</h2><ul className="space-y-2">{detail.members.map(member => <li className="break-words" key={member.id}>{member.name} · {member.role === "captain" ? "队长（创建者）" : "成员（复审确认）"}</li>)}</ul></section></Card> : null}
    {session?.user?.id ? <TeamDetailActions detail={detail} /> : <Button asChild><Link href={"/sign-in?callbackUrl=" + encodeURIComponent("/teams/" + encodeURIComponent(id) + suffix)}>登录后创建队伍或申请加入</Link></Button>}
    {detail.logs.length ? <Card asChild className="gap-3 p-5"><section><h2 className="font-semibold">审核与操作记录（最近 100 条）</h2>
      <ol className="space-y-4">{detail.logs.map(log => <li key={log.id} className="break-words border-b pb-3 text-sm last:border-0">
        <p>{log.actorName} · {formatTeamTime(log.createdAt)}</p>
        <p>{formatTeamLog(log)}</p>
        {log.reason ? <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{log.reason}</p> : null}
      </li>)}</ol>
    </section></Card> : null}
  </div>;
}
