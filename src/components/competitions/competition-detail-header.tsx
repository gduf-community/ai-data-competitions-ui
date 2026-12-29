import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";

import type { PublicCompetitionDetail as Competition } from "@/lib/contracts/public-portal";
import { formatCompetitionWindow, formatRegistrationWindow } from "@/lib/competition-date";
import { competitionRecognitionLabelMap } from "@/lib/competition-recognition";
import { RegistrationActions } from "./competition-card";
import { Button } from "@/components/ui/button";
import { CompetitionStatusBadge } from "./competition-status-badge";

export function CompetitionDetailHeader({ competition }: { competition: Competition }) {
  const mode = competition.registrationMode === "team"
    ? "团队报名" + (competition.maxTeamSize ? `，每队最多 ${competition.maxTeamSize} 人` : "")
    : "个人报名";
  const facts = [
    ["报名时间", formatRegistrationWindow(competition)],
    ["比赛时间", formatCompetitionWindow(competition.eventStartAt, competition.eventEndAt)],
    ["参赛方式", mode],
    ["指导老师", competition.maxAdvisors == null ? "未提供" : `最多 ${competition.maxAdvisors} 人`],
    ["归属单位", competition.department],
    ["比赛地点", competition.location],
  ];

  return (
    <header className="space-y-5 border-b pb-8">
      <Link href="/competitions" className="inline-flex min-h-8 items-center gap-2 text-sm hover:underline">
        <ArrowLeft className="size-4" /> 返回比赛列表
      </Link>
      <div className="editorial-grid">
        <div className="col-span-full space-y-5 lg:col-span-7">
          <div className="editorial-meta flex flex-wrap items-center gap-3">
            <CompetitionStatusBadge status={competition.status} />
            <span>{competition.competitionYear} 年 · {competition.category}</span>
            <span>{competitionRecognitionLabelMap[competition.recognition]}</span>
          </div>
          <h1>{competition.title}</h1>
          {competition.summary && <p className="max-w-2xl leading-7">{competition.summary}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <RegistrationActions competition={competition} />
            <Button variant="outline" asChild>
              <Link href={`/competitions/${competition.id}/questions`}>问答讨论</Link>
            </Button>
            {competition.wechatArticleUrl && (
              <Button variant="ghost" asChild>
                <a href={competition.wechatArticleUrl} target="_blank" rel="noopener noreferrer">
                  查看微信推文 <ExternalLink />
                </a>
              </Button>
            )}
            <Button variant="ghost" asChild>
              <a href={`/read/competitions/${encodeURIComponent(competition.id)}`}>简洁阅读</a>
            </Button>
          </div>
        </div>
        <dl className="col-span-full divide-y border-t-2 border-foreground text-sm leading-6 lg:col-span-5">
          {facts.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3 py-2">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular-nums">{value || "未提供"}</dd>
            </div>
          ))}
        </dl>
      </div>
    </header>
  );
}
