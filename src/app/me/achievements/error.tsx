"use client";

import { PageLoadError } from "@/components/shared/page-load-error";

export default function AchievementsError({ reset }: { reset: () => void }) {
  return (
    <PageLoadError title="个人成果暂时无法加载" description="请重试或稍后再查看。" reset={reset} />
  );
}
