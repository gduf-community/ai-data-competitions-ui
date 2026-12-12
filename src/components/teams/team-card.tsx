import Link from "next/link";
import { teamStatusLabels, type TeamSummary } from "@/lib/contracts/teams";

export function TeamCard({ team, filters = "" }: { team: TeamSummary; filters?: string }) {
  return <article className="min-w-0 space-y-3 rounded-xl border bg-card p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="min-w-0 break-words text-lg font-semibold"><Link className="hover:underline" href={"/teams/" + encodeURIComponent(team.id) + (filters ? "?" + filters : "")}>{team.name}</Link></h2>
      <span className="rounded-full bg-muted px-3 py-1 text-xs">{teamStatusLabels[team.status]}</span>
    </div>
    <p className="break-words text-sm text-muted-foreground">{team.competitionTitle}{team.selectedSubTrack ? " · " + team.selectedSubTrack : ""}</p>
    <p className="whitespace-pre-wrap break-words text-sm">{team.description || "暂无队伍简介"}</p>
    <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{team.recruitmentText || "暂无额外招募要求"}</p>
    <p className="text-sm">已确认 {team.memberCount} / {team.capacity} 人</p>
  </article>;
}
