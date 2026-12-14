import Link from "next/link";
import { parseSearchQuery, serializeSearchQuery, searchParameter, SearchQueryError } from "@/lib/search";
import { CompetitionCard } from "@/components/competitions/competition-card";
import { CompetitionFilterBar } from "@/components/competitions/competition-filter-bar";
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
  const results = await competitionResults(await searchParams);
  return (
    <PortalLayout>
      <PageMain className="space-y-8">
        <PageHeader eyebrow="Competitions" title="比赛列表" description="按年份、报名状态和关键词浏览比赛，支持模糊与完整匹配，按年份和状态筛选。" />
        {results}
      </PageMain>
    </PortalLayout>
  );
}

async function competitionResults(params: Record<string, string | string[] | undefined>) {
  let allowRegex = process.env.SEARCH_REGEX_ENABLED === "true";
  const reset = <Button asChild variant="link"><Link href="/competitions">重置搜索</Link></Button>;
  const urlParams = new URLSearchParams();
  for (const [key, entry] of Object.entries(params)) for (const item of Array.isArray(entry) ? entry : entry === undefined ? [] : [entry]) urlParams.append(key, item);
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
  // The API returns year buckets newest first; the filter chips read as a
  // timeline, so render them oldest first. The default selected year above
  // still comes from the latest bucket.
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
    <nav aria-label="比赛年份" className="flex flex-wrap gap-3">
      {yearOptions.map(item => (
        <Button asChild key={item.year} variant={year === item.year ? "default" : "outline"} className="rounded-full">
          <Link href={href(1, item.year)} aria-current={year === item.year ? "page" : undefined}>
            {item.year} 年<span className="text-xs opacity-80">{item.total}</span>
          </Link>
        </Button>
      ))}
    </nav>
    <CompetitionFilterBar key={JSON.stringify(search) + status + year} query={search} status={status} year={year} parameters={urlParams.toString()} allowRegex={allowRegex} />
    {competitions.length ? (
      <div className="grid gap-4 xl:grid-cols-2">
        {competitions.map(competition => <CompetitionCard key={competition.id} competition={competition} />)}
      </div>
    ) : <EmptyState title="没有匹配的比赛" description="可以尝试切换年份或状态、更换关键词，或返回上一页。" />}
    <ListPagination label="比赛分页" totalLabel={`共 ${total} 场`} page={page} pages={pages} href={href} />
  </>;
}
