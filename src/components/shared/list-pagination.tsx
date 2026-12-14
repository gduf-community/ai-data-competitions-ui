import Link from "next/link";

import { Button } from "@/components/ui/button";

export function ListPagination({ label, totalLabel, page, pages, href }: {
  label: string;
  totalLabel?: string;
  page: number;
  pages: number;
  href: (page: number) => string;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-4 text-sm">
      <span>{totalLabel && `${totalLabel} · `}第 {page} 页 / 共 {pages} 页</span>
      <div className="flex gap-2">
        {page > 1 && <Button asChild variant="outline"><Link href={href(page - 1)}>上一页</Link></Button>}
        {page < pages && <Button asChild variant="outline"><Link href={href(page + 1)}>下一页</Link></Button>}
      </div>
    </nav>
  );
}
