import Link from "next/link";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { teamStatusLabels, type TeamSummary } from "@/lib/contracts/teams";

export function TeamCard({ team, filters = "" }: { team: TeamSummary; filters?: string }) {
  const full = team.status === "recruiting" && team.memberCount >= team.capacity;
  const tone = full ? "warning" : team.status === "recruiting" ? "success" : team.status === "frozen" ? "info" : "muted";
  return <Card asChild className="min-w-0 gap-3 border-border/60 p-6">
    <article>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="min-w-0 break-words text-xl font-semibold tracking-tight"><Link className="hover:underline" href={"/teams/" + encodeURIComponent(team.id) + (filters ? "?" + filters : "")}>{team.name}</Link></h2>
        <StatusBadge tone={tone}>{full ? "已满员" : teamStatusLabels[team.status]}</StatusBadge>
      </div>
      <p className="break-words text-sm text-muted-foreground">{team.competitionTitle}{team.selectedSubTrack ? " · " + team.selectedSubTrack : ""}</p>
      <p className="whitespace-pre-wrap break-words text-sm">{team.description || "暂无队伍简介"}</p>
      <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{team.recruitmentText || "暂无额外招募要求"}</p>
      <p className="text-sm">已确认 {team.memberCount} / {team.capacity} 人</p>
    </article>
  </Card>;
}
