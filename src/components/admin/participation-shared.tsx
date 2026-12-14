"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePortalSession } from "@/components/notifications/notice-popup";
import { HttpRequestError, isAbortError, requestJSON } from "@/lib/http-client";
import type { ParticipationMetadata, ParticipationTrend } from "@/lib/admin/analytics-types";
import { analyticsDate, analyticsErrorMessage, analyticsRate, participationBasisLabels, registrationLabels } from "@/lib/admin/participation-query";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";

export function useParticipationRead<T>(path: string | null, jsonBody?: string) {
  const session = usePortalSession();
  const identity = session.status === "ready" && session.user?.capabilities.canReadAnalytics
    ? JSON.stringify([session.user.id, session.user.roles, session.user.scopedCompetitionIds, session.user.capabilities]) : null;
  const key = identity && path ? `${identity}:${path}:${jsonBody ?? ""}` : null;
  const [state, setState] = useState<{ session: typeof session; key: string; data?: T; status?: number; error?: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!key || !path) return;
    const controller = new AbortController(); request.current = controller;
    const timer = setTimeout(() => controller.abort(), 30_000);
    void requestJSON<T>(path, { cache: "no-store", signal: controller.signal,
      ...(jsonBody ? { method: "POST", body: jsonBody, headers: { "Content-Type": "application/json" } } : {}),
    }).then(data => {
      if (!controller.signal.aborted) setState({ session, key, data });
    }).catch((error: unknown) => {
      if (request.current !== controller) return;
      if (controller.signal.aborted && isAbortError(error)) {
        setState({ session, key, error: "读取超时，请重试。" }); return;
      }
      const status = error instanceof HttpRequestError ? error.status : undefined;
      setState({ session, key, status, error: analyticsErrorMessage(status) });
    }).finally(() => clearTimeout(timer));
    return () => { request.current = null; controller.abort(); clearTimeout(timer); };
  }, [key, path, revision, session, jsonBody]);
  // Returning to an earlier key must await a fresh authorization check, including reopened details.
  const current = state?.key === key && state.session === session ? state : null;
  if (state && !current) setState(null);
  return { data: current?.data ?? null, error: session.status === "error" ? "无法确认当前会话，请刷新。" : session.status === "ready" && !identity ? analyticsErrorMessage(session.user ? 403 : 401) : current?.error ?? null,
    status: current?.status, loading: !!path && !current, refresh: () => { request.current?.abort(); setState(null); setRevision(value => value + 1); } };
}

export function ParticipationTable({ className, ...props }: React.ComponentProps<typeof Table>) {
  return (
    <Table
      className={cn("caption-top text-left tabular-nums [&_td]:whitespace-normal [&_th]:whitespace-normal", className)}
      {...props}
    />
  );
}

export function LifecycleTable({ caption, rows, fractionLabel }: {
  caption: string;
  rows: ParticipationTrend["lifecycle"];
  fractionLabel?: string;
}) {
  return (
    <ParticipationTable>
      <caption>{caption}</caption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">进度 τ</TableHead>
          <TableHead scope="col">窗口累计（人）</TableHead>
          {fractionLabel && <TableHead scope="col">{fractionLabel}</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(row => (
          <TableRow key={row.tau}>
            <TableHead scope="row">{analyticsRate(row.tau)}</TableHead>
            <TableCell>{row.count}</TableCell>
            {fractionLabel && <TableCell>{analyticsRate(row.fraction)}</TableCell>}
          </TableRow>
        ))}
      </TableBody>
    </ParticipationTable>
  );
}

export function ParticipationPanel({ title, children }: { title: string; children: ReactNode }) {
  return <Card><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent className="space-y-4">{children}</CardContent></Card>;
}
export function ParticipationReadState({ loading, error, refresh }: { loading: boolean; error: string | null; refresh: () => void }) {
  if (error) return <div role="alert" className="rounded-md border p-4">{error} <Button variant="outline" onClick={refresh}>重试</Button></div>;
  if (loading) return <LoadingStatus>正在读取当前授权范围的统计…</LoadingStatus>;
  return null;
}
export const coverageLabels = { complete: "完整", partial: "部分", unavailable: "不可恢复", notApplicable: "不适用" };
export function ParticipationProvenance({ data }: { data: ParticipationMetadata }) {
  return <details className="rounded-md border p-3 text-sm"><summary>统计口径与数据覆盖 · {coverageLabels[data.dataStatus]}</summary>
    <dl className="mt-3 grid gap-2 sm:grid-cols-2"><div><dt>指标版本</dt><dd>{data.metricVersion}</dd></div><div><dt>统计口径</dt><dd>{participationBasisLabels[data.countingBasis]}；{data.statusScope.map(value => registrationLabels[value] ?? value).join(" / ")}</dd></div>
      <div><dt>统计时点 / 数据截至</dt><dd>{analyticsDate(data.asOf)} / {analyticsDate(data.dataThrough)}</dd></div><div><dt>时区</dt><dd>{data.timezone}</dd></div>
      <div><dt>身份 / 历史 / 学籍覆盖</dt><dd>{coverageLabels[data.coverage.identity]} / {coverageLabels[data.coverage.history]} / {coverageLabels[data.coverage.demographics]}</dd></div>
      {data.populationAsOf && <div><dt>平台学生总体</dt><dd>当前资料 · 已验证且有效的平台学生（{data.cohort}） · {analyticsDate(data.populationAsOf)}</dd></div>}
    </dl></details>;
}
