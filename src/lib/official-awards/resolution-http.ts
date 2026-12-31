import { z } from "zod";
import { HttpRequestError, requestJSON } from "@/lib/http-client";
import { awardBatchPreview, type AwardBatch, type ImportRow } from "./resolution-contract";

export function requestMessage(error: unknown) {
  if (error instanceof z.ZodError) return "服务返回的名单格式有误，请重新加载并核对。";
  if (error instanceof HttpRequestError) {
    if (error.status === 401) return "登录已失效，请重新登录。";
    if (error.status === 429) return "操作过于频繁，请稍后重试。";
    return error.message;
  }
  return error instanceof Error && !(error instanceof TypeError) ? error.message : "网络异常，请稍后重试。";
}

export function batchPath(batchId: string) {
  return `/api/admin/official-awards/imports/${batchId}`;
}

// 先读完整批次再允许勾选，避免筛选或翻页漏掉同组行。不拼接不同版本的分页。
export async function loadBatch(batchId: string, signal?: AbortSignal) {
  const rows: ImportRow[] = [];
  let cursor = 0, first: AwardBatch | undefined;
  while (rows.length < 1000) {
    const page = awardBatchPreview.parse(await requestJSON(`${batchPath(batchId)}?cursor=${cursor}&limit=100`, { cache: "no-store", signal }));
    first ??= page;
    if (page.batchId !== batchId || page.version !== first.version || page.competitionId !== first.competitionId) {
      throw new HttpRequestError("读取期间批次已改变，请重新加载。", 409);
    }
    rows.push(...page.rows);
    if (page.nextCursor === null) {
      if (rows.length !== page.counts.total || new Set(rows.map(row => row.rowId)).size !== rows.length) break;
      return { ...page, rows };
    }
    if (page.nextCursor <= cursor || page.nextCursor !== page.rows[page.rows.length - 1]?.rowNo) break;
    cursor = page.nextCursor;
  }
  throw new Error("批次分页不完整，请重新加载。");
}

// 保存后通常只需回读一行，其他人同时更改过批次时必须完整刷新。
export async function refreshRow(batch: AwardBatch, row: ImportRow, version: number) {
  const page = awardBatchPreview.parse(await requestJSON(`${batchPath(batch.batchId)}?cursor=${row.rowNo - 1}&limit=1`, { cache: "no-store" }));
  const updated = page.rows[0];
  if (page.version !== batch.version + 1 || page.batchId !== batch.batchId || page.competitionId !== batch.competitionId ||
      updated?.rowId !== row.rowId || updated.version !== version) throw new HttpRequestError("已保存，但批次另有更新，请重新核对。", 409);
  return { ...page, nextCursor: null, rows: batch.rows.map(v => v.rowId === row.rowId ? updated : v) };
}
