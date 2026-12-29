"use client";

import type { UserRole } from "@/lib/types";
import type { SessionCapabilities } from "@/lib/auth/session-capabilities";
import { HttpRequestError, requestJSON } from "@/lib/http-client";

export interface ClientSessionUser {
  id: string;
  name: string;
  email: string;
  studentNo: string | null;
  image: string | null;
  role: UserRole;
  roles: UserRole[];
  scopedCompetitionIds: string[];
  scopedClubSlugs: string[];
  capabilities: SessionCapabilities;
}

export const CLIENT_SESSION_EVENT = "client-session-invalidated";
let sessionRequest: Promise<ClientSessionUser | null> | null = null;

export function invalidateClientSession() {
  sessionRequest = null;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CLIENT_SESSION_EVENT));
}

export function fetchClientSessionUser({ fresh = false } = {}) {
  // Share only concurrent reads. Authorization callers still get a fresh read
  // once the current request settles; the portal provider owns display state.
  if (!fresh && sessionRequest) return sessionRequest;
  const request = readClientSessionUser();
  sessionRequest = request;
  void request.finally(() => {
    if (sessionRequest === request) sessionRequest = null;
  }).catch(() => undefined);
  return request;
}

async function readClientSessionUser() {
  try {
    const payload = await requestJSON<{ user: ClientSessionUser }>("/api/me/session", { cache: "no-store" });
    if (!payload.user?.id) throw new Error("会话响应不完整");
    return payload.user;
  } catch (error) {
    if (error instanceof HttpRequestError && error.status === 401) return null;
    throw error;
  }
}
