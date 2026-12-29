"use client";

import { useNoticeReads } from "@/contexts/notices";
import { usePortalSession } from "@/contexts/portal-session";
import { requestJSON } from "@/lib/http-client";
import { markNoticeRead } from "@/lib/notice-read-state";

/**
 * 通知中心逐条已读：打开页面不再自动把全部通知标为已读。
 * 未登录时不显示控件；已登录用户可手动标为已读。
 */
export function NoticeReadState({ noticeId }: { noticeId: string }) {
  const { userId, readIds } = useNoticeReads();
  if (!userId) return null;

  if (readIds.has(noticeId)) {
    return (
      <span className="text-xs text-muted-foreground" aria-label="已读通知">
        已读
      </span>
    );
  }

  return (
    <button
      type="button"
      className="text-xs text-primary hover:underline"
      onClick={() => markNoticeRead(noticeId, userId)}
    >
      标为已读
    </button>
  );
}

export function NoticeCompetitionLink({ noticeId }: { noticeId: string }) {
  const { navbarUser } = usePortalSession();
  const href = `/api/notices/${noticeId}/open`;
  return (
    <a
      href={href}
      className="text-primary hover:underline"
      onClick={() => {
        if (navbarUser?.role === "teacher_user") return;
        // Start before navigation and retain the request during page unload.
        // Telemetry failure must not prevent the user's original navigation.
        void requestJSON(href, { method: "POST", keepalive: true }).catch(() => undefined);
      }}
    >
      查看关联比赛
    </a>
  );
}
