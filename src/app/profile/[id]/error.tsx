"use client";

import Link from "next/link";

import { PageLoadError } from "@/components/shared/page-load-error";

export default function PublicProfileError({ reset }: { reset: () => void }) {
  return (
    <PageLoadError title="人物档案暂时无法加载" description="加载人物资料或入选进阶履历时发生服务异常，请点击重新加载后再试。" reset={reset}>
      <Link href="/hall-of-fame">返回名人堂</Link>
    </PageLoadError>
  );
}
