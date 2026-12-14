import Link from "next/link";
import type { AwardCompetitionCertificates, AwardUserCertificates, PublicGalleryCertificate } from "@/lib/contracts/award-gallery";
import { encodeAwardLevelSelection, resolveAwardLevelFilter } from "@/lib/award-gallery";
import { cn } from "@/lib/utils";
import { buildPageWindow } from "@/lib/page-window";
import { EmptyState } from "@/components/shared/empty-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CertificateCard } from "../certificate-card";
import { GalleryAction } from "./frame";

const pageChip = "min-h-11 min-w-11 rounded-full px-3 tabular-nums";
const inactiveChip = cn(buttonVariants({ variant: "outline" }), pageChip);
const activeChip = cn(buttonVariants(), pageChip);
const levelChip = "h-auto min-h-10 max-w-full whitespace-normal rounded-full px-3 [overflow-wrap:anywhere]";
const levelOn = cn(buttonVariants({ variant: "secondary" }), levelChip);
const levelOff = cn(buttonVariants({ variant: "outline" }), levelChip);

export function CertificateGallery({ data, selectedLevels, excludedLevels, href }: {
  data: AwardCompetitionCertificates | AwardUserCertificates;
  selectedLevels?: string[];
  excludedLevels?: string[];
  href: (query: { page?: number; cursor?: string; levels?: string[]; excludeLevels?: string[] }) => string;
}) {
  const { allLevels, selected, excluded, filterActive, filteredCount } = resolveAwardLevelFilter({
    levels: data.levels, selectedLevels, excludedLevels,
  });
  const selection = encodeAwardLevelSelection({ allLevels, selected });
  const currentPage = data.page.pageNumber ?? null;
  const pageCount = data.page.pageCount ?? null;
  const personal = !("competitionId" in data);
  const jumpId = personal ? "user-award-page-jump" : "award-page-jump";
  const toggleHref = (level: string) => {
    const next = selected.includes(level)
      ? selected.filter(item => item !== level)
      : allLevels.filter(item => selected.includes(item) || item === level);
    return href(encodeAwardLevelSelection({ allLevels, selected: next }));
  };
  const groups: { level: string; start: number; awards: PublicGalleryCertificate[] }[] = [];
  // Keep contiguous runs in API order, including interleaved levels on legacy cursor pages.
  for (const [index, award] of data.awards.entries()) {
    const previous = groups[groups.length - 1];
    if (previous?.level === award.level) previous.awards.push(award);
    else groups.push({ level: award.level, start: index, awards: [award] });
  }
  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          已公开<span className="whitespace-nowrap">{data.certificateCount}份</span>获奖证书，
          {filterActive && <>当前筛选<span className="whitespace-nowrap">{filteredCount}份</span>，</>}
          本页<span className="whitespace-nowrap">{data.awards.length}份</span>。
        </p>
        <ul aria-label="按奖项等级筛选" className="flex flex-wrap gap-2">
          {data.levels.map(({ level, certificateCount }) => {
            const isOn = selected.includes(level);
            return (
              <li key={level} className="min-w-0 break-words">
                <Link
                  prefetch={false}
                  aria-current={isOn ? "true" : undefined}
                  title={isOn ? `取消筛选${level}` : `筛选${level}`}
                  className={isOn ? levelOn : levelOff}
                  href={toggleHref(level)}
                >
                  {level}<span className="ml-2 text-xs tabular-nums opacity-75">{certificateCount}份</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      {!data.awards.length && (
        <EmptyState title={personal ? "当前筛选条件下暂无公开证书。" : "本页暂无公开证书，请返回赛事首页查看。"} />
      )}
      {groups.map(group => (
        <section key={group.awards[0].id}>
          <h2 className="mb-4 text-base font-semibold break-words">
            {group.level}
            <span className="ml-3 whitespace-nowrap text-sm font-normal text-muted-foreground">本页{group.awards.length}份</span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {/* Personal galleries defer images after four. Competition images stay discoverable in the initial HTML. */}
            {group.awards.map((award, index) => (
              <CertificateCard key={award.id} award={award} level={group.level} nearViewport={personal && group.start + index >= 4} />
            ))}
          </div>
        </section>
      ))}
      <nav aria-label="获奖证书分页" className="flex flex-wrap items-center gap-3">
        {currentPage !== null && pageCount !== null ? (
          <>
            {currentPage > 1 ? (
              <Link prefetch={false} className={inactiveChip} href={href({ ...selection, page: currentPage - 1 })}>上一页</Link>
            ) : (
              <span aria-disabled="true" className={`${inactiveChip} pointer-events-none opacity-50`}>上一页</span>
            )}
            <ol aria-label="页码" className="flex flex-wrap items-center gap-1">
              {buildPageWindow(currentPage, pageCount, { radius: 2 }).map((item, index) =>
                item === "ellipsis" ? (
                  <li key={`gap-${index}`} aria-hidden="true" className="px-2 text-sm text-muted-foreground">…</li>
                ) : (
                  <li key={item}>
                    {item === currentPage ? (
                      <span aria-current="page" className={activeChip}>{item}</span>
                    ) : (
                      <Link prefetch={false} className={inactiveChip} href={href({ ...selection, page: item })}>{item}</Link>
                    )}
                  </li>
                ),
              )}
            </ol>
            {currentPage < pageCount ? (
              <Link prefetch={false} className={inactiveChip} href={href({ ...selection, page: currentPage + 1 })}>下一页</Link>
            ) : (
              <span aria-disabled="true" className={`${inactiveChip} pointer-events-none opacity-50`}>下一页</span>
            )}
            <span className="text-sm text-muted-foreground">{currentPage}/{pageCount}页</span>
            <form action={href({})} method="get" className="flex items-center gap-2">
              {selection.levels && selected.map(level => <input key={level} type="hidden" name="levels" value={level} />)}
              {selection.excludeLevels && excluded.map(level => <input key={level} type="hidden" name="excludeLevels" value={level} />)}
              <label htmlFor={jumpId} className="text-sm text-muted-foreground">跳转</label>
              <Input
                id={jumpId}
                name="page"
                type="number"
                min={1}
                max={pageCount}
                required
                className="h-11 w-20 rounded-full text-center tabular-nums"
              />
              <Button type="submit" variant="outline" className={pageChip}>跳转</Button>
            </form>
          </>
        ) : (
          <>
            {"previousCursor" in data.page && data.page.previousCursor && (
              <GalleryAction href={href({ ...selection, cursor: data.page.previousCursor })}>上一页</GalleryAction>
            )}
            {"nextCursor" in data.page && data.page.nextCursor && (
              <GalleryAction href={href({ ...selection, cursor: data.page.nextCursor })}>下一页</GalleryAction>
            )}
          </>
        )}
        {!personal && <>
          <Button asChild variant="link" className="min-h-11">
            <Link prefetch={false} href={href({})}>{filterActive ? "清除筛选，返回赛事首页" : "赛事首页"}</Link>
          </Button>
          <GalleryAction href={`/competitions/${data.competitionId}`}>查看相关比赛</GalleryAction>
        </>}
      </nav>
    </div>
  );
}
