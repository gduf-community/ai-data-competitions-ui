"use client";

import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usePortalSession } from "@/contexts/portal-session";
import { invalidateClientSession } from "@/lib/auth/client-session";
import type { PublishedNoticeRecord } from "@/lib/contracts/portal";
import { requestDeadline } from "@/lib/http-client";
import {
  getReadNoticeSnapshot,
  mergeReadNoticeIdsFromServer,
  parseReadNoticeIds,
  subscribeToNoticeReads,
} from "@/lib/notice-read-state";

type NoticeList = PublishedNoticeRecord[] | "loading" | "error";
const PublishedNoticesContext = createContext<NoticeList>("loading");
const emptyNotices: PublishedNoticeRecord[] = [];
const NoticeReadsContext = createContext<{
  userId: string | null;
  ready: boolean;
  readIds: ReadonlySet<string>;
}>({ userId: null, ready: false, readIds: new Set() });

export function useNoticeReads() { return useContext(NoticeReadsContext); }

export function NoticeProvider({ children }: { children: React.ReactNode }) {
  const [notices, setNotices] = useState<NoticeList>("loading");
  const session = usePortalSession();
  const userId = session.user?.role === "teacher_user" ? null : session.user?.id ?? null;
  // Subscribe once for the entire list. The raw string is stable between storage changes.
  const snapshot = useSyncExternalStore(subscribeToNoticeReads, () => getReadNoticeSnapshot(userId), () => null);
  const readIds = useMemo(() => new Set(parseReadNoticeIds(snapshot)), [snapshot]);
  const [readSession, setReadSession] = useState<typeof session | null>(null);

  useEffect(() => {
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
  }, [session, userId]);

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

  const ready = session.status === "ready" && (!userId || readSession === session);
  return <NoticeReadsContext value={{ userId, ready, readIds }}>
    <PublishedNoticesContext value={notices}>{children}</PublishedNoticesContext>
  </NoticeReadsContext>;
}
export function usePublishedNotices() {
  const value = useContext(PublishedNoticesContext);
  return Array.isArray(value) ? { notices: value, status: "ready" } : { notices: emptyNotices, status: value };
}
