"use client";

import { useEffect, useRef, useState } from "react";
import { isAbortError, requestJSON } from "@/lib/http-client";
import { toast } from "@/lib/i18n/toast";

// Each editor has one replaceable detail read and at most one non-retryable write.
export function useEditorRequests(reload: () => void) {
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const detail = useRef<AbortController | null>(null);
  const writing = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      detail.current?.abort();
    };
  }, []);

  function cancelDetail() {
    detail.current?.abort();
    detail.current = null;
    setDetailLoading(false);
  }

  function busy() {
    return writing.current || !mounted.current;
  }

  async function loadDetail<T>(url: string, apply: (value: T) => void, fallback: string) {
    if (busy()) return;
    cancelDetail();
    const controller = new AbortController();
    detail.current = controller;
    setDetailLoading(true);
    try {
      const value = await requestJSON<T>(url, { cache: "no-store", signal: controller.signal });
      if (!controller.signal.aborted) apply(value);
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) {
        toast.error(error instanceof Error ? error.message : fallback);
      }
    } finally {
      if (mounted.current && detail.current === controller) {
        detail.current = null;
        setDetailLoading(false);
      }
    }
  }

  async function write(send: () => Promise<unknown>) {
    if (busy()) return false;
    writing.current = true;
    cancelDetail();
    setSaving(true);
    try {
      await send();
      if (!mounted.current) return false;
      reload();
      return true;
    } catch (error) {
      if (mounted.current) throw error;
      return false;
    } finally {
      writing.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return { detailLoading, cancelDetail, loadDetail, saving, busy, write };
}
