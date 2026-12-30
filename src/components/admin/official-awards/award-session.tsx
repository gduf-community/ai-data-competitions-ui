"use client";

import { Activity } from "react";
import { usePortalSession } from "@/contexts/portal-session";

export function AwardSession({ ownerId, competitionIds, canManage, children }: {
  ownerId: string;
  competitionIds: string[] | null;
  canManage: boolean;
  children: React.ReactNode;
}) {
  const { user, status } = usePortalSession();
  const capabilities = user?.capabilities;
  const ids = capabilities?.officialAwardsCompetitionIds;
  const sameScope = competitionIds === null ? ids === null :
    Array.isArray(ids) && ids.length === competitionIds.length && competitionIds.every(id => ids.includes(id));
  const loading = status === "loading";
  if (!loading && (status !== "ready" || user?.id !== ownerId || capabilities?.canReadOfficialAwards !== true ||
      !sameScope || canManage !== (capabilities.canManageOfficialAwards === true))) {
    return <p role="alert">账号或获奖权限已变化，请<a href="/admin/official-awards" className="underline">重新加载</a>。</p>;
  }

  // 切回标签页先隐藏私有内容。同一账号与授权可恢复输入，其余情况卸载整个工作台。
  return <>
    {loading && <p role="status">正在确认账号…</p>}
    <Activity mode={loading ? "hidden" : "visible"}>{children}</Activity>
  </>;
}
