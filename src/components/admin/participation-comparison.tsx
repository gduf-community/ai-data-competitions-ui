"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ParticipationComparison, ParticipationList } from "@/lib/admin/analytics-types";
import { analyticsDuration, analyticsNumber, analyticsRate, competitionSelection, participationBasisLabels } from "@/lib/admin/participation-query";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GroupTable } from "./participation-distribution";
import { ParticipationPanel, ParticipationProvenance, ParticipationReadState, useParticipationRead, coverageLabels } from "./participation-shared";

export function CompetitionSelection({ max }: { max: number }) {
  const params = useSearchParams();
  const pathname = usePathname(), router = useRouter();
  const { ids, query, error } = competitionSelection(params, max);
  const options = new URLSearchParams({ pageSize: "50", page: params.get("page") || "1" });
  if (params.get("q")) options.set("q", params.get("q")!);
  const read = useParticipationRead<ParticipationList>("/api/admin/analytics/competitions?" + options);
  const data = read.data;
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(query);
    for (const key of ["q", "page", "threshold"]) if (params.has(key)) next.set(key, params.get(key)!);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value); else next.delete(key);
    }
    router.push(pathname + "?" + next);
  };
  return <ParticipationPanel title={`选择 2 至 ${max} 场授权赛事（已选 ${ids.length} 场）`}>
    <form key={params.get("q")} className="flex flex-wrap items-end gap-3" onSubmit={event => {
      event.preventDefault();
      update({ q: String(new FormData(event.currentTarget).get("q") ?? "").trim(), page: "1" });
    }}>
      <label className="text-sm">查找赛事<Input name="q" maxLength={120} defaultValue={params.get("q") ?? ""} /></label>
      <Button type="submit">查找</Button>
      <label className="text-sm">统一口径 <select className="rounded border bg-background p-2" value={query.get("countingBasis") ?? "current-effective"} onChange={event => update({ countingBasis: event.target.value })}>
        {Object.entries(participationBasisLabels).filter(([value]) => value !== "record").map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <Button type="button" variant="outline" onClick={() => update({ ids: "" })}>清空选择</Button>
    </form>
    {error && <p role="alert">{error} 请清空后重新选择。</p>}
    <ParticipationReadState {...read} />
    {data && <><div className="grid max-h-64 gap-2 overflow-y-auto p-1 md:grid-cols-2">
      {data.competitions.map(item => {
        const chosen = ids.includes(item.competitionId);
        return <label key={item.competitionId} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm has-checked:bg-muted">
          <input type="checkbox" checked={chosen} disabled={!!error || (!chosen && ids.length >= max)}
            onChange={() => update({ ids: (chosen ? ids.filter(id => id !== item.competitionId) : [...ids, item.competitionId]).join(",") })} />
          {item.title} · {item.competitionYear}
        </label>;
      })}
      {!data.competitions.length && <p role="status">没有匹配的授权赛事。</p>}
    </div><div className="flex gap-3">
      <Button variant="outline" disabled={data.page <= 1} onClick={() => update({ page: String(data.page - 1) })}>上一页</Button>
      <Button variant="outline" disabled={data.page * data.pageSize >= data.total} onClick={() => update({ page: String(data.page + 1) })}>下一页</Button>
    </div></>}
    {ids.length < 2 && !error && <p role="status" className="text-muted-foreground">至少选择两场比赛后显示结果。</p>}
  </ParticipationPanel>;
}

export function ParticipationComparisonView() {
  const params = useSearchParams();
  const { query, ready } = competitionSelection(params, 10);
  const read = useParticipationRead<ParticipationComparison>(ready ? "/api/admin/analytics/compare?" + query : null);
  const [fraction, setFraction] = useState(false);
  const [dimension, setDimension] = useState<"byGrade" | "byMajor" | "joint">("byGrade");
  const [rates, setRates] = useState(false);
  const data = read.data;
  return <div className="space-y-6 px-4 lg:px-6">
    <PageHeader eyebrow="竞赛数据分析" title="多赛事比较" description="比较规模、已观察的报名周期与参与群体。参赛资格和面向群体可能不同，差异不代表因果关系。" actions={<Link className="underline" href="/admin/analytics">返回单赛分析</Link>} />
    <CompetitionSelection max={10} />
    <ParticipationReadState {...read} />
    {data && <>
      <ParticipationProvenance data={data} />
      <ParticipationPanel title="报名规模">
        <div className="overflow-x-auto"><table className="w-full min-w-[55rem] text-left text-sm"><caption>平台学生报名率按同一总体时点计算</caption>
          <thead><tr>{["赛事 / 适用范围", "记录（条）", "学生（人）", "独立队伍（队）", "时长 / 窗口版本", "平台学生报名率", "覆盖"].map(label => <th className="p-2" key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{data.competitions.map(item => <tr key={item.competitionId} className="border-t">
            <th className="p-2 text-left" scope="row">{item.title}<p className="font-normal">{item.category} · {item.registrationMode === "team" ? "团队" : "个人"} · {item.targetAudience ?? "面向群体未知"} · {item.eligibility ?? "资格未知"}</p></th>
            <td>{item.counts.recordCount}</td><td>{item.counts.participantCount}</td>
            <td>{item.teamCoverage === "notApplicable" ? "不适用" : analyticsNumber(item.counts.teamCount)}</td>
            <td>{analyticsDuration(item.registrationStartAt, item.registrationEndAt)} / {item.windowVersion ?? "未知"}</td>
            <td>{analyticsRate(item.platformParticipationRate)}（{item.rateNumerator} / {item.populationCount}）</td>
            <td>{coverageLabels[item.coverage.history]}历史 · {coverageLabels[item.coverage.identity]}身份</td>
          </tr>)}</tbody>
        </table></div>
      </ParticipationPanel>
      <ParticipationPanel title="生命周期比较">
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={fraction} onChange={event => setFraction(event.target.checked)} />使用最终比例 F</label>
        <p className="text-sm">横轴为各赛窗口进度 τ。只有已结束、历史完整且最终人数大于零的赛事可计算 F。</p>
        <div className="h-80 min-w-0" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><LineChart>
          <CartesianGrid strokeDasharray="3 3" /><XAxis type="number" dataKey="tau" domain={[0, 1]} tickFormatter={analyticsRate} />
          <YAxis allowDecimals={fraction} tickFormatter={fraction ? analyticsRate : undefined} width={68} />
          <Tooltip /><Legend />
          {data.competitions.map((item, i) => <Line key={item.competitionId} name={item.title} data={item.lifecycle}
            dataKey={fraction ? "fraction" : "count"} stroke={`var(--chart-${i % 5 + 1})`} strokeDasharray={i >= 5 ? "6 3" : undefined} dot={false} />)}
        </LineChart></ResponsiveContainer></div>
        {data.competitions.map(item => <details key={item.competitionId} className="rounded-md border p-3"><summary>{item.title} · {item.lifecycle.length} 个观察点{!item.lifecycle.some(row => row.fraction != null) && " · 最终比例不适用"}</summary>
          <table className="mt-3 w-full text-left text-sm"><caption>{item.title} 的已观察进度</caption><thead><tr><th scope="col">进度 τ</th><th scope="col">窗口累计（人）</th><th scope="col">最终比例 F</th></tr></thead>
            <tbody>{item.lifecycle.map(row => <tr key={row.tau}><th scope="row">{analyticsRate(row.tau)}</th><td>{row.count}</td><td>{analyticsRate(row.fraction)}</td></tr>)}</tbody></table>
        </details>)}
      </ParticipationPanel>
      <ParticipationPanel title="参与群体比较">
        <label>分组 <select className="rounded border bg-background p-2" value={dimension} onChange={event => setDimension(event.target.value as typeof dimension)}><option value="byGrade">年级</option><option value="byMajor">专业</option><option value="joint">年级 × 专业</option></select></label>
        <label className="ml-3 inline-flex items-center gap-2"><input type="checkbox" checked={rates} onChange={event => setRates(event.target.checked)} />按平台学生报名率</label>
        <div className="grid gap-4 xl:grid-cols-2">{data.competitions.map(item => <GroupTable key={item.competitionId} title={item.title} rows={item.distribution[dimension]} joint={dimension === "joint"} rates={rates} />)}</div>
      </ParticipationPanel>
    </>}
  </div>;
}
