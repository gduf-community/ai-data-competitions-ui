"use client";

import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/ui/select";
import { StatsCard } from "@/components/shared/stats-card";
import { type ReactNode } from "react";
import { ParticipationTable, ParticipationPanel, ParticipationProvenance, ParticipationReadState, coverageLabels, useParticipationRead } from "./participation-shared";
import { DistributionView } from "./participation-distribution";
import { ParticipantView } from "./participation-roster";
import { TrendView } from "./participation-trend";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ParticipationList, ParticipationOverview } from "@/lib/admin/analytics-types";
import { rosterQuery, analyticsDateInput, analyticsDuration, registrationLabels, analyticsDate, analyticsNumber, analyticsRate, participationBasisLabels, participationQuery, participationTab, participationTabs } from "@/lib/admin/participation-query";
import { competitionStatusLabelMap, competitionStatusValues } from "@/lib/competition-status";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function SharedFilters({ list = false }: { list?: boolean }) {
  const params = useSearchParams(), router = useRouter(), pathname = usePathname();
  const trend = !list && params.get("tab") === "trend";
  return <form key={params.toString()} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={event => {
    event.preventDefault();
    const input = new URLSearchParams(params.toString());
    const next = !list && params.get("tab") === "participants" ? rosterQuery(input) : participationQuery(input, list);
    const fields = new FormData(event.currentTarget);
    for (const [key, value] of fields) { const text = String(value).trim(); if (text) next.set(key, ["from", "to"].includes(key) ? new Date(`${text}+08:00`).toISOString() : text); else next.delete(key); }
    if (next.has("registrationStatus") && next.get("registrationStatus") !== params.get("registrationStatus")) next.set("countingBasis", "record");
    if (next.get("countingBasis") !== "record") next.delete("registrationStatus");
    next.delete("page"); next.delete("snapshotToken"); next.delete("asOf");
    const tab = params.get("tab"); if (!list && tab) next.set("tab", tab);
    router.push(`${pathname}?${next}`);
  }}>
    {list && <><label className="space-y-1 text-sm">赛事名称<Input name="q" defaultValue={params.get("q") ?? ""} maxLength={120} /></label>
      <label className="space-y-1 text-sm">类别<Input name="category" defaultValue={params.get("category") ?? ""} maxLength={120} /></label>
      <label className="space-y-1 text-sm">年份<Input name="year" type="number" min={1900} max={2200} defaultValue={params.get("year") ?? ""} /></label>
      <label className="space-y-1 text-sm">比赛状态<NativeSelect name="competitionStatus" defaultValue={params.get("competitionStatus") ?? ""}><option value="">全部</option>{competitionStatusValues.map(value => <option key={value} value={value}>{competitionStatusLabelMap[value]}</option>)}</NativeSelect></label></>}
    <label className="space-y-1 text-sm">人数口径<NativeSelect name="countingBasis" disabled={trend} defaultValue={trend ? "ever-submitted" : params.get("countingBasis") ?? "current-effective"}>{Object.entries(participationBasisLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</NativeSelect></label>
    <label className="space-y-1 text-sm">报名状态<NativeSelect name="registrationStatus" disabled={trend} defaultValue={trend ? "" : params.get("registrationStatus") ?? ""}><option value="">按人数口径</option>{Object.entries(registrationLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</NativeSelect></label>
    <label className="space-y-1 text-sm">提交时间起（含）<Input name="from" type="datetime-local" defaultValue={analyticsDateInput(params.get("from"))} /></label>
    <label className="space-y-1 text-sm">提交时间止<Input name="to" type="datetime-local" defaultValue={analyticsDateInput(params.get("to"))} /></label>
    {list && <label className="space-y-1 text-sm">排序<NativeSelect name="sort" defaultValue={params.get("sort") ?? "deadline"}><option value="deadline">报名截止</option><option value="participants">已识别人数</option><option value="title">赛事名称</option></NativeSelect></label>}
    {trend && <p className="text-sm text-muted-foreground">趋势固定使用累计曾提交口径，切换标签后恢复原筛选。</p>}
    <Button type="submit" className="self-end">应用筛选</Button>
  </form>;
}
export function ParticipationListView() {
  const params = useSearchParams(); const query = participationQuery(new URLSearchParams(params.toString()), true);
  const read = useParticipationRead<ParticipationList>(`/api/admin/analytics/competitions?${query}`);
  const data = read.data;
  return <div className="space-y-6 px-4 lg:px-6"><PageHeader eyebrow="竞赛数据分析" title="赛事报名分析" description="以比赛为单位，分别查看报名记录、已识别学生、独立队伍与关联平台用户。" actions={<><Button asChild variant="outline"><Link href="/admin/analytics/compare">多赛事比较</Link></Button><Button asChild variant="outline"><Link href="/admin/analytics/relations">跨赛关联</Link></Button></>} />
    <SharedFilters list /><ParticipationReadState {...read} />
    {data && <><ParticipationProvenance data={data} /><ParticipationPanel title={`授权赛事（${analyticsNumber(data.total)} 场）`}>
      <ParticipationTable className="min-w-[48rem]"><caption className="sr-only">当前筛选内的赛事统计；未知队伍数不会替换为报名记录数。</caption><TableHeader><TableRow>{["赛事", "报名窗口", "记录 / 人数", "独立队伍", "关联平台 / 通过人数", "平台学生报名率"].map(value => <TableHead className="p-3" scope="col" key={value}>{value}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{data.competitions.map(item => <TableRow key={item.competitionId}><TableHead scope="row" className="p-3 font-normal"><Link className="underline" href={`/admin/analytics/competitions/${encodeURIComponent(item.competitionId)}?${participationQuery(query)}`}>{item.title}</Link><p className="text-xs text-muted-foreground">{item.category} · {item.competitionYear} · {competitionStatusLabelMap[item.competitionStatus as keyof typeof competitionStatusLabelMap] ?? item.competitionStatus}</p></TableHead>
          <TableCell className="p-3">{analyticsDate(item.registrationStartAt)}<br />至 {analyticsDate(item.registrationEndAt)}<p className="text-xs text-muted-foreground">{analyticsDuration(item.registrationStartAt, item.registrationEndAt)}</p></TableCell><TableCell className="p-3">{analyticsNumber(item.counts.recordCount)} 条 / {analyticsNumber(item.counts.participantCount)} 人</TableCell>
          <TableCell className="p-3">{item.teamCoverage === "notApplicable" ? "不适用" : `${analyticsNumber(item.counts.teamCount)} 队`}<p className="text-xs text-muted-foreground">队伍覆盖：{coverageLabels[item.teamCoverage]}</p></TableCell><TableCell className="p-3">{analyticsNumber(item.counts.platformParticipantCount)} / {analyticsNumber(item.counts.approvedParticipantCount)} 人</TableCell>
          <TableCell className="p-3">{analyticsRate(item.platformParticipationRate)}<p className="text-xs text-muted-foreground">{item.rateNumerator} / {item.populationCount} 平台学生</p></TableCell></TableRow>)}</TableBody></ParticipationTable>
      {data.competitions.length === 0 && <p role="status">当前筛选没有赛事，请调整条件。</p>}
      <nav aria-label="赛事分页" className="flex items-center gap-4"><PageLink query={query} page={data.page - 1} disabled={data.page <= 1}>上一页</PageLink><span>第 {data.page} 页 · 每页 {data.pageSize} 场</span><PageLink query={query} page={data.page + 1} disabled={data.page * data.pageSize >= data.total}>下一页</PageLink></nav>
    </ParticipationPanel></>}
  </div>;
}
function PageLink({ query, page, disabled, children }: { query: URLSearchParams; page: number; disabled: boolean; children: ReactNode }) {
  const next = new URLSearchParams(query); next.set("page", String(page));
  return disabled ? <Button variant="outline" disabled>{children}</Button>
    : <Button asChild variant="outline"><Link href={`/admin/analytics?${next}`}>{children}</Link></Button>;
}
export function ParticipationOverviewPanel({ data }: { data: ParticipationOverview }) {
  const item = data.competition;
  const values = [["报名记录", `${analyticsNumber(item.counts.recordCount)} 条`], ["已识别学生", `${analyticsNumber(item.counts.participantCount)} 人`], ["独立队伍", item.teamCoverage === "notApplicable" ? "不适用" : `${analyticsNumber(item.counts.teamCount)} 队`], ["关联平台用户", `${analyticsNumber(item.counts.platformParticipantCount)} 人`], ["当前审核通过", `${analyticsNumber(item.counts.approvedParticipantCount)} 人`], ["未识别成员", `${analyticsNumber(item.counts.unresolvedMemberRecordCount)} 条成员记录`]];
  return <><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{values.map(([title, value]) => <StatsCard key={title} label={title} value={value} />)}</div>
    <ParticipationPanel title="窗口、覆盖与平台学生报名率"><dl className="grid gap-3 sm:grid-cols-2"><div><dt>报名窗口（北京时间）</dt><dd>{analyticsDate(item.registrationStartAt)} 至 {analyticsDate(item.registrationEndAt)}</dd></div><div><dt>报名入口首次公开</dt><dd>{analyticsDate(item.entryPublishedAt)}</dd></div><div><dt>时长 / 报名周期 / 窗口版本</dt><dd className="break-all">{analyticsDuration(item.registrationStartAt, item.registrationEndAt)} / {item.episodeId ?? "未知"} / {item.windowVersion ?? "未知"}</dd></div><div><dt>平台学生报名率</dt><dd>{analyticsRate(item.platformParticipationRate)}（{item.rateNumerator} / {item.populationCount}）</dd></div></dl>
      <p className="text-sm text-muted-foreground">队伍覆盖：{coverageLabels[item.teamCoverage]}。团队报名记录 {item.counts.teamRegistrationRecordCount} 条不等于独立队伍。平台学生报名率只描述平台注册学生，不代表全校参与率。</p></ParticipationPanel></>;
}
export function ParticipationDetailView({ competitionId }: { competitionId: string }) {
  const params = useSearchParams(); const query = participationQuery(new URLSearchParams(params.toString()));
  const tab = participationTab(params.get("tab"));
  const overviewQuery = new URLSearchParams(query);
  if (tab === "participants") overviewQuery.delete("snapshotToken");
  const read = useParticipationRead<ParticipationOverview>(`/api/admin/analytics/competitions/${encodeURIComponent(competitionId)}/overview?${overviewQuery}`);
  const data = read.data; const titles = { overview: "概况", trend: "趋势", distribution: "群体分布", participants: "参赛人员" };
  return <div className="space-y-6 px-4 lg:px-6"><PageHeader eyebrow="竞赛数据分析" title={data?.competition.title ?? "单赛分析"} description="所有标签共享比赛、状态、时间范围与统计口径。" actions={<Button asChild variant="outline"><Link href="/admin/analytics">返回赛事列表</Link></Button>} />
    <SharedFilters /><nav className="flex flex-wrap gap-3" aria-label="单赛分析标签">{participationTabs.map(value => { const next = new URLSearchParams(query); next.delete("snapshotToken"); next.set("tab", value); return <Button asChild key={value} variant={tab === value ? "default" : "outline"}><Link aria-current={tab === value ? "page" : undefined} href={`?${next}`}>{titles[value]}</Link></Button>; })}</nav>
    <ParticipationReadState {...read} />{data && <>{tab === "distribution" ? <DistributionView competitionId={competitionId} query={query} canRead={data.capabilities.canReadParticipants} /> : tab === "trend" ? <TrendView competitionId={competitionId} query={query} canRead={data.capabilities.canReadParticipants} /> : tab === "overview" ? <><ParticipationProvenance data={data} /><ParticipationOverviewPanel data={data} /></> : data.capabilities.canReadParticipants
      ? <ParticipantView key={competitionId} competitionId={competitionId} query={rosterQuery(new URLSearchParams(params.toString()))} canExport={data.capabilities.canExportParticipants} />
      : <ParticipationPanel title="参赛人员"><p role="status">当前仅有聚合统计权限，无法查看或导出人员。</p></ParticipationPanel>}</>}
  </div>;
}
