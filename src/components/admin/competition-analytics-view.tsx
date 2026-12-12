"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { usePortalSession } from "@/components/notifications/notice-popup";
import { HttpRequestError, isAbortError, requestJSON } from "@/lib/http-client";
import type { ParticipationList, ParticipationMetadata, ParticipationOverview } from "@/lib/admin/analytics-types";
import { analyticsDateInput, analyticsDuration, registrationLabels, analyticsDate, analyticsErrorMessage, analyticsNumber, analyticsRate, participationBasisLabels, participationQuery, participationTab, participationTabs } from "@/lib/admin/participation-query";
import { competitionStatusLabelMap, competitionStatusValues } from "@/lib/competition-status";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";

export function useParticipationRead<T>(path: string | null) {
  const session = usePortalSession();
  const identity = session.status === "ready" && session.user?.capabilities.canReadAnalytics
    ? JSON.stringify([session.user.id, session.user.roles, session.user.scopedCompetitionIds, session.user.capabilities]) : null;
  const key = identity && path ? `${identity}:${path}` : null;
  const [state, setState] = useState<{ session: typeof session; key: string; data?: T; status?: number; error?: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!key || !path) return;
    const controller = new AbortController(); request.current = controller;
    const timer = setTimeout(() => controller.abort(), 30_000);
    void requestJSON<T>(path, { cache: "no-store", signal: controller.signal }).then(data => {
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
  }, [key, path, revision, session]);
  const current = state?.key === key && state.session === session ? state : null;
  return { data: current?.data ?? null, error: session.status === "error" ? "无法确认当前会话，请刷新。" : session.status === "ready" && !identity ? analyticsErrorMessage(session.user ? 403 : 401) : current?.error ?? null,
    status: current?.status, loading: !!path && !current, refresh: () => { request.current?.abort(); setState(null); setRevision(value => value + 1); } };
}

export function ParticipationPanel({ title, children }: { title: string; children: ReactNode }) {
  return <Card><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent className="space-y-4">{children}</CardContent></Card>;
}
export function ParticipationReadState({ loading, error, refresh }: { loading: boolean; error: string | null; refresh: () => void }) {
  if (error) return <div role="alert" className="rounded-md border p-4">{error} <Button variant="outline" onClick={refresh}>重试</Button></div>;
  if (loading) return <LoadingStatus>正在读取当前授权范围的统计…</LoadingStatus>;
  return null;
}
const coverageLabels = { complete: "完整", partial: "部分", unavailable: "不可恢复", notApplicable: "不适用" };
export function ParticipationProvenance({ data }: { data: ParticipationMetadata }) {
  return <details className="rounded-md border p-3 text-sm"><summary>统计口径与数据覆盖 · {coverageLabels[data.dataStatus]}</summary>
    <dl className="mt-3 grid gap-2 sm:grid-cols-2"><div><dt>指标版本</dt><dd>{data.metricVersion}</dd></div><div><dt>统计口径</dt><dd>{participationBasisLabels[data.countingBasis]}；{data.statusScope.map(value => registrationLabels[value] ?? value).join(" / ")}</dd></div>
      <div><dt>统计时点 / 数据截至</dt><dd>{analyticsDate(data.asOf)} / {analyticsDate(data.dataThrough)}</dd></div><div><dt>时区</dt><dd>{data.timezone}</dd></div>
      <div><dt>身份 / 历史 / 学籍覆盖</dt><dd>{coverageLabels[data.coverage.identity]} / {coverageLabels[data.coverage.history]} / {coverageLabels[data.coverage.demographics]}</dd></div>
      {data.populationAsOf && <div><dt>平台学生总体</dt><dd>当前资料 · 已验证且有效的平台学生（{data.cohort}） · {analyticsDate(data.populationAsOf)}</dd></div>}
    </dl></details>;
}
function SharedFilters({ list = false }: { list?: boolean }) {
  const params = useSearchParams(), router = useRouter(), pathname = usePathname();
  return <form key={params.toString()} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={event => {
    event.preventDefault(); const next = participationQuery(new URLSearchParams(params.toString()), list);
    const fields = new FormData(event.currentTarget);
    for (const [key, value] of fields) { const text = String(value).trim(); if (text) next.set(key, ["from", "to"].includes(key) ? new Date(`${text}+08:00`).toISOString() : text); else next.delete(key); }
    next.delete("page"); next.delete("snapshotToken"); next.delete("asOf");
    const tab = params.get("tab"); if (!list && tab) next.set("tab", tab);
    router.push(`${pathname}?${next}`);
  }}>
    {list && <><label className="space-y-1 text-sm">赛事名称<Input name="q" defaultValue={params.get("q") ?? ""} maxLength={120} /></label>
      <label className="space-y-1 text-sm">类别<Input name="category" defaultValue={params.get("category") ?? ""} maxLength={120} /></label>
      <label className="space-y-1 text-sm">年份<Input name="year" type="number" min={1900} max={2200} defaultValue={params.get("year") ?? ""} /></label>
      <label className="space-y-1 text-sm">比赛状态<select className="h-9 w-full rounded-md border bg-background px-3" name="competitionStatus" defaultValue={params.get("competitionStatus") ?? ""}><option value="">全部</option>{competitionStatusValues.map(value => <option key={value} value={value}>{competitionStatusLabelMap[value]}</option>)}</select></label></>}
    <label className="space-y-1 text-sm">人数口径<select className="h-9 w-full rounded-md border bg-background px-3" name="countingBasis" defaultValue={params.get("countingBasis") ?? "current-effective"}>{Object.entries(participationBasisLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label className="space-y-1 text-sm">报名状态<select className="h-9 w-full rounded-md border bg-background px-3" name="registrationStatus" defaultValue={params.get("registrationStatus") ?? ""}><option value="">按人数口径</option>{Object.entries(registrationLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label className="space-y-1 text-sm">提交时间起（含）<Input name="from" type="datetime-local" defaultValue={analyticsDateInput(params.get("from"))} /></label>
    <label className="space-y-1 text-sm">提交时间止<Input name="to" type="datetime-local" defaultValue={analyticsDateInput(params.get("to"))} /></label>
    {list && <label className="space-y-1 text-sm">排序<select className="h-9 w-full rounded-md border bg-background px-3" name="sort" defaultValue={params.get("sort") ?? "deadline"}><option value="deadline">报名截止</option><option value="participants">已识别人数</option><option value="title">赛事名称</option></select></label>}
    <Button type="submit" className="self-end">应用筛选</Button>
  </form>;
}
export function ParticipationListView() {
  const params = useSearchParams(); const query = participationQuery(new URLSearchParams(params.toString()), true);
  const read = useParticipationRead<ParticipationList>(`/api/admin/analytics/competitions?${query}`);
  const data = read.data;
  return <div className="space-y-6 px-4 lg:px-6"><PageHeader eyebrow="竞赛数据分析" title="赛事报名分析" description="以比赛为单位，分别查看报名记录、已识别学生、独立队伍与关联平台用户。" />
    <SharedFilters list /><ParticipationReadState {...read} />
    {data && <><ParticipationProvenance data={data} /><ParticipationPanel title={`授权赛事（${analyticsNumber(data.total)} 场）`}>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">当前筛选内的赛事统计；未知队伍数不会替换为报名记录数。</caption><thead><tr>{["赛事", "报名窗口", "记录 / 人数", "独立队伍", "关联平台 / 通过人数", "平台学生报名率"].map(value => <th className="p-3" scope="col" key={value}>{value}</th>)}</tr></thead>
        <tbody>{data.competitions.map(item => <tr key={item.competitionId} className="border-t"><th scope="row" className="p-3 font-normal"><Link className="underline" href={`/admin/analytics/competitions/${encodeURIComponent(item.competitionId)}?${participationQuery(query)}`}>{item.title}</Link><p className="text-xs text-muted-foreground">{item.category} · {item.competitionYear} · {competitionStatusLabelMap[item.competitionStatus as keyof typeof competitionStatusLabelMap] ?? item.competitionStatus}</p></th>
          <td className="p-3">{analyticsDate(item.registrationStartAt)}<br />至 {analyticsDate(item.registrationEndAt)}<p className="text-xs text-muted-foreground">{analyticsDuration(item.registrationStartAt, item.registrationEndAt)}</p></td><td className="p-3">{analyticsNumber(item.counts.recordCount)} 条 / {analyticsNumber(item.counts.participantCount)} 人</td>
          <td className="p-3">{item.teamCoverage === "notApplicable" ? "不适用" : `${analyticsNumber(item.counts.teamCount)} 队`}<p className="text-xs text-muted-foreground">队伍覆盖：{coverageLabels[item.teamCoverage]}</p></td><td className="p-3">{analyticsNumber(item.counts.platformParticipantCount)} / {analyticsNumber(item.counts.approvedParticipantCount)} 人</td>
          <td className="p-3">{analyticsRate(item.platformParticipationRate)}<p className="text-xs text-muted-foreground">{item.rateNumerator} / {item.populationCount} 平台学生</p></td></tr>)}</tbody></table></div>
      {data.competitions.length === 0 && <p role="status">当前筛选没有赛事，请调整条件。</p>}
      <nav aria-label="赛事分页" className="flex items-center gap-4"><PageLink query={query} page={data.page - 1} disabled={data.page <= 1}>上一页</PageLink><span>第 {data.page} 页 · 每页 {data.pageSize} 场</span><PageLink query={query} page={data.page + 1} disabled={data.page * data.pageSize >= data.total}>下一页</PageLink></nav>
    </ParticipationPanel></>}
  </div>;
}
function PageLink({ query, page, disabled, children }: { query: URLSearchParams; page: number; disabled: boolean; children: ReactNode }) {
  const next = new URLSearchParams(query); next.set("page", String(page));
  return disabled ? <span aria-disabled="true" className="text-muted-foreground">{children}</span> : <Link className="underline" href={`/admin/analytics?${next}`}>{children}</Link>;
}
export function ParticipationOverviewPanel({ data }: { data: ParticipationOverview }) {
  const item = data.competition;
  const values = [["报名记录", `${analyticsNumber(item.counts.recordCount)} 条`], ["已识别学生", `${analyticsNumber(item.counts.participantCount)} 人`], ["独立队伍", item.teamCoverage === "notApplicable" ? "不适用" : `${analyticsNumber(item.counts.teamCount)} 队`], ["关联平台用户", `${analyticsNumber(item.counts.platformParticipantCount)} 人`], ["当前审核通过", `${analyticsNumber(item.counts.approvedParticipantCount)} 人`], ["未识别成员", `${analyticsNumber(item.counts.unresolvedMemberRecordCount)} 条成员记录`]];
  return <><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{values.map(([title, value]) => <ParticipationPanel key={title} title={title}><p className="text-2xl font-semibold tabular-nums">{value}</p></ParticipationPanel>)}</div>
    <ParticipationPanel title="窗口、覆盖与平台学生报名率"><dl className="grid gap-3 sm:grid-cols-2"><div><dt>报名窗口（北京时间）</dt><dd>{analyticsDate(item.registrationStartAt)} 至 {analyticsDate(item.registrationEndAt)}</dd></div><div><dt>报名入口首次公开</dt><dd>{analyticsDate(item.entryPublishedAt)}</dd></div><div><dt>时长 / 报名周期 / 窗口版本</dt><dd className="break-all">{analyticsDuration(item.registrationStartAt, item.registrationEndAt)} / {item.episodeId ?? "未知"} / {item.windowVersion ?? "未知"}</dd></div><div><dt>平台学生报名率</dt><dd>{analyticsRate(item.platformParticipationRate)}（{item.rateNumerator} / {item.populationCount}）</dd></div></dl>
      <p className="text-sm text-muted-foreground">队伍覆盖：{coverageLabels[item.teamCoverage]}。团队报名记录 {item.counts.teamRegistrationRecordCount} 条不等于独立队伍。平台学生报名率只描述平台注册学生，不代表全校参与率。</p></ParticipationPanel></>;
}
export function ParticipationDetailView({ competitionId }: { competitionId: string }) {
  const params = useSearchParams(); const query = participationQuery(new URLSearchParams(params.toString()));
  const tab = participationTab(params.get("tab"));
  const read = useParticipationRead<ParticipationOverview>(`/api/admin/analytics/competitions/${encodeURIComponent(competitionId)}/overview?${query}`);
  const data = read.data; const titles = { overview: "概况", trend: "趋势", distribution: "群体分布", participants: "参赛人员" };
  return <div className="space-y-6 px-4 lg:px-6"><PageHeader eyebrow="竞赛数据分析" title={data?.competition.title ?? "单赛分析"} description="所有标签共享比赛、状态、时间范围与统计口径。" actions={<Link className="underline" href="/admin/analytics">返回赛事列表</Link>} />
    <SharedFilters /><nav className="flex flex-wrap gap-3" aria-label="单赛分析标签">{participationTabs.map(value => { const next = new URLSearchParams(query); next.set("tab", value); return <Link key={value} aria-current={tab === value ? "page" : undefined} className={`rounded-md border px-4 py-2 ${tab === value ? "bg-primary text-primary-foreground" : ""}`} href={`?${next}`}>{titles[value]}</Link>; })}</nav>
    <ParticipationReadState {...read} />{data && <><ParticipationProvenance data={data} />{tab === "overview" ? <ParticipationOverviewPanel data={data} /> : <ParticipationPanel title={titles[tab]}><p>该标签由对应专项交付，尚未提供可用数据。</p></ParticipationPanel>}</>}
  </div>;
}
