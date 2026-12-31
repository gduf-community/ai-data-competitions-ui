"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { ResolutionEditor } from "@/components/admin/official-awards/resolution-editor";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { AWARD_LEVEL_LABEL } from "@/lib/contracts/official-awards";
import { HttpRequestError, requestJSON } from "@/lib/http-client";
import { membersOf, reviewAwards, type rowCommand } from "@/lib/official-awards/resolution-commands";
import { awardCommitResult, awardPatchResult, statusLabel, type AwardBatch, type Candidates, type ImportRow } from "@/lib/official-awards/resolution-contract";
import { batchPath, loadBatch, refreshRow, requestMessage } from "@/lib/official-awards/resolution-http";

const pageSize = 20;
const statusKeys = Object.keys(statusLabel) as (keyof typeof statusLabel)[];
const batchLabels = { draft: "草稿", partially_confirmed: "部分已确认", confirmed: "已处理完毕", voided: "已作废" };

function rowLabel(row: ImportRow) {
  const f = row.fields;
  return [membersOf(f).map(v => v.officialName).join("、") || "缺少姓名", f.subTrack, f.teamName, f.awardTitleRaw,
    f.levelRaw, f.levelCode && AWARD_LEVEL_LABEL[f.levelCode], row.groupKey && `组号 ${row.groupKey}`].filter(Boolean).join(" · ");
}

function difference(before: ImportRow, after: ImportRow) {
  const changed = [];
  if (JSON.stringify(before.fields) !== JSON.stringify(after.fields)) {
    const details = (row: ImportRow) => {
      const f = row.fields;
      const people = membersOf(f).map(v => [v.officialName, v.studentNoMasked, v.school, v.college, v.major, v.grade].filter(Boolean).join(" / "));
      return [rowLabel(row), f.awardKind === "team" ? "团队" : f.awardKind === "individual" ? "个人" : null,
        f.awardYear, f.awardDate, f.externalAwardNo, ...people].filter(Boolean).join(" · ");
    };
    changed.push(`${details(before)} → ${details(after)}`);
  }
  if (JSON.stringify(before.recipientSelections) !== JSON.stringify(after.recipientSelections)) changed.push("学生或身份核验已更改");
  if (JSON.stringify(before.advisorSelections) !== JSON.stringify(after.advisorSelections)) changed.push("老师选择已更改");
  return `第 ${before.rowNo} 行 · ${statusLabel[before.rowStatus]} v${before.version} → ${statusLabel[after.rowStatus]} v${after.version}　${changed.join("，")}`;
}

export function ResolutionWorkbench({ batchId }: { batchId: string }) {
  const [batch, setBatch] = useState<AwardBatch>();
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [writing, setWriting] = useState(false);
  const [edit, setEdit] = useState<string>();
  const [reopen, setReopen] = useState(0);
  const [recheck, setRecheck] = useState<string[]>([]);
  const [conflict, setConflict] = useState<{ cause: HttpRequestError; latest?: AwardBatch }>();
  const [matches, setMatches] = useState<Record<string, Candidates["rowStatus"][]>>({});
  const [filter, setFilter] = useState("");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState<string[]>([]);
  const [review, setReview] = useState<ReturnType<typeof reviewAwards>>();
  const [duplicate, setDuplicate] = useState(false);
  const [reason, setReason] = useState("");
  const lock = useRef(false);
  const retry = useRef<{ body: string; key: string } | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadBatch(batchId, controller.signal).then(value => {
      if (!controller.signal.aborted) setBatch(value);
    }).catch(error => {
      if (!controller.signal.aborted) setError(requestMessage(error));
    });
    return () => controller.abort();
  }, [batchId, attempt]);
  useEffect(() => { if (error || conflict) alert.current?.focus(); }, [error, conflict]);
  useEffect(() => { if (edit) heading.current?.focus(); }, [edit]);

  if (!batch) return <div className="space-y-3 px-4">
    {message && <p role="status">{message}</p>}
    {error ? <><p role="alert">{error}</p><Button variant="outline" onClick={() => { setError(""); setAttempt(attempt + 1); }}>重新加载</Button></>
      : <p role="status">正在读取服务器草稿…</p>}
  </div>;

  const active = batch.rows.find(row => row.rowId === edit);
  const byGroup = batch.rowLayout === "member_per_row";
  const selected = new Set(selection);
  const counts: Record<string, number> = {};
  function rowState(row: ImportRow) {
    const statuses = matches[row.rowId] ?? row.matchStatuses;
    if (!statuses?.length || row.rowStatus !== "pending") return row.rowStatus;
    if (statuses.includes("conflict")) return "conflict";
    if (statuses.includes("ambiguous")) return "ambiguous";
    if (statuses.includes("unmatched")) return "unmatched";
    return statuses.filter(Boolean).length === membersOf(row.fields).length ? "suggested" : "pending";
  }
  const filtered = batch.rows.filter(row => {
    const status = rowState(row);
    counts[status] = (counts[status] ?? 0) + 1;
    return (!filter || status === filter) && (!keyword.trim() || `${row.rowNo} ${rowLabel(row)}`.includes(keyword.trim()));
  });
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * pageSize, current * pageSize);
  const locked = writing || Boolean(conflict) || batch.status === "voided";
  const clearSelection = () => {
    setSelection([]); setReview(undefined); setDuplicate(false); setReason("");
  };
  const handleConflict = async (cause: HttpRequestError) => {
    if (lock.current) return;
    lock.current = true;
    setWriting(true);
    setReview(undefined);
    setError("");
    setConflict({ cause });
    try {
      const latest = await loadBatch(batchId);
      setConflict({ cause, latest });
    } catch (error) { setError(requestMessage(error)); }
    finally { setWriting(false); lock.current = false; }
  };
  const save = async (command: ReturnType<typeof rowCommand>, keepOpen: boolean) => {
    if (locked || lock.current || !active) return;
    lock.current = true;
    setWriting(true); setError(""); setMessage("");
    try {
      const result = awardPatchResult.parse(await requestJSON(`${batchPath(batchId)}/rows/${active.rowId}`, {
        method: "PATCH", cache: "no-store", json: command,
      }));
      if (result.rowId !== active.rowId || result.version !== active.version + 1 || result.batchVersion !== batch.version + 1) {
        throw new HttpRequestError("保存期间批次已改变，请重新核对。", 409);
      }
      setMessage(`第 ${active.rowNo} 行已保存 · ${statusLabel[result.rowStatus]}`);
      const updated = await refreshRow(batch, active, result.version);
      setBatch(updated); setMatches(previous => {
        const next = { ...previous };
        delete next[active.rowId];
        return next;
      }); clearSelection();
      setRecheck(recheck.filter(id => id !== active.rowId));
      if (!keepOpen) setEdit(undefined);
    } catch (error) {
      if (error instanceof HttpRequestError && error.status === 409) {
        lock.current = false;
        await handleConflict(error);
      } else setError(requestMessage(error));
    } finally { lock.current = false; setWriting(false); }
  };
  const confirm = async () => {
    if (locked || lock.current || !review) return;
    lock.current = true;
    setWriting(true); setError(""); setMessage("");
    try {
      const body = JSON.stringify(review.body);
      if (retry.current?.body !== body) retry.current = { key: crypto.randomUUID(), body };
      const result = awardCommitResult.parse(await requestJSON(`${batchPath(batchId)}/commit`, {
        method: "POST", cache: "no-store", headers: { "Idempotency-Key": retry.current.key }, json: review.body,
      }));
      setMessage(`已写入 ${result.createdAwardIds.length} 项奖，剩余 ${result.remainingUnresolved} 行待处理。`);
      clearSelection(); setBatch(undefined); setMatches({}); setFilter(""); setKeyword(""); setPage(1);
      setAttempt(attempt + 1);
    } catch (error) {
      setReview(undefined);
      if (error instanceof HttpRequestError && error.status === 409) {
        if ((error.payload as { code?: string })?.code === "POSSIBLE_DUPLICATE") {
          setError(error.message); setDuplicate(true);
        } else {
          lock.current = false;
          await handleConflict(error);
        }
      } else setError(requestMessage(error));
    } finally { lock.current = false; setWriting(false); }
  };
  const officialHref = `/admin/official-awards/competitions/${batch.competitionId}`;
  const latest = conflict?.latest;
  return (
    <div className="min-w-0 space-y-4 px-3 pb-8 text-sm wrap-anywhere sm:px-4 lg:px-6">
      <PageHeader title="核对获奖名单" headingRef={heading} eyebrow={batchLabels[batch.status]}
        description={`${batch.sourceLabel} · ${byGroup ? "一行一人，按组号合奖" : "一行一奖"} · 批次版本 ${batch.version}`}
        actions={<Link href={officialHref} prefetch={false} className="underline">查看正式名单</Link>} />
      <dl className="grid grid-cols-3 gap-2 rounded-xl border bg-card p-3 text-center sm:grid-cols-5 xl:grid-cols-9">
        {["total", ...statusKeys].map(key => <div key={key} className="space-y-1">
          <dt className="text-xs text-muted-foreground">{key === "total" ? "总行数" : statusLabel[key as keyof typeof statusLabel]}</dt>
          <dd className="text-lg font-semibold tabular-nums">{key === "total" ? batch.rows.length : counts[key] ?? 0}</dd>
        </div>)}
      </dl>
      <p className="text-xs text-muted-foreground">推荐仅供核对，不会自动确认。缺少姓名或超出报名查询上限的行保留为待处理。刷新后从服务器恢复已保存内容。</p>
      {batch.duplicateBatchIds.length > 0 && <p className="space-x-2 rounded-lg bg-muted p-3">检测到相同来源，请核对其他批次
        {batch.duplicateBatchIds.map((id, i) => <Link key={id} className="underline" prefetch={false} target="_blank" rel="noopener"
          href={`/admin/official-awards/imports/${id}`}>批次 {i + 1}</Link>)}
      </p>}
      {message && <p role="status" className="rounded-lg bg-muted p-3">{message}</p>}
      {(error || conflict) && <div role="alert" ref={alert} tabIndex={-1} className="space-y-2 rounded-xl border border-destructive p-3">
        <p className="text-destructive">{conflict?.cause.message} {error}</p>
        {latest && <>
          <p>批次版本 {batch.version} → {latest.version}。当前输入仍保留，请对照后再载入服务器记录。</p>
          <ul className="max-h-56 overflow-y-auto">
            {latest.rows.map((next, i) => {
              const before = batch.rows[i];
              return before?.rowId === next.rowId && before.version !== next.version ? <li key={next.rowId}>{difference(before, next)}</li> : null;
            })}
          </ul>
          {latest.version === batch.version && <p>批次未变化，请重新查询报名、比对版本，并再次选择学生和老师。</p>}
          <Button disabled={writing} onClick={() => {
            if (/REGISTRATION_REVISION_CONFLICT|REVISION_NOT_FOUND|PERSON_IDENTITY_CONFLICT/.test((conflict?.cause.payload as { code?: string })?.code ?? "")) {
              setRecheck(previous => [...new Set([...previous, ...(edit ? [edit] : selection)])]);
            }
            setBatch(latest); setReopen(reopen + 1); clearSelection(); setMatches({}); setConflict(undefined); setError(""); setMessage("");
            if (latest.rows.find(row => row.rowId === edit)?.rowStatus === "confirmed") setEdit(undefined);
          }}>放弃未保存输入，按新版本重新核对</Button>
        </>}
        {conflict && !latest && <Button variant="outline" disabled={writing}
          onClick={() => void handleConflict(conflict.cause)}>重新读取差异</Button>}
      </div>}
      {active ? <ResolutionEditor key={`${active.rowId}-${active.version}-${reopen}`}
        row={active} batch={batch} busy={locked} recheck={recheck.includes(active.rowId)}
        onSave={save} onCancel={() => { setEdit(undefined); setError(""); }}
        onStatus={(status, index) => setMatches(previous => {
          const values = [...(previous[active.rowId] ?? active.matchStatuses ?? [])];
          values[index] = status;
          return { ...previous, [active.rowId]: values };
        })}
        onConflict={handleConflict} /> : (
        <fieldset disabled={locked} className="min-w-0 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input aria-label="查找名单行" placeholder="查找行号、姓名、团队、赛道或组号" value={keyword}
              onChange={e => { setKeyword(e.target.value); setPage(1); }} />
            <select className="h-9 rounded-md border bg-background px-2 sm:w-36" aria-label="行状态" value={filter}
              onChange={e => { setFilter(e.target.value); setPage(1); }}>
              <option value="">全部状态</option>{statusKeys.map(key => <option key={key} value={key}>{statusLabel[key]}</option>)}
            </select>
          </div>
          <ul className="divide-y rounded-xl border bg-card">
            {visible.map(row => {
              const checkAgain = recheck.includes(row.rowId);
              return (
                <li key={row.rowId} className="flex flex-wrap items-center gap-3 p-3">
                  <input type="checkbox" className="size-4" aria-label={`选择第 ${row.rowNo} 行`} checked={selected.has(row.rowId)}
                    disabled={row.rowStatus !== "ready" || checkAgain} onChange={e => {
                      setSelection(e.target.checked ? [...selection, row.rowId] : selection.filter(id => id !== row.rowId));
                      setReason(""); setDuplicate(false); setError("");
                    }} />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-xs text-muted-foreground">第 {row.rowNo} 行 · {statusLabel[rowState(row)]} {checkAgain && "· 请重新核对报名"}
                      {!!row.errors.length && ` · ${row.errors.length} 个错误`}</p>
                    <p className="mt-1">{rowLabel(row)}</p>
                  </div>
                  {row.rowStatus !== "confirmed" && <Button variant="outline" aria-label={`核对第 ${row.rowNo} 行`}
                    onClick={() => { setEdit(row.rowId); setError(""); setMessage(""); }}>{row.rowStatus === "ignored" ? "重新核对" : "核对"}</Button>}
                </li>
              );
            })}
            {!visible.length && <li className="p-4">没有匹配的名单行</li>}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="outline" disabled={current === 1} onClick={() => setPage(current - 1)}>上一页</Button>
            <p>共 {filtered.length} 行 · {current} / {pages} 页</p>
            <Button variant="outline" disabled={current === pages} onClick={() => setPage(current + 1)}>下一页</Button>
          </div>
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="font-semibold">已选 {selection.length} 行（含其他页和筛选外的行）</h2>
            {byGroup && <p>同组必须全部勾选，已排除行除外。请按组号搜索后逐行核对。</p>}
            {duplicate && <label className="block">请对照
              <Link className="underline" href={officialHref} prefetch={false} target="_blank" rel="noopener">正式名单</Link>，如确属独立奖项，填写独立新增理由
              <Input maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} />
            </label>}
            <div className="flex flex-wrap gap-2">
              <Button disabled={!selection.length || (duplicate && !reason.trim())} onClick={() => {
                try { setReview(reviewAwards(batch, selection, reason)); setError(""); }
                catch (error) { setError(requestMessage(error)); }
              }}>核对所选奖项</Button>
              <Button variant="outline" disabled={!selection.length} onClick={clearSelection}>取消全选</Button>
            </div>
          </section>
        </fieldset>
      )}
      <Dialog open={Boolean(review)} onOpenChange={open => { if (!open && !writing) setReview(undefined); }}>
        {review && <DialogContent scrollable showCloseButton={!writing} className="min-w-0 wrap-anywhere">
          <DialogHeader>
            <DialogTitle>确认写入正式名单</DialogTitle>
            <DialogDescription>{review.body.grouping.length} 项奖 · {review.memberCount} 学生人次 · {review.advisorCount} 老师人次</DialogDescription>
          </DialogHeader>
          <ol className="space-y-2">
            {review.body.grouping.map(group => (
              <li key={group.rowIds[0]} className="rounded-md bg-muted p-2">
                <strong>{group.kind === "team" ? "团队奖" : "个人奖"} · {group.levelRaw || "原文等级未知"}</strong>
                {batch.rows.filter(row => group.rowIds.includes(row.rowId)).map(row =>
                  <p key={row.rowId}>第 {row.rowNo} 行 · {rowLabel(row)}</p>)}
              </li>
            ))}
          </ol>
          {review.body.independentReason && <p>独立新增理由 · {review.body.independentReason}</p>}
          <DialogFooter>
            <Button variant="outline" disabled={writing} onClick={() => setReview(undefined)}>返回核对</Button>
            <Button disabled={writing} loading={writing} onClick={confirm}>确认写入正式名单</Button>
          </DialogFooter>
        </DialogContent>}
      </Dialog>
    </div>
  );
}
