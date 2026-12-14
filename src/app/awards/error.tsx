"use client";

import Link from "next/link";

import { PageMain } from "@/components/shared/page-header";
import { PageLoadError } from "@/components/shared/page-load-error";

export default function AwardsError({ reset }: { reset: () => void }) {
  return (
    <PageMain className="max-w-4xl">
      <PageLoadError title="荣誉数据暂时无法加载" description="请重试或稍后再查看。" reset={reset}>
        <Link href="/awards">返回年度总览</Link>
      </PageLoadError>
    </PageMain>
  );
}
