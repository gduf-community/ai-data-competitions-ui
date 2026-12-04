"use client";

import { useEffect, useState } from "react";

import { usePortalSession } from "@/components/notifications/notice-popup";
import {
  isNoticeRead,
  markNoticeRead,
  NOTICE_READ_EVENT,
} from "@/lib/notice-read-state";

/**
 * 通知中心逐条已读：打开页面不再自动把全部通知标为已读。
 * 未登录时不显示控件；已登录用户可手动标为已读。
 */
export function NoticeReadState({ noticeId }: { noticeId: string }) {
  const { user } = usePortalSession();
  const userId = user?.id ?? null;
  const [read, setRead] = useState(true);

  useEffect(() => {
    const refresh = () => {
      setRead(userId ? isNoticeRead(noticeId, userId) : true);
    };
    refresh();
    window.addEventListener(NOTICE_READ_EVENT, refresh);
    return () => {
      window.removeEventListener(NOTICE_READ_EVENT, refresh);
    };
  }, [noticeId, userId]);

  if (!userId) return null;

  if (read) {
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
      onClick={() => {
        markNoticeRead(noticeId, userId);
        setRead(true);
      }}
    >
      标为已读
    </button>
  );
}
