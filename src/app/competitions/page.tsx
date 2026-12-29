import Link from "next/link";
import { parseSearchQuery, serializeSearchQuery, searchParameter, SearchQueryError } from "@/lib/search";
import { CompetitionCard } from "@/components/competitions/competition-card";
import { CompetitionFilterBar, CompetitionLoginPrompt } from "@/components/competitions/competition-filter-bar";
import PortalLayout from "@/components/marketing/portal-layout";
import { ListPagination } from "@/components/shared/list-pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { PageHeader, PageMain } from "@/components/shared/page-header";
import { publicCompetitionFilterStatuses } from "@/lib/competition-status";
import { readAPI, WebApiError } from "@/lib/web-api";
import type { CompetitionStatus } from "@/lib/types";
import type { PublicCompetitionSummary } from "@/lib/contracts/public-portal";

export default async function CompetitionsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const urlParams = new URLSearchParams();
  for (const [key, entry] of Object.entries(params)) for (const item of Array.isArray(entry) ? entry : entry === undefined ? [] : [entry]) urlParams.append(key, item);
  const results = await competitionResults(urlParams);
  return (
    <PortalLayout>
      <PageMain className="editorial space-y-6">
        <PageHeader title="比赛列表" />
        <CompetitionLoginPrompt parameters={urlParams.toString()} />
        {results}
      </PageMain>
    </PortalLayout>
  );
}

async function competitionResults(urlParams: URLSearchParams) {
  let allowRegex = process.env.SEARCH_REGEX_ENABLED === "true";
  const reset = <Button asChild variant="link"><Link href="/competitions">重置搜索</Link></Button>;
  let search;
  let status: CompetitionStatus | "all" = "all";
  let year: number | null = null;
  try {
    search = parseSearchQuery(urlParams, { allowRegex });
    const rawStatus = searchParameter(urlParams, "status");
    const rawYear = searchParameter(urlParams, "year");
    if (rawStatus !== null) {
      if (!publicCompetitionFilterStatuses.includes(rawStatus as CompetitionStatus)) throw new SearchQueryError("INVALID_QUERY", "无效的比赛状态。");
      status = rawStatus as CompetitionStatus;
    }
    if (rawYear !== null) {
      if (!/^[0-9]{4}$/.test(rawYear) || Number(rawYear) < 1900) throw new SearchQueryError("INVALID_QUERY", "无效的比赛年份。");
      year = Number(rawYear);
    }
  } catch (error) {
    return <div role="alert">{error instanceof SearchQueryError ? error.message : "无效搜索参数"}{reset}</div>;
  }
  const page = search.page;
  const query = new URLSearchParams({ search: "1", q: search.q, mode: search.mode, page: String(page), pageSize: String(search.pageSize) });
  if (status !== "all") query.set("status", status);
  if (year !== null) query.set("year", String(year));
  else query.set("defaultYear", "latest");
  let result;
  try { result = await readAPI<{
    competitions: PublicCompetitionSummary[]; total: number; years: Array<{ year: number; total: number }>;
    resolvedYear: number | null; searchCapabilities?: { regex: boolean };
  }>("/api/competitions?" + query); }
  catch (error) {
    if (!(error instanceof WebApiError)) throw error;
    return <div role="alert" className="space-y-4">
      <p>{error.publicMessage}</p>
      <Button asChild><Link href={"/competitions?" + urlParams}>重试搜索</Link></Button>
      {reset}
    </div>;
  }
  const { competitions, total, years } = result;
  year = result.resolvedYear;
  allowRegex = allowRegex && result.searchCapabilities?.regex === true;
  // 年份按时间正序展示，默认选中年份由 API 决定。
  const yearOptions = [...years].sort((a, b) => a.year - b.year);
  const href = (nextPage: number, nextYear = year) => {
    const navigation = serializeSearchQuery({ ...search, page: nextPage }, urlParams);

    if (status !== "all") navigation.set("status", status);
    if (nextYear !== null) navigation.set("year", String(nextYear));
    if (nextPage > 1) navigation.set("page", String(nextPage));
    return "/competitions" + (navigation.size ? "?" + navigation : "");
  };
  const pages = Math.max(1, Math.ceil(total / search.pageSize));

  return <>
    {yearOptions.length > 0 && (
      <nav aria-label="比赛年份" className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="text-sm text-muted-foreground">比赛年份</span>
        {yearOptions.map(item => (
          <Link key={item.year} href={href(1, item.year)} aria-current={year === item.year ? "page" : undefined}
            className="inline-flex min-h-11 items-center gap-2 border-b-2 border-transparent tabular-nums hover:text-primary aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary">
            {item.year} 年 <span className="text-sm">{item.total} 场</span>
          </Link>
        ))}
      </nav>
    )}
    <CompetitionFilterBar key={JSON.stringify(search) + status + year} query={search} status={status} year={year} parameters={urlParams.toString()} allowRegex={allowRegex} />
    {competitions.length ? (
      <div className="divide-y border-t-2 border-b border-t-foreground">
        {competitions.map(competition => <CompetitionCard key={competition.id} competition={competition} />)}
      </div>
    ) : <EmptyState title={years.length ? "没有匹配的比赛" : "暂无公开比赛"} description={years.length ? "试试其他年份、状态或关键词。" : "新比赛发布后会在这里展示。"} action={reset} />}
    <ListPagination label="比赛分页" totalLabel={`共 ${total} 场`} page={page} pages={pages} href={href} />
  </>;
}
