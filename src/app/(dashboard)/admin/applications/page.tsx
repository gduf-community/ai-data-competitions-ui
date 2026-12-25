"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type PaginationState } from "@tanstack/react-table";
import { type LegacyColumnDef as ColumnDef, type LegacyRow as Row } from "@tanstack/react-table/legacy";
import { RefreshCw, SlidersHorizontal } from "lucide-react";

import { AdminDataTable } from "@/components/admin/admin-data-table";
import { ApplicationReviewDialog } from "@/components/admin/application-review-dialog";
import { PageHeader } from "@/components/shared/page-header";
import {
  APPLICATION_STATUS_LABEL,
  applicationBulkErrorMessage,
  applicationCompetitionScopeLabel,
  applicationExportPlan,
  applicationPageSelectionIds,
  applicationSelectionSummary,
  bulkCommitUncertainMessage,
  bulkReviewPrompt,
  bulkReviewResult,
  isApplicationPageSelected,
  shouldRefreshAfterBulkError,
  type ApplicationReviewAction,
} from "@/lib/admin-applications";
import { confirmI18n, promptI18n, useI18nText } from "@/lib/i18n/client";
import { toast } from "@/lib/i18n/toast";
import { useJSONResource } from "@/hooks/use-json-resource";
import { HttpRequestError, requestJSON } from "@/lib/http-client";
import { createSearchSubmission } from "@/lib/search-input";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ApplicationRecord } from "@/lib/types";

const statusText = APPLICATION_STATUS_LABEL;

const statusColorClass: Record<ApplicationRecord["status"], string> = {
  draft: "border-slate-200 bg-slate-50 text-slate-600",
  submitted: "border-sky-200 bg-sky-50 text-sky-700",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
  rejected: "border-rose-200 bg-rose-50 text-rose-700",
  withdrawn: "border-amber-200 bg-amber-50 text-amber-700",
  cancelled: "border-slate-200 bg-slate-100 text-slate-500",
};

function parseApplicationPage(payload: unknown) {
  const page = payload as { applications: ApplicationRecord[]; total: number; competitionOptions: Array<{ id: string; title: string }> };
  if (!Array.isArray(page?.applications) || !Number.isSafeInteger(page.total) || page.total < 0 ||
      !page.applications.every(row => typeof row?.id === "string" && row.id && typeof row.competitionId === "string" && row.competitionId) ||
      !Array.isArray(page.competitionOptions) || !page.competitionOptions.every(option => typeof option?.id === "string" && typeof option.title === "string")) {
    throw new Error("报名列表响应不完整，请重试。");
  }
  return page;
}

export default function AdminApplicationsPage() {
  const { tt } = useI18nText();
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const bulkRequest = useRef<AbortController | null>(null);
  const [checkedIds, setSelectedIds] = useState<string[]>([]);
  const [keyword, setKeyword] = useState("");
  const [queryKeyword, setQueryKeyword] = useState("");
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 50 });
  const [bulkResult, setBulkResult] = useState<{ message: string; tone: "warning" | "error" } | null>(null);
  const [exportFallback, setExportFallback] = useState<{
    href: string;
    format: "csv" | "xlsx";
    title: string;
  } | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [reviewedId, setReviewedId] = useState<string>();
  const headingRef = useRef<HTMLHeadingElement>(null);

  function clearPageState() {
    setReviewedId(undefined);
    setSelectedIds([]);
    setExportFallback(null);
    setBulkResult(null);
  }
  function resetFiltersPage() {
    clearPageState();
    setPagination(page => ({ ...page, pageIndex: 0 }));
  }
  const [searchInput] = useState(() => {
    let submittedKeyword = "";
    return createSearchSubmission(value => {
      const next = value.trim();
      if (submittedKeyword === next) return;
      submittedKeyword = next;
      setQueryKeyword(next);
      resetFiltersPage();
    });
  });
  const [status, setStatus] = useState("all");
  const [competitionId, setCompetitionId] = useState("all");
  const params = new URLSearchParams({ page: String(pagination.pageIndex + 1), pageSize: String(pagination.pageSize) });
  if (queryKeyword) params.set("keyword", queryKeyword);
  if (status !== "all") params.set("status", status);
  if (competitionId !== "all") params.set("competitionId", competitionId);
  const { data, loading: reading, error: loadError, reload } = useJSONResource(`/api/admin/applications?${params}`, parseApplicationPage);
  const { applications = [], total = 0, competitionOptions = [] } = data ?? {};
  const loading = reading && !data;
  const actionsDisabled = reading || Boolean(loadError) || bulkSubmitting || keyword.trim() !== queryKeyword;

  // A refreshed or failed page can never submit IDs absent from its current response.
  const selectedIds = useMemo(() => loadError ? [] : checkedIds.filter(id =>
    data?.applications.some(row => row.id === id)), [checkedIds, data, loadError]);
  const reviewAnnouncement = !reviewedId || reading ? ""
    : loadError ? "审核已提交，但刷新列表失败，请重试。"
    : applications.some(row => row.id === reviewedId) ? "" : "记录已更新，并从当前筛选结果中移除。";

  useEffect(() => {
    if (loadError) toast.error(loadError);
  }, [loadError]);

  useEffect(() => {
    if (!reviewAnnouncement) return;
    const frame = window.requestAnimationFrame(() => headingRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [reviewAnnouncement]);

  useEffect(() => () => {
    searchInput.cancel();
    bulkRequest.current?.abort();
  }, [searchInput]);

  const toggleSelected = useCallback((id: string, checked: boolean) => {
    if (actionsDisabled || bulkRequest.current) return;
    setSelectedIds((prev) =>
      checked ? [...new Set([...prev, id])] : prev.filter((item) => item !== id),
    );
  }, [actionsDisabled]);

  const allChecked = useMemo(
    () => isApplicationPageSelected(applications, selectedIds),
    [applications, selectedIds],
  );

  const togglePageSelection = useCallback((checked: boolean) => {
    if (actionsDisabled || bulkRequest.current) return;
    setSelectedIds(checked ? applicationPageSelectionIds(applications) : []);
  }, [actionsDisabled, applications]);

  const pageCount = Math.max(1, Math.ceil(total / pagination.pageSize));
  const selectedCompetitionTitle = competitionId === "all"
    ? undefined
    : competitionOptions.find((item) => item.id === competitionId)?.title;
  const competitionScopeLabel = applicationCompetitionScopeLabel(competitionId, selectedCompetitionTitle);
  const statusLabel = status === "all"
    ? "全部"
    : statusText[status as ApplicationRecord["status"]] ?? status;
  const activeFilterCount = (status !== "all" ? 1 : 0) + (competitionId !== "all" ? 1 : 0);
  const filterSummary = `${status === "all" ? "全部状态" : statusLabel} · ${competitionId === "all" ? "全部比赛" : competitionScopeLabel}`;
  const selectionSummary = applicationSelectionSummary({
    count: selectedIds.length,
    page: pagination.pageIndex + 1,
    pageCount,
    total,
    competitionTitle: competitionId === "all" ? undefined : competitionScopeLabel,
    statusLabel,
  });

  const openExport = (format: "csv" | "xlsx") => {
    const plan = applicationExportPlan({
      competitionId,
      competitionTitle: selectedCompetitionTitle,
      format,
    });
    if (!plan.ok) {
      toast.error(plan.message);
      return;
    }

    if (!confirmI18n(`将导出「${plan.title}」的全部报名数据，并写入审计日志；是否继续？`)) {
      return;
    }

    const opened = window.open(plan.href, "_blank");
    if (!opened) {
      setExportFallback({ href: plan.href, format, title: plan.title });
      toast.error("浏览器拦截了导出窗口，请使用页面上的下载链接重试。");
      return;
    }
    opened.opener = null;
    setExportFallback(null);
  };

  const runBulkAction = async (
    action: ApplicationReviewAction,
    fallbackComment: string,
  ) => {
    if (actionsDisabled || bulkRequest.current) return;
    if (selectedIds.length === 0) {
      toast.error("请先选择要处理的报名记录");
      return;
    }

    const requested = selectedIds.length;
    const input = promptI18n(
      bulkReviewPrompt(action, {
        count: requested,
        competitionTitle: competitionId === "all" ? undefined : competitionScopeLabel,
        statusLabel,
      }),
      fallbackComment,
    );
    if (!input || !input.trim()) {
      return;
    }
    const controller = new AbortController();
    bulkRequest.current = controller;
    setBulkSubmitting(true);
    setReviewedId(undefined);
    setBulkResult(null);

    try {
      const payload = await requestJSON<{ updated: number }>("/api/admin/applications", {
        method: "POST",
        signal: controller.signal,
        json: { ids: selectedIds, action, comment: input.trim(), competitionId: competitionId === "all" ? undefined : competitionId },
      });
      if (!Number.isSafeInteger(payload?.updated) || payload.updated < 0) throw new Error("批量审核响应不完整");
      const result = bulkReviewResult(payload.updated, requested);
      if (result.partial) {
        setBulkResult({ message: result.message, tone: "warning" });
        toast.error(result.message);
      } else toast.success(result.message);
    } catch (error) {
      if (controller.signal.aborted) return;
      const status = error instanceof HttpRequestError ? error.status : 0;
      const payload = error instanceof HttpRequestError ? error.payload as { code?: string; confirmedUpdated?: number } | undefined : undefined;
      const uncertain = payload?.code === "COMMIT_UNCERTAIN" || status < 400 || status >= 500;
      const message = uncertain
        ? bulkCommitUncertainMessage(payload?.confirmedUpdated)
        : applicationBulkErrorMessage(status, error instanceof Error ? error.message : "批量处理失败");
      setBulkResult({ message, tone: uncertain ? "warning" : "error" });
      toast.error(message);
      if (!uncertain && !shouldRefreshAfterBulkError(status)) return;
    } finally {
      bulkRequest.current = null;
      if (!controller.signal.aborted) setBulkSubmitting(false);
    }
    setSelectedIds([]);
    reload();
  };

  const refreshAfterUpdate = useCallback((applicationId?: string) => {
    setReviewedId(applicationId);
    setSelectedIds(selectedIds);
    reload();
  }, [reload, selectedIds]);
  const getApplicationRowId = useCallback((row: ApplicationRecord) => row.id, []);

  const columns = useMemo<ColumnDef<ApplicationRecord>[]>(
    () => [
      {
        id: "select",
        header: () => (
          <Checkbox
            checked={allChecked}
            disabled={actionsDisabled}
            onCheckedChange={(checked) => togglePageSelection(Boolean(checked))}
            aria-label="全选当前页"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={selectedIds.includes(row.original.id)}
            disabled={actionsDisabled}
            onCheckedChange={(checked) =>
              toggleSelected(row.original.id, Boolean(checked))
            }
            aria-label={`选择 ${row.original.competitionTitle} / ${row.original.applicantName}`}
          />
        ),
      },
      {
        accessorKey: "competitionTitle",
        header: "比赛 / 申请人",
        cell: ({ row }) => (
          <div className="space-y-1">
            <div className="font-medium">{row.original.competitionTitle}</div>
            <div className="text-xs text-muted-foreground">
              {row.original.applicantName} · {row.original.college}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "审核状态",
        cell: ({ row }) => (
          <Badge variant="outline" className={statusColorClass[row.original.status]}>
            {statusText[row.original.status]}
          </Badge>
        ),
      },
      {
        accessorKey: "submittedAt",
        header: "提交时间",
      },
      {
        accessorKey: "reviewer",
        header: "审核人",
      },
      {
        id: "actions",
        header: "操作",
        meta: {
          headerClassName: "sticky right-0 z-10 bg-card shadow-[-10px_0_12px_-14px_rgba(0,0,0,0.45)]",
          cellClassName: "sticky right-0 z-10 bg-card shadow-[-10px_0_12px_-14px_rgba(0,0,0,0.45)]",
        },
        cell: ({ row }) => (
          <ApplicationReviewDialog
            application={row.original}
            busy={actionsDisabled}
            onUpdated={refreshAfterUpdate}
          />
        ),
      },
    ],
    [
      allChecked,
      actionsDisabled,
      selectedIds,
      togglePageSelection,
      toggleSelected,
      refreshAfterUpdate,
    ],
  );

  const renderCompactRow = useCallback((row: Row<ApplicationRecord>) => {
    const item = row.original;
    const selected = selectedIds.includes(item.id);
    return (
      <div className="space-y-2 rounded-xl border border-border/60 bg-card p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="break-words text-sm font-semibold">{item.competitionTitle}</p>
            <p className="break-words text-xs text-muted-foreground">
              {item.applicantName} · {item.college}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <Badge variant="outline" className={statusColorClass[item.status]}>
              {statusText[item.status]}
            </Badge>
            <ApplicationReviewDialog
              application={item}
              triggerLabel="详情 / 审核"
              busy={actionsDisabled}
              onUpdated={refreshAfterUpdate}
            />
          </div>
        </div>
        <div className="flex min-h-11 items-center border-t border-border/60 pt-2">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={selected}
              disabled={actionsDisabled}
              onCheckedChange={(checked) => toggleSelected(item.id, Boolean(checked))}
              aria-label={`选择 ${item.competitionTitle} / ${item.applicantName}`}
            />
            <span className="text-muted-foreground">
              {selected ? "已选中" : "未选中"}
            </span>
          </label>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          <div className="min-w-0">
            <dt className="text-muted-foreground">提交时间</dt>
            <dd className="break-words font-medium">{item.submittedAt}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-muted-foreground">审核人</dt>
            <dd className="break-words font-medium">{item.reviewer || "—"}</dd>
          </div>
        </dl>
      </div>
    );
  }, [actionsDisabled, refreshAfterUpdate, selectedIds, toggleSelected]);

  return (
    <div className="px-4 lg:px-6">
      <div className="space-y-4">
        <PageHeader
          className="pb-4 sm:pb-6"
          eyebrow="报名审核"
          title="报名审核"
          titleRef={headingRef}
          titleTabIndex={-1}
          description="该页面已接入真实数据层，支持筛选、批量审核、CSV/XLSX 导出与单条审核。"
          descriptionClassName="hidden sm:block"
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                className="min-h-11 sm:min-h-9"
                onClick={() => openExport("csv")}
              >
                导出 CSV
              </Button>
              <Button
                variant="outline"
                className="min-h-11 sm:min-h-9"
                onClick={() => openExport("xlsx")}
              >
                导出 XLSX
              </Button>
            </div>
          }
        />

        <p role="status" className="sr-only">{reviewAnnouncement}</p>

        {exportFallback ? (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100"
          >
            <p className="font-medium">浏览器拦截了导出窗口</p>
            <p className="mt-1">
              请点击下面的同源链接继续导出「{exportFallback.title}」；文件仍由服务端按审计规则生成。
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={exportFallback.href}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-11 sm:min-h-8" })}
              >
                重新下载 {exportFallback.format.toUpperCase()}
              </a>
              <Button variant="ghost" size="sm" className="min-h-11 sm:min-h-8" onClick={() => setExportFallback(null)}>
                关闭提示
              </Button>
            </div>
          </div>
        ) : null}
        <div className="rounded-xl border border-border/60 bg-card p-3 sm:p-4">
          <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr_1fr_auto]">
            <div className="flex min-w-0 gap-2 sm:contents">
              <Input
                disabled={bulkSubmitting}
                value={keyword}
                onChange={(event) => {
                  setKeyword(event.target.value);
                  searchInput.change(event.target.value);
                }}
                onCompositionStart={() => searchInput.compositionStart()}
                onCompositionEnd={event => searchInput.compositionEnd(event.currentTarget.value)}
                onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) searchInput.submit(); }}
                placeholder={tt("按比赛、申请人、学院筛选")}
                aria-label={tt("按比赛、申请人、学院筛选")}
                className="min-h-11 min-w-0 flex-1 sm:min-h-9 md:max-w-sm lg:max-w-none"
              />
              <Button
                type="button"
                variant="outline"
                className="min-h-11 shrink-0 px-3 sm:hidden"
                aria-label={tt("刷新报名数据")}
                loading={loading}
                disabled={reading || bulkSubmitting}
                onClick={() => refreshAfterUpdate()}
              >
                <RefreshCw className="size-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 shrink-0 sm:hidden"
                aria-expanded={filtersOpen}
                aria-controls="application-filter-fields"
                aria-label={`${filtersOpen ? "收起" : "展开"}筛选（${activeFilterCount} 项已启用）：${filterSummary}`}
                onClick={() => setFiltersOpen(value => !value)}
              >
                <SlidersHorizontal className="size-4" />
                {filtersOpen ? "收起" : `筛选${activeFilterCount ? `（${activeFilterCount}）` : ""}`}
              </Button>
            </div>
            <div
              id="application-filter-fields"
              className={filtersOpen ? "contents" : "hidden sm:contents"}
            >
              <Select
                disabled={bulkSubmitting}
                value={status}
                onValueChange={(value) => {
                  resetFiltersPage();
                  setStatus(value);
                }}
              >
                <SelectTrigger className="min-h-11 sm:min-h-9" aria-label={tt("状态筛选")}>
                  <SelectValue placeholder={tt("状态筛选")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem value="draft">草稿</SelectItem>
                  <SelectItem value="submitted">待审核</SelectItem>
                  <SelectItem value="approved">已通过</SelectItem>
                  <SelectItem value="rejected">已驳回</SelectItem>
                  <SelectItem value="withdrawn">已撤回</SelectItem>
                  <SelectItem value="cancelled">已取消</SelectItem>
                </SelectContent>
              </Select>
              <Select
                disabled={bulkSubmitting}
                value={competitionId}
                onValueChange={(value) => {
                  resetFiltersPage();
                  setCompetitionId(value);
                }}
              >
                <SelectTrigger className="min-h-11 sm:min-h-9" aria-label={tt("比赛筛选")}>
                  <SelectValue placeholder={tt("比赛筛选")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部比赛</SelectItem>
                  {competitionOptions.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button loading={loading}
                className="hidden min-h-11 sm:inline-flex sm:min-h-9"
                onClick={() => refreshAfterUpdate()}
                disabled={reading || bulkSubmitting}
              >
                刷新数据
              </Button>
            </div>
            <p className="text-xs text-muted-foreground sm:hidden">{filterSummary}</p>
          </div>
          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{tt(`已选 ${selectedIds.length} 条`)}</Badge>
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11 sm:min-h-8"
                disabled={selectedIds.length === 0 || actionsDisabled}
                onClick={() => setSelectedIds([])}
              >
                清空选择
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 xl:hidden sm:min-h-8"
                disabled={applications.length === 0 || actionsDisabled}
                onClick={() => togglePageSelection(!allChecked)}
              >
                {allChecked ? "取消全选当前页" : "全选当前页"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="min-h-11 sm:min-h-8"
                disabled={selectedIds.length === 0 || actionsDisabled}
                onClick={() => void runBulkAction("approve", "批量审核通过")}
              >
                批量通过
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 sm:min-h-8"
                disabled={selectedIds.length === 0 || actionsDisabled}
                onClick={() => void runBulkAction("reject", "批量驳回，请补充材料")}
              >
                批量驳回
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 sm:min-h-8"
                disabled={selectedIds.length === 0 || actionsDisabled}
                onClick={() => void runBulkAction("cancel", "批量取消报名")}
              >
                批量取消
              </Button>
            </div>
            <p role="status" className="text-xs leading-5 text-muted-foreground">
              {selectionSummary}；翻页、搜索或更改筛选会清空选择。
            </p>
            {bulkResult ? (
              <div
                role="alert"
                className={
                  bulkResult.tone === "error"
                    ? "space-y-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
                    : "space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100"
                }
              >
                <p>{bulkResult.message}</p>
                <Button variant="ghost" size="sm" className="min-h-11 sm:min-h-8" onClick={() => setBulkResult(null)}>
                  关闭提示
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        <AdminDataTable
          data={applications}
          columns={columns}
          loading={loading}
          error={loadError}
          onRetry={() => refreshAfterUpdate()}
          pagination={pagination}
          rowCount={total}
          onPaginationChange={next => {
            if (bulkRequest.current) return;
            clearPageState();
            setPagination(next);
          }}
          hideSearch
          tableLabel={tt("报名审核记录")}
          getRowId={getApplicationRowId}
          renderCompactRow={renderCompactRow}
          searchPlaceholder={tt("搜索比赛、申请人或学院")}
          emptyLabel={tt("暂无报名申请")}
        />
      </div>
    </div>
  );
}
