import Link from "next/link";
import { ArrowUpRight, ExternalLink } from "lucide-react";

import type { PublicCompetitionSummary as Competition } from "@/lib/contracts/public-portal";
import { formatRegistrationWindow } from "@/lib/competition-date";
import { isCompetitionRegistrationAvailable } from "@/lib/competition-status";
import { competitionRecognitionLabelMap } from "@/lib/competition-recognition";
import { Button } from "@/components/ui/button";
import { HideForTeacher } from "@/contexts/portal-session";
import { CompetitionStatusBadge } from "./competition-status-badge";

interface CompetitionCardProps {
  competition: Competition;
  compact?: boolean;
}

function getCardCtaLabel(competition: Competition): string {
  if (competition.ctaLabelOverride) return competition.ctaLabelOverride;
  switch (competition.ctaType) {
    case "official_only":
      return "官网报名";
    case "official_plus_profile":
      return "官网报名并填写资料";
    case "internal_only":
      return "收集校内报名信息";
  }
}

export function RegistrationActions({ competition }: { competition: Competition }) {
  const label = getCardCtaLabel(competition);
  const official = `/api/competitions/${competition.id}/official-link`;
  return (
    <>
      {!isCompetitionRegistrationAvailable(competition.status) ? (
        <Button disabled>报名未开放</Button>
      ) : competition.ctaType === "official_only" && competition.officialUrl ? (
        <Button className="h-auto min-h-9 max-w-full whitespace-normal wrap-anywhere" asChild>
          <a href={official} target="_blank" rel="noopener noreferrer">{label} <ExternalLink className="size-4" /></a>
        </Button>
      ) : (
        <HideForTeacher>
          <Button className="h-auto min-h-9 max-w-full whitespace-normal wrap-anywhere" asChild>
            <Link href={`/competitions/${competition.id}/apply`}>{label}</Link>
          </Button>
        </HideForTeacher>
      )}
      {competition.ctaType === "official_plus_profile" && competition.officialUrl && (
        <Button variant="outline" asChild>
          <a href={official} target="_blank" rel="noopener noreferrer">查看官网 <ExternalLink className="size-4" /></a>
        </Button>
      )}
    </>
  );
}

export function CompetitionCard({ competition, compact = false }: CompetitionCardProps) {
  const href = `/competitions/${competition.id}`;
  return (
    <article className="editorial-grid items-start py-6">
      <div className="col-span-full flex flex-wrap items-center gap-3 lg:col-span-2 lg:flex-col lg:items-start">
        <CompetitionStatusBadge status={competition.status} />
        <span className="editorial-meta">{competition.competitionYear} · {competition.category}</span>
      </div>
      <div className="col-span-full space-y-2 lg:col-span-6">
        <h2 className={compact ? "text-lg font-semibold" : "editorial-heading"}>
          <Link href={href} className="hover:text-primary hover:underline">{competition.title}</Link>
        </h2>
        {competition.summary && <p className="leading-7">{competition.summary}</p>}
        <p className="editorial-meta flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>{competition.registrationMode === "team" ? "团队报名" : "个人报名"}</span>
          <span>{competition.department}</span>
          <span>{competitionRecognitionLabelMap[competition.recognition]}</span>
          {competition.wechatArticleUrl && (
            <a href={competition.wechatArticleUrl} target="_blank" rel="noopener noreferrer"
              className="inline-flex min-h-8 items-center gap-1 text-primary hover:underline">微信推文 <ExternalLink className="size-3.5" /></a>
          )}
        </p>
      </div>
      <div className="col-span-full space-y-3 lg:col-span-4">
        <p className="text-sm leading-6 tabular-nums">
          <span className="block text-muted-foreground">报名时间</span>
          {formatRegistrationWindow(competition)}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <RegistrationActions competition={competition} />
          <Button asChild variant="ghost">
            <Link href={href}>查看详情 <ArrowUpRight className="size-4" /></Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
