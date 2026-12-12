import { Suspense } from "react";
import { ParticipationComparisonView } from "@/components/admin/participation-comparison";

export default function ComparisonPage() {
  return <Suspense fallback={<p role="status">正在恢复赛事选择…</p>}><ParticipationComparisonView /></Suspense>;
}
