"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type PaginationState } from "@tanstack/react-table";
import { type LegacyColumnDef as ColumnDef } from "@tanstack/react-table/legacy";

import { AdminDataTable } from "@/components/admin/admin-data-table";
import { ApplicationReviewDialog } from "@/components/admin/application-review-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { confirmI18n, promptI18n, useI18nText } from "@/lib/i18n/client";
import { toast } from "@/lib/i18n/toast";
import { fetchWithCsrf } from "@/lib/security/csrf-client";
import { createSearchSubmission } from "@/lib/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

const statusText: Record<ApplicationRecord["status"], string> = {
  draft: "草稿",
  submitted: "待审核",
  approved: "已通过",
  rejected: "已驳回",
  withdrawn: "已撤回",
  cancelled: "已取消",
};

const statusColorClass: Record<ApplicationRecord["status"], string> = {
  draft: "border-slate-200 bg-slate-50 text-slate-600",
  submitted: "border-sky-200 bg-sky-50 text-sky-700",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
  rejected: "border-rose-200 bg-rose-50 text-rose-700",
  withdrawn: "border-amber-200 bg-amber-50 text-amber-700",
  cancelled: "border-slate-200 bg-slate-100 text-slate-500",
};

export default function AdminApplicationsPage() {
  const { tt } = useI18nText();
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const bulkRequest = useRef(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [keyword, setKeyword] = useState("");
  const [queryKeyword, setQueryKeyword] = useState("");
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 50 });
  const [total, setTotal] = useState(0);
  const [competitionOptions, setCompetitionOptions] = useState<Array<{id: string; title: string}>>([]);
  const [searchInput] = useState(() => {
    let submittedKeyword = "";
    return createSearchSubmission(value => {
      const next = value.trim();
      if (submittedKeyword === next) return;
      submittedKeyword = next;
      setQueryKeyword(next);
      setPagination(page => ({ ...page, pageIndex: 0 }));
      setSelectedIds([]);
      setLoading(true);
    });
  });
  const [status, setStatus] = useState("all");
  const [competitionId, setCompetitionId] = useState("all");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const run = async () => {
      try {
        const params = new URLSearchParams({ page: String(pagination.pageIndex + 1), pageSize: String(pagination.pageSize) });
        if (queryKeyword) params.set("keyword", queryKeyword);
        if (status !== "all") params.set("status", status);
        if (competitionId !== "all") params.set("competitionId", competitionId);

        const response = await fetch(`/api/admin/applications?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error("加载报名数据失败");
        }
        const payload = (await response.json()) as { applications: ApplicationRecord[]; total: number; competitionOptions: Array<{id: string; title: string}> };
        if (!active) return;

        setApplications(payload.applications ?? []);
        setLoadError(undefined);
        setTotal(payload.total);
        setCompetitionOptions(payload.competitionOptions);
        setSelectedIds((prev) =>
          prev.filter((id) => (payload.applications ?? []).some((item) => item.id === id)),
        );
      } catch (error) {
        if (!active) return;
        const message = error instanceof Error ? error.message : "加载报名数据失败";
        setLoadError(message);
        setSelectedIds([]);
        toast.error(message);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [competitionId, queryKeyword, refreshKey, status, pagination]);
  useEffect(() => () => searchInput.cancel(), [searchInput]);

  const toggleSelected = useCallback((id: string, checked: boolean) => {
    if (loading || loadError || bulkRequest.current) return;
    setSelectedIds((prev) =>
      checked ? [...new Set([...prev, id])] : prev.filter((item) => item !== id),
    );
  }, [loading, loadError]);

  const allChecked = useMemo(
    () => applications.length > 0 && selectedIds.length === applications.length,
    [applications.length, selectedIds.length],
  );


  const openExport = (format: "csv" | "xlsx") => {
    if (competitionId === "all") {
      toast.error("请先选择单个比赛，再导出报名数据");
      return;
    }

    if (!confirmI18n("导出将记录到审计日志，是否继续？")) {
      return;
    }

    const params = new URLSearchParams({
      format,
      competitionId,
    });
    window.open(`/api/admin/applications/export?${params.toString()}`, "_blank");
  };

  const runBulkAction = async (
    action: "approve" | "reject" | "withdraw" | "cancel",
    fallbackComment: string,
  ) => {
    if (loading || loadError || bulkRequest.current) return;
    if (selectedIds.length === 0) {
      toast.error("请先选择要处理的报名记录");
      return;
    }

    const input = promptI18n("请输入批量处理备注", fallbackComment);
    if (!input || !input.trim()) {
      return;
    }
    bulkRequest.current = true;
    setBulkSubmitting(true);

    try {
      const response = await fetchWithCsrf("/api/admin/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: selectedIds,
          action,
          comment: input.trim(),
          competitionId: competitionId === "all" ? undefined : competitionId,
        }),
      });

      const payload = (await response.json()) as { updated?: number; message?: string; code?: string };
      if (!response.ok) {
        if (payload.code === "COMMIT_UNCERTAIN") { setSelectedIds([]); setLoading(true); setRefreshKey(value => value + 1); }
        throw new Error(payload.message ?? "批量处理失败");
      }

      toast.success(`批量处理完成：${payload.updated ?? 0} 条`);
      setSelectedIds([]);
      setLoading(true);
      setRefreshKey((value) => value + 1);
    } catch (error) {
      const message = error instanceof Error ? error.message : "批量处理失败";
      toast.error(message);
    } finally {
      bulkRequest.current = false;
      setBulkSubmitting(false);
    }
  };

  const columns = useMemo<ColumnDef<ApplicationRecord>[]>(
    () => [
      {
        id: "select",
        header: () => (
          <Checkbox
            checked={allChecked}
            disabled={loading || Boolean(loadError) || bulkSubmitting}
            onCheckedChange={(checked) => {
              if (loading || loadError || bulkRequest.current) return;
              const next = Boolean(checked);
              setSelectedIds(next ? applications.map((item) => item.id) : []);
            }}
            aria-label="全选当前页"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={selectedIds.includes(row.original.id)}
            disabled={loading || Boolean(loadError) || bulkSubmitting}
            onCheckedChange={(checked) =>
              toggleSelected(row.original.id, Boolean(checked))
            }
            aria-label={`选择 ${row.original.id}`}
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
        cell: ({ row }) => (
          <ApplicationReviewDialog
            application={row.original}
            onUpdated={() => {
              setLoading(true);
              setRefreshKey((value) => value + 1);
            }}
          />
        ),
      },
    ],
    [allChecked, applications, selectedIds, loading, loadError, bulkSubmitting, toggleSelected],
  );

  return (
    <div className="px-4 lg:px-6">
      <div className="space-y-8">
        <PageHeader
          eyebrow="报名审核"
          title="报名审核"
          description="该页面已接入真实数据层，支持筛选、批量审核、CSV/XLSX 导出与单条审核。"
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => openExport("csv")}
              >
                导出 CSV
              </Button>
              <Button
                variant="outline"
                onClick={() => openExport("xlsx")}
              >
                导出 XLSX
              </Button>
            </div>
          }
        />

        <div className="rounded-xl border border-border/60 bg-card p-4">
          <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr_1fr_auto]">
            <Input
              value={keyword}
              onChange={(event) => {
                setKeyword(event.target.value);
                searchInput.change(event.target.value);
              }}
              onCompositionStart={() => searchInput.compositionStart()}
              onCompositionEnd={event => searchInput.compositionEnd(event.currentTarget.value)}
              onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) searchInput.submit(); }}
              placeholder={tt("按比赛、申请人、学院筛选")}
            />
            <Select
              value={status}
              onValueChange={(value) => {
                setLoading(true);
                setSelectedIds([]);
                setPagination(page => ({ ...page, pageIndex: 0 }));
                setStatus(value);
              }}
            >
              <SelectTrigger>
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
              value={competitionId}
              onValueChange={(value) => {
                setLoading(true);
                setSelectedIds([]);
                setPagination(page => ({ ...page, pageIndex: 0 }));
                setCompetitionId(value);
              }}
            >
              <SelectTrigger>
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
              onClick={() => {
                setLoading(true);
                setRefreshKey((value) => value + 1);
              }}
              disabled={loading}
            >
              刷新数据
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{tt(`已选 ${selectedIds.length} 条`)}</Badge>
            <Button
              variant="secondary"
              size="sm"
              disabled={loading || Boolean(loadError) || bulkSubmitting}
              onClick={() => void runBulkAction("approve", "批量审核通过")}
            >
              批量通过
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={loading || Boolean(loadError) || bulkSubmitting}
              onClick={() => void runBulkAction("reject", "批量驳回，请补充材料")}
            >
              批量驳回
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={loading || Boolean(loadError) || bulkSubmitting}
              onClick={() => void runBulkAction("cancel", "批量取消报名")}
            >
              批量取消
            </Button>
          </div>
        </div>

          <AdminDataTable
            data={applications}
            columns={columns}
            loading={loading}
            error={loadError}
            onRetry={() => { setLoading(true); setRefreshKey(value => value + 1); }}
            pagination={pagination}
            rowCount={total}
            onPaginationChange={next => { setLoading(true); setSelectedIds([]); setPagination(next); }}
            hideSearch
            searchPlaceholder={tt("搜索比赛、申请人或学院")}
            emptyLabel={tt("暂无报名申请")}
          />
      </div>
    </div>
  );
}
