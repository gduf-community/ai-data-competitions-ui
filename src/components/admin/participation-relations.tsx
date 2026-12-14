"use client";

import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/ui/select";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { ParticipationPair, ParticipationRelations, RelatedRoster } from "@/lib/admin/analytics-types";
import { analyticsRate, competitionSelection, groupLabel, pairKey, visibleNetworkPairs } from "@/lib/admin/participation-query";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CompetitionSelection } from "./participation-comparison";
import { ParticipationTable, ParticipationPanel, ParticipationProvenance, ParticipationReadState, useParticipationRead } from "./participation-shared";

function CommonParticipants({ data, pair }: { data: ParticipationRelations; pair: ParticipationPair }) {
  const [page, setPage] = useState(1);
  const read = useParticipationRead<RelatedRoster>(pair.canReadParticipants ? "/api/admin/analytics/relations/participants" : null, JSON.stringify({
    ids: data.nodes.map(node => node.competitionId), leftId: pair.leftId, rightId: pair.rightId,
    page, pageSize: 20, snapshotToken: data.snapshotToken, countingBasis: data.countingBasis,
  }));
  if (!read.data) return <ParticipationReadState {...read} />;
  const { participants, total, pageSize } = read.data;
  return <section aria-live="polite" className="rounded-md border p-4">
    <ParticipationTable><caption>两场赛事均授权可见的共同人员，共 {total} 人</caption>
      <TableHeader><TableRow>{["姓名", "学院", "专业", "年级"].map(label => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{participants.map((person, i) => <TableRow key={i}><TableHead className="py-2" scope="row">{person.name ?? "姓名未知"}</TableHead>
        <TableCell>{groupLabel(person.college)}</TableCell><TableCell>{groupLabel(person.major)}</TableCell><TableCell>{groupLabel(person.grade)}</TableCell></TableRow>)}</TableBody>
    </ParticipationTable>
    <nav aria-label="共同人员分页" className="mt-3 flex gap-3">
      <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</Button><span>第 {page} 页</span>
      <Button disabled={page * pageSize >= total} onClick={() => setPage(page + 1)}>下一页</Button>
    </nav>
  </section>;
}

function RelationResults({ data, threshold, onThreshold }: {
  data: ParticipationRelations; threshold: number; onThreshold: (next: number) => void;
}) {
  const [selected, setSelected] = useState("");
  const [focus, setFocus] = useState("");
  const found = new Map(data.pairs.map(pair => [pairKey(pair.leftId, pair.rightId), pair]));
  const pairs = [...found.values()].filter(pair => pair.leftId !== pair.rightId && (!focus || pair.leftId === focus || pair.rightId === focus));
  const edges = visibleNetworkPairs(pairs, threshold);
  const active = pairs.find(pair => pair.canReadParticipants && pairKey(pair.leftId, pair.rightId) === selected);
  const positions = new Map(data.nodes.map((node, index) => {
    const angle = (Math.PI * 2 * index) / data.nodes.length - Math.PI / 2;
    return [node.competitionId, { title: node.title, index: index + 1, x: 220 + Math.cos(angle) * 185, y: 220 + Math.sin(angle) * 185 }];
  }));
  const title = (id: string) => positions.get(id)?.title ?? "未知赛事";
  return <>
    <ParticipationProvenance data={data} />
    <ParticipationPanel title="共同人数与 Jaccard 矩阵">
      <p className="text-sm">单元格依次显示共同平台学生人数和交并比。两赛均无人时交并比不适用，未注册或身份不明的成员不参与跨赛匹配。</p>
      <ParticipationTable containerClassName="max-h-[32rem] overflow-auto"><caption>行与列均为已选比赛，交并比为交集除以并集。</caption>
          <TableHeader className="sticky top-0 z-10 bg-muted"><TableRow><TableHead scope="col" className="p-3">赛事（人数）</TableHead>
            {data.nodes.map(node => <TableHead className="min-w-32 p-3" key={node.competitionId} scope="col">{node.title}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{data.nodes.map(node => <TableRow key={node.competitionId}>
            <TableHead scope="row" className="sticky left-0 min-w-36 bg-background p-3">{node.title}（{node.count}）</TableHead>
            {data.nodes.map(other => {
              const pair = found.get(pairKey(node.competitionId, other.competitionId));
              return <TableCell className="p-3" key={other.competitionId}>{pair ? <>{pair.intersection} 人<br />{analyticsRate(pair.jaccard)}</> : "数据缺失"}</TableCell>;
            })}
          </TableRow>)}</TableBody>
        </ParticipationTable>
    </ParticipationPanel>
    <ParticipationPanel title="共同报名表">
      <label>查看指定比赛的关联 <NativeSelect value={focus} onChange={event => { setFocus(event.target.value); setSelected(""); }}>
        <option value="">全部已选比赛</option>{data.nodes.map(node => <option key={node.competitionId} value={node.competitionId}>{node.title}</option>)}
      </NativeSelect></label>
      <ParticipationTable className="min-w-[32rem]"><caption>仅列不同比赛组合，含零交集。</caption>
        <TableHeader><TableRow>{["赛事组合", "共同人数", "并集人数", "Jaccard", "人员"].map(label => <TableHead scope="col" key={label}>{label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{pairs.map(pair => {
          const key = pairKey(pair.leftId, pair.rightId);
          return <TableRow key={key}><TableHead scope="row">{title(pair.leftId)} × {title(pair.rightId)}</TableHead>
            <TableCell>{pair.intersection}</TableCell><TableCell>{pair.union}</TableCell><TableCell>{analyticsRate(pair.jaccard)}</TableCell>
            <TableCell>{pair.canReadParticipants && pair.intersection > 0 ? <Button variant="link" className="h-auto whitespace-normal p-0 text-left" aria-expanded={selected === key} onClick={() => setSelected(selected === key ? "" : key)}>
              {selected === key ? "关闭名单" : "查看共同人员"}</Button> : "—"}</TableCell>
          </TableRow>;
        })}</TableBody>
      </ParticipationTable>
      {active && <><h3>{title(active.leftId)} 与 {title(active.rightId)} 的共同人员</h3><CommonParticipants key={selected} data={data} pair={active} /></>}
    </ParticipationPanel>
    <ParticipationPanel title="赛事关联网络">
      <form key={threshold} className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        onThreshold(Number(new FormData(event.currentTarget).get("threshold")));
      }}>
        <label>最少共同人数<Input type="number" name="threshold" defaultValue={threshold} min={1} max={10000000} required /></label>
        <Button>更新网络</Button>
      </form>
      <p className="text-sm">阈值只改变此图的连线。节点顺序与距离不表示推荐强度或因果关系。共显示 {edges.length} 条关联。</p>
      {edges.length === 0 ? <p role="status">没有达到该阈值的关联。</p> :
        <div className="grid items-center gap-4 md:grid-cols-2">
          <svg className="mx-auto w-full max-w-md" viewBox="0 0 440 440" role="img" aria-label="共同报名关联网络，准确人数可查共同报名表">
            {edges.map(pair => {
              const a = positions.get(pair.leftId), b = positions.get(pair.rightId);
              return a && b ? <line key={pairKey(pair.leftId, pair.rightId)} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeOpacity={0.45} strokeWidth={1 + 3 * (pair.jaccard ?? 0)}>
                <title>{a.title} 与 {b.title} 共同 {pair.intersection} 人</title></line> : null;
            })}
            {[...positions].map(([id, node]) => <g key={id}><circle cx={node.x} cy={node.y} r={16} fill="var(--primary)" />
              <text x={node.x} y={node.y + 5} textAnchor="middle" fill="var(--primary-foreground)">{node.index}</text></g>)}
          </svg>
          <ol className="list-inside list-decimal space-y-2 text-sm">{data.nodes.map(node => <li key={node.competitionId}>{node.title}</li>)}</ol>
        </div>}
    </ParticipationPanel>
  </>;
}

export function ParticipationRelationsView() {
  const params = useSearchParams(), router = useRouter();
  const { query, ready } = competitionSelection(params, 20);
  const raw = Number(params.get("threshold"));
  const threshold = Number.isInteger(raw) && raw >= 1 && raw <= 10000000 ? raw : 1;
  const read = useParticipationRead<ParticipationRelations>(ready ? "/api/admin/analytics/relations?" + query : null);
  return <div className="space-y-6 px-4 lg:px-6">
    <PageHeader eyebrow="竞赛数据分析" title="跨赛关联" description="在授权范围内查看平台学生的共同报名情况。" actions={<Button asChild variant="outline"><Link href="/admin/analytics">返回单赛分析</Link></Button>} />
    <CompetitionSelection max={20} />
    <ParticipationReadState {...read} />
    {read.data && <RelationResults key={query.toString()} data={read.data} threshold={threshold} onThreshold={value => {
      const next = new URLSearchParams(query); next.set("threshold", String(value));
      for (const key of ["q", "page"]) if (params.has(key)) next.set(key, params.get(key)!);
      router.push("?" + next);
    }} />}
  </div>;
}
