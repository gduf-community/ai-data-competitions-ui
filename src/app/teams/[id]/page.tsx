import Link from "next/link";
import { getWebSession } from "@/lib/web-session";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TeamCard } from "@/components/teams/team-card";
import { ContactButton } from "@/components/messaging/contact-button";
import { TeamDetailActions } from "@/components/teams/team-workspace";
import { canApplyToTeam, teamDetailSchema } from "@/lib/contracts/teams";
import { readOptionalAPI } from "@/lib/web-api";

export const dynamic = "force-dynamic";
export default async function TeamPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const filters = new URLSearchParams();
  for (const key of ["competitionId", "selectedSubTrack", "page"]) {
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
      description="队长通过申请后即确认入队。队长提交正式报名后，系统会锁定成员名单。"
      actions={<>
        <Button asChild variant="outline"><Link href={"/teams" + suffix}>返回广场</Link></Button>
        <Button asChild variant="outline"><Link href="/me/teams">我的队伍</Link></Button>
      </>}
    />
    <TeamCard team={detail.team} filters={filters.toString()} contact={!detail.isCaptain && (detail.isMember || detail.applications.length > 0 || canApplyToTeam(detail))} />
    {detail.members.length ? <Card asChild className="gap-3 p-5"><section><h2 className="font-semibold">已确认成员</h2>
      <ul className="space-y-2">{detail.members.map(member => <li className="flex flex-wrap items-center justify-between gap-2" key={member.id}>
        <span className="min-w-0 break-words">{member.name} · {member.role === "captain" ? "队长（创建者）" : "成员"}</span>
        {detail.isCaptain && member.role === "member" && <ContactButton source={{ kind: "membership", id: member.id }} />}
      </li>)}</ul>
    </section></Card> : null}
    {session?.user?.id ? <TeamDetailActions detail={detail} /> : <Button asChild><Link href={"/sign-in?callbackUrl=" + encodeURIComponent("/teams/" + encodeURIComponent(id) + suffix)}>登录后创建队伍或申请加入</Link></Button>}
  </div>;
}
