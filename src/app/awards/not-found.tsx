import Link from "next/link";

import { PageHeader, PageMain } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

export default function AwardNotFound() {
  return (
    <PageMain className="max-w-4xl">
      <PageHeader
        title="未找到对应的公开荣誉记录"
        description="请检查年份、比赛或分页链接，也可能是记录已撤回。"
        actions={<Button asChild variant="outline"><Link href="/awards">返回年度总览</Link></Button>}
      />
    </PageMain>
  );
}
