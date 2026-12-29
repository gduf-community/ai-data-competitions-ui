"use client";

import { useState } from "react";
import { Bell } from "lucide-react";
import Link from "next/link";

import { useNoticeReads, usePublishedNotices } from "@/contexts/notices";
import { markNoticeRead } from "@/lib/notice-read-state";
import { formatNoticeDate, noticePlainText } from "@/lib/notice-format";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const { userId, readIds } = useNoticeReads();
  const { notices, status } = usePublishedNotices();
  const unreadCount = notices.reduce(
    (count, notice) => (readIds.has(notice.id) ? count : count + 1),
    0,
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-10"
          aria-label="通知"
        >
          <Bell className="size-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-rose-700 text-[10px] font-bold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="editorial w-[calc(100vw-2rem)] max-w-80 p-0">
        <div className="border-b px-4 py-3">
          <h3 className="text-sm font-semibold">通知公告</h3>
        </div>
        <div className="max-h-72 overflow-y-auto">
          {notices.length === 0 ? (
            <div role={status === "error" ? "alert" : "status"} className="px-4 py-6 text-center text-sm text-muted-foreground">
              {status === "loading" ? "正在加载通知…" : status === "error" ? "通知暂时无法加载，将自动重试。" : "暂无新通知"}
            </div>
          ) : (
            notices.map((notice) => (
              <div
                key={notice.id}
                className="border-b border-border/50 px-4 py-3 last:border-b-0 hover:bg-muted"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium leading-5">{notice.title}</p>
                  <div className="flex items-center gap-1.5">
                    {!readIds.has(notice.id) ? (
                      <span className="size-1.5 rounded-full bg-rose-500" />
                    ) : null}
                    {notice.priority !== "normal" && (
                      <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        {notice.priority === "critical" ? "紧急" : "重要"}
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {noticePlainText(notice.content)}
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    {formatNoticeDate(notice.publishedAt)}
                  </p>
                  {!readIds.has(notice.id) ? (
                    userId ? (
                      <button
                        type="button"
                        className="min-h-8 text-xs text-primary hover:underline"
                        onClick={() => markNoticeRead(notice.id, userId)}
                      >
                        标记已读
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        登录后可标记
                      </span>
                    )
                  ) : (
                    <span className="text-xs text-muted-foreground">已读</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
        <div className="border-t px-4 py-2">
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="w-full text-xs"
            onClick={() => setOpen(false)}
          >
            <Link href="/notifications">查看全部通知</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
