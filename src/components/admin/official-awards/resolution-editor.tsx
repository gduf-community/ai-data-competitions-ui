"use client";

import { useState, type ReactNode } from "react";

import { ResolutionCandidates } from "@/components/admin/official-awards/resolution-candidates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AWARD_LEVEL_CODES, AWARD_LEVEL_LABEL } from "@/lib/contracts/official-awards";
import type { HttpRequestError } from "@/lib/http-client";
import { editStudents, membersOf, rowCommand, type Student, type Teacher } from "@/lib/official-awards/resolution-commands";
import { awardImportHint, type AwardBatch, type Candidates, type ImportRow } from "@/lib/official-awards/resolution-contract";
import { batchPath, requestMessage } from "@/lib/official-awards/resolution-http";

const selectClass = "h-9 w-full min-w-0 rounded-md border border-input bg-background px-2";
const awardFields = [
  ["groupKey", "组号", 160], ["awardTitleRaw", "奖项名称", 255], ["levelRaw", "等级原文", 160],
  ["teamName", "团队", 255], ["subTrack", "赛道", 120], ["awardYear", "获奖年份", 4],
  ["awardDate", "获奖日期", 10], ["externalAwardNo", "官方编号", 128],
] as const;
const memberFields = [["officialName", "姓名", 100], ["school", "学校", 200], ["college", "学院", 120], ["major", "专业", 120], ["grade", "年级", 64]] as const;

function Compare({ label, original, children }: { label: string; original?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[4rem_minmax(0,0.8fr)_minmax(0,1.4fr)] items-center gap-2 border-b py-2">
      <span>{label}</span><span className="wrap-anywhere text-muted-foreground">{original || "—"}</span>
      <div className="min-w-0 space-y-1">{children}</div>
    </div>
  );
}

export function ResolutionEditor({ batch, row, busy, recheck, onCancel, onSave, onStatus, onConflict }: {
  batch: AwardBatch; row: ImportRow; busy: boolean; recheck: boolean;
  onCancel: () => void; onSave: (command: ReturnType<typeof rowCommand>, keepOpen: boolean) => void;
  onStatus: (status: Candidates["rowStatus"], index: number) => void; onConflict: (error: HttpRequestError) => void;
}) {
  const original = row.originalFields ?? row.fields;
  const originals = membersOf(original);
  const [draft, setDraft] = useState(row.fields);
  const [students, setStudents] = useState<Student[]>(() => editStudents(row).map(student =>
    recheck ? { ...student, choice: undefined, verification: undefined } : student));
  const [index, setIndex] = useState(0);
  const [teachers, setTeachers] = useState<Teacher[] | undefined>(() =>
    !recheck && row.rowStatus === "ready" ? row.advisorSelections : undefined);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const student = students[index];
  const source = student.sourceRecipientIndex === null ? null : originals[student.sourceRecipientIndex];
  const saved = editStudents(row)[index];
  const canSearch = saved && saved.officialName === student.officialName && saved.school === student.school &&
    saved.officialName.trim() && saved.sourceRecipientIndex === student.sourceRecipientIndex &&
    student.studentNo === undefined && draft.subTrack === row.fields.subTrack;
  const manual = { choice: "manual", verification: undefined, snapshot: undefined } as const;
  function changeStudent(value: Partial<Student>) {
    setStudents(students.map((item, i) => i === index ? { ...item, ...value } : item));
  }
  function changeTeacher(position: number, value: Teacher) {
    setTeachers(teachers?.map((item, i) => i === position ? value : item));
  }
  function save(action: "resolve" | "students" | "ignore") {
    try {
      if (action === "resolve" && !draft.awardKind) throw new Error("请明确选择个人奖或团队奖。");
      if (action === "resolve" && batch.rowLayout === "member_per_row" && !draft.groupKey?.trim()) throw new Error("请填写组号，同组全部有效行将合并为一项奖。");
      const payload = rowCommand(row, action, note, draft, students, teachers);
      setError("");
      onSave(payload, action === "students");
    } catch (error) { setError(requestMessage(error)); }
  }
  const reset = { choice: undefined, verification: undefined, snapshot: undefined };
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">核对第 {row.rowNo} 行 · 版本 {row.version}</h2>
        <Button variant="ghost" onClick={onCancel}>放弃本次编辑并返回</Button>
      </div>
      {[...row.errors, ...row.warnings].length > 0 && <p role="status" className="rounded-md bg-muted p-3">
        {[...row.errors, ...row.warnings].map(awardImportHint).join(" · ")}
      </p>}
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <section aria-label="奖项核对">
            <Compare label="字段" original="官方原文"><strong>核对后</strong></Compare>
            <Compare label="奖种" original={original.awardKind && (original.awardKind === "team" ? "团队奖" : "个人奖")}>
              <select aria-label="奖项类型" className={selectClass} value={draft.awardKind ?? ""}
                onChange={e => setDraft({ ...draft, awardKind: e.target.value === "team" ? "team" : e.target.value ? "individual" : null })}>
                <option value="">请选择</option><option value="individual">个人奖</option><option value="team">团队奖</option>
              </select>
            </Compare>
            {awardFields.map(([key, label, maxLength]) => key === "groupKey" && batch.rowLayout !== "member_per_row" ? null : (
              <Compare key={key} label={label} original={original[key]}>
                <Input aria-label={label} type={key === "awardDate" ? "date" : "text"} inputMode={key === "awardYear" ? "numeric" : undefined}
                  value={draft[key] ?? ""} maxLength={maxLength} placeholder="未知" onChange={e => {
                    const value = e.target.value;
                    if (key === "awardYear" && !/^\d*$/.test(value)) return;
                    setDraft({ ...draft, [key]: value ? key === "awardYear" ? Number(value) : value : null });
                    if (key === "subTrack") setStudents(students.map(v => ({ ...v, ...reset })));
                  }} />
              </Compare>
            ))}
            <Compare label="规范等级" original={original.levelCode && AWARD_LEVEL_LABEL[original.levelCode]}>
              <select className={selectClass} aria-label="规范等级" value={draft.levelCode ?? "unclassified"}
                onChange={e => setDraft({ ...draft, levelCode: e.target.value as typeof draft.levelCode })}>
                {AWARD_LEVEL_CODES.map(code => <option key={code} value={code}>{AWARD_LEVEL_LABEL[code]}</option>)}
              </select>
            </Compare>
            {batch.rowLayout === "member_per_row" && <p className="mt-2 text-xs text-muted-foreground">相同组号合为一项奖，单人奖请使用单独组号。</p>}
          </section>
          <section className="space-y-2" aria-label="获奖学生">
            <h3 className="font-semibold">获奖学生 · {students.length} 人</h3>
            <div className="flex flex-wrap gap-1">
              {students.map((value, i) => <Button key={i} size="sm" className="max-w-full" aria-pressed={index === i}
                variant={index === i ? "secondary" : "outline"} onClick={() => setIndex(i)}>
                <span className="truncate">{i + 1}. {value.officialName || "待补姓名"} · {value.choice ? "已选" : "待选"}</span>
              </Button>)}
              {batch.rowLayout === "award_per_row" && <Button size="sm" variant="outline" disabled={students.length >= 100}
                onClick={() => { setIndex(students.length); setStudents([...students, { officialName: "", sourceRecipientIndex: null }]); }}>添加学生</Button>}
              {students.length > 1 && <Button size="sm" variant="ghost" onClick={() => {
                setStudents(students.filter((_, i) => i !== index)); setIndex(Math.max(0, index - 1));
              }}>移除此人</Button>}
            </div>
            <label className="block">对应原始学生
              <select value={student.sourceRecipientIndex ?? ""} className={selectClass} onChange={e => {
                const next = e.target.value === "" ? null : Number(e.target.value);
                changeStudent({ ...reset, sourceRecipientIndex: next, studentNo: undefined,
                  studentNoMasked: next === null ? undefined : originals[next]?.studentNoMasked });
              }}>
                <option value="">新增学生</option>
                {originals.map((v, i) => <option key={i} value={i}>{i + 1}. {v.officialName}</option>)}
              </select>
            </label>
            <Compare label="字段" original="官方原文"><strong>核对后及来源</strong></Compare>
            {memberFields.map(([key, label, maxLength]) => {
              const value = student[key];
              const fallback = key === "officialName" ? undefined : student.snapshot?.[key];
              return <Compare key={key} label={label} original={source?.[key]}>
                <Input aria-label={`学生${label}`} maxLength={maxLength} value={value ?? ""}
                  placeholder={value === undefined && fallback ? fallback : "未知"} onChange={e => changeStudent({
                    ...((key === "school" || key === "officialName") && reset),
                    [key]: e.target.value || (key === "officialName" ? "" : null),
                  })} />
                <span className="block text-xs text-muted-foreground">
                  {value ? value === source?.[key] ? "官方名单" : "人工补录" : value === undefined && student.choice && student.choice !== "manual" ? "按报名补全" : "未知"}
                </span>
                {key !== "officialName" && student.choice && student.choice !== "manual" && (
                  <button className="text-xs underline" onClick={() => changeStudent({ [key]: value === undefined ? null : undefined })}>
                    {value === undefined ? "标为未知" : "按报名补全"}
                  </button>
                )}
              </Compare>;
            })}
            <Compare label="学号" original={source?.studentNoMasked}>
              <Input type="text" autoComplete="off" aria-label="更正学号" maxLength={64} value={student.studentNo ?? ""}
                placeholder={student.studentNo === "" ? "已清空" : student.studentNoMasked || "未知"}
                onChange={e => changeStudent({ ...reset, studentNo: e.target.value || undefined })} />
              {student.studentNoMasked && <button className="text-xs underline"
                onClick={() => changeStudent({ ...reset, studentNo: student.studentNo === "" ? undefined : "" })}>
                {student.studentNo === "" ? "保留已存学号" : "清空已存学号"}
              </button>}
            </Compare>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant={student.choice === "manual" ? "secondary" : "outline"} aria-pressed={student.choice === "manual"}
                onClick={() => changeStudent(manual)}>不采用报名，人工核实</Button>
              {student.choice && <Button size="sm" variant="ghost" onClick={() => changeStudent(reset)}>取消选择</Button>}
            </div>
            <label className="block">身份核验
              <select className={selectClass} value={student.verification?.method ?? ""} onChange={e => changeStudent({
                verification: e.target.value ? { method: e.target.value === "account" ? "account" : "student_no", reason: "" } : undefined,
              })}>
                <option value="">未核实身份，仅计获奖人次</option>
                {student.choice && student.choice !== "manual" && student.choice.memberKind === "applicant" && <option value="account">核验报名账号</option>}
                <option value="student_no">核验学校及完整学号</option>
              </select>
            </label>
            {student.verification?.method === "student_no" && <label className="block">学校代码
              <Input maxLength={80} value={student.verification.schoolCode ?? ""} onChange={e =>
                changeStudent({ verification: { ...student.verification!, schoolCode: e.target.value } })} />
            </label>}
            {student.verification && <label className="block">本次身份核验依据
              <Input maxLength={1000} value={student.verification.reason} onChange={e =>
                changeStudent({ verification: { ...student.verification!, reason: e.target.value } })} />
            </label>}
          </section>
        </div>
        {canSearch ? <ResolutionCandidates key={index} path={`${batchPath(batch.batchId)}/rows/${row.rowId}`} row={row}
          batchVersion={batch.version} index={index} student={student} teachers={teachers}
          onSelect={changeStudent} onTeacher={teacher => setTeachers([...(teachers ?? []), teacher])}
          onConflict={onConflict} onStatus={status => onStatus(status, index)} /> : (
          <p className="rounded-lg bg-muted p-3">请先逐人选择人工核实或报名，然后保存学生，再按更正后的姓名、学校、学号和赛道查询候选。</p>
        )}
      </div>
      <section className="space-y-3 rounded-xl border p-3" aria-label="指导老师">
        <h3 className="font-semibold">指导老师 · {teachers === undefined ? "待核实" : teachers.length ? `已选 ${teachers.length} 人` : "无老师"}</h3>
        <p>官方原文　{original.advisorNames?.join("、") || "未提供"}</p>
        <p className="text-xs text-muted-foreground">使用报名老师时，请先保存学生，再查询已选报名老师。相同报名版本的同一老师在组内只计一次。手工老师请在组内仅录入一次。</p>
        <div className="flex flex-wrap gap-2">
          {!!original.advisorNames?.length && <Button variant="outline" onClick={() => setTeachers(original.advisorNames?.map((displayName, sourceAdvisorIndex) =>
            ({ decision: "manual", sourceAdvisorIndex, displayName })))}>采用原文老师</Button>}
          <Button variant="outline" disabled={teachers?.length === 20} onClick={() => setTeachers([...(teachers ?? []),
            { decision: "manual", sourceAdvisorIndex: null, displayName: "" }])}>添加老师</Button>
          <Button aria-pressed={teachers?.length === 0} variant={teachers?.length === 0 ? "secondary" : "outline"} onClick={() => setTeachers([])}>确认无老师</Button>
        </div>
        {teachers?.map((teacher, i) => (
          <div key={i} className="grid min-w-0 items-center gap-2 border-t pt-2 sm:grid-cols-2 xl:grid-cols-5">
            <select aria-label={`老师 ${i + 1} 对应原文`} className={selectClass} value={teacher.sourceAdvisorIndex ?? ""}
              onChange={e => changeTeacher(i, { ...teacher, sourceAdvisorIndex: e.target.value === "" ? null : Number(e.target.value) })}>
              <option value="">新增老师</option>
              {original.advisorNames?.map((v, j) => <option key={j} value={j}>{j + 1}. {v}</option>)}
            </select>
            {teacher.decision === "manual" ? ([["displayName", "姓名"], ["college", "学院"], ["major", "专业"]] as const).map(([key, label]) =>
              <Input key={key} aria-label={`老师 ${i + 1} ${label}`} maxLength={key === "displayName" ? 100 : 120} placeholder={label}
                value={teacher[key] ?? ""} onChange={e => changeTeacher(i, { ...teacher, [key]: e.target.value })} />)
              : <p className="wrap-anywhere xl:col-span-3">{teacher.name || "报名老师"} · {teacher.candidate.registrationId} · 版本 {teacher.candidate.revisionNo} · 位置 {teacher.candidate.memberPosition}</p>}
            <Button variant="ghost" onClick={() => setTeachers(teachers.length === 1 ? undefined : teachers.filter((_, j) => i !== j))}>移除老师</Button>
          </div>
        ))}
      </section>
      <label className="block">核对说明（必填）
        <Textarea value={note} maxLength={1000} placeholder="说明采用、补录或排除的依据" onChange={e => setNote(e.target.value)} />
      </label>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">仅保存学生会清空本行老师选择。保存整行后还需要勾选并二次确认，才能进入正式名单。</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => save("resolve")}>保存整行核对结果</Button>
        <Button variant="outline" onClick={() => save("students")}>仅保存学生，继续核对</Button>
        <Button variant="ghost" className="text-destructive" onClick={() => save("ignore")}>排除此行</Button>
      </div>
    </fieldset>
  );
}
