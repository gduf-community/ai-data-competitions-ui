"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { HttpRequestError, requestJSON } from "@/lib/http-client";

type CommandState = { pending: boolean; error?: string; success?: string };
type TeamRequest = <T>(url: string, init: { method: string; json: unknown; headers: Record<string, string>; signal: AbortSignal }) => Promise<T>;

// A lost response can be retried with the same key. Changed input starts a new command.
export function createTeamCommand(request: TeamRequest = requestJSON) {
  let active = true, pending = false;
  let controller: AbortController | undefined;
  let previous: { fingerprint: string; key: string } | undefined;
  return {
    async run<T>(url: string, json: unknown, method: string, update: (state: CommandState) => void, refresh: () => void): Promise<T | undefined> {
      if (!active || pending) return;
      const fingerprint = method + url + JSON.stringify(json);
      if (previous?.fingerprint !== fingerprint) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        previous = { fingerprint, key: Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("") };
      }
      pending = true;
      controller = new AbortController();
      update({ pending: true });
      try {
        const result = await request<T>(url, { method, json, headers: { "Idempotency-Key": previous.key }, signal: controller.signal });
        if (!active) return;
        previous = undefined;
        update({ pending: false, success: "操作成功，已刷新当前状态。" });
        refresh();
        return result;
      } catch (error) {
        if (!active) return;
        if (error instanceof HttpRequestError && error.status === 409) {
          previous = undefined;
          refresh();
        }
        update({ pending: false, error: error instanceof HttpRequestError && error.status === 401
          ? "登录已失效，请重新登录后返回此页。" : error instanceof Error ? error.message : "操作失败，请重试。" });
      } finally {
        pending = false;
      }
    },
    dispose() { active = false; controller?.abort(); },
  };
}

export function useTeamCommand(refresh: () => void) {
  const [state, setState] = useState<CommandState>({ pending: false });
  const current = useRef<ReturnType<typeof createTeamCommand> | null>(null);
  useLayoutEffect(() => {
    current.current = createTeamCommand();
    return () => { current.current?.dispose(); current.current = null; };
  }, []);
  const run = useCallback(<T,>(url: string, json: unknown, method = "POST") =>
    current.current?.run<T>(url, json, method, setState, refresh) ?? Promise.resolve(undefined), [refresh]);
  return { ...state, run };
}
