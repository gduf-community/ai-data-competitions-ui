"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePortalSession } from "@/contexts/portal-session";
import { Button } from "@/components/ui/button";
import { canAccessDashboard } from "@/lib/auth/authorization";

export function NewCta() {
  const { user, status } = usePortalSession();
  const showApplications = user && user.role !== "teacher_user";
  return (
    <div className="mt-8 flex animate-appear flex-wrap gap-2 delay-300 lg:gap-3">
      <Button size="lg" className="max-lg:has-[>svg]:px-2.5" asChild>
        <Link href="/competitions">查看全部比赛 <ArrowRight className="size-4" /></Link>
      </Button>
      <Button size="lg" variant="outline" className="max-lg:px-2.5" asChild>
        <Link href={showApplications ? "/me/applications" : "/notifications"}>
          {showApplications ? "查看我的报名" : "查看通知公告"}
        </Link>
      </Button>
      {user && canAccessDashboard(user) && (
        <Button size="lg" variant="ghost" asChild><Link href="/admin">进入管理台</Link></Button>
      )}
      {status === "ready" && !user && (
        <Button size="lg" variant="ghost" className="px-2 max-[370px]:hidden" asChild><Link href="/sign-up">注册</Link></Button>
      )}
    </div>
  );
}
