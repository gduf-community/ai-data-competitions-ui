"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Send, Trash2, XCircle } from "lucide-react";
import { toast } from "@/lib/i18n/toast";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { HttpRequestError, requestJSON } from "@/lib/http-client";
import { confirmI18n } from "@/lib/i18n/client";
import type { ManagedClubContentSummary } from "@/lib/contracts/clubs";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";

const STATUS_CONFIG: Record<
  string,
  { label: string; variant: "default" | "secondary" | "outline" | "destructive" }
> = {
  draft: { label: "草稿", variant: "secondary" },
  pending_review: { label: "待迁移", variant: "default" },
  published: { label: "已发布", variant: "outline" },
  rejected: { label: "待迁移", variant: "destructive" },
  offline: { label: "已下线", variant: "destructive" },
  archived: { label: "已归档", variant: "secondary" },
};

const TYPE_LABEL: Record<string, string> = {
  recruitment: "招新信息",
  activity: "近期活动",
  announcement: "社团公告",
  event_summary: "往期活动",
};

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: "all", label: "全部" },
  { value: "draft", label: "草稿" },
  { value: "published", label: "已发布" },
  { value: "offline", label: "已下线" },
  { value: "archived", label: "已归档" },
];

interface ClubContentManageListProps {
  clubId: string;
  contents: ManagedClubContentSummary[];
  governance?: boolean;
}

export function ClubContentManageList({
  clubId,
  contents,
  governance = false,
}: ClubContentManageListProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState<string | null>(null);
  const loadingRef = useRef(false);
  const mountedRef = useRef(true);
  useLayoutEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const filtered = useMemo(() => {
    if (statusFilter === "all") return contents;
    return contents.filter((item) => item.status === statusFilter);
  }, [contents, statusFilter]);

  async function handleAction(
    contentId: string,
    action: "publish" | "offline" | "delete",
  ) {
    if (loadingRef.current || !mountedRef.current || ((action === "delete" || action === "offline") && !confirmI18n(action === "delete" ? "确认删除该内容？" : "确认下线该内容？"))) return;
    loadingRef.current = true;
    setLoading(contentId);
    try {
      const url =
        action === "delete"
          ? `/api/admin/clubs/${clubId}/contents/${contentId}`
          : `/api/admin/clubs/${clubId}/contents/${contentId}/${action}`;
      const method = action === "delete" ? "DELETE" : "POST";
      await requestJSON(url, { method, json: { expectedRevision: contents.find(item => item.id === contentId)?.revision }, expect: "empty" });
      if (!mountedRef.current) return;
      toast.success(action === "publish" ? "已发布" : action === "offline" ? "已下线" : "已删除");
      router.refresh();
    } catch (error) {
      if (!mountedRef.current) return;
      toast.error(error instanceof Error ? error.message : "操作失败");
      if (error instanceof HttpRequestError && error.status === 409) router.refresh();
    } finally {
      loadingRef.current = false;
      if (mountedRef.current) setLoading(null);
    }
  }

  return (
    <div className="space-y-4">
      {!governance && (
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((option) => (
            <Button
              key={option.value}
              type="button"
              size="sm"
              className="min-h-11 sm:min-h-8"
              variant={statusFilter === option.value ? "default" : "outline"}
              aria-pressed={statusFilter === option.value}
              onClick={() => setStatusFilter(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            暂无内容
          </CardContent>
        </Card>
      ) : (
        <div className={governance ? undefined : "space-y-3"}>
          {filtered.map((item) => {
            const cfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.draft;
            const isLoading = loading === item.id;
            return (
              <Card key={item.id} className={governance ? "rounded-none border-0 border-t py-0" : undefined}>
                <CardContent className={governance
                  ? "flex items-center gap-3 px-4 py-3"
                  : "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"}>
                  {isLoading ? <LoadingStatus>处理中…</LoadingStatus> : null}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="text-xs">
                        {TYPE_LABEL[item.contentType] ?? item.contentType}
                      </Badge>
                      <h3 className="min-w-0 break-words text-sm font-semibold">
                        {item.title}
                      </h3>
                      {!governance && (
                        <Badge variant={cfg.variant} className="shrink-0 text-xs">
                          {cfg.label}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      更新于 {new Date(item.updatedAt).toLocaleString("zh-CN")}
                    </p>
                    {item.status === "rejected" && item.reviewComment ? (
                      <p className="text-xs text-red-500">
                        历史备注：{item.reviewComment}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    {!governance && item.allowedActions?.includes("edit") && (
                      <Button variant="outline" size="sm" className="min-h-11 sm:min-h-8" asChild>
                        <Link href={`/admin/clubs/${clubId}/contents/${item.id}/edit`}>
                          <Pencil className="mr-1 size-3.5" />
                          编辑
                        </Link>
                      </Button>
                    )}
                    {!governance && item.allowedActions?.includes("publish") ? (
                      <Button
                        size="sm"
                        className="min-h-11 sm:min-h-8"
                        disabled={Boolean(loading)}
                        onClick={() => handleAction(item.id, "publish")}
                      >
                        <Send className="mr-1 size-3.5" />
                        直接发布
                      </Button>
                    ) : null}
                    {item.allowedActions?.includes("offline") ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 sm:min-h-8"
                        disabled={Boolean(loading)}
                        onClick={() => handleAction(item.id, "offline")}
                      >
                        <XCircle className="mr-1 size-3.5" />
                        下线
                      </Button>
                    ) : null}
                    {!governance && item.allowedActions?.includes("delete") && (
                      <Button
                        variant="destructive"
                        size="sm"
                        className="min-h-11 sm:min-h-8"
                        disabled={Boolean(loading)}
                        onClick={() => handleAction(item.id, "delete")}
                      >
                        <Trash2 className="mr-1 size-3.5" />
                        删除
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
