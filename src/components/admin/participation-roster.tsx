"use client";

import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { ParticipationDetail, ParticipationRoster } from "@/lib/admin/analytics-types";
import { analyticsDate, analyticsErrorMessage, groupLabel, registrationLabels } from "@/lib/admin/participation-query";
import { fetchWithCsrf } from "@/lib/security/csrf-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ParticipationTable, ParticipationPanel, ParticipationProvenance, ParticipationReadState, useParticipationRead } from "./participation-shared";

const roles: Record<string, string> = { applicant: "申请人", leader: "队长", member: "队员", individual: "个人" };
export function ParticipantView({ competitionId, query, canExport }: {
  competitionId: string; query: URLSearchParams; canExport: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [initialToken, setInitialToken] = useState<string>();
  const [selected, select] = useState<string | null>(null);
  const [pages, setPages] = useState<{ cursor: string }[]>([]);
  const [previousQuery, setPreviousQuery] = useState(query.toString());
  const [exportState, setExportState] = useState<{ busy?: boolean; error?: string; status?: number }>({});
  const download = useRef<AbortController | null>(null);
  if (previousQuery !== query.toString()) {
    setPreviousQuery(query.toString());
    setPages([]); setInitialToken(undefined); select(null); setExportState({});
  }
  useEffect(() => () => { download.current?.abort(); download.current = null; }, [previousQuery]);
  const prefix = `/api/admin/analytics/competitions/${competitionId}/participants`;
  const current = pages[pages.length - 1];
  const filters = { ...Object.fromEntries(query), ...(name && { name }), ...(initialToken && { snapshotToken: initialToken }) };
  const read = useParticipationRead<ParticipationRoster>(prefix + "/query", JSON.stringify({ ...filters, cursor: current?.cursor, pageSize: 20 }));
  const data = read.data;
  const detail = useParticipationRead<ParticipationDetail>(data && selected ? prefix + "/detail" : null,
    selected && data ? JSON.stringify({ ...filters, participantId: selected, snapshotToken: data.snapshotToken }) : undefined);
  const denied = [read.status, detail.status, exportState.status].find(status => status === 401 || status === 403 || status === 409);
  if (denied) return <div role="alert" className="rounded-lg border p-4">{analyticsErrorMessage(denied)} <Link className="underline" href="?tab=overview">重新读取概况</Link></div>;

  async function exportRoster(snapshotToken: string) {
    if (!canExport || download.current) return;
    const controller = new AbortController();
    download.current = controller;
    setExportState({ busy: true });
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await fetchWithCsrf(prefix + "/export", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...filters, snapshotToken }), signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setExportState({ status: response.status, error: analyticsErrorMessage(response.status) });
        return;
      }
      if (response.headers.get("content-type")?.split(";")[0] !== "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
        setExportState({ error: "导出格式无效，未下载文件。" });
        return;
      }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "参赛学生.xlsx";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportState({});
    } catch {
      if (download.current === controller) setExportState({ error: "下载失败或超时，请稍后重试。" });
    } finally {
      clearTimeout(timer);
      if (download.current === controller) download.current = null;
    }
  }
  return <ParticipationPanel title="参赛人员">
    <form key={previousQuery} autoComplete="off" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const next = new URLSearchParams(query);
      for (const field of ["grade", "major", "college"]) {
        const value = String(fields.get(field) ?? "").trim();
        if (value) next.set(field, value); else next.delete(field);
      }
      setPages([]); setInitialToken(undefined); select(null); setExportState({});
      setName(String(fields.get("name") ?? "").trim());
      if (next.toString() !== query.toString()) {
        next.delete("snapshotToken"); next.set("tab", "participants");
        router.push("?" + next);
      }
    }}>
      <label className="text-sm">姓名（精确匹配）<Input name="name" maxLength={100} defaultValue={name} /></label>
      {Object.entries({ college: "学院", major: "专业", grade: "年级" }).map(([key, label]) => <label key={key} className="text-sm">{label}<Input name={key} maxLength={120} defaultValue={query.get(key) ?? ""} /></label>)}
      <Button disabled={exportState.busy} className="self-end">筛选人员</Button>
    </form>
    {query.has("firstFrom") && <p>首次参加时间从 {analyticsDate(query.get("firstFrom"))} 至 {analyticsDate(query.get("firstTo"))}（不含终点）。</p>}
    {query.has("populationGroup") && <p>当前显示平台学生总体中的报名人员，按当前人口资料分组。</p>}
    <ParticipationReadState {...read} />
    {data && <>
      <ParticipationProvenance data={data} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>已识别学生 {data.total} 人 · 未能去重的成员记录 {data.unresolvedMemberRecordCount} 条</p>
        {canExport && <Button variant="outline" disabled={exportState.busy || data.total === 0} onClick={() => void exportRoster(data.snapshotToken)}>
          {exportState.busy ? "正在导出…" : "导出当前筛选的学生"}
        </Button>}
      </div>
      {canExport && <p className="text-sm text-muted-foreground">每分钟最多 10 次，最多 500 人、扫描 10,000 条报名。超限时请缩小筛选范围。</p>}
      {exportState.error && <p role="alert">{exportState.error}</p>}
      {!data.participants.length ? <p role="status">当前条件下没有可识别的学生。</p> :
        <ParticipationTable className="min-w-[50rem]"><caption>每名学生在本赛只占一行，选择姓名查看全部获授权关联。</caption>
          <TableHeader><TableRow>{["姓名", "学院 / 专业 / 年级", "首次提交", "角色与队伍", "状态", "关联"].map(label => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{data.participants.map(person => <TableRow key={person.participantId}>
            <TableHead scope="row"><Button variant="link" className="h-auto whitespace-normal p-0 text-left" aria-expanded={selected === person.participantId} onClick={() => select(selected === person.participantId ? null : person.participantId)}>{person.name ?? "姓名未知"}</Button></TableHead>
            <TableCell>{[person.college, person.major, person.grade].map(groupLabel).join(" / ")}</TableCell>
            <TableCell>{analyticsDate(person.firstSubmittedAt)}</TableCell>
            <TableCell>{person.roles.map(role => roles[role] ?? role).join("、")} · {person.teamNames.join("、") || "未提供队名"}</TableCell>
            <TableCell>{person.statuses.map(status => registrationLabels[status] ?? status).join("、")}</TableCell>
            <TableCell>{person.platformLinked ? "已关联平台" : "未关联平台"} · {person.relationCount} 条</TableCell>
          </TableRow>)}</TableBody>
        </ParticipationTable>}
      <nav aria-label="人员分页" className="flex flex-wrap items-center gap-3">
        <Button variant="outline" disabled={!pages.length || exportState.busy} onClick={() => { select(null); setPages(pages.slice(0, -1)); }}>上一页</Button>
        <span>第 {pages.length + 1} 页</span>
        <Button variant="outline" disabled={!data.nextCursor || exportState.busy} onClick={() => {
          if (data.nextCursor) { setInitialToken(data.snapshotToken); select(null); setPages([...pages, { cursor: data.nextCursor }]); }
        }}>下一页</Button>
      </nav>
      {selected && <section aria-live="polite" className="space-y-3 rounded-md border p-4">
        <Button variant="outline" onClick={() => select(null)}>关闭详情</Button>
        <ParticipationReadState {...detail} />
        {detail.data && <><h3 className="font-medium">{detail.data.participant.name ?? "姓名未知"} · 获授权的报名关联</h3>
          <ul className="divide-y">{detail.data.relations.map(relation => <li className="py-3" key={JSON.stringify([relation.competitionId, relation.registrationNo, relation.role, relation.teamName])}>
            {relation.title} · {relation.registrationNo} · {roles[relation.role] ?? relation.role} · {relation.teamName ?? "队名未知"} · {registrationLabels[relation.status] ?? relation.status} · {analyticsDate(relation.submittedAt)}
          </li>)}</ul></>}
      </section>}
    </>}
  </ParticipationPanel>;
}
