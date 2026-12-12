import { Suspense } from "react";
import { ParticipationRelationsView } from "@/components/admin/participation-relations";

export default function RelationsPage() {
  return <Suspense fallback={<p role="status">正在恢复关联赛事…</p>}><ParticipationRelationsView /></Suspense>;
}
