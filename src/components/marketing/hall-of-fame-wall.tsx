import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import type {
  PublicHallOfFameLevelDetail,
  PublicHallOfFameLevelMember,
} from "@/lib/contracts/profiles";
import {
  getHallOfFameLevelSlug,
  HALL_OF_FAME_LEVEL_CONFIG,
  HALL_OF_FAME_LEVEL_ORDER,
  HALL_OF_FAME_MEMBER_STATUS_LABELS,
  sanitizePublicPortraitSrc,
} from "@/lib/hall-of-fame";

export function HallOfFamePersonCard({ member }: { member: PublicHallOfFameLevelMember }) {
  const portrait = sanitizePublicPortraitSrc(
    member.portraitThumbUrl ?? member.portraitUrl ?? null,
  );
  const title = member.honorTitle?.trim();
  const project = member.awardProject?.trim();

  return (
    <Card className="group h-full min-w-0 rounded-2xl border-border/80 bg-card p-0 motion-safe:transition-[border-color,translate] motion-safe:duration-200 hover:border-primary/45 motion-safe:pointer-fine:hover:-translate-y-0.5">
      <Link
        prefetch={false}
        href={`/hall-of-fame/people/${encodeURIComponent(member.userId)}`}
        aria-label={`查看${member.displayName}的名人堂人物档案`}
        className="flex h-full min-h-11 min-w-0 flex-col gap-3 rounded-2xl p-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:p-4"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <Avatar className="size-12 shrink-0 sm:size-14">
            {portrait && (
              <AvatarImage src={portrait} alt="" loading="lazy" decoding="async" className="object-cover" />
            )}
            <AvatarFallback aria-hidden="true" className="bg-[#f0ebe1] text-base font-semibold text-[#6a5142] dark:bg-secondary dark:text-secondary-foreground">
              {member.displayName.trim().charAt(0) || "誉"}
            </AvatarFallback>
          </Avatar>
          <h3 className="min-w-16 flex-1 break-words text-base leading-snug font-semibold">
            {member.displayName}
          </h3>
        </div>
        {(title || project) && (
          <div className="min-w-0 space-y-1">
            {title && <p className="break-words text-sm leading-6 font-medium text-primary dark:text-secondary-foreground">{title}</p>}
            {project && <p className="line-clamp-2 break-words text-sm leading-6 text-muted-foreground">{project}</p>}
          </div>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-1">
          <span className="text-[13px] font-medium text-muted-foreground">
            {HALL_OF_FAME_MEMBER_STATUS_LABELS[member.memberStatus]}
          </span>
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary dark:text-secondary-foreground">
            查看档案
            <ArrowRight aria-hidden="true" className="size-3.5 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
          </span>
        </div>
      </Link>
    </Card>
  );
}

export function HallOfFameWall({ levels }: { levels: PublicHallOfFameLevelDetail[] }) {
  const byLevel = new Map(levels.map((level) => [level.level, level]));
  const totals = levels.reduce(
    (sum, { counts }) => ({
      total: sum.total + counts.total,
      serving: sum.serving + counts.serving,
      honorary: sum.honorary + counts.honorary,
    }),
    { total: 0, serving: 0, honorary: 0 },
  );
  const metrics = [
    { label: "公开成员", value: totals.total },
    { label: "现役成员", value: totals.serving },
    { label: "荣誉成员", value: totals.honorary },
  ];

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-8 pb-14 sm:px-6 sm:pt-12 lg:px-8 lg:pt-16">
      <header className="mb-7 grid items-center gap-6 sm:mb-9 md:grid-cols-[minmax(0,1fr)_minmax(19rem,23rem)] md:gap-8">
        <div className="hall-of-fame-enter">
          <h1 className="text-4xl leading-none font-semibold tracking-tight sm:text-5xl lg:text-6xl">名人堂</h1>
          <p className="mt-4 max-w-[30em] text-base leading-7 text-muted-foreground sm:text-lg">
            查看竞赛优秀成员的代表获奖项目与感言。
          </p>
        </div>
        <Card className="hall-of-fame-enter hall-of-fame-delay-1 rounded-3xl border-[#e7dfd3] bg-[#fffdf9] px-4 py-5 sm:px-6 sm:py-6 dark:border-border dark:bg-card">
          <dl className="grid grid-cols-[1.15fr_1fr_1fr] items-end gap-2 sm:gap-4">
            {metrics.map(({ label, value }, index) => (
              <div key={label} className="flex min-w-0 flex-col-reverse gap-2">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className={index === 0
                  ? "break-words text-[2.65rem] leading-none font-semibold tracking-tight text-primary tabular-nums sm:text-5xl dark:text-secondary-foreground"
                  : "break-words text-2xl leading-none font-semibold tracking-tight tabular-nums sm:text-3xl"}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      </header>

      {totals.total === 0 ? (
        <p className="rounded-3xl border border-dashed border-border bg-card px-5 py-12 text-center text-base text-muted-foreground">
          名人堂暂未公布公开成员。
        </p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[10.75rem_minmax(0,1fr)] lg:gap-6">
          <nav aria-label="名人堂等级" className="hall-of-fame-enter hall-of-fame-delay-1 rounded-2xl border border-[#e7dfd3] bg-[#fffdf9] p-2 lg:sticky lg:top-28 lg:p-2.5 dark:border-border dark:bg-card">
            <ul className="grid grid-cols-3 gap-1 lg:grid-cols-1">
              {HALL_OF_FAME_LEVEL_ORDER.map((level) => (
                <li key={level} className="min-w-0">
                  <a
                    href={`#${getHallOfFameLevelSlug(level)}`}
                    className="flex min-h-11 flex-wrap items-center justify-center gap-x-2 rounded-xl px-1.5 py-2 font-semibold text-secondary-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:justify-between lg:px-3"
                  >
                    {HALL_OF_FAME_LEVEL_CONFIG[level].name}
                    <span className="text-xs font-medium whitespace-nowrap tabular-nums">{byLevel.get(level)?.counts.total ?? 0} 人</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0 space-y-4 sm:space-y-5">
            {HALL_OF_FAME_LEVEL_ORDER.map((level) => {
              const detail = byLevel.get(level);
              const slug = getHallOfFameLevelSlug(level);
              return (
                <section
                  key={level}
                  id={slug}
                  data-level={level}
                  aria-labelledby={`${slug}-title`}
                  className="scroll-mt-28 rounded-3xl border border-[#e7dfd3] bg-[#fffdf9] p-3.5 target:border-primary/50 sm:p-5 dark:border-border dark:bg-background"
                >
                  <header className="hall-of-fame-enter mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1 sm:mb-5">
                    <h2 id={`${slug}-title`} className="text-2xl font-semibold tracking-tight sm:text-3xl">
                      {HALL_OF_FAME_LEVEL_CONFIG[level].name}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      <strong className="mr-1 text-xl font-semibold text-primary tabular-nums dark:text-secondary-foreground">
                        {detail?.counts.total ?? 0}
                      </strong>
                      位公开成员
                    </p>
                  </header>
                  {detail?.members.length ? (
                    <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                      {detail.members.map((member, cardIndex) => (
                        <li
                          key={member.id}
                          className={`hall-of-fame-enter hall-of-fame-delay-${Math.min(3, cardIndex + 1)} min-w-0`}
                        >
                          <HallOfFamePersonCard member={member} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                      该等级暂未公布公开成员。
                    </p>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </main>
  );
}
