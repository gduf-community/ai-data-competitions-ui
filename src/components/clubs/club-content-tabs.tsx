import Link from "next/link";
import { ClubContentList } from "@/components/clubs/club-content-list";
import type { ClubContentSummaryRow } from "@/lib/contracts/clubs";
import type { ClubContentType } from "@/lib/types";
import { translateText, type AppLocale } from "@/lib/i18n";

const tabs = [
  { type: "recruitment", label: "招新信息", empty: "暂无招新信息", description: "请关注社团后续发布。" },
  { type: "activity", label: "近期活动", empty: "暂无近期活动", description: "敬请期待。" },
  { type: "announcement", label: "社团公告", empty: "暂无社团公告", description: "社团发布公告后将在此展示。" },
  { type: "event_summary", label: "往期活动", empty: "暂无往期活动回顾", description: "社团发布活动总结后将在此展示。" },
] as const;

export function ClubContentTabs({ clubSlug, contentType, items, counts, pagination, locale }: {
  clubSlug: string; contentType: ClubContentType; items: ClubContentSummaryRow[];
  counts: Record<ClubContentType, number>;
  pagination: { total: number; limit: number; offset: number }; locale: AppLocale;
}) {
  const selected = tabs.find(tab => tab.type === contentType)!;
  const page = Math.floor(pagination.offset / pagination.limit) + 1;
  const pages = Math.max(1, Math.ceil(pagination.total / pagination.limit));
  const href = (type: ClubContentType, nextPage = 1) => `/clubs/${encodeURIComponent(clubSlug)}?type=${type}&page=${nextPage}`;
  return (
    <div className="space-y-6">
      <nav aria-label={translateText("社团内容分类", locale)} className="flex flex-wrap gap-2 rounded-xl bg-muted/50 p-2">
        {tabs.map(tab => (
          <Link key={tab.type} href={href(tab.type)} prefetch={false} aria-current={contentType === tab.type ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-sm ${contentType === tab.type ? "bg-background shadow-sm" : "hover:bg-background/60"}`}>
            {translateText(tab.label, locale)}{counts[tab.type] > 0 ? ` (${counts[tab.type]})` : ""}
          </Link>
        ))}
      </nav>
      <ClubContentList clubSlug={clubSlug} items={items} emptyTitle={translateText(selected.empty, locale)} emptyText={translateText(selected.description, locale)} />
      <nav aria-label={translateText("社团内容分页", locale)} className="flex items-center justify-between text-sm">
        {page > 1 ? <Link prefetch={false} href={href(contentType, page - 1)}>{translateText("上一页", locale)}</Link> : <span />}
        <span>{locale === "en-US" ? `${pagination.total} items · Page ${page} / ${pages}` : `共 ${pagination.total} 条 · 第 ${page} / ${pages} 页`}</span>
        {page < pages ? <Link prefetch={false} href={href(contentType, page + 1)}>{translateText("下一页", locale)}</Link> : <span />}
      </nav>
    </div>
  );
}
