import Link from "next/link";
import { z } from "zod";
import { EmptyState } from "@/components/shared/empty-state";
import { ListPagination } from "@/components/shared/list-pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchQueryForm } from "@/components/shared/search-query-form";
import { galleryHref, parseAwardLevelFilters } from "@/lib/award-gallery";
import { isHallOfFameHierarchyEnabled } from "@/lib/hall-of-fame";
import { parseSearchQuery, serializeSearchQuery, SearchQueryError } from "@/lib/search";
import { readAPI, WebApiError } from "@/lib/web-api";

export type HonorParams = Record<string, string | string[] | undefined>;

const award = z.object({
  id: z.uuid(), year: z.number().int().min(1000).max(9999), competitionId: z.uuid(),
  currentTitle: z.string(), competitionTitle: z.string(), level: z.string(), awardLabel: z.string(),
  names: z.array(z.string()),
});
const person = z.object({ id: z.uuid(), userId: z.uuid(), name: z.string(), tag: z.string(),
  college: z.string().nullable(), bio: z.string() });
const result = z.object({
  total: z.number().int().nonnegative(), items: z.array(z.object({ item: z.union([award, person]) })).max(50),
});

export async function honorSearch(raw: HonorParams, scope: { year?: number; competition?: string; hall?: boolean } = {}) {
  const path = scope.hall ? "/hall-of-fame" : galleryHref(scope);
  const params = new URLSearchParams();
  for (const key of ["q", "mode", "page", "pageSize"]) {
    const value = raw[key];
    for (const entry of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, entry);
  }
  const levels = parseAwardLevelFilters(raw.levels);
  const excluded = parseAwardLevelFilters(raw.excludeLevels);
  const reset = <Button asChild variant="link" className="min-h-11 px-0"><Link href={path}>重置全部</Link></Button>;
  let query;
  try {
    query = parseSearchQuery(params);
    if (levels === null || excluded === null || (levels && excluded) || (scope.hall && (levels || excluded)) ||
      (raw.cursor !== undefined && query.q) || raw.year !== undefined || raw.competitionId !== undefined || raw.keyword !== undefined) {
      throw new SearchQueryError("INVALID_QUERY", "请使用年度与比赛导航或重置筛选。");
    }
  } catch (error) {
    return { active: true, panel: <div role="alert">{error instanceof SearchQueryError ? error.message : "搜索条件无效。"} {reset}</div> };
  }
  const filters = new URLSearchParams();
  for (const level of levels ?? []) filters.append("levels", level);
  for (const level of excluded ?? []) filters.append("excludeLevels", level);
  const href = (page: number, base = path, selection = filters) => {
    const next = serializeSearchQuery({ ...query, page }, selection);
    return base + (next.size ? "?" + next : "");
  };
  const form = <div className="mb-6 space-y-2">
    <SearchQueryForm key={href(query.page)} path={path} query={query} parameters={filters.toString()}
      placeholder={scope.hall ? "搜索姓名、标签、公开简介或院系" : "搜索比赛、奖项、获奖人或年份"} />
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {scope.competition && <Link className="underline" href={href(1, galleryHref({ year: scope.year }))}>本年全部赛事</Link>}
      {scope.year && <Link className="underline" href={href(1, "/awards")}>全部年份</Link>}
      {(query.q || filters.size > 0 || query.mode !== "fuzzy") && reset}
    </div>
  </div>;
  if (!query.q && (scope.competition || !filters.size)) return { active: false, panel: form };
  const request = serializeSearchQuery(query, filters);
  request.set("search", "1");
  if (scope.year) request.set("year", String(scope.year));
  if (scope.competition) request.set("competitionId", scope.competition);
  let data;
  try {
    const endpoint = scope.hall ? "/api/hall-of-fame" : "/api/awards";
    data = result.parse(await readAPI(endpoint + "?" + request));
    if (data.items.length > query.pageSize || data.items.some(({ item }) => scope.hall
      ? !("name" in item) : !("names" in item) || (scope.year && scope.year !== item.year)
        || (scope.competition && scope.competition !== item.competitionId))) throw new Error("Invalid search scope");
  } catch (error) {
    if (!(error instanceof WebApiError)) throw error;
    return { active: true, panel: <>{form}<p role="alert">{error.publicMessage} 请缩小范围或稍后重试。</p>
      <a className="inline-flex min-h-11 items-center underline" href={href(query.page)}>重试搜索</a></> };
  }
  const pages = Math.max(1, Math.ceil(data.total / query.pageSize));
  return { active: true, panel: <>
    {form}
    <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
      <p role="status" aria-live="polite">共匹配 {data.total} {scope.hall ? "人" : "份证书"} · 本页 {data.items.length} 条</p>
      {filters.size > 0 && (
        <Button asChild variant="outline" className="h-auto max-w-full rounded-full whitespace-normal [overflow-wrap:anywhere]">
          <Link href={href(1, path, new URLSearchParams())}>
            {levels ? "仅看" : "排除"} {(levels ?? excluded)?.join("、")} ×
          </Link>
        </Button>
      )}
    </div>
    {!data.items.length && <EmptyState title="没有匹配结果" description="请修改关键词或清除筛选。" action={reset} />}
    <ul className="grid gap-4 sm:grid-cols-2">
      {data.items.map(({ item }) => <Card asChild key={item.id} className="min-w-0 gap-2 p-4 break-words">
        <li id={`hit-${item.id}`}>
          {"names" in item ? <>
            <Link href={`/awards/${item.id}?from=${encodeURIComponent(href(query.page))}`} prefetch={false}
              className="block space-y-2 rounded-sm focus-visible:outline-2 focus-visible:outline-primary">
              <h2 className="font-semibold">{item.competitionTitle}</h2>
              {item.currentTitle !== item.competitionTitle && <p className="text-sm text-muted-foreground">现名 {item.currentTitle}</p>}
              <p className="text-sm text-primary dark:text-secondary-foreground">{item.year} 年 · {item.awardLabel}</p>
              <p className="text-sm">{item.names.join("、")}</p>
            </Link>
            <div className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
              {!scope.year && <Link className="inline-flex min-h-11 items-center underline" href={href(1, galleryHref({ year: item.year }))}>仅看 {item.year} 年</Link>}
              {!scope.competition && <Link className="inline-flex min-h-11 items-center underline" href={href(1, galleryHref({ year: item.year, competition: item.competitionId }))}>仅看本赛事</Link>}
              {!filters.size && <Link className="inline-flex min-h-11 items-center underline" href={href(1, path, new URLSearchParams({ levels: item.level }))}>仅看{item.level}</Link>}
            </div>
          </> : <Link href={isHallOfFameHierarchyEnabled() ? `/hall-of-fame/people/${item.userId}` : `/profile/${item.userId}`}
            prefetch={false} className="block space-y-2">
            <h2 className="font-semibold">{item.name}</h2>
            <p className="text-sm text-primary dark:text-secondary-foreground">{[item.tag, item.college].filter(Boolean).join(" · ")}</p>
            {item.bio && <p className="line-clamp-3 text-sm text-muted-foreground">{item.bio}</p>}
          </Link>}
        </li>
      </Card>)}
    </ul>
    <div className="mt-6">
      <ListPagination label="搜索结果分页" page={query.page} pages={pages} href={page => href(Math.min(page, pages))} />
    </div>
  </> };
}
