import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ListPagination } from "@/components/shared/list-pagination";
import { PageHeader } from "@/components/shared/page-header";
import { SearchQueryForm } from "@/components/shared/search-query-form";
import { listOfficialAwardCompetitions } from "@/lib/data/competitions";
import { matchSearchText, parseSearchQuery, SearchQueryError, serializeSearchQuery } from "@/lib/search";
import { WebApiError } from "@/lib/web-api";
import { getWebSession } from "@/lib/web-session";

const path = "/admin/official-awards";

export default async function OfficialAwardsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getWebSession();
  if (!session) return null; // 后台布局保留原地址并跳转登录。
  const capabilities = session.user.capabilities;
  const ids = capabilities?.officialAwardsCompetitionIds;
  if (capabilities?.canReadOfficialAwards !== true || (ids !== null && (!Array.isArray(ids) || !ids.length))) {
    redirect("/errors/forbidden");
  }

  const params = new URLSearchParams();
  for (const [key, entry] of Object.entries(await searchParams)) {
    for (const value of Array.isArray(entry) ? entry : entry === undefined ? [] : [entry]) params.append(key, value);
  }
  let query;
  try {
    query = parseSearchQuery(params);
  } catch (error) {
    if (!(error instanceof SearchQueryError)) throw error;
    return <div role="alert" className="px-4 lg:px-6">{error.message} <Link href={path} className="underline">重置搜索</Link></div>;
  }

  let competitions;
  try {
    competitions = await listOfficialAwardCompetitions(ids);
  } catch (error) {
    if (error instanceof WebApiError && error.status === 403) redirect("/errors/forbidden");
    return <div role="alert" className="px-4 lg:px-6">
      <EmptyState title="赛事列表加载失败" description="暂时无法读取赛事，请稍后重试。"
        action={<a className="text-sm underline" href={path + "?" + serializeSearchQuery(query)}>重新加载</a>} />
    </div>;
  }

  const matches = competitions.filter(item => !query.q || matchSearchText(item.title, query) > 0);
  const titleCounts = new Map<string, number>();
  for (const { title } of matches) titleCounts.set(title, (titleCounts.get(title) ?? 0) + 1);
  const pages = Math.max(1, Math.ceil(matches.length / query.pageSize));
  const page = Math.min(query.page, pages);
  const start = (page - 1) * query.pageSize;
  return (
    <div className="space-y-4 px-3 pb-8 sm:px-4 sm:space-y-6 lg:px-6">
      <PageHeader title="官方获奖名单" description="选择赛事，查看已确认的获奖名单。" />
      <SearchQueryForm key={JSON.stringify(query)} path={path} query={query} placeholder="搜索赛事名称" />
      {matches.length ? (
        <>
          <ul aria-label="赛事列表" className="divide-y overflow-hidden rounded-xl border bg-card text-card-foreground">
            {matches.slice(start, start + query.pageSize).map(item => (
              <li key={item.id}>
                <Link href={`${path}/competitions/${item.id}`} prefetch={false}
                  className="flex items-center justify-between gap-3 px-4 py-4 hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                  <span className="min-w-0 text-sm font-medium wrap-anywhere sm:text-base">
                    {item.title}
                    {(titleCounts.get(item.title) ?? 0) > 1 && (
                      <span className="mt-1 block text-xs font-normal text-muted-foreground">赛事 ID · {item.id}</span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-sm text-primary">查看名单<ChevronRight className="size-4" aria-hidden /></span>
                </Link>
              </li>
            ))}
          </ul>
          <ListPagination label="赛事分页" totalLabel={`共 ${matches.length} 场赛事`} page={page} pages={pages}
            href={next => path + "?" + serializeSearchQuery({ ...query, page: next })} />
        </>
      ) : (
        <EmptyState title={query.q ? "没有匹配的赛事" : "暂无可查看的赛事"}
          description={query.q ? "请更换关键词或清空搜索。" : "当前授权范围内没有赛事。"} />
      )}
    </div>
  );
}
