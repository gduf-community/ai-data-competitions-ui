"use client";

import { AWARD_LEVEL_MAX_LENGTH } from "@/lib/contracts/profiles";
import { awardLevelTextRule } from "@/lib/award-level-text";

import { LimitedInput, useLimitedText } from "@/components/ui/limited-input";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleAlert, Plus, Trash2, Users } from "lucide-react";
import { toast } from "@/lib/i18n/toast";

import { AwardMemberPicker } from "@/components/profile/award-member-picker";
import { CompetitionPicker } from "@/components/competitions/competition-picker";
import { DirectUploadImage } from "@/components/shared/direct-upload-image";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { compressImage } from "@/lib/image/compress";
import { fetchWithCsrf } from "@/lib/security/csrf-client";
import { awardMembersResponseSchema } from "@/lib/contracts/profiles";
import {
  AWARD_LEVEL_OPTIONS,
  AWARD_SCOPE_OPTIONS,
  AWARD_YEAR_OPTIONS,
  displayAwardLevel,
} from "@/lib/award-level";
import type {
  AwardMemberCandidate,
  AwardMemberRow,
  MyAwardRow,
} from "@/lib/contracts/profiles";

const MAX_AWARD_MEMBERS = 20;

const statusConfig: Record<
  string,
  {
    label: string;
    variant: "default" | "secondary" | "outline" | "destructive";
  }
> = {
  pending: { label: "待审核", variant: "default" },
  approved: { label: "已通过", variant: "outline" },
  rejected: { label: "已驳回", variant: "destructive" },
};

function awardTextError(status: number, message: unknown) {
  return status === 400 && typeof message === "string" && message.startsWith("显示奖项等级")
    ? message
    : "";
}

function statusDisplay(status: string) {
  return Object.prototype.hasOwnProperty.call(statusConfig, status)
    ? statusConfig[status]
    : { label: "状态待确认", variant: "secondary" as const };
}

interface MyAwardListProps {
  awards: MyAwardRow[];
}

export function MyAwardList({ awards }: MyAwardListProps) {
  const router = useRouter();
  const statuses = useSearchParams().getAll("status");
  const status = statuses.length === 1 && Object.prototype.hasOwnProperty.call(statusConfig, statuses[0]) ? statuses[0] : "all";
  const [detailAward, setDetailAward] = useState<MyAwardRow | null>(null);
  const visibleAwards = awards.filter(award => status === "all" || award.status === status);
  const [showUpload, setShowUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [competition, setCompetition] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [awardScope, setAwardScope] = useState("");
  const [awardLevel, setAwardLevel] = useState("");
  const uploadText = useLimitedText(awardLevelTextRule);
  const awardLevelText = uploadText.value;
  const [awardYear, setAwardYear] = useState("");
  const [members, setMembers] = useState<AwardMemberRow[]>([]);
  const [manageAward, setManageAward] = useState<MyAwardRow | null>(null);
  const [manageMembers, setManageMembers] = useState<AwardMemberRow[]>([]);
  const [managing, setManaging] = useState(false);
  const [manageScope, setManageScope] = useState("");
  const [manageLevel, setManageLevel] = useState("");
  const editText = useLimitedText(awardLevelTextRule);
  const manageLevelText = editText.value;
  const [manageYear, setManageYear] = useState("");
  const [savingLevel, setSavingLevel] = useState(false);
  // 同一张奖状关闭后再打开，也属于新的编辑会话。
  const editSession = useRef(0);

  async function handleUpload() {
    if (uploadText.invalid) return;
    const file = fileRef.current?.files?.[0];
    if (!file) {
      toast.error("请选择奖状图片");
      return;
    }
    if (!competition) {
      toast.error("请选择比赛");
      return;
    }
    if (!awardScope) {
      toast.error("请选择范围");
      return;
    }
    if (!awardLevel) {
      toast.error("请选择获奖等级");
      return;
    }
    if (!awardYear) {
      toast.error("请选择获奖年份");
      return;
    }
    if (members.length > MAX_AWARD_MEMBERS) {
      toast.error(`获奖成员不能超过 ${MAX_AWARD_MEMBERS} 人。`);
      return;
    }

    setUploading(true);
    try {
      const compressedFile = await compressImage(file, {
        maxWidth: 1600,
        maxHeight: 1600,
        targetSizeKB: 600,
        mimeType: "image/webp",
      });

      const body = new FormData();
      body.append("file", compressedFile);
      body.append("competitionId", competition.id);
      body.append("awardScope", awardScope);
      body.append("awardLevel", awardLevel);
      body.append("awardYear", awardYear);
      if (awardLevelText.trim()) {
        body.append("awardLevelText", awardLevelText.trim());
      }
      for (const member of members) {
        body.append("memberIds", member.userId);
      }

      const res = await fetchWithCsrf("/api/me/award-certificates", {
        method: "POST",
        body,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "上传失败" }));
        uploadText.setServerError(awardTextError(res.status, err?.message));
        throw new Error(err.message);
      }

      toast.success("奖状已上传，等待管理员审核");
      setShowUpload(false);
      setCompetition(null);
      setAwardScope("");
      setAwardLevel("");
      uploadText.setValue("");
      setAwardYear("");
      setMembers([]);
      if (fileRef.current) {
        fileRef.current.value = "";
      }
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "上传失败");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(award: MyAwardRow) {
    if (!window.confirm(`确定撤销「${award.competitionTitle}」的奖状吗？撤销后将移除这条证书记录。`)) return;
    const { id } = award;
    setDeletingId(id);
    try {
      const res = await fetchWithCsrf(`/api/me/award-certificates/${id}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "撤销失败" }));
        throw new Error(err.message);
      }

      toast.success("奖状记录已撤销");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "撤销失败");
    } finally {
      setDeletingId(null);
    }
  }

  function openManage(award: MyAwardRow) {
    editSession.current++;
    setSavingLevel(false);
    setManageAward(award);
    setManageMembers(award.members);
    setManageScope(award.awardScope ?? "");
    setManageLevel(award.awardLevel ?? "");
    editText.setValue(award.awardLevelText ?? "");
    setManageYear(award.awardYear != null ? String(award.awardYear) : "");
  }

  function closeManage() {
    editSession.current++;
    setManageAward(null);
  }

  function handleUploadAddMember(candidate: AwardMemberCandidate) {
    if (members.length >= MAX_AWARD_MEMBERS) {
      toast.error(`获奖成员不能超过 ${MAX_AWARD_MEMBERS} 人。`);
      return;
    }
    setMembers((prev) =>
      prev.some((member) => member.userId === candidate.id)
        ? prev
        : [
            ...prev,
            {
              userId: candidate.id,
              name: candidate.name,
              college: candidate.college,
            },
          ],
    );
  }

  function handleUploadRemoveMember(userId: string) {
    setMembers((prev) => prev.filter((member) => member.userId !== userId));
  }

  async function handleAddMember(candidate: AwardMemberCandidate) {
    if (!manageAward) {
      return;
    }
    if (manageMembers.length >= MAX_AWARD_MEMBERS) {
      toast.error(`获奖成员不能超过 ${MAX_AWARD_MEMBERS} 人。`);
      return;
    }
    const wasApproved = manageAward.status === "approved";
    setManaging(true);
    try {
      const res = await fetchWithCsrf(
        `/api/me/award-certificates/${manageAward.id}/members`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ memberIds: [candidate.id] }),
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "添加失败" }));
        throw new Error(err.message);
      }
      const data = awardMembersResponseSchema.parse(await res.json());
      setManageMembers(data.members);
      if (wasApproved) {
        // 已通过奖状变更名单 → 退回待审核：同步本地状态，关闭弹窗后刷新仍一致。
        setManageAward((prev) => (prev ? { ...prev, status: "pending" } : prev));
        toast.success("成员已更新，奖状将重新进入审核。");
      } else {
        toast.success("已添加获奖成员");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "添加失败");
    } finally {
      setManaging(false);
    }
  }

  async function handleRemoveMember(userId: string) {
    if (!manageAward) {
      return;
    }
    const wasApproved = manageAward.status === "approved";
    setManaging(true);
    try {
      const res = await fetchWithCsrf(
        `/api/me/award-certificates/${manageAward.id}/members/${userId}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "移除失败" }));
        throw new Error(err.message);
      }
      const data = awardMembersResponseSchema.parse(await res.json());
      setManageMembers(data.members);
      if (wasApproved) {
        setManageAward((prev) => (prev ? { ...prev, status: "pending" } : prev));
        toast.success("成员已更新，奖状将重新进入审核。");
      } else {
        toast.success("已移除获奖成员");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "移除失败");
    } finally {
      setManaging(false);
    }
  }

  async function handleSaveLevel() {
    if (editText.invalid) return;
    if (!manageAward) {
      return;
    }
    if (!manageScope) {
      toast.error("请选择范围");
      return;
    }
    if (!manageLevel) {
      toast.error("请选择获奖等级");
      return;
    }
    if (!manageYear) {
      toast.error("请选择获奖年份");
      return;
    }
    const session = editSession.current;
    setSavingLevel(true);
    try {
      const res = await fetchWithCsrf(
        `/api/me/award-certificates/${manageAward.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            awardScope: manageScope,
            awardLevel: manageLevel,
            awardYear: Number(manageYear),
            awardLevelText: manageLevelText.trim() || undefined,
          }),
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "保存失败" }));
        if (session !== editSession.current) return;
        editText.setServerError(awardTextError(res.status, err?.message));
        throw new Error(err.message);
      }
      const { changed } = await res.json() as { changed: boolean };
      if (session !== editSession.current) return;
      setManageAward((prev) => prev ? {
        ...prev,
        awardScope: manageScope,
        awardLevel: manageLevel.trim(),
        awardYear: Number(manageYear),
        awardLevelText: manageLevelText.trim() || null,
        ...(changed ? { status: "pending", showOnHomepage: false } : {}),
      } : prev);
      if (changed && manageAward.status !== "pending") {
        toast.success("获奖等级已更新，奖状将重新进入审核。");
      } else if (!changed) {
        toast.success("奖状信息未变化");
      } else {
        toast.success("获奖等级已更新");
      }
      router.refresh();
    } catch (error) {
      if (session !== editSession.current) return;
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      if (session === editSession.current) setSavingLevel(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">共 {awards.length} 份奖状</p>
        <Button size="sm" onClick={() => setShowUpload(true)}>
          <Plus className="mr-1 size-4" />
          上传奖状
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Label htmlFor="my-award-status">审核状态</Label>
        <NativeSelect id="my-award-status" value={status} onChange={event => {
          const value = event.target.value;
          const url = new URL(window.location.href);
          if (value === "all") url.searchParams.delete("status");
          else url.searchParams.set("status", value);
          window.history.replaceState(null, "", url);
        }} className="min-h-11">
          <option value="all">全部状态</option>
          <option value="pending">待审核</option><option value="approved">已通过</option><option value="rejected">已驳回</option>
        </NativeSelect>
        <p role="status" className="text-sm text-muted-foreground">显示 {visibleAwards.length} / {awards.length} 份</p>
      </div>
      {visibleAwards.length === 0 ? (
        <EmptyState
          title={awards.length ? "没有符合该状态的奖状" : "暂无奖状"}
          description={awards.length ? "请选择其他审核状态，或切换到全部状态。" : "比赛报名成功后，可在这里补充获奖证书。"}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleAwards.map((award) => {
            const config = statusDisplay(award.status);
            const isDeleting = deletingId === award.id;
            return (
              <Card key={award.id} className="overflow-hidden">
                <DirectUploadImage
                  src={award.imageUrl}
                  alt={award.competitionTitle}
                  className="aspect-[4/3]"
                  imgClassName="object-cover"
                />
                <CardContent className="mt-auto space-y-2 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    {award.competitionHref ? <Link href={award.competitionHref} className="min-w-0 break-words text-sm font-medium underline underline-offset-4">{award.competitionTitle}</Link>
                      : <span className="min-w-0 break-words text-sm font-medium">{award.competitionTitle}</span>}
                    <Badge variant={config.variant}>{config.label}</Badge>
                  </div>
                  {displayAwardLevel(award) || award.awardYear != null ? (
                    <div className="space-y-0.5">
                      {displayAwardLevel(award) ? (
                        <p className="text-xs text-primary">
                          {displayAwardLevel(award)}
                        </p>
                      ) : null}
                      {award.awardYear != null ? (
                        <p className="text-xs text-muted-foreground">
                          获奖年份：{award.awardYear}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {award.competitionYear !== null ? <p className="text-xs text-muted-foreground">比赛年份：{award.competitionYear}</p> : null}
                  {!award.competitionHref ? <p className="text-xs text-muted-foreground">比赛资料暂不可用，历史奖状仍保留。</p> : null}
                  {award.reviewComment ? (
                    <p className="text-xs text-muted-foreground">
                      审核备注：{award.reviewComment}
                    </p>
                  ) : null}
                  {award.role === "member" ? (
                    <p className="text-xs text-primary">作为获奖成员关联</p>
                  ) : null}
                  {award.members.length > 0 ? (
                    <p className="text-xs text-muted-foreground line-clamp-2 break-words">
                      获奖成员：
                      {award.members.map((member) => member.name).join("、")}
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    上传日期：{new Date(award.createdAt).toLocaleDateString("zh-CN")}
                  </p>

                  <Button variant="outline" size="sm" className="w-full" onClick={() => setDetailAward(award)}>查看证书与审核详情</Button>
                  {award.role === "owner" ? (
                    <div className="space-y-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => openManage(award)}
                      >
                        <Users className="mr-1 size-3.5" />
                        管理奖状
                      </Button>
                      <Button loading={isDeleting}
                        variant="outline"
                        size="sm"
                        className="w-full"
                        disabled={isDeleting}
                        onClick={() => void handleDelete(award)}
                      >
                        <Trash2 className="mr-1 size-3.5" />
                        {isDeleting ? "撤销中..." : "撤销奖状"}
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={detailAward !== null} onOpenChange={open => { if (!open) setDetailAward(null); }}>
        <DialogContent scrollable className="editorial editorial-workspace sm:max-w-2xl">
          <DialogHeader><DialogTitle>证书与审核详情</DialogTitle></DialogHeader>
          {detailAward ? <div className="min-w-0 space-y-3 break-words">
            <p className="font-medium">{detailAward.competitionTitle}</p>
            <DirectUploadImage src={detailAward.imageLargeUrl || detailAward.imageUrl} alt={`${detailAward.competitionTitle} 证书`} className="aspect-[4/3]" imgClassName="object-contain" />
            <p>{statusDisplay(detailAward.status).label} · {displayAwardLevel(detailAward)}</p>
            <p className="text-sm">比赛年份：{detailAward.competitionYear ?? "暂无资料"} · 获奖年份：{detailAward.awardYear ?? "未填写"} · 上传日期：{new Date(detailAward.createdAt).toLocaleDateString("zh-CN")}</p>
            {detailAward.role === "owner" ? <p className="text-sm">审核备注：{detailAward.reviewComment || "暂无审核备注"}</p> : null}
            {detailAward.competitionHref ? <Link href={detailAward.competitionHref} className="underline">查看比赛</Link> : <p>比赛资料暂不可用</p>}
          </div> : null}
        </DialogContent>
      </Dialog>
      <Dialog open={showUpload} onOpenChange={setShowUpload}>
        <DialogContent scrollable className="editorial editorial-workspace sm:max-w-md">
          <DialogHeader>
            <DialogTitle>上传奖状</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="award-competition">比赛</Label>
              <CompetitionPicker
                value={competition}
                onChange={setCompetition}
                placeholder="请选择比赛"
              />
            </div>
            <div className="grid gap-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="award-scope">范围</Label>
                  <Select
                    value={awardScope}
                    onValueChange={setAwardScope}
                    disabled={uploading}
                    required
                  >
                    <SelectTrigger id="award-scope">
                      <SelectValue placeholder="请选择范围" />
                    </SelectTrigger>
                    <SelectContent>
                      {AWARD_SCOPE_OPTIONS.map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="award-level">获奖等级</Label>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-6 rounded-full text-muted-foreground"
                          aria-label="获奖等级说明"
                        >
                          <CircleAlert className="size-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        按证书原文选择或输入奖级，金银铜奖保留原名。
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <Input id="award-level" list="award-level-options" value={awardLevel}
                    onChange={(event) => setAwardLevel(event.target.value)}
                    disabled={uploading} required maxLength={AWARD_LEVEL_MAX_LENGTH}
                    placeholder="选择或输入证书上的奖级" />
                  <datalist id="award-level-options">
                    {AWARD_LEVEL_OPTIONS.map((option) => <option key={option} value={option} />)}
                  </datalist>
                </div>
              </div>

            </div>
            <div className="grid gap-2">
              <Label htmlFor="award-year">获奖年份</Label>
              <Select
                value={awardYear}
                onValueChange={setAwardYear}
                disabled={uploading}
                required
              >
                <SelectTrigger id="award-year">
                  <SelectValue placeholder="请选择获奖年份" />
                </SelectTrigger>
                <SelectContent>
                  {AWARD_YEAR_OPTIONS.map((year) => (
                    <SelectItem key={year} value={String(year)}>
                      {year} 年
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="award-level-text">
                显示奖项等级（选填）
              </Label>
              <LimitedInput
                id="award-level-text"
                {...uploadText.props}
                placeholder="留空则使用下方组合结果"
                disabled={uploading}
              />
              {displayAwardLevel({
                awardScope,
                awardLevel,
                awardLevelText,
              }) ? (
                <p className="text-xs text-muted-foreground">
                  将显示为：
                  {displayAwardLevel({
                    awardScope,
                    awardLevel,
                    awardLevelText,
                  })}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="award-members">获奖成员（如有）</Label>
              <AwardMemberPicker
                members={members}
                onAdd={handleUploadAddMember}
                onRemove={handleUploadRemoveMember}
                disabled={uploading}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="award-file">
                奖状图片（PNG/JPG/WebP，≤5MB，上传前会自动压缩）
              </Label>
              <Input
                id="award-file"
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowUpload(false)}
              disabled={uploading}
            >
              取消
            </Button>
            <Button loading={uploading} onClick={handleUpload} disabled={uploading || uploadText.invalid}>
              {uploading ? "上传中..." : "提交"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={manageAward !== null}
        onOpenChange={(open) => {
          if (!open) {
            closeManage();
            router.refresh();
          }
        }}
      >
        <DialogContent scrollable className="editorial editorial-workspace sm:max-w-md">
          <DialogHeader>
            <DialogTitle>管理奖状</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {manageAward ? (
              <>
                <p className="text-sm text-muted-foreground">
                  管理「{manageAward.competitionTitle}」的获奖年份、等级与获奖成员。
                </p>
                <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label htmlFor="manage-scope">范围</Label>
                      <Select
                        value={manageScope}
                        onValueChange={(value) => {
                          setManageScope(value);
                        }}
                        disabled={savingLevel}
                        required
                      >
                        <SelectTrigger id="manage-scope">
                          <SelectValue placeholder="请选择范围" />
                        </SelectTrigger>
                        <SelectContent>
                          {AWARD_SCOPE_OPTIONS.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="manage-level">获奖等级</Label>
                      <Input id="manage-level" list="manage-level-options" value={manageLevel}
                        onChange={(event) => setManageLevel(event.target.value)}
                        disabled={savingLevel} required maxLength={AWARD_LEVEL_MAX_LENGTH}
                        placeholder="选择或输入证书上的奖级" />
                      <datalist id="manage-level-options">
                        {AWARD_LEVEL_OPTIONS.map((option) => <option key={option} value={option} />)}
                      </datalist>
                    </div>
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="manage-year">获奖年份</Label>
                    <Select
                      value={manageYear}
                      onValueChange={setManageYear}
                      disabled={savingLevel}
                      required
                    >
                      <SelectTrigger id="manage-year">
                        <SelectValue placeholder="请选择获奖年份" />
                      </SelectTrigger>
                      <SelectContent>
                        {AWARD_YEAR_OPTIONS.map((year) => (
                          <SelectItem key={year} value={String(year)}>
                            {year} 年
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="manage-level-text">
                      显示奖项等级（选填）
                    </Label>
                    <LimitedInput
                      id="manage-level-text"
                      {...editText.props}
                      placeholder="留空则使用下方组合结果"
                      disabled={savingLevel}
                    />
                  </div>
                  {displayAwardLevel({
                    awardScope: manageScope,
                    awardLevel: manageLevel,
                    awardLevelText: manageLevelText,
                  }) ? (
                    <p className="text-xs text-muted-foreground">
                      将显示为：
                      {displayAwardLevel({
                        awardScope: manageScope,
                        awardLevel: manageLevel,
                        awardLevelText: manageLevelText,
                      })}
                    </p>
                  ) : null}
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    disabled={savingLevel || editText.invalid || !manageScope || !manageLevel || !manageYear}
                    onClick={() => void handleSaveLevel()}
                  >
                    {savingLevel ? "保存中..." : "保存获奖等级"}
                  </Button>
                  {manageAward.status !== "pending" ? (
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                      实际修改信息后奖状将重新进入审核，并暂时从展示墙隐藏。
                    </p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium">获奖成员</p>
                  {manageAward.status === "approved" ? (
                    <p className="text-xs text-muted-foreground">
                      修改成员名单后，该奖状将重新进入审核，并暂时从展示墙隐藏。
                    </p>
                  ) : null}
                  <AwardMemberPicker
                    members={manageMembers}
                    onAdd={(candidate) => void handleAddMember(candidate)}
                    onRemove={(userId) => void handleRemoveMember(userId)}
                    disabled={managing}
                    ownerId={manageAward.userId}
                  />
                </div>
                {managing ? <LoadingStatus>正在更新获奖成员…</LoadingStatus> : null}
              </>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeManage}>
              完成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
