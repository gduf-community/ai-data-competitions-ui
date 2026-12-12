import { honorSearch, type HonorParams } from "@/components/marketing/award-gallery/search";
import Link from "next/link";

import { HallOfFameWall } from "@/components/marketing/hall-of-fame-wall";
import { resolvePublicHallOfFamePortraitSrc } from "@/components/profile/hall-of-fame-milestone-list";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  getHallOfFameLevelMeta,
  HALL_OF_FAME_LEVEL_ORDER,
  HALL_OF_FAME_MEMBER_STATUS_LABELS,
  isHallOfFameHierarchyEnabled,
} from "@/lib/hall-of-fame";
import { getHallOfFameEntries, getHallOfFameLevelDetail } from "@/lib/web-data";

export default async function HallOfFamePage({ searchParams }: { searchParams: Promise<HonorParams> }) {
  const search = await honorSearch(await searchParams, { hall: true });
  if (search.active) return <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">
    <h1 className="mb-6 text-3xl font-semibold">名人堂搜索</h1>{search.panel}
  </main>;
  if (isHallOfFameHierarchyEnabled()) {
    const levels = await Promise.all(HALL_OF_FAME_LEVEL_ORDER.map(getHallOfFameLevelDetail));
    return <HallOfFameWall search={search.panel} levels={levels.filter((level) => level !== null)} />;
  }

  const entries = await getHallOfFameEntries();

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-8 pb-14 sm:px-6 sm:pt-12 lg:px-8 lg:pt-16">
      <header className="mb-7 sm:mb-9">
        <h1 className="text-4xl leading-none font-semibold tracking-tight sm:text-5xl lg:text-6xl">名人堂</h1>
        <p className="mt-4 max-w-[30em] text-base leading-7 text-muted-foreground sm:text-lg">
          认识在竞赛中取得出色成绩的同学，了解他们的获奖经历。
        </p>
      </header>
      {search.panel}
      {entries.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {entries.map((entry) => {
            const portrait = resolvePublicHallOfFamePortraitSrc(entry);
            const details = [entry.college, entry.inductionYear ? `入选 ${entry.inductionYear} 年` : null]
              .filter(Boolean)
              .join(" · ");

            return (
              <li key={entry.id} className="min-w-0">
                <Link
                  prefetch={false}
                  href={`/profile/${encodeURIComponent(entry.userId)}`}
                  className="flex h-full min-w-0 gap-3 rounded-2xl border border-border bg-card p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary motion-safe:transition-colors hover:border-primary/45 sm:p-5"
                >
                  <Avatar className="size-12 shrink-0 sm:size-14">
                    {portrait && <AvatarImage src={portrait} alt="" loading="lazy" className="object-cover" />}
                    <AvatarFallback aria-hidden="true" className="bg-secondary font-semibold text-secondary-foreground">
                      {entry.userName.trim().charAt(0) || "誉"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h2 className="break-words text-lg font-semibold">{entry.userName}</h2>
                      {entry.level && (
                        <span className="text-sm font-medium text-primary dark:text-secondary-foreground">
                          {getHallOfFameLevelMeta(entry.level).name}
                        </span>
                      )}
                      {entry.memberStatus && (
                        <span className="text-sm text-muted-foreground">
                          {HALL_OF_FAME_MEMBER_STATUS_LABELS[entry.memberStatus]}
                        </span>
                      )}
                    </div>
                    {entry.tag && <p className="break-words text-sm">{entry.tag}</p>}
                    {entry.bio && <p className="break-words text-sm leading-6 text-muted-foreground">{entry.bio}</p>}
                    {details && <p className="break-words text-sm text-muted-foreground">{details}</p>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-3xl border border-dashed border-border bg-card px-5 py-12 text-center text-base text-muted-foreground">
          当前暂无公开名人堂成员
        </p>
      )}
    </main>
  );
}
