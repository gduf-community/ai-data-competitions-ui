"use client";

import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import Link from "next/link";
import type { ParticipationDistribution, ParticipationGroup } from "@/lib/admin/analytics-types";
import { analyticsRate, groupLabel, participantDrilldown } from "@/lib/admin/participation-query";
import { ParticipationTable, ParticipationPanel, ParticipationProvenance, ParticipationReadState, useParticipationRead } from "./participation-shared";

export function GroupTable({ rows, rates, title, query, token, joint = false }: {
  rows: ParticipationGroup[]; rates: boolean; title: string; query?: URLSearchParams; token?: string; joint?: boolean;
}) {
  if (!rows.length) return <p role="status">{title}暂无数据。</p>;
  const largest = Math.max(1, ...rows.map(row => row.count));
  return <ParticipationTable containerClassName="max-h-96 overflow-auto rounded-md border" className="min-w-[26rem]">
    <caption className="p-2 text-left">{title} · {rates ? "平台学生报名率（R / U）" : "已识别学生（人）及构成占比"}</caption>
    <TableHeader className="sticky top-0 z-10 bg-muted"><TableRow>
      {joint ? <><TableHead scope="col" className="p-3">年级</TableHead><TableHead scope="col" className="p-3">专业</TableHead></> : <TableHead scope="col" className="p-3">{title}</TableHead>}
      <TableHead scope="col" className="p-3">{rates ? "报名 / 总体" : "人数及分布"}</TableHead>
      <TableHead scope="col" className="p-3">{rates ? "报名率" : "构成占比"}</TableHead>
    </TableRow></TableHeader>
    <TableBody>{rows.map(row => {
      const label = [row.grade, row.major].filter(Boolean).map(groupLabel).join(" · ");
      const ratio = rates ? row.platformParticipationRate : row.share;
      const width = rates ? ratio ?? 0 : row.count / largest;
      const value = rates ? `${row.rateNumerator} / ${row.populationCount}` : row.count;
      const href = query && token && row.drilldownFilter && (!rates || row.populationCount > 0)
        ? participantDrilldown(query, { ...row.drilldownFilter, ...(rates ? { populationGroup: "true" } : {}) }, token) : null;
      const bar = <><span className="relative z-[1]">{value}</span><span aria-hidden="true" className="absolute inset-y-1 left-0 rounded-sm bg-primary/20" style={{ width: `${width * 100}%` }} /></>;
      return <TableRow key={JSON.stringify([row.grade, row.major])}>
        <TableHead scope="row" className="p-3 font-medium">{joint ? groupLabel(row.grade) : label}</TableHead>
        {joint && <TableCell className="p-3">{groupLabel(row.major)}</TableCell>}
        <TableCell className="min-w-32 p-1">{href ? <Link prefetch={false} className="relative block p-2 underline" href={href} aria-label={`查看${label}的${rates ? "平台注册报名" : "报名"}人员，${value}`}>{bar}</Link> : <div className="relative p-2">{bar}</div>}</TableCell>
        <TableCell className="p-3" style={joint && ratio != null ? { backgroundColor: `color-mix(in srgb, var(--chart-2) ${10 + 35 * ratio}%, transparent)` } : undefined}>{analyticsRate(ratio)}</TableCell>
      </TableRow>;
    })}</TableBody>
  </ParticipationTable>;
}

export function DistributionView({ competitionId, query, canRead }: { competitionId: string; query: URLSearchParams; canRead: boolean }) {
  const [rates, setRates] = useState(false);
  const read = useParticipationRead<ParticipationDistribution>(`/api/admin/analytics/competitions/${competitionId}/distribution?${query}`);
  const data = read.data;
  if (!data) return <ParticipationReadState {...read} />;
  const props = { rates, query: canRead ? query : undefined, token: data.snapshotToken };
  return <>
    <ParticipationProvenance data={data} />
    <ParticipationPanel title="群体分布">
      <div role="group" aria-label="指标选择" className="flex flex-wrap gap-2">{["报名人数与构成", "平台学生报名率"].map((label, i) =>
        <Button variant="outline" className="aria-pressed:bg-muted" type="button" key={label} aria-pressed={rates === !!i} onClick={() => setRates(!!i)}>{label}</Button>)}</div>
      <p className="text-sm">{rates ? "分子 R 是同一平台学生总体 U 中的参赛者，均按当前资料分组。总体为零时不适用，历史人口快照无法恢复。" : "按报名时学籍快照统计已识别学生，缺失学籍归入未知。未识别的成员记录单独计数。"}</p>
      <div className="grid gap-4 xl:grid-cols-2"><GroupTable {...props} title="年级" rows={data.byGrade}/><GroupTable {...props} title="专业" rows={data.byMajor}/></div>
      <GroupTable {...props} title="年级 × 专业" joint rows={data.joint}/>
      <p className="text-xs text-muted-foreground">条长和底色只辅助比较，准确值见表中数字。{canRead && "选择数值可查看同一快照的人员。"}</p>
    </ParticipationPanel>
  </>;
}
