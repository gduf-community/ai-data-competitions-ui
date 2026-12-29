"use client";

import Link from "next/link";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { usePublishedNotices } from "@/contexts/notices";
import { formatNoticeDate } from "@/lib/notice-format";

export function HomepageNotices() {
  const { notices, status } = usePublishedNotices();
  if (status === "loading") return <LoadingStatus className="py-6">正在加载通知…</LoadingStatus>;
  if (status === "error") return <p role="alert" className="py-6">通知暂时无法加载，将自动重试。</p>;
  if (!notices.length) return <p className="editorial-meta py-8">暂无已发布的通知。</p>;
  return (
    <ul className="divide-y">
      {notices.slice(0, 5).map(notice => (
        <li key={notice.id}>
          <Link href={`/notifications#notice-${notice.id}`} className="group block space-y-2 py-5">
            <p className="editorial-meta">{formatNoticeDate(notice.publishedAt)} · {notice.competitionTitle || "平台公告"}</p>
            <p className="font-medium leading-7 group-hover:text-primary">{notice.title}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
