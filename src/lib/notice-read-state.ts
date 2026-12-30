"use client";

import { requestJSON } from "@/lib/http-client";

import {
  getSafeStorageItem,
  setSafeStorageItem,
} from "@/lib/safe-storage";

export const NOTICE_READ_KEY = "read_notice_ids";
const NOTICE_READ_EVENT = "notice-read-updated";

export function subscribeToNoticeReads(refresh: () => void) {
  window.addEventListener(NOTICE_READ_EVENT, refresh);
  return () => window.removeEventListener(NOTICE_READ_EVENT, refresh);
}

function notifyUpdated() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(NOTICE_READ_EVENT));
}

function normalizeUserId(userId?: string | null) {
  if (!userId) return null;
  const normalized = userId.trim();
  return normalized.length > 0 ? normalized : null;
}

function getReadStateKey(userId?: string | null) {
  const normalizedUserId = normalizeUserId(userId);
  if (!normalizedUserId) return null;
  return `${NOTICE_READ_KEY}:${normalizedUserId}`;
}

export function parseReadNoticeIds(raw: string | null) {
  if (!raw) return [] as string[];
  try {
    const decoded = decodeURIComponent(raw);
    const parsed = JSON.parse(decoded);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item): item is string => typeof item === "string");
    } catch {
      return [];
    }
  }
}

// 缓存被禁用或配额不足时，保留当前页面内按账号隔离的快照。
const pendingSnapshots = new Map<string, string>();

function saveSnapshot(key: string, ids: string[]) {
  const snapshot = JSON.stringify(ids);
  if (setSafeStorageItem(key, snapshot)) pendingSnapshots.delete(key);
  else pendingSnapshots.set(key, snapshot);
  notifyUpdated();
}

export function getReadNoticeSnapshot(userId?: string | null) {
  const key = getReadStateKey(userId);
  return key ? pendingSnapshots.get(key) ?? getSafeStorageItem(key) : null;
}

export function getReadNoticeIds(userId?: string | null) {
  return parseReadNoticeIds(getReadNoticeSnapshot(userId));
}

export function markNoticeRead(id: string, userId?: string | null) {
  const expectedUserId = normalizeUserId(userId);
  const key = getReadStateKey(expectedUserId);
  if (!id || !key || !expectedUserId) return;

  const current = new Set(getReadNoticeIds(expectedUserId));
  if (!current.has(id)) {
    current.add(id);
    saveSnapshot(key, [...current]);
  }
  void requestJSON("/api/me/notices/read", {
    method: "POST", json: { noticeIds: [id], expectedUserId }, keepalive: true,
  }).catch(() => undefined);
}

export function mergeReadNoticeIdsFromServer(
  ids: string[],
  userId?: string | null,
) {
  const key = getReadStateKey(userId);
  if (!key) return;
  // Read state is append-only. An older GET can finish after a local read/POST.
  const normalized = [...new Set([...getReadNoticeIds(userId), ...ids.filter(Boolean)])];
  saveSnapshot(key, normalized);
}
