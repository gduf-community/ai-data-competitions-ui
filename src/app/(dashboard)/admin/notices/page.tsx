"use client";

import { useState } from "react";
import { type LegacyColumnDef as ColumnDef } from "@tanstack/react-table/legacy";

import {
  getSafeStorageItem,
  removeSafeStorageItem,
  setSafeStorageItem,
} from "@/lib/safe-storage";
import { confirmI18n, useI18nText } from "@/lib/i18n/client";
import { toast } from "@/lib/i18n/toast";
import { formatNoticeDate } from "@/lib/notice-format";
import {
  formatNoticeLastOperator,
  type NoticeLastOperator,
} from "@/lib/admin-notice-operator";
import { requestJSON } from "@/lib/http-client";
import { useEditorRequests } from "@/hooks/use-editor-requests";
import { useJSONResource } from "@/hooks/use-json-resource";
import { usePortalSession } from "@/components/notifications/notice-popup";
import { AdminDataTable } from "@/components/admin/admin-data-table";
import { RichTextEditor } from "@/components/forms/rich-text-editor";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type NoticeStatus = "draft" | "published" | "withdrawn";

const GLOBAL_NOTICE_VALUE = "__global__";

interface NoticeRecord {
  id: string;
  competitionId: string | null;
  title: string;
  competition: string;
  status: NoticeStatus;
  updatedAt: string;
  lastOperator?: NoticeLastOperator | null;
  content?: string;
  excerpt?: string;
}

interface CompetitionOption {
  id: string;
  title: string;
}

interface NoticeFormValues {
  competitionId: string;
  title: string;
  content: string;
  status: NoticeStatus;
}

const statusLabelMap: Record<NoticeStatus, string> = {
  draft: "草稿",
  published: "已发布",
  withdrawn: "已下线",
};

const defaultFormValues: NoticeFormValues = {
  competitionId: "",
  title: "",
  content: "",
  status: "draft",
};

function stripHtmlTags(value: string) {
  return value
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildExcerpt(content: string | undefined) {
  const plain = stripHtmlTags(content ?? "");
  if (!plain) return "暂无内容";
  return plain.length > 48 ? `${plain.slice(0, 48)}...` : plain;
}

interface NoticeListResponse { notices: NoticeRecord[]; competitions: CompetitionOption[]; canManageGlobal: boolean }
function parseNotices(payload: unknown): NoticeListResponse {
  if (!payload || typeof payload !== "object" || !("notices" in payload) || !Array.isArray(payload.notices) || !("competitions" in payload) || !Array.isArray(payload.competitions) || !("canManageGlobal" in payload) || typeof payload.canManageGlobal !== "boolean") throw new Error("通知列表响应不完整，请重试");
  return payload as NoticeListResponse;
}

export default function AdminNoticesPage() {
  const { tt } = useI18nText();
  const resource = useJSONResource("/api/admin/notices", parseNotices);
  const notices = resource.data?.notices ?? [];
  const competitions = resource.data?.competitions ?? [];
  const canManageGlobal = resource.data?.canManageGlobal ?? false;
  const { user, status } = usePortalSession();
  const [ownerId, setOwnerId] = useState<string>();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<NoticeFormValues>(defaultFormValues);
  const { saving, busy, detailLoading, cancelDetail, loadDetail, write } = useEditorRequests(resource.reload);
  const draftKey = ownerId && ownerId === user?.id ? "admin-notice-draft:" + ownerId + ":" + (editingId ?? "new") : null;

  function openCreateForm() {
    if (busy() || !user?.id) return;
    cancelDetail();
    setOwnerId(user.id);
    const competitionId = competitions[0]?.id ?? (canManageGlobal ? GLOBAL_NOTICE_VALUE : "");
    setEditingId(null);
    setFormValues({
      ...defaultFormValues,
      competitionId,
    });
    setShowForm(true);
  }

  function openEditForm(notice: NoticeRecord) {
    if (busy() || !user?.id) return;
    setShowForm(false);
    return loadDetail<{ notice: NoticeRecord }>("/api/admin/notices?id=" + encodeURIComponent(notice.id), payload => {
      if (payload.notice?.id !== notice.id || typeof payload.notice.content !== "string") throw new Error("通知详情响应不完整");
      setOwnerId(user?.id);
      setEditingId(notice.id);
      setFormValues({ competitionId: payload.notice.competitionId ?? GLOBAL_NOTICE_VALUE, title: payload.notice.title, content: payload.notice.content, status: payload.notice.status });
      setShowForm(true);
    }, "读取通知失败");
  }

  function closeForm() {
    if (busy()) return;
    cancelDetail();
    setShowForm(false);
    setEditingId(null);
    setFormValues(defaultFormValues);
  }

  function saveDraftToLocal() {
    if (!draftKey) return;
    const ok = setSafeStorageItem(
      draftKey,
      JSON.stringify({
        ...formValues,
        savedAt: Date.now(),
      }),
    );
    if (!ok) {
      toast.error("当前浏览器不支持本地草稿暂存");
      return;
    }
    toast.success("草稿已暂存到本地浏览器");
  }

  function restoreDraftFromLocal() {
    if (!draftKey) return;
    const raw = getSafeStorageItem(draftKey);
    if (!raw) {
      toast.error("没有可恢复的草稿");
      return;
    }

    try {
      const draft = JSON.parse(raw) as Partial<NoticeFormValues>;
      setFormValues((prev) => ({
        ...prev,
        competitionId: draft.competitionId ?? prev.competitionId,
        title: draft.title ?? prev.title,
        content: draft.content ?? prev.content,
        status: draft.status ?? prev.status,
      }));
      toast.success("草稿已恢复");
    } catch {
      toast.error("草稿内容损坏，恢复失败");
    }
  }

  async function submitForm() {
    if (!draftKey || busy()) return;
    if (!formValues.competitionId) {
      toast.error("请选择归属比赛或全站通知");
      return;
    }

    if (formValues.title.trim().length < 2) {
      toast.error("通知标题至少 2 个字符");
      return;
    }

    if (stripHtmlTags(formValues.content).length < 2) {
      toast.error("通知内容至少 2 个字符");
      return;
    }

    const competitionId =
      formValues.competitionId === GLOBAL_NOTICE_VALUE ? null : formValues.competitionId;

    try {
      const url = editingId ? "/api/admin/notices/" + editingId : "/api/admin/notices";
      const saved = await write(() => requestJSON(url, {
        method: editingId ? "PATCH" : "POST",
        json: { competitionId, title: formValues.title.trim(), content: formValues.content, status: formValues.status },
      }));
      if (!saved) return;
      if (!removeSafeStorageItem(draftKey)) toast.error("通知已提交，但无法确认本地草稿清除结果");
      toast.success(editingId ? "通知已更新" : "通知已创建");
      closeForm();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存通知失败");
    }
  }

  async function removeNotice(notice: NoticeRecord) {
    if (busy() || !user?.id || !confirmI18n("确认删除通知《" + notice.title + "》吗？")) return;
    try {
      if (await write(() => requestJSON("/api/admin/notices/" + notice.id, { method: "DELETE", expect: "empty" }))) {
        if (editingId === notice.id) closeForm();
        toast.success("通知已删除");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除通知失败");
    }
  }

  const columns: ColumnDef<NoticeRecord>[] = [
    {
      accessorKey: "title",
      header: "通知标题",
      cell: ({ row }) => (
        <div className="space-y-1">
          <div className="font-medium">{row.original.title}</div>
          <div className="text-xs text-muted-foreground">
            {buildExcerpt(row.original.excerpt)}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "competition",
      header: "归属范围",
      cell: ({ row }) => row.original.competition || "全站通知",
    },
    {
      accessorKey: "status",
      header: "状态",
      cell: ({ row }) => (
        <Badge variant="outline">{statusLabelMap[row.original.status]}</Badge>
      ),
    },
    {
      id: "lastOperator",
      accessorFn: (row) => formatNoticeLastOperator(row.lastOperator),
      header: "操作人",
      cell: ({ row }) => {
        const label = formatNoticeLastOperator(row.original.lastOperator);
        return (
          <span
            className="block max-w-[10rem] truncate text-sm text-foreground"
            title={label}
          >
            {label}
          </span>
        );
      },
    },
    {
      accessorKey: "updatedAt",
      header: "更新时间",
      cell: ({ row }) => formatNoticeDate(row.original.updatedAt),
    },
    {
      id: "actions",
      header: "操作",
      cell: ({ row }) => (
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={saving || !user?.id}
            onClick={() => openEditForm(row.original)}
          >
            编辑
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={saving || !user?.id}
            onClick={() => void removeNotice(row.original)}
          >
            删除
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="px-4 lg:px-6">
      <div className="space-y-8">
        {status === "error" ? <p role="alert">暂时无法确认登录账号，请刷新后再编辑通知。</p> : null}
        {detailLoading ? <p role="status">正在读取通知详情… <Button variant="ghost" onClick={cancelDetail}>取消</Button></p> : null}
        <PageHeader
          eyebrow="通知管理"
          title="通知管理"
          description="支持比赛通知与全站通知的富文本编辑、发布状态控制和草稿暂存。"
          actions={
            <Button
              onClick={openCreateForm}
              disabled={saving || !user?.id || (competitions.length === 0 && !canManageGlobal)}
            >
              发布通知
            </Button>
          }
        />

        {showForm && (draftKey || status === "loading") ? (
          <Card hidden={!draftKey} className="border-border/70">
            <CardHeader>
              <CardTitle>{editingId ? "编辑通知" : "新建通知"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>归属范围</Label>
                  <Select
                    value={formValues.competitionId}
                    onValueChange={(value) =>
                      setFormValues((prev) => ({
                        ...prev,
                        competitionId: value,
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={tt("请选择比赛或全站通知")} />
                    </SelectTrigger>
                    <SelectContent>
                      {canManageGlobal ? (
                        <SelectItem value={GLOBAL_NOTICE_VALUE}>全站通知</SelectItem>
                      ) : null}
                      {competitions.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>发布状态</Label>
                  <Select
                    value={formValues.status}
                    onValueChange={(value) =>
                      setFormValues((prev) => ({
                        ...prev,
                        status: value as NoticeStatus,
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">草稿</SelectItem>
                      <SelectItem value="published">发布</SelectItem>
                      <SelectItem value="withdrawn">下线</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notice-title">通知标题</Label>
                <Input
                  id="notice-title"
                  value={formValues.title}
                  onChange={(event) =>
                    setFormValues((prev) => ({
                      ...prev,
                      title: event.target.value,
                    }))
                  }
                />
              </div>

              <div className="space-y-2">
                <Label>通知内容（富文本）</Label>
                <RichTextEditor
                  key={editingId ?? "new-notice"}
                  value={formValues.content}
                  onChange={(value) =>
                    setFormValues((prev) => ({
                      ...prev,
                      content: value,
                    }))
                  }
                  placeholder={tt("支持加粗、斜体、列表和链接")}
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <Button loading={saving} onClick={() => void submitForm()} disabled={saving || !draftKey}>
                  {saving ? "保存中..." : editingId ? "保存修改" : "创建通知"}
                </Button>
                <Button
                  variant="outline"
                  type="button"
                  onClick={saveDraftToLocal}
                  disabled={saving || !draftKey}
                >
                  暂存草稿
                </Button>
                <Button
                  variant="outline"
                  type="button"
                  onClick={restoreDraftFromLocal}
                  disabled={saving || !draftKey}
                >
                  恢复草稿
                </Button>
                <Button
                  variant="outline"
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                >
                  取消
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <AdminDataTable
          data={notices}
          getRowId={item => item.id}
          loading={resource.loading}
          error={resource.error}
          onRetry={resource.reload}
          columns={columns}
          searchPlaceholder={tt("搜索通知标题或归属范围")}
          emptyLabel={tt("暂无通知记录")}
        />
      </div>
    </div>
  );
}
