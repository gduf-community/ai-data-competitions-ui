import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { VerifiedTeamApplicationForm } from "@/components/teams/verified-team-application-form";
import { readOptionalAPI } from "@/lib/web-api";
import { canRegisterTeam, teamDetailSchema } from "@/lib/contracts/teams";
import { ApplicationForm } from "@/components/competitions/application-form";
import { PortalFooter } from "@/components/marketing/portal-footer";
import { PortalNavbar } from "@/components/marketing/portal-navbar";
import { PageHeader, PageMain } from "@/components/shared/page-header";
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

  const verifiedRequired = competition.teamRegistration === "required";
  const canApply = isCompetitionRegistrationAvailable(competition.status) &&
    (competition.registrationMode !== "team" || verifiedRequired || competition.teamRegistration === "manual");
  const teamPayload = teamId && canApply && competition.registrationMode === "team" ? await readOptionalAPI("/api/teams/" + encodeURIComponent(teamId)) : null;
  const teamDetail = teamPayload ? teamDetailSchema.parse(teamPayload) : null;
  const validTeam = teamDetail && teamDetail.team.competitionId === competition.id && canRegisterTeam(teamDetail);


  return (
    <div className="min-h-screen bg-background">
      <PortalNavbar currentUser={currentUser} />
      <PageMain className="editorial editorial-grid">
        <div className="col-span-full space-y-6 lg:col-span-10 lg:col-start-2">
          <Button variant="ghost" size="sm" asChild className="min-h-11 w-fit">
            <Link href={`/competitions/${competition.id}`}>
              <ArrowLeft className="mr-1 size-4" />
              返回比赛详情
            </Link>
          </Button>
          <PageHeader
            eyebrow={competition.registrationMode === "team" ? "团队报名" : "个人报名"}
            title={competition.title}
            description={canApply ? "填写校内报名信息，带 * 的项目为必填项。" : undefined}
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
                    className="cursor-not-allowed"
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
              key={session.user.id + ":" + teamDetail.team.id} competition={competition} team={teamDetail.team}
              members={teamDetail.members} initialData={teamDetail.registrationDraft}
            /> : <div role="alert" className="space-y-3 rounded-xl border p-5"><p>仅队长可为尚未冻结、人数符合比赛要求的队伍报名。请检查名单与报名时间。</p><Link className="underline" href="/me/teams">返回我的队伍</Link></div>
              : verifiedRequired ? <div className="space-y-3 rounded-xl border p-5"><p>本比赛须使用已确认队伍报名。请先由队长确认成员，再从队伍详情进入报名。</p><Link className="underline" href="/me/teams">选择或创建我的队伍</Link></div>
              : <ApplicationForm key={session.user.id + ":" + competition.id} userId={session.user.id} competition={competition} />
          )}
        </div>
      </PageMain>
      <PortalFooter />
    </div>
  );
}
