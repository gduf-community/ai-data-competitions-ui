import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { VerifiedTeamApplicationForm } from "@/components/teams/verified-team-application-form";
import { readAPI, readOptionalAPI } from "@/lib/web-api";
import { teamCompetitionOptionsSchema, teamDetailSchema } from "@/lib/contracts/teams";
import { ApplicationForm } from "@/components/competitions/application-form";
import { PortalFooter } from "@/components/marketing/portal-footer";
import { PortalNavbar } from "@/components/marketing/portal-navbar";
import { Section } from "@/components/marketing/section";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getWebSession as auth } from "@/lib/web-session";
import { canAccessDashboard } from "@/lib/auth/authorization";
import { isCompetitionRegistrationAvailable } from "@/lib/competition-status";
import { getCompetitionById } from "@/lib/web-data";

export default async function CompetitionApplyPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const teamId = typeof query.teamId === "string" ? query.teamId : undefined;
  const session = await auth();
  if (!session?.user?.id) redirect("/sign-in?callbackUrl=" + encodeURIComponent(`/competitions/${id}/apply` + (teamId ? "?teamId=" + encodeURIComponent(teamId) : "")));
  const competition = await getCompetitionById(id);

  if (!competition) {
    notFound();
  }
  const canViewDraft = session?.user?.role
    ? canAccessDashboard(session.user.role)
    : false;
  if (competition.status === "draft" && !canViewDraft) {
    notFound();
  }

  const currentUser = session?.user
    ? {
        name: session.user.name ?? "未命名用户",
        role: session.user.role,
      }
    : null;

  const canApply = isCompetitionRegistrationAvailable(competition.status);
  const options = competition.registrationMode === "team" && canApply && !teamId
    ? teamCompetitionOptionsSchema.parse(await readAPI("/api/teams/competition-options"))
    : null;
  const verifiedRequired = options?.enabled && options.items.some(item => item.id === competition.id);
  const teamPayload = teamId && canApply && competition.registrationMode === "team" ? await readOptionalAPI("/api/teams/" + encodeURIComponent(teamId)) : null;
  const teamDetail = teamPayload ? teamDetailSchema.parse(teamPayload) : null;
  const validTeam = teamDetail?.isCaptain && teamDetail.enabled && teamDetail.inWindow && teamDetail.members.length >= 2 && teamDetail.team.competitionId === competition.id && !["frozen", "dissolved"].includes(teamDetail.team.status);


  return (
    <div className="min-h-screen bg-background">
      <PortalNavbar currentUser={currentUser} />
      <Section>
        <div className="mx-auto max-w-7xl space-y-8">
          <Button variant="ghost" size="sm" asChild className="min-h-11 w-fit">
            <Link href={`/competitions/${competition.id}`}>
              <ArrowLeft className="mr-1 size-4" />
              返回比赛详情
            </Link>
          </Button>
          <PageHeader
            eyebrow="比赛报名"
            title={`报名：${competition.title}`}
            description="填写并提交校内报名信息。"
          />

          {!canApply ? (
            <Card className="border-border/70">
              <CardContent className="flex flex-col items-start gap-4 py-10">
                <p className="text-sm text-muted-foreground">
                  当前比赛不在报名阶段，仍可查看比赛详情与通知公告。
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    disabled
                    className="cursor-not-allowed bg-slate-300 text-slate-600 hover:bg-slate-300"
                  >
                    报名未开放
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href={`/competitions/${competition.id}`}>返回比赛详情</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            teamId && competition.registrationMode === "team" ? validTeam && teamDetail ? <VerifiedTeamApplicationForm
              key={teamDetail.team.id} competitionId={competition.id} team={{ id: teamDetail.team.id, name: teamDetail.team.name, version: teamDetail.team.version, selectedSubTrack: teamDetail.team.selectedSubTrack }}
              members={teamDetail.members} initialData={teamDetail.registrationDraft}
              advisorsRequired={competition.advisorsRequired ?? false} maxAdvisors={competition.maxAdvisors ?? 5}
            /> : <div role="alert" className="space-y-3 rounded-xl border p-5"><p>仅队长可为至少两名成员、尚未冻结的队伍报名。请检查名单与报名时间。</p><Link className="underline" href="/me/teams">返回我的队伍</Link></div>
              : verifiedRequired ? <div className="space-y-3 rounded-xl border p-5"><p>本比赛须使用已确认队伍报名。请先由队长确认成员，再从队伍详情进入报名。</p><Link className="underline" href="/me/teams">选择或创建我的队伍</Link></div>
              : <ApplicationForm competition={competition} />
          )}
        </div>
      </Section>
      <PortalFooter />
    </div>
  );
}
