import { Suspense } from "react";
import { ParticipationDetailView } from "@/components/admin/competition-analytics-view";
export default async function CompetitionAnalyticsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense fallback={<p role="status">正在恢复单赛筛选…</p>}><ParticipationDetailView competitionId={id} /></Suspense>;
}
