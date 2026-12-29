"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { MessageCircle } from "lucide-react";
import { usePortalSession } from "@/contexts/portal-session";
import { Button } from "@/components/ui/button";
import { CLIENT_SESSION_EVENT } from "@/lib/auth/client-session";
import { unreadSchema, type MessagingAccess } from "@/lib/contracts/messages";
import { accessLost, messageRequest } from "@/lib/messages";

// One request at a time. Changing the account or view aborts in-flight reads.
export function useMessagePoll(scope: string | null, interval: number,
  read: (signal: AbortSignal) => Promise<void>, failed: (error: unknown) => void) {
  const load = useEffectEvent(read);
  const onError = useEffectEvent(failed);
  useEffect(() => {
    if (!scope) return;
    let timer: ReturnType<typeof setTimeout>;
    let current: AbortController | undefined;
    let delay = interval;
    async function refresh() {
      clearTimeout(timer);
      current?.abort();
      if (document.hidden) return;
      const controller = current = new AbortController();
      try {
        await load(controller.signal);
        delay = interval;
      } catch (error) {
        if (controller.signal.aborted) return;
        onError(error);
        delay = Math.min(60_000, delay * 2);
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, delay);
    }
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      clearTimeout(timer);
      current?.abort();
    };
  }, [scope, interval]);
}

const Context = createContext<{
  access?: MessagingAccess;
  userId: string;
  verifying: boolean;
  error: boolean;
  revision: number;
  refresh: () => void;
}>({ userId: "", verifying: true, error: false, revision: 0, refresh: () => {} });

export function useMessaging() {
  return useContext(Context);
}

export function MessagingProvider({ children }: { children: ReactNode }) {
  const session = usePortalSession();
  const [state, setState] = useState<{ id: string; access?: MessagingAccess }>();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  // Focus revalidates the portal session. Mask the conversation until confirmed,
  // but preserve draft input in memory if the same person returns.
  const id = session.user?.role === "teacher_user" ? undefined : session.user?.id;
  const userId = (session.status === "loading" ? state?.id : id) ?? "";
  const snapshot = state?.id === userId ? state : undefined;
  useEffect(() => {
    const clear = () => setState(undefined);
    window.addEventListener(CLIENT_SESSION_EVENT, clear);
    return () => window.removeEventListener(CLIENT_SESSION_EVENT, clear);
  }, []);
  useMessagePoll(id ? id + revision : null, 30_000, async signal => {
    const access = await messageRequest(userId, "unread", unreadSchema, { signal });
    if (!signal.aborted) setState({ id: userId, access });
  }, cause => {
    // A temporary badge refresh failure must not discard an open chat's draft or retry key.
    setState(previous => previous?.id === userId && !accessLost(cause) ? previous : { id: userId });
  });
  return <Context value={{
    access: snapshot?.access, userId, verifying: session.status === "loading" || Boolean(id && !snapshot),
    error: session.status === "error" || Boolean(snapshot && !snapshot.access), revision, refresh,
  }}>{children}</Context>;
}

export function MessageLink({ className = "" }: { className?: string }) {
  const { access } = useMessaging();
  if (!access?.enabled) return null;
  return <Button asChild size="icon" variant="ghost" className={`relative ${className}`}>
    <Link href="/me/messages" aria-label="我的私信" title={access.unread ? `有 ${access.unread} 条未读私信` : "我的私信"}>
      <MessageCircle className="size-5" />
      {access.unread > 0 && <span className="absolute -top-1 -right-1 min-w-4 rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold text-white">
        {access.unread > 99 ? "99+" : access.unread}
      </span>}
    </Link>
  </Button>;
}
