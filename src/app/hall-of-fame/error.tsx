"use client";

import Link from "next/link";

import { PageMain } from "@/components/shared/page-header";
import { PageLoadError } from "@/components/shared/page-load-error";

export default function HallOfFameError({ reset }: { reset: () => void }) {
  return (
    <PageMain className="max-w-4xl">
      <PageLoadError title="名人堂数据暂时无法加载" description="请稍后重新加载页面。" reset={reset}>
        <Link href="/hall-of-fame">返回名人堂总览</Link>
      </PageLoadError>
    </PageMain>
  );
}
