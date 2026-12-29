"use client";

import { useEffect, useState } from "react";
import { X, Megaphone } from "lucide-react";
import { useNoticeReads, usePublishedNotices } from "@/contexts/notices";
import type { PublishedNoticeRecord } from "@/lib/contracts/portal";
import { getReadNoticeIds, markNoticeRead, parseReadNoticeIds } from "@/lib/notice-read-state";
import { formatNoticeDate, noticePlainText } from "@/lib/notice-format";
import { getSafeStorageItem, setSafeStorageItem } from "@/lib/safe-storage";
import { Button } from "@/components/ui/button";

const GUEST_DISMISSED_KEY = "dismissed_notice_popups:guest";

function guestDismissals() {
  return parseReadNoticeIds(getSafeStorageItem(GUEST_DISMISSED_KEY, "session"));
}

function getPopupNotice(
  notices: PublishedNoticeRecord[],
  userId: string | null,
): PublishedNoticeRecord | null {
  const dismissed = userId ? getReadNoticeIds(userId) : guestDismissals();
  const now = new Date();

  return (
    notices.find(
      (notice) =>
        notice.allowPopup &&
        (notice.priority === "important" || notice.priority === "critical") &&
        !dismissed.includes(notice.id) &&
        (notice.expiresAt ? new Date(notice.expiresAt) > now : true),
    ) ?? null
  );
}

export function NoticePopup() {
  const { notices } = usePublishedNotices();
  const { userId, ready } = useNoticeReads();
  const [selection, setSelection] = useState<{ notice: PublishedNoticeRecord | null; userId: string | null } | null>(null);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      setSelection({ notice: getPopupNotice(notices, userId), userId });
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [notices, userId, ready]);

  const notice = ready && selection?.userId === userId ? selection.notice : null;
  if (!notice) return null;

  function handleClose() {
    if (!notice) return;
    if (userId) markNoticeRead(notice.id, userId);
    else setSafeStorageItem(GUEST_DISMISSED_KEY, JSON.stringify([...guestDismissals(), notice.id]), "session");
    setSelection(null);
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="editorial relative mx-4 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-md bg-card p-6 shadow-xl">
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          aria-label="关闭"
        >
          <X className="size-5" />
        </button>

        <div className="mb-4 flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-full bg-amber-100">
            <Megaphone className="size-5 text-amber-700" />
          </div>
          <div>
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              {notice.priority === "critical" ? "紧急通知" : "重要通知"}
            </span>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatNoticeDate(notice.publishedAt)}
            </p>
          </div>
        </div>

        <h2 className="mb-2 text-lg font-semibold text-foreground">
          {notice.title}
        </h2>
        <p className="text-sm leading-6 text-muted-foreground">{noticePlainText(notice.content)}</p>

        <div className="mt-5 flex justify-end">
          <Button size="sm" onClick={handleClose}>
            我知道了
          </Button>
        </div>
      </div>
    </div>
  );
}
