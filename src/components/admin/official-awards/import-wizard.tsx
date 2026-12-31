"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { ImportManualRows } from "@/components/admin/official-awards/import-manual-rows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AWARD_LEVEL_CODES, AWARD_LEVEL_LABEL } from "@/lib/contracts/official-awards";
import { requestDeadline, requestJSON } from "@/lib/http-client";
import {
  defaultColumns, fileTypes, importErrorMessage, ImportInputError, importRequest, importSources,
  initialImport, previewSchema, savedBatchPath, type ImportForm, type ImportPreview,
} from "@/lib/official-awards/import-form";
import { awardImportHint, importColumnLabels } from "@/lib/official-awards/resolution-contract";

const steps = ["赛事与来源", "列映射与默认值", "预览并保存"];
const grid = "grid min-w-0 gap-3 sm:grid-cols-2";

export function OfficialAwardImportWizard({ competitions, initialCompetitionId }: {
  competitions: { id: string; title: string }[]; initialCompetitionId: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState(() => initialImport(initialCompetitionId));
  const [step, setStep] = useState(0);
  const [sheets, setSheets] = useState<string[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [preview, setPreview] = useState<ImportPreview>();
  const [cursors, setCursors] = useState([0]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const request = useRef<AbortController | null>(null);
  const key = useRef("");
  const title = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const sheetPicker = useRef<HTMLSelectElement>(null);
  const restoreFocus = useRef(false);
  const { sourceKind, rowLayout, defaults, mapping } = form;
  const manual = sourceKind === "manual";
  const competition = competitions.find(item => item.id === form.competitionId);

  useLayoutEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  useLayoutEffect(() => {
    if (pending || !restoreFocus.current) return;
    restoreFocus.current = false;
    if (sheetPicker.current && !sheetPicker.current.value) sheetPicker.current.focus();
    else (alert.current ?? title.current)?.focus();
  });

  function update(patch: Partial<ImportForm>) {
    if (request.current) return;
    key.current = "";
    setError("");
    setPreview(undefined);
    if (patch.file !== undefined || patch.sourceKind) {
      setSheets([]);
      patch.sheet = "";
    }
    if (step === 0 && !("sourceLabel" in patch || "competitionId" in patch)) {
      setColumns([]);
      patch.mapping = [];
    }
    setForm({ ...form, ...patch });
  }

  async function proceed(action: "read" | "preview" | "save", pages = [0]) {
    if (request.current || saved || !competition) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError("");
    const deadline = requestDeadline(60_000, controller.signal);
    try {
      const payload = importRequest(form, action === "read");
      if (action === "read" && (manual || columns.length)) {
        setStep(1);
        return;
      }
      const saving = action === "save";
      const query = new URLSearchParams({ competitionId: competition.id });
      if (pages.length > 1) query.set("cursor", String(pages[pages.length - 1]));
      // 同一份输入重试时沿用请求键，切页和返回上一步都不改变请求内容。
      if (saving && !key.current) key.current = crypto.randomUUID();
      const raw = await requestJSON<unknown>("/api/admin/official-awards/imports" + (saving ? "" : "/preview") + "?" + query, {
        ...payload, method: "POST", signal: deadline.signal, cache: "no-store",
        headers: saving ? { "Idempotency-Key": key.current } : undefined,
      });
      if (request.current !== controller) return;
      if (saving) {
        const path = savedBatchPath(raw, competition.id);
        setSaved(path);
        setForm(initialImport(""));
        setPreview(undefined);
        router.replace(path);
        return;
      }
      const result = previewSchema.parse(raw);
      if (action === "read") {
        setSheets(result.sheets);
        if (sourceKind === "xlsx" && !result.sheet) {
          setError("工作簿包含多个工作表，请选择要导入的工作表。");
          return;
        }
        if (!result.columns.length) throw new ImportInputError("未找到可映射的列，请检查来源和表头。");
        const fields = result.columns.map((_, i) => result.columnMapping.find(m => m.column === i)?.field ?? "");
        setColumns(result.columns);
        setForm({ ...form, sheet: result.sheet ?? "", mapping: fields });
        setStep(1);
      } else {
        if (!result.rows.length) throw new ImportInputError("没有预览行，请检查数据和映射。");
        setPreview(result);
        setCursors(pages);
        setStep(2);
      }
    } catch (cause) {
      if (request.current === controller) setError(importErrorMessage(cause));
    } finally {
      deadline.dispose();
      if (request.current === controller) {
        request.current = null;
        restoreFocus.current = true;
        setPending(false);
      }
    }
  }

  if (saved) return <p role="status">草稿已保存。<Link href={saved} className="underline">进入核对工作台</Link></p>;

  return (
    <form autoComplete="off" spellCheck={false} className="min-w-0 space-y-4 text-sm" aria-busy={pending}
      onSubmit={event => { event.preventDefault(); void proceed(step === 0 ? "read" : step === 1 ? "preview" : "save"); }}>
      <ol aria-label="导入步骤" className="flex flex-wrap gap-2 text-muted-foreground sm:gap-6">
        {steps.map((label, index) => (
          <li key={label} aria-current={step === index ? "step" : undefined} className={step === index ? "font-semibold text-primary" : ""}>
            {index + 1}. {label}
          </li>
        ))}
      </ol>
      <fieldset disabled={pending} className="min-w-0 space-y-4 rounded-xl border bg-card p-4 text-card-foreground sm:p-5 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1.5">
        <h2 ref={title} tabIndex={-1} className="text-lg font-semibold wrap-anywhere">
          {step === 0 ? "选择赛事和名单来源" : competition?.title}
        </h2>
        {step === 0 && (
          <>
            <div className={grid}>
              <label>赛事
                <NativeSelect required value={form.competitionId} onChange={e => update({ competitionId: e.target.value })}>
                  <option value="">请选择赛事</option>
                  {competitions.map(item => <option key={item.id} value={item.id}>
                    {item.title}{competitions.some(other => other.id !== item.id && other.title === item.title) ? " · " + item.id : ""}
                  </option>)}
                </NativeSelect>
              </label>
              <label>来源说明
                <Input required maxLength={255} placeholder="如主办方公示名单及发布日期" value={form.sourceLabel}
                  onChange={e => update({ sourceLabel: e.target.value })} />
              </label>
              <label>导入方式
                <NativeSelect value={sourceKind} onChange={e => update({
                  sourceKind: e.target.value as ImportForm["sourceKind"], file: null, hasHeader: true, headerRow: "1",
                })}>
                  {Object.entries(importSources).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
                </NativeSelect>
              </label>
              <label>行布局
                <NativeSelect value={rowLayout} onChange={e => update({ rowLayout: e.target.value as ImportForm["rowLayout"] })}>
                  <option value="award_per_row">一行一个奖项</option>
                  <option value="member_per_row">一行一个成员</option>
                </NativeSelect>
              </label>
            </div>
            <p className="text-muted-foreground">每批最多 1000 行、32 列、32000 个单元格。{rowLayout === "member_per_row"
              ? "请用相同组号标明同一团队，缺少组号的行须在工作台手动编组。" : "团队奖需明确列出全部获奖成员。"}</p>
            {sourceKind !== "paste" && sourceKind !== "manual" && (
              <label>{sourceKind === "reference" ? "参考附件（PDF、DOCX、JPEG 或 PNG）" : importSources[sourceKind]}，最大 5 MiB
                <Input type="file" key={sourceKind} accept={fileTypes[sourceKind]} required={!form.file}
                  onChange={e => update({ file: e.target.files?.[0] ?? null })} />
                {form.file && <span className="text-xs wrap-anywhere text-muted-foreground">当前文件 · {form.file.name}</span>}
              </label>
            )}
            {sourceKind === "csv" && (
              <div className={grid}>
                <label>文件编码
                  <NativeSelect value={form.encoding} onChange={e => update({ encoding: e.target.value })}>
                    <option value="utf-8">UTF-8（含 BOM）</option><option value="gb18030">GB18030</option>
                  </NativeSelect>
                </label>
                <label>分隔符
                  <NativeSelect value={form.delimiter} onChange={e => update({ delimiter: e.target.value })}>
                    <option value=",">逗号</option><option value={"\t"}>制表符</option>
                  </NativeSelect>
                </label>
              </div>
            )}
            {sourceKind === "xlsx" && (sheets.length ? (
              <label>工作表
                <NativeSelect ref={sheetPicker} required value={form.sheet} onChange={e => update({ sheet: e.target.value })}>
                  <option value="">请选择工作表</option>
                  {sheets.map(sheet => <option key={sheet} value={sheet}>{sheet}</option>)}
                </NativeSelect>
              </label>
            ) : <p className="text-muted-foreground">读取后可选择工作表。请将学号设为文本并移除公式、宏和外部链接。</p>)}
            {(sourceKind === "paste" || sourceKind === "reference") && (
              <label>{sourceKind === "paste" ? "粘贴名单" : "人工转录（附件仅存档，不进行文字识别）"}
                <Textarea required rows={6} className="max-h-72 min-h-32" value={form.text}
                  placeholder="每行一个姓名，或从表格复制多列，以制表符分隔。" onChange={e => update({ text: e.target.value })} />
              </label>
            )}
            {manual ? <ImportManualRows rows={form.rows} layout={rowLayout} onChange={rows => update({ rows })} /> : (
              <div className={grid}>
                <label>表头设置
                  <NativeSelect value={form.hasHeader ? "yes" : "no"} onChange={e => update({ hasHeader: e.target.value === "yes" })}>
                    <option value="yes">{sourceKind === "paste" || sourceKind === "reference" ? "多列含表头，单列全为姓名" : "含表头"}</option>
                    <option value="no">无表头，手动映射</option>
                  </NativeSelect>
                </label>
                {form.hasHeader && <label>表头所在行<Input required type="number" min={1} max={100} value={form.headerRow}
                  onChange={e => update({ headerRow: e.target.value })} /></label>}
              </div>
            )}
          </>
        )}
        {step === 1 && (
          <>
            {!manual && (
              <>
                <p>核对字段映射，忽略无关列。多人名单用获奖成员 JSON 数组，多个指导老师用英文分号隔开。</p>
                <div className={grid}>
                  {columns.map((column, i) => (
                    <label className="wrap-anywhere" key={i}>{column === "第 " + (i + 1) + " 列" ? column : (i + 1) + " · " + column}
                      <NativeSelect value={mapping[i]} onChange={e => update({
                        mapping: mapping.map((value, j) => i === j ? e.target.value as typeof value : value),
                      })}>
                        <option value="">忽略此列</option>
                        {Object.entries(importColumnLabels).map(([field, label]) => (
                          <option key={field} value={field} disabled={field === "recipients" && rowLayout === "member_per_row"}>{label}</option>
                        ))}
                      </NativeSelect>
                    </label>
                  ))}
                </div>
              </>
            )}
            <h3 className="font-medium">批次默认值（选填）</h3>
            <p className="text-muted-foreground">留空表示待核实。只有姓名也可保存草稿，系统不会据此判定奖项、匹配身份或合并团队。</p>
            <div className={grid}>
              {!manual && <label>默认奖项类型
                <NativeSelect value={defaults.awardKind} onChange={e => update({ defaults: { ...defaults, awardKind: e.target.value } })}>
                  <option value="">待核实</option><option value="individual">个人奖</option><option value="team">团队奖</option>
                </NativeSelect>
              </label>}
              <label>默认规范等级
                <NativeSelect value={defaults.levelCode} onChange={e => update({ defaults: { ...defaults, levelCode: e.target.value } })}>
                  <option value="">待核实</option>
                  {AWARD_LEVEL_CODES.map(code => <option key={code} value={code}>{AWARD_LEVEL_LABEL[code]}</option>)}
                </NativeSelect>
              </label>
              {(Object.keys(defaultColumns) as (keyof typeof defaultColumns)[]).map(name => {
                const field = defaultColumns[name];
                const label = importColumnLabels[field];
                return <div key={field} className="space-y-2">
                  <label>默认{label}
                    <Input {...(name === "awardYear" ? { type: "number", min: 1950, max: 2200 } : { maxLength: name === "subTrack" ? 120 : name === "levelRaw" ? 160 : 255 })}
                      value={defaults[name]} onChange={e => update({ defaults: { ...defaults, [name]: e.target.value } })} />
                  </label>
                  {defaults[name] && (manual || mapping.includes(field)) && <label>{label}冲突时
                    <NativeSelect value={form.conflictRules[field] ?? ""} onChange={e => update({
                      conflictRules: { ...form.conflictRules, [field]: e.target.value },
                    })}>
                      <option value="">标出冲突，待核实</option><option value="column">保留行内值</option><option value="default">使用默认值</option>
                    </NativeSelect>
                  </label>}
                </div>;
              })}
            </div>
          </>
        )}
        {step === 2 && preview && (
          <>
            <p className="wrap-anywhere">{form.sourceLabel} · {importSources[sourceKind]}{form.sheet && " · " + form.sheet} · {rowLayout === "member_per_row" ? "一行一个成员" : "一行一个奖项"}</p>
            <ImportRows key={cursors.length} preview={preview} />
            {(preview.nextCursor !== null || cursors.length > 1) && <nav aria-label="预览分页" className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" disabled={cursors.length === 1}
                onClick={() => void proceed("preview", cursors.slice(0, -1))}>上一页</Button>
              <span aria-live="polite">第 {cursors.length} 页</span>
              <Button type="button" variant="outline" disabled={preview.nextCursor === null}
                onClick={() => preview.nextCursor !== null && void proceed("preview", [...cursors, preview.nextCursor])}>下一页</Button>
            </nav>}
          </>
        )}
        {error && <p ref={alert} role="alert" tabIndex={-1} className="text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-3 border-t pt-4">
          {step > 0 && <Button type="button" variant="outline" onClick={() => {
            restoreFocus.current = true;
            setError(""); setStep(step - 1);
          }}>上一步</Button>}
          <Button type="submit" loading={pending}>{step === 0 ? "下一步" : step === 1 ? "预览名单" : "保存草稿"}</Button>
        </div>
      </fieldset>
    </form>
  );
}

function ImportRows({ preview }: { preview: ImportPreview }) {
  return (
    <div className="space-y-3">
      {preview.duplicateBatchIds.length > 0 && (
        <div className="space-y-2 rounded-lg border p-3" role="status">
          <p>该来源已导入过。继续保存将创建新批次，原批次保持不变。</p>
          <div className="flex flex-wrap gap-3">
            {preview.duplicateBatchIds.map((id, index) => (
              <Link key={id} href={"/admin/official-awards/imports/" + id} prefetch={false} target="_blank" rel="noreferrer" className="underline">
                查看重复批次 {index + 1}（新标签页）
              </Link>
            ))}
          </div>
        </div>
      )}
      <h3 className="font-medium" role="status">共 {preview.total} 行，本页 {preview.rows.length} 行，{preview.rows.filter(row => row.errors.length).length} 行有错误</h3>
      <p className="text-muted-foreground">以下为按当前映射和默认值解析的原始行。可返回调整，或先保存草稿再逐行核对。</p>
      <ol aria-label="原始行预览" className="max-h-[58vh] divide-y overflow-auto rounded-lg border" tabIndex={0}>
        {preview.rows.map(({ rowNo, fields: f, errors, warnings }) => (
          <li key={rowNo} className="grid gap-2 p-3 wrap-anywhere md:grid-cols-[5rem_1fr_1fr]">
            <span className="font-medium">第 {rowNo} 行</span>
            <div className="space-y-1">
              {f.officialName && <p>{[f.officialName, f.studentNoMasked].filter(Boolean).join(" · ")}</p>}
              <p>{[f.college, f.major, f.grade && "年级 " + f.grade].filter(Boolean).join(" · ")}</p>
              {f.recipients?.map((member, index) => (
                <p key={index}>{[member.officialName, member.studentNoMasked, member.school, member.college, member.major, member.grade && "年级 " + member.grade].filter(Boolean).join(" · ")}</p>
              ))}
              {f.teamName && <p>团队 · {f.teamName}</p>}
              {f.groupKey && <p>组号 · {f.groupKey}</p>}
              {!!f.advisorNames?.length && <p>指导老师 · {f.advisorNames.join("、")}</p>}
            </div>
            <div className="space-y-1">
              <p>{[f.awardTitleRaw, f.awardKind === "team" ? "团队奖" : f.awardKind === "individual" ? "个人奖" : null, f.subTrack].filter(Boolean).join(" · ")}</p>
              {f.levelRaw && <p>原文 · {f.levelRaw}</p>}
              {f.levelCode && <p>规范等级 · {AWARD_LEVEL_LABEL[f.levelCode]}</p>}
              {f.awardYear && <p>获奖年份 · {f.awardYear}</p>}
              {f.awardDate && <p>获奖日期 · {f.awardDate}</p>}
              {f.externalAwardNo && <p>官方编号 · {f.externalAwardNo}</p>}
            </div>
            {!!errors.length && <p className="text-destructive md:col-span-3">错误 · {errors.map(awardImportHint).join("、")}</p>}
            {!!warnings.length && <p className="text-muted-foreground md:col-span-3">提示 · {warnings.map(awardImportHint).join("、")}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
