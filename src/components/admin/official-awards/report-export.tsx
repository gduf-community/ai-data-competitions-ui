"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  exportErrorMessage, isAttachmentDisposition, isExportContentType, parseContentDispositionFilename, type ExportFormat,
} from "@/lib/contracts/official-awards";
import { confirmI18n } from "@/lib/i18n/client";
import { mePath, reportSearch, summaryPath, type ReportDetails, type ReportQuery, type ReportSummary } from "@/lib/official-awards/report-query";

// Both routes emit a fixed filename and the same version as the displayed totals.
export async function readReportAttachment(response: Response, filename: string, format: ExportFormat, datasetVersion: string) {
  const disposition = response.headers.get("content-disposition");
  if (!isExportContentType(response.headers.get("content-type"), format) ||
    !isAttachmentDisposition(disposition) || parseContentDispositionFilename(disposition) !== filename ||
    response.headers.get("x-award-dataset-version") !== datasetVersion) {
    throw new Error("附件类型、文件名或数据版本不匹配，已取消下载。");
  }
  const blob = await response.blob();
  const bytes = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  const prefix = format === "csv" ? [0xef, 0xbb, 0xbf] : [0x50, 0x4b, 0x03, 0x04];
  if (prefix.some((byte, index) => bytes[index] !== byte)) throw new Error("附件格式错误，已取消下载。");
  return blob;
}

export function ReportExport({ query, data, reload }: {
  query: ReportQuery;
  data: ReportSummary | ReportDetails;
  reload: () => void;
}) {
  const [busy, setBusy] = useState<ExportFormat>();
  const [error, setError] = useState<string>();
  const [stale, setStale] = useState(false);
  const active = useRef<AbortController | null>(null);
  // The parent unmounts this control on a new query, identity or revision.
  useLayoutEffect(() => () => active.current?.abort(), []);

  function cancel() {
    active.current?.abort();
    active.current = null;
    setBusy(undefined);
  }

  async function run(format: ExportFormat) {
    const summary = "dimension" in data;
    const { totals, datasetVersion } = data;
    if (active.current || stale || !confirmI18n(`导出当前筛选的全部${summary ? "分组" : "本人获奖记录"}（${totals.awardCount} 项奖、${totals.memberCount} 人次）？本次导出将记录审计日志。`)) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(format);
    setError(undefined);
    try {
      const url = "/api" + (summary ? summaryPath : mePath) + "/export" + reportSearch(query, { format, datasetVersion });
      const response = await fetch(url, { cache: "no-store", signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        if (response.status === 409) setStale(true);
        if (response.status === 401 || response.status === 403) reload();
        throw new Error(exportErrorMessage(response.status));
      }
      const filename = `official-awards-${summary ? "summary" : "me"}.${format}`;
      const blob = await readReportAttachment(response, filename, format, datasetVersion);
      if (controller.signal.aborted) return;
      const anchor = document.createElement("a");
      anchor.download = filename;
      anchor.href = URL.createObjectURL(blob);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(anchor.href);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "导出失败，请重试。");
    } finally {
      if (active.current === controller && !controller.signal.aborted) {
        active.current = null;
        setBusy(undefined);
      }
    }
  }

  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      {(["csv", "xlsx"] as const).map(format => (
        <Button key={format} variant="outline" disabled={!!busy || stale} loading={busy === format} onClick={() => void run(format)}>
          导出 {format.toUpperCase()}
        </Button>
      ))}
      {busy && <Button variant="ghost" onClick={cancel}>取消导出</Button>}
      <span className="text-xs text-muted-foreground">导出当前筛选的全部结果，每次最多 500 项奖、5000 人次。</span>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error} {stale && <Button variant="outline" onClick={reload}>刷新数据</Button>}</p>}
  </div>;
}
