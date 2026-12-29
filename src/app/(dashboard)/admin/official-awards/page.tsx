import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ListPagination } from "@/components/shared/list-pagination";
import { PageHeader } from "@/components/shared/page-header";
import { SearchQueryForm } from "@/components/shared/search-query-form";
import { getAwardProgress, listOfficialAwardCompetitions } from "@/lib/data/competitions";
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
  const visible = matches.slice(start, start + query.pageSize);
  const manage = capabilities.canManageOfficialAwards === true;
  const draftsFor = manage ? visible.find(item => item.id === params.get("draftsFor"))?.id : undefined;
  const draftPage = Math.min(100000, Math.max(1, Math.trunc(Number(params.get("draftPage"))) || 1));
  const draftUrl = (id: string, n = 1) => path + "?" + serializeSearchQuery(query, new URLSearchParams({ draftsFor: id, draftPage: String(n) })) + "#drafts";
  let progress: Awaited<ReturnType<typeof getAwardProgress>> | undefined;
  try {
    if (visible.length) progress = await getAwardProgress(visible.map(item => item.id), draftsFor, draftPage);
  } catch (error) {
    if (error instanceof WebApiError && error.status === 403) redirect("/errors/forbidden");
  }
  const date = (iso: string) => new Date(iso).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" });
  return (
    <div className="space-y-4 px-3 pb-8 sm:px-4 sm:space-y-6 lg:px-6">
      <PageHeader title="官方获奖名单" description="仅已确认的奖项计入名单和汇总。"
        actions={<Link href={path + "/summary"} prefetch={false} className="text-sm font-medium text-primary underline">跨赛事获奖汇总</Link>} />
      <SearchQueryForm key={JSON.stringify(query)} path={path} query={query} placeholder="搜索赛事名称" />
      {matches.length ? (
        <>
          {!progress && <p role="alert" className="text-sm text-muted-foreground">暂时无法读取导入进度，请刷新重试。仍可查看正式名单。</p>}
          <ul aria-label="赛事列表" className="divide-y overflow-hidden rounded-xl border bg-card text-card-foreground">
            {visible.map(item => {
              const stats = progress?.items.find(s => s.id === item.id);
              return <li key={item.id} className="space-y-3 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1 wrap-anywhere">
                    <h2 className="font-medium">{item.title}</h2>
                    {(titleCounts.get(item.title) ?? 0) > 1 && <p className="text-xs text-muted-foreground">赛事 ID · {item.id}</p>}
                    {stats && <p className="text-xs leading-5 text-muted-foreground">
                      {stats.competitionYear} 年赛事 · 已确认 {stats.confirmed} 项 · 待处理 {stats.pending} 行 · {stats.lastImport ? "最近导入 " + date(stats.lastImport) : "尚未导入"}
                    </p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium text-primary">
                    {manage && !!stats?.pending && <Link prefetch={false} className="py-2 hover:underline" href={draftUrl(item.id)}>继续草稿</Link>}
                    {manage && <Link prefetch={false} className="py-2 hover:underline" href={path + "/import?competitionId=" + item.id}>导入名单</Link>}
                    <Link href={`${path}/competitions/${item.id}`} prefetch={false} className="flex items-center gap-1 py-2 hover:underline">查看名单<ChevronRight className="size-4" aria-hidden /></Link>
                  </div>
                </div>
                {draftsFor === item.id && progress && <div id="drafts" className="scroll-mt-24 rounded-lg bg-muted/50 p-3 text-sm">
                  <div className="flex justify-between gap-3"><h3 className="font-medium">待处理批次</h3><Link href={path + "?" + serializeSearchQuery(query)} className="underline">收起</Link></div>
                  {progress.drafts.map(draft => <Link key={draft.batchId} prefetch={false} href={path + "/imports/" + draft.batchId}
                    className="block py-2 text-primary underline wrap-anywhere">{draft.sourceLabel} · {date(draft.createdAt)} · {draft.batchId.slice(0, 8)}</Link>)}
                  {!progress.drafts.length && <p className="py-2">本页没有待处理批次。</p>}
                  <div className="flex gap-4">
                    {draftPage > 1 && <Link className="underline" href={draftUrl(item.id, draftPage - 1)}>上一页草稿</Link>}
                    {progress.hasMore && <Link className="underline" href={draftUrl(item.id, draftPage + 1)}>下一页草稿</Link>}
                  </div>
                </div>}
              </li>;
            })}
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
