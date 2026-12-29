"use client";

import Link from "next/link";
import { useState } from "react";
import { usePortalSession } from "@/components/notifications/notice-popup";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SearchQueryForm } from "@/components/shared/search-query-form";
import { getSafeStorageItem, setSafeStorageItem } from "@/lib/safe-storage";
import { competitionStatusLabelMap, publicCompetitionFilterStatuses } from "@/lib/competition-status";
import type { CompetitionStatus } from "@/lib/types";
import type { SearchQuery } from "@/lib/search";

const promptKey = "competition-login-dismissed";

export function CompetitionLoginPrompt({ parameters }: { parameters: string }) {
  const { user, status } = usePortalSession();
  const [open, setOpen] = useState(() => !getSafeStorageItem(promptKey, "session"));
  if (status !== "ready" || user) return null;
  const callbackUrl = "/competitions" + (parameters ? "?" + parameters : "");

  function dismiss() {
    setSafeStorageItem(promptKey, "1", "session");
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={dismiss}>
      <DialogContent className="gap-6 sm:max-w-sm">
        <DialogHeader className="gap-3 text-left">
          <DialogTitle className="pr-9 leading-7">登录后参加比赛</DialogTitle>
          <DialogDescription>登录后可报名、组队和查看审核进度。</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={dismiss}>继续浏览</Button>
          <Button asChild>
            <Link href={`/sign-in?callbackUrl=${encodeURIComponent(callbackUrl)}`}>立即登录</Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CompetitionFilterBar({ query, status, year, parameters, allowRegex = false }: {
  query: SearchQuery; status: CompetitionStatus | "all"; year: number | null; parameters?: string;
  allowRegex?: boolean;
}) {
  const params = new URLSearchParams(parameters);
  if (year !== null) params.set("year", String(year));
  return <SearchQueryForm path="/competitions" query={query} parameters={params.toString()} status={status} allowRegex={allowRegex}
    placeholder="搜索比赛名称、类别或归属学院"
    statuses={publicCompetitionFilterStatuses.map(value => ({ value, label: competitionStatusLabelMap[value] }))} />;
}
