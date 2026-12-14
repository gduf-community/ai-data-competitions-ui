"use client";

import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/ui/select";
import { StatsCard } from "@/components/shared/stats-card";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ParticipationTrend, TrendObservation } from "@/lib/admin/analytics-types";
import { analyticsDate, analyticsNumber, analyticsRate, participantDrilldown, trendObservation } from "@/lib/admin/participation-query";
import { LifecycleTable, ParticipationTable, ParticipationPanel, ParticipationProvenance, ParticipationReadState, useParticipationRead } from "./participation-shared";

export function TrendView({ competitionId, query, canRead }: { competitionId: string; query: URLSearchParams; canRead: boolean }) {
  const router = useRouter();
  const [relative, setRelative] = useState(false);
  const [group, setGroup] = useState("");
  const filters = new URLSearchParams(query);
  filters.set("countingBasis", "ever-submitted");
  filters.delete("registrationStatus");
  if (group) filters.set("groupBy", group);
  const read = useParticipationRead<ParticipationTrend>(`/api/admin/analytics/competitions/${competitionId}/trend?${filters}`);
  const data = read.data;
  if (!data) return <ParticipationReadState {...read} />;
  const observations: [string, TrendObservation][] = [["公开后 24 小时", data.after24h], ["公开后 72 小时", data.after72h], ["截止前 24 小时新增", data.last24h]];
  const finalAvailable = data.lifecycle.some(row => row.fraction != null);
  const timing = { unknown: "公开与窗口起点无法比较", early: "早于窗口起点", late: "晚于窗口起点", "on-time": "与窗口起点相同" };
  return <>
    <ParticipationProvenance data={data} />
    <ParticipationPanel title="首次提交与报名窗口">
      <p>入口公开于 {analyticsDate(data.entryPublishedAt)}（{data.publicationSource ?? "缺少来源"}，{timing[data.publicationTiming]}）</p>
      {!data.historyComplete && <p role="status">历史事件或窗口证据不完整，仅展示可证实的统计。</p>}
      {data.availableWindows.length > 1 && <label className="block">报名窗口版本 <NativeSelect
        value={data.availableWindows.findIndex(item => item.episodeId === data.episodeId && item.windowVersion === data.windowVersion)}
        onChange={event => {
          const selected = data.availableWindows[Number(event.target.value)];
          const next = new URLSearchParams(query);
          next.delete("snapshotToken");
          next.set("tab", "trend");
          next.set("episodeId", selected.episodeId);
          next.set("windowVersion", String(selected.windowVersion));
          router.push("?" + next);
        }}>
        {data.availableWindows.map((item, index) => <option key={item.episodeId + ":" + item.windowVersion} value={index}>
          {analyticsDate(item.startAt)} 至 {analyticsDate(item.endAt)} · 版本 {item.windowVersion}
        </option>)}
      </NativeSelect></label>}
      <p className="break-words">窗口 {analyticsDate(data.registrationStartAt)} 至 {analyticsDate(data.registrationEndAt)}（含截止时刻）。周期 {data.episodeId ?? "未知"} · 版本 {data.windowVersion ?? "未知"} {data.recalculated && "· 已按修订窗口重算"}</p>
      <p className="text-sm text-muted-foreground">窗口版本用于生命周期与截止指标，绝对时间轴按全赛展示。累计按首次可证实的提交计算，撤回和重提不重复增人。当前有效人数可下降。按北京时间分日，日桶含起点、不含下一日起点。</p>
      {!data.entryPublishedAt && <p role="status">入口公开时间未知，仅展示有证据的绝对提交时间，无法计算公开后时滞。</p>}
      <div className="grid gap-3 sm:grid-cols-3">{observations.map(([label, value]) => <StatsCard key={label} label={label} value={trendObservation(value)} />)}</div>
      <p className="text-sm">公开前 {analyticsNumber(data.anomalies.beforePublication)} 人 · 窗口外 {analyticsNumber(data.anomalies.outsideWindow)} 人{data.anomalies.reversedWindow && " · 窗口时间无效"}</p>
    </ParticipationPanel>
    <ParticipationPanel title={relative ? "标准化报名周期" : "累计人数与每日新增"}>
      <div role="group" aria-label="时间坐标" className="flex gap-2">{["实际时间", "生命周期"].map((label, i) =>
        <Button variant="outline" className="aria-pressed:bg-muted" key={label} aria-pressed={relative === !!i} onClick={() => setRelative(!!i)}>{label}</Button>)}</div>
      {relative && <p>横轴为报名窗口已过比例 τ。{!finalAvailable && "赛事未结束、历史不完整或最终人数为零，最终比例不适用。"}</p>}
      {(relative ? data.lifecycle.length : data.daily.length) === 0 ? <p role="status">没有可展示的时间点。</p> :
        <div className="h-72 min-w-0" aria-hidden="true"><ResponsiveContainer width="100%" height="100%">
          <ComposedChart<ParticipationTrend['lifecycle'][number] | ParticipationTrend['daily'][number]> data={relative ? data.lifecycle : data.daily}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={relative ? "tau" : "date"} type={relative ? "number" : "category"} domain={relative ? [0, 1] : undefined} tickFormatter={relative ? analyticsRate : undefined} />
            <YAxis allowDecimals={false} width={54} unit="人" />
            {relative && finalAvailable && <YAxis yAxisId="ratio" orientation="right" domain={[0, 1]} tickFormatter={analyticsRate} width={64} />}
            <Tooltip /><Legend />
            {!relative && <Bar dataKey="added" name="每日新增（人）" fill="var(--chart-2)" />}
            <Line dataKey={relative ? "count" : "cumulative"} name={relative ? "窗口累计 C（人）" : "累计曾提交（人）"} stroke="var(--chart-1)" strokeWidth={2} dot={false} />
            {relative && finalAvailable && <Line dataKey="fraction" yAxisId="ratio" name="最终比例 F（0–1）" stroke="var(--chart-3)" strokeDasharray="5 3" />}
          </ComposedChart>
        </ResponsiveContainer></div>}
      {relative ? (
        <LifecycleTable caption="按已观察的生命周期进度列示" rows={data.lifecycle} fractionLabel={finalAvailable ? "最终比例" : undefined} />
      ) : (
        <ParticipationTable>
          <caption>逐日首次提交人数与对应授权下钻</caption>
          <TableHeader><TableRow><TableHead scope="col">日期</TableHead><TableHead scope="col">新增（人）</TableHead><TableHead scope="col">累计（人）</TableHead><TableHead scope="col">当前有效（人）</TableHead></TableRow></TableHeader>
          <TableBody>{data.daily.map(row => (
            <TableRow key={row.date}>
              <TableHead scope="row" className="py-2">{row.date}</TableHead>
              <TableCell>{canRead && row.drilldownFilter ?
                <Link prefetch={false} className="underline" href={participantDrilldown(filters, row.drilldownFilter, data.snapshotToken)}>{row.added}</Link> : row.added}</TableCell>
              <TableCell>{row.cumulative}</TableCell>
              <TableCell>{analyticsNumber(row.effective)}</TableCell>
            </TableRow>
          ))}</TableBody>
        </ParticipationTable>
      )}
    </ParticipationPanel>
    <ParticipationPanel title="入口公开至首次提交的时滞">
      <label>分组 <NativeSelect value={group} onChange={event => setGroup(event.target.value)}><option value="">全部学生</option><option value="grade">按年级</option><option value="major">按专业</option></NativeSelect></label>
      <p>{data.lag.sampleSize} 个可计算样本 · 中位数 {data.lag.medianHours == null ? "不适用" : data.lag.medianHours.toFixed(2) + " 小时"}</p>
      <ParticipationTable><caption>按公开后经过的小时数分段</caption><TableHeader><TableRow><TableHead scope="col">区间</TableHead><TableHead scope="col">人数</TableHead></TableRow></TableHeader>
        <TableBody>{data.lag.buckets.map(bucket => <TableRow key={bucket.label}><TableHead scope="row">{bucket.label}</TableHead><TableCell>{bucket.count}</TableCell></TableRow>)}</TableBody></ParticipationTable>
      {data.lag.groups?.map(item => <p className="text-sm" key={item.label}>{item.label} · {item.sampleSize} 人 · 中位数 {item.medianHours == null ? "不适用" : item.medianHours.toFixed(2) + " 小时"}</p>)}
    </ParticipationPanel>
  </>;
}
