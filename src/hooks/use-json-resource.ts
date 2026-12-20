"use client";

import { useCallback, useEffect, useState } from "react";
import { HttpRequestError, requestJSON } from "@/lib/http-client";

// The URL identifies the whole response, including the page and filters.
export function useJSONResource<T>(url: string, parse: (payload: unknown) => T) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ url: string; revision: number; data?: T; error?: string }>();
  const reload = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    void requestJSON<unknown>(url, { cache: "no-store", signal: controller.signal })
      .then(parse)
      .then(data => {
        if (!controller.signal.aborted) setResult({ url, revision, data });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const denied = error instanceof HttpRequestError && [401, 403, 404].includes(error.status);
        setResult(current => ({ url, revision,
          data: !denied && current?.url === url ? current.data : undefined,
          error: error instanceof Error ? error.message : "加载失败，请重试",
        }));
      });
    return () => controller.abort();
  }, [url, revision, parse]);
  const current = result?.url === url && result.revision === revision;
  return { data: result?.url === url ? result.data : undefined, loading: !current,
    error: current ? result.error : undefined, reload };
}
