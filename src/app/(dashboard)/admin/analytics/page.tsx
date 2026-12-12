import { Suspense } from "react";
import { ParticipationListView } from "@/components/admin/competition-analytics-view";
export default function AdminAnalyticsOverviewPage() {
  return <Suspense fallback={<p role="status">正在恢复赛事筛选…</p>}><ParticipationListView /></Suspense>;
}
