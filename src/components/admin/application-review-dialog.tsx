"use client";

import { useEffect, useId, useRef, useState } from "react";
import { toast } from "@/lib/i18n/toast";

import {
  APPLICATION_DETAIL_PARSE_FAILURE,
  APPLICATION_REVIEW_ACTION_LABEL,
  applicationDetailFailure,
  applicationDetailTeamSummary,
  applicationReviewBlockedReason,
  isApplicationDetail,
  type ApplicationReviewAction,
} from "@/lib/admin-applications";
import { fetchWithCsrf } from "@/lib/security/csrf-client";
import { Button } from "@/components/ui/button";
import { ContactButton } from "@/components/messaging/contact-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { ApplicationDetailForReview } from "@/lib/contracts/applications";
import type { ApplicationRecord } from "@/lib/types";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";

interface ApplicationReviewDialogProps {
  application: ApplicationRecord;
  onUpdated?: (applicationId: string) => void;
  /** 触发按钮文案；默认“审核”。 */
  triggerLabel?: string;
  /** 父级正在刷新该记录：入口保持可聚焦但不重复打开。 */
  busy?: boolean;
}

const FALLBACK_NOTE: Record<ApplicationReviewAction, string> = {
  approve: "审核通过",
  reject: "请按要求补充报名材料",
  withdraw: "该记录已撤回到学生侧",
  cancel: "该记录已由管理员取消",
};

const ACTION_ORDER: ApplicationReviewAction[] = ["reject", "withdraw", "cancel", "approve"];
const reviewButtonSize = "min-h-11 sm:min-h-8";

function actionVariant(action: ApplicationReviewAction): "outline" | "secondary" | "default" {
  if (action === "withdraw") return "secondary";
  if (action === "approve") return "default";
  return "outline";
}

export function ApplicationReviewDialog({
  application,
  onUpdated,
  triggerLabel = "审核",
  busy = false,
}: ApplicationReviewDialogProps) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(application.note || "");
  const [loadingAction, setLoadingAction] = useState<ApplicationReviewAction | null>(null);
  const [detail, setDetail] = useState<ApplicationDetailForReview | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [detailRequestKey, setDetailRequestKey] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const busyRef = useRef(busy);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);
  const contentId = useId();

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen && busyRef.current) return;
    setOpen(nextOpen);
    setNote(application.note || "");
    setDetail(null);
    setDetailError(null);
    setLoadingDetail(nextOpen);
  };

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    const controller = new AbortController();
    const fetchDetail = async () => {
      setLoadingDetail(true);
      setDetailError(null);
      try {
        const response = await fetch(`/api/admin/applications/${application.id}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          if (!cancelled) setDetailError(applicationDetailFailure(response.status));
          return;
        }
        let payload: unknown;
        try {
          payload = await response.json();
        } catch {
          if (!cancelled) setDetailError(APPLICATION_DETAIL_PARSE_FAILURE);
          return;
        }
        const applicationDetail = typeof payload === "object" && payload !== null && "application" in payload
          ? (payload as { application?: unknown }).application
          : undefined;
        if (!isApplicationDetail(applicationDetail, application.id)) {
          if (!cancelled) setDetailError(APPLICATION_DETAIL_PARSE_FAILURE);
          return;
        }
        if (!cancelled) setDetail(applicationDetail);
      } catch {
        if (!cancelled && !controller.signal.aborted) setDetailError(applicationDetailFailure(0));
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    };
    void fetchDetail();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, application.id, detailRequestKey]);

  const retryDetail = () => {
    setDetail(null);
    setDetailError(null);
    setDetailRequestKey((value) => value + 1);
  };

  const blockedReason = applicationReviewBlockedReason({
    loadingDetail,
    detailError: detailError?.message ?? null,
    detailLoaded: detail !== null,
  });

  const submitReview = async (action: ApplicationReviewAction) => {
    if (blockedReason || busyRef.current) {
      toast.error(blockedReason ?? "记录正在刷新，请稍候。");
      return;
    }
    setLoadingAction(action);
    try {
      const response = await fetchWithCsrf(`/api/admin/applications/${application.id}/review`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action,
          comment: note.trim() || FALLBACK_NOTE[action],
        }),
      });
      const payload = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(payload.message ?? "审核操作失败");
      }

      toast.success(`${APPLICATION_REVIEW_ACTION_LABEL[action]}已提交`);
      handleOpenChange(false);
      onUpdated?.(application.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "审核操作失败";
      toast.error(message);
    } finally {
      setLoadingAction(null);
    }
  };

  const teamSummary = detail ? applicationDetailTeamSummary(detail) : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <Button
        ref={triggerRef}
        type="button"
        size="sm"
        variant="outline"
        className={reviewButtonSize}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? contentId : undefined}
        aria-label={`审核 ${application.competitionTitle} / ${application.applicantName}${triggerLabel === "审核" ? "" : `（${triggerLabel}）`}`}
        aria-disabled={busy || undefined}
        data-busy={busy ? "true" : undefined}
        onClick={() => {
          if (busyRef.current) return;
          setNote(application.note || "");
          handleOpenChange(true);
        }}
      >
        {triggerLabel}
      </Button>
      <DialogContent
        id={contentId}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
        className="flex max-h-[calc(100vh-1rem)] w-[calc(100%-1rem)] max-w-[620px] flex-col gap-0 overflow-hidden p-0 supports-[height:100dvh]:max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100vh-2rem)] sm:max-w-[620px] sm:supports-[height:100dvh]:max-h-[calc(100dvh-2rem)]"
      >
        <DialogHeader className="shrink-0 border-b border-border/60 px-4 py-4 pr-14 text-left sm:px-6">
          <DialogTitle>审核报名记录</DialogTitle>
          <DialogDescription className="break-words">
            {application.competitionTitle} · {application.applicantName}
          </DialogDescription>
          {detail && <ContactButton className={`self-start ${reviewButtonSize}`} source={{ kind: "registration", id: detail.id }} />}
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 text-sm sm:px-6">
          <div className="grid gap-3 rounded-2xl border border-dashed border-border/70 bg-muted/40 p-4 md:grid-cols-2">
            <div>
              <p className="text-muted-foreground">学院 / 专业</p>
              <p className="font-medium">
                {application.college} · {application.major}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">年级</p>
              <p className="font-medium">{application.grade}</p>
            </div>
            <div>
              <p className="text-muted-foreground">提交时间</p>
              <p className="font-medium">{application.submittedAt}</p>
            </div>
            <div>
              <p className="text-muted-foreground">报名模式</p>
              <p className="font-medium">
                {application.mode === "team" ? "团队报名" : "个人报名"}
              </p>
            </div>
          </div>

          {loadingDetail ? (
            <p className="text-xs text-muted-foreground" role="status">
              <LoadingStatus>加载报名详情中...</LoadingStatus>
            </p>
          ) : detailError ? (
            <div role="alert" className="space-y-2 rounded-2xl border border-destructive/40 bg-destructive/5 p-4">
              <p className="font-medium">报名详情未加载</p>
              <p className="text-muted-foreground">{detailError.message}</p>
              <p className="text-xs text-muted-foreground">
                在详情加载成功前不会提交审核，避免把“详情未加载”误认为“没有队员”或“空队伍”。
              </p>
              {detailError.retryable ? (
                <Button type="button" variant="outline" size="sm" className="min-h-11 sm:min-h-8" onClick={retryDetail}>
                  重试加载详情
                </Button>
              ) : null}
            </div>
          ) : detail ? (
            <>
              {detail.selectedSubTrack ? (
                <div className="rounded-2xl border border-dashed border-border/70 bg-muted/40 p-4">
                  <p className="text-muted-foreground">所选子赛道</p>
                  <p className="font-medium">{detail.selectedSubTrack}</p>
                </div>
              ) : null}

              {detail.mode === "team" ? <div className="rounded-xl border p-4 text-sm"><p>成员来源：{detail.membershipSource === "verified_team" ? "本人申请，队长确认入队（队长为创建者）" : "队长代填，不代表成员本人确认"} · 报名修订 {detail.revisionNo ?? 1}</p></div> : null}
              {detail.teamName ? (
                <div className="rounded-2xl border border-dashed border-border/70 bg-muted/40 p-4">
                  <p className="text-muted-foreground">团队名称</p>
                  <p className="break-words font-medium">{detail.teamName}</p>
                </div>
              ) : null}

              <div className="space-y-3 rounded-2xl border border-dashed border-border/70 bg-muted/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-muted-foreground">队员信息</p>
                  {teamSummary ? (
                    <p
                      className={
                        teamSummary.kind === "team-empty"
                          ? "text-xs font-medium text-amber-700 dark:text-amber-400"
                          : "text-xs text-muted-foreground"
                      }
                    >
                      {teamSummary.text}
                    </p>
                  ) : null}
                </div>
                {(detail.teamMembers ?? []).map((member, index) => (
                  <div key={`${member.name}-${index}`} className="grid gap-1 rounded-lg border border-border/60 p-3 md:grid-cols-2">
                    <div>
                      <span className="text-muted-foreground">姓名：</span>
                      <span className="font-medium">{member.name}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">学院：</span>
                      <span className="font-medium">{member.college ?? "—"}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">专业：</span>
                      <span className="font-medium">{member.major ?? "—"}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">年级：</span>
                      <span className="font-medium">{member.grade ?? "—"}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">指导老师</p>
                {detail.advisors && detail.advisors.length > 0 ? (
                  detail.advisors.map((advisor, index) => (
                    <div key={`${advisor.name}-${index}`} className="rounded-lg border border-border/50 p-3">
                      <p className="font-medium">
                        {advisor.name} · {advisor.college ?? "—"} · {advisor.major ?? "—"}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">未填写指导老师。</p>
                )}
              </div>

              {detail.statement ? (
                <div className="rounded-2xl border border-dashed border-border/70 bg-muted/40 p-4">
                  <p className="text-muted-foreground">备注</p>
                  <p className="mt-1 whitespace-pre-wrap font-medium leading-relaxed">
                    {detail.statement}
                  </p>
                </div>
              ) : null}
            </>
          ) : null}

          <Textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={5}
            placeholder="填写审核意见或补充说明"
            aria-label="审核意见"
            className="min-h-28"
          />
        </div>

        <DialogFooter className="shrink-0 flex-col gap-2 border-t border-border/60 bg-background px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:px-6">
          <p
            role={blockedReason ? "status" : undefined}
            className="text-xs text-muted-foreground sm:mr-auto"
          >
            {blockedReason ?? "审核操作会写入审计记录。"}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
            {ACTION_ORDER.map((action) => (
              <Button
                key={action}
                type="button"
                variant={actionVariant(action)}
                className="min-h-11 w-full sm:min-h-8 sm:w-auto"
                loading={loadingAction === action}
                disabled={blockedReason !== null || loadingAction !== null}
                onClick={() => void submitReview(action)}
              >
                {loadingAction === action ? "提交中..." : APPLICATION_REVIEW_ACTION_LABEL[action]}
              </Button>
            ))}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
