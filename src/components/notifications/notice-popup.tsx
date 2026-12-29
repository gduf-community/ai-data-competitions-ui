"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { usePortalSession } from "@/contexts/portal-session";
import type { PublishedNoticeRecord } from "@/lib/contracts/portal";
import { X, Megaphone } from "lucide-react";

import { invalidateClientSession } from "@/lib/auth/client-session";
import { requestDeadline } from "@/lib/http-client";
import {
  getReadNoticeIds,
  markNoticeRead,
  mergeReadNoticeIdsFromServer,
  parseReadNoticeIds,
} from "@/lib/notice-read-state";
import { formatNoticeDate } from "@/lib/notice-format";
import { getSafeStorageItem, setSafeStorageItem } from "@/lib/safe-storage";
import { Button } from "@/components/ui/button";

const GUEST_DISMISSED_KEY = "dismissed_notice_popups:guest";
type NoticeList = PublishedNoticeRecord[] | "loading" | "error";
const PublishedNoticesContext = createContext<NoticeList>("loading");
const emptyNotices: PublishedNoticeRecord[] = [];
const NoticeIdentityContext = createContext({ userId: null as string | null, ready: false });
export function useNoticeIdentity() { return useContext(NoticeIdentityContext); }

export function NoticeProvider({ children }: { children: React.ReactNode }) {
  const [notices, setNotices] = useState<NoticeList>("loading");
  const session = usePortalSession();
  const [readSession, setReadSession] = useState<typeof session | null>(null);

  useEffect(() => {
    const userId = session.user?.id;
    if (session.status !== "ready" || !userId) return;
    let active = true;
    void fetch("/api/me/notices/read", { cache: "no-store", signal: AbortSignal.timeout(15_000) }).then(async response => {
      if (!response.ok) return;
      const payload = await response.json() as { noticeIds?: string[]; userId?: string };
      if (active && payload.userId && payload.userId !== userId) { invalidateClientSession(); return; }
      if (active && payload.userId === userId) mergeReadNoticeIdsFromServer(payload.noticeIds ?? [], userId);
    }).catch(() => undefined).finally(() => {
      if (active) setReadSession(session);
    });
    return () => { active = false; };
  }, [session]);

  useEffect(() => {
    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();

    async function loadNotices() {
      const deadline = requestDeadline(15_000, controller.signal);
      try {
        const response = await fetch("/api/notices/published?limit=20", {
          cache: "no-store", signal: deadline.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json() as { notices: PublishedNoticeRecord[] };
        if (!Array.isArray(payload.notices)) throw new Error("Invalid notices response");
        if (active) setNotices(payload.notices);
      } catch (error) {
        if (!active) return;
        setNotices("error");
        console.warn("[notices] optional public fetch failed", error instanceof Error ? error.name : "unknown");
        retry = setTimeout(() => { void loadNotices(); }, 30_000);
      } finally {
        deadline.dispose();
      }
    }
    void loadNotices();
    return () => {
      active = false;
      controller.abort();
      if (retry) clearTimeout(retry);
    };
  }, []);

  const identity = { userId: session.user?.id ?? null, ready: session.status === "ready" && (!session.user || readSession === session) };
  return <NoticeIdentityContext value={identity}>
    <PublishedNoticesContext value={notices}>{children}</PublishedNoticesContext>
  </NoticeIdentityContext>;
}
export function usePublishedNotices() {
  const value = useContext(PublishedNoticesContext);
  return Array.isArray(value) ? { notices: value, status: "ready" } : { notices: emptyNotices, status: value };
}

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

function guestDismissals() {
  return parseReadNoticeIds(getSafeStorageItem(GUEST_DISMISSED_KEY, "session"));
}

function toPlainText(content: string) {
  return content
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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
  const { userId, ready } = useNoticeIdentity();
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
        <p className="text-sm leading-6 text-muted-foreground">{toPlainText(notice.content)}</p>

        <div className="mt-5 flex justify-end">
          <Button size="sm" onClick={handleClose}>
            我知道了
          </Button>
        </div>
      </div>
    </div>
  );
}
