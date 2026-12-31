"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HttpRequestError, requestJSON } from "@/lib/http-client";
import { candidateKey, candidatePointer, type Student, type Teacher } from "@/lib/official-awards/resolution-commands";
import { awardCandidates, awardImportHint, statusLabel, type Candidates, type ImportRow, type Pointer } from "@/lib/official-awards/resolution-contract";
import { requestMessage } from "@/lib/official-awards/resolution-http";

export function pointerLabel(value: Pointer) {
  return `${value.memberKind === "applicant" ? "申请人" : "队员"} · ${value.historical ? "历史" : "当前"}版本 ${value.revisionNo} · 报名 ${value.registrationId}`;
}

interface Props {
  path: string;
  row: ImportRow;
  batchVersion: number;
  index: number;
  student: Student;
  teachers: Teacher[] | undefined;
  onSelect: (student: Partial<Student>) => void;
  onTeacher: (teacher: Teacher) => void;
  onStatus: (status: Candidates["rowStatus"]) => void;
  onConflict: (error: HttpRequestError) => void;
}

export function ResolutionCandidates(props: Props) {
  const { row, student, index } = props;
  const saved = row.recipientSelections?.find(v => v.recipientIndex === index)?.selectedCandidate;
  const [registrationId, setRegistrationId] = useState(saved?.registrationId ?? "");
  const [revisionNo, setRevisionNo] = useState(saved?.historical ? String(saved.revisionNo) : "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState({ key: 0, search: "", historyReason: "" });
  function search(id?: string, revision?: string) {
    if (id !== undefined && !z.uuid().safeParse(id).success) return setError("请填写有效的报名 UUID。");
    if (revision && (!/^[1-9]\d*$/.test(revision) || !reason.trim())) return setError("历史版本需要填写正整数版本号和使用理由。");
    const params = new URLSearchParams();
    if (id) params.set("registrationId", id);
    if (revision) {
      params.set("revisionNo", revision);
      params.set("historyReason", reason.trim());
    }
    setQuery({ key: query.key + 1, search: params.toString(), historyReason: revision ? reason.trim() : "" });
    setError("");
  }
  return (
    <aside className="min-w-0 space-y-3 rounded-xl border bg-muted/30 p-3" aria-label="同赛事报名候选">
      <h3 className="font-semibold">同赛事报名候选</h3>
      <p className="text-xs text-muted-foreground">仅补全所选学生的空缺字段。请逐人核对姓名、学号、学校和赛道。</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => search()}>重新匹配</Button>
        {saved && !saved.historical && <Button size="sm" variant="outline" onClick={() => search(saved.registrationId)}>查询已选报名老师</Button>}
      </div>
      <details className="space-y-2" open={saved?.historical || undefined}>
        <summary className="cursor-pointer text-primary">指定报名或查看历史版本</summary>
        <label className="block">报名 UUID<Input value={registrationId} onChange={e => setRegistrationId(e.target.value)} /></label>
        <label className="block">历史版本号<Input inputMode="numeric" placeholder="留空查当前版本" value={revisionNo} onChange={e => setRevisionNo(e.target.value)} /></label>
        {revisionNo && <label className="block">使用历史版本的理由<Input maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} /></label>}
        <Button size="sm" variant="outline" onClick={() => search(registrationId.trim(), revisionNo.trim())}>查询指定报名</Button>
      </details>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {student.choice && student.choice !== "manual" && (
        <p className="wrap-anywhere text-xs">已选 {pointerLabel(student.choice)}</p>
      )}
      <Results {...props} key={query.key} query={query} />
    </aside>
  );
}

function Results({ path, row, batchVersion, index, query, student, teachers, onStatus, onConflict, onSelect, onTeacher }: Props & {
  query: { search: string; historyReason: string };
}) {
  const [data, setData] = useState<Candidates>();
  const [error, setError] = useState("");
  const report = useEffectEvent(onStatus);
  const conflict = useEffectEvent(onConflict);
  const { rowId, version } = row;
  const { search } = query;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    requestJSON(`${path}/candidates?recipientIndex=${index}${search ? "&" + search : ""}`, { cache: "no-store", signal })
      .then(raw => {
        if (signal.aborted) return;
        const result = awardCandidates.parse(raw);
        if (result.rowId !== rowId || result.recipientIndex !== index || result.rowVersion !== version || result.batchVersion !== batchVersion) {
          throw new HttpRequestError("候选关联的行或批次版本已改变。", 409);
        }
        setData(result);
        if (!search) report(result.rowStatus);
      })
      .catch(error => {
        if (signal.aborted) return;
        if (error instanceof HttpRequestError && error.status === 409) conflict(error);
        else setError(requestMessage(error));
      });
    return () => controller.abort();
  }, [path, rowId, version, batchVersion, index, search]);
  if (error) return <p role="alert" className="text-destructive">{error}</p>;
  if (!data) return <p role="status">正在核对报名…</p>;

  const selected = student.choice === "manual" ? undefined : student.choice;
  const previous = selected ?? data.selectedCandidate;
  const current = data.candidates.find(v => v.registrationId === previous?.registrationId);
  return (
    <>
      <p role="status">{statusLabel[data.rowStatus]} · {data.candidates.length} 位候选</p>
      {previous && !previous.historical && !query.historyReason && current && current.revisionNo !== previous.revisionNo && (
        <p role="alert" className="text-destructive">报名从版本 {previous.revisionNo} 更新至 {current.revisionNo}，请重新选择。</p>
      )}
      <ul className="max-h-96 space-y-2 overflow-y-auto">
        {data.candidates.map(candidate => {
          const chosen = selected && candidateKey(selected) === candidateKey(candidate) && candidate.historical === selected.historical;
          return (
            <li key={candidateKey(candidate)} className="space-y-1 rounded-lg border bg-card p-3 wrap-anywhere">
              <strong>{candidate.name}</strong> · {candidate.studentNoMasked || "学号未知"}
              <p>{candidate.subTrack || "赛道未知"} · {candidate.school || "学校未知"}</p>
              <p>{[candidate.college, candidate.major, candidate.grade].map(v => v || "未知").join(" · ")}</p>
              <p className="text-xs text-muted-foreground">{pointerLabel(candidate)} · 位置 {candidate.memberPosition}</p>
              {candidate.conflicts.length > 0 && <p className="text-destructive">{candidate.conflicts.map(awardImportHint).join("、")}</p>}
              <Button size="sm" variant={chosen ? "secondary" : "outline"} aria-pressed={Boolean(chosen)}
                disabled={candidate.conflicts.length > 0} onClick={() => onSelect({
                  choice: candidatePointer(candidate, query.historyReason), snapshot: candidate, verification: undefined,
                })}>{chosen ? "重新选用此人" : "选择此人"}</Button>
            </li>
          );
        })}
      </ul>
      {data.advisorCandidates.map(teacher => {
        const linked = selected && teacher.registrationId === selected.registrationId && teacher.revisionNo === selected.revisionNo
          && selected.historical === Boolean(query.historyReason);
        const already = teachers?.some(v => v.decision === "choose_candidate" && v.candidate.registrationId === teacher.registrationId
          && v.candidate.revisionNo === teacher.revisionNo && v.candidate.memberPosition === teacher.memberPosition);
        return (
          <div key={teacher.memberPosition} className="space-y-1 border-t pt-2">
            <p>指导老师 · {teacher.name} {teacher.college} {teacher.major}</p>
            <Button size="sm" variant="outline" disabled={!linked || already || teachers?.length === 20}
              onClick={() => linked && onTeacher({ decision: "choose_candidate", sourceAdvisorIndex: null, name: teacher.name,
                candidate: { ...candidatePointer(selected), memberKind: "team_member", memberPosition: teacher.memberPosition } })}>
              {already ? "已选该老师" : "添加该老师"}
            </Button>
          </div>
        );
      })}
      {search && !data.advisorCandidates.length && <p className="text-muted-foreground">本次未返回老师。请先保存学生，再查询同一报名版本。</p>}
    </>
  );
}
