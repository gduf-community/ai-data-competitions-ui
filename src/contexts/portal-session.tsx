"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CLIENT_SESSION_EVENT, fetchClientSessionUser, type ClientSessionUser } from "@/lib/auth/client-session";

type PortalSession = {
  user: ClientSessionUser | null;
  navbarUser?: Pick<ClientSessionUser, "name" | "role"> | null;
  status: "loading" | "ready" | "error";
};
const initialSession: PortalSession = { user: null, status: "loading" };
const PortalSessionContext = createContext<PortalSession>(initialSession);

export function usePortalSession() { return useContext(PortalSessionContext); }

export function HideForTeacher({ children }: { children: React.ReactNode }) {
  const { navbarUser } = usePortalSession();
  return navbarUser?.role === "teacher_user" ? null : children;
}

export function PortalSessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<PortalSession>(initialSession);
  const pathname = usePathname();

  useEffect(() => {
    let active = true;
    let generation = 0;
    const refresh = (event?: Event) => {
      const invalidated = event?.type === CLIENT_SESSION_EVENT;
      if (!invalidated && document.visibilityState === "hidden") return;
      const current = ++generation;
      // Only the navigation label survives revalidation. Private views wait for the new identity.
      // Explicitly clear any server-rendered name too. Undefined permits the initial server fallback.
      setSession(previous => ({ ...initialSession, navbarUser: invalidated ? null : previous.navbarUser }));
      if (document.visibilityState === "hidden") return;
      // A request started before switching tabs may still carry the previous cookie.
      void fetchClientSessionUser({ fresh: event?.type === "focus" || event?.type === "visibilitychange" }).then(user => {
        if (active && current === generation) {
          setSession({ user, navbarUser: user && { name: user.name, role: user.role }, status: "ready" });
        }
      }).catch(() => {
        if (active && current === generation) setSession({ user: null, navbarUser: null, status: "error" });
      });
    };
    refresh();
    window.addEventListener(CLIENT_SESSION_EVENT, refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.removeEventListener(CLIENT_SESSION_EVENT, refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname]);

  return <PortalSessionContext value={session}>{children}</PortalSessionContext>;
}
