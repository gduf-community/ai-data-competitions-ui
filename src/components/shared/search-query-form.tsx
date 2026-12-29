"use client";
import { useId, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { parseSearchQuery, serializeSearchQuery, type SearchQuery } from "@/lib/search";
import { createSearchSubmission } from "@/lib/search-input";

// A canonical URL replaces the keyed form; carry only the short-lived focus intent.
let pendingSearchFocus: { path: string; q: string; expires: number } | undefined;

export function SearchQueryForm({ path, query, parameters = "", placeholder, status = "all", statuses = [], allowRegex = false }: {
  path: string; query: SearchQuery; parameters?: string; placeholder: string;
  status?: string; statuses?: readonly { value: string; label: string }[];
  allowRegex?: boolean;
}) {
  const router = useRouter();
  const feedbackId = useId();
  const [draft, setDraft] = useState(query.q);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (pendingSearchFocus?.path === path && pendingSearchFocus.q === query.q) {
      if (pendingSearchFocus.expires > Date.now()) input.current?.focus();
      pendingSearchFocus = undefined;
    }
  }, [path, query.q]);
  const navigate = useCallback((value: string, history: "push" | "replace", mode = query.mode, nextStatus = status) => {
    try {
      const next = parseSearchQuery(new URLSearchParams({ q: value, mode, pageSize: String(query.pageSize) }), { allowRegex });
      const params = serializeSearchQuery(next, new URLSearchParams(parameters));
      params.delete("status");
      if (nextStatus !== "all") params.set("status", nextStatus);
      const hash = window.location.hash.startsWith("#hit-") ? "" : window.location.hash;
      const href = path + (params.size ? "?" + params : "") + hash;
      setError(undefined);
      if (href === window.location.pathname + window.location.search + window.location.hash) return;
      if (history === "replace" && document.activeElement?.getAttribute("data-search-path") === path) {
        pendingSearchFocus = { path, q: next.q, expires: Date.now() + 5000 };
      }
      startTransition(() => router[history](href, { scroll: false }));
    } catch (error) { setError(error instanceof Error ? error.message : "无效的搜索内容。"); }
  }, [path, parameters, query.mode, query.pageSize, router, status, allowRegex]);
  const submission = useMemo(() => createSearchSubmission(navigate), [navigate]);
  useEffect(() => () => submission.cancel(), [submission]);
  return <Card asChild className="search-query-form flex-row flex-wrap gap-3 p-4">
    <form aria-busy={pending} onSubmit={event => { event.preventDefault(); submission.change(draft); submission.submit(); }}>
      <div className="min-w-0 basis-full md:min-w-48 md:flex-1"><Input ref={input} data-search-path={path} aria-label={placeholder} aria-invalid={Boolean(error)} aria-describedby={feedbackId} value={draft} maxLength={query.mode === "regex" ? 128 : 256} placeholder={placeholder}
        onChange={event => { setDraft(event.target.value); submission.change(event.target.value); }}
        onCompositionStart={() => submission.compositionStart()}
        onCompositionEnd={event => submission.compositionEnd(event.currentTarget.value)}
        onKeyDown={event => { if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault(); }} /></div>
      <Select value={query.mode} onValueChange={value => { submission.cancel(); navigate(draft, "push", value as SearchQuery["mode"]); }}>
        <SelectTrigger aria-label="搜索模式" className="w-32"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="fuzzy">模糊匹配</SelectItem><SelectItem value="exact">完整匹配</SelectItem>{allowRegex ? <SelectItem value="regex">受限正则</SelectItem> : null}</SelectContent>
      </Select>
      {statuses.length ? <Select value={status} onValueChange={value => { submission.cancel(); navigate(draft, "push", query.mode, value); }}>
        <SelectTrigger aria-label="状态筛选" className="w-40"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">全部状态</SelectItem>{statuses.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select>
        : null}
      <Button type="submit" loading={pending}>搜索</Button>
      <Button type="button" variant="outline" onClick={() => { if (query.q || query.page > 1) pendingSearchFocus = { path, q: "", expires: Date.now() + 5000 }; setDraft(""); submission.clear(); input.current?.focus(); }}>清空搜索</Button>
      <span id={feedbackId} role={error ? "alert" : "status"} className="basis-full text-sm empty:hidden">{error ?? (pending ? "正在更新搜索结果…" : "")}</span>
      {query.mode === "regex" ? <p className="basis-full text-sm">区分大小写，保留原始空格。支持字面文本、^/$、点、字符集合及0至16次有界重复；不支持分组、范围、无界重复或自定义flags。</p> : null}
    </form>
  </Card>;
}
