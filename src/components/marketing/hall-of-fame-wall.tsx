import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, PageMain } from "@/components/shared/page-header";
import { StatsSummary } from "@/components/shared/stats-card";
import { Button } from "@/components/ui/button";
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
  const title = member.memberNumber?.trim();
  const project = member.awardProject?.trim();

  return (
    <Card className="group h-full min-w-0 border-border/60 p-0 motion-safe:transition-[border-color,translate] motion-safe:duration-200 hover:border-primary/45 motion-safe:pointer-fine:hover:-translate-y-0.5">
      <Link
        prefetch={false}
        href={`/hall-of-fame/people/${encodeURIComponent(member.userId)}`}
        aria-label={`查看${member.displayName}的名人堂人物档案`}
        className="flex h-full min-h-11 min-w-0 flex-col gap-3 rounded-lg p-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:p-4"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <Avatar className="size-12 shrink-0 sm:size-14">
            {portrait && (
              <AvatarImage src={portrait} alt="" loading="lazy" decoding="async" className="object-cover" />
            )}
            <AvatarFallback aria-hidden="true" className="bg-secondary text-base font-semibold text-secondary-foreground">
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

export function HallOfFameWall({ levels, search }: { search?: React.ReactNode; levels: PublicHallOfFameLevelDetail[] }) {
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
    <PageMain>
      <PageHeader
        className="hall-of-fame-enter mb-8 md:items-start"
        eyebrow="Hall of Fame"
        title="名人堂"
        description="查看竞赛优秀成员的代表获奖项目与感言。"
        actions={<StatsSummary title="名人堂成员统计" items={metrics} />}
      />
      {search}

      {totals.total === 0 ? (
        <EmptyState title="名人堂暂未公布公开成员。" description="成员公开后会按等级展示。" />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[10.75rem_minmax(0,1fr)] lg:gap-6">
          <Card asChild className="hall-of-fame-enter hall-of-fame-delay-1 p-2 lg:sticky lg:top-28">
            <nav aria-label="名人堂等级">
              <ul className="grid grid-cols-3 gap-1 lg:grid-cols-1">
                {HALL_OF_FAME_LEVEL_ORDER.map((level) => (
                  <li key={level} className="min-w-0">
                    <Button asChild variant="ghost" className="h-auto min-h-11 w-full flex-wrap gap-x-2 px-1.5 font-semibold lg:justify-between lg:px-3">
                      <a href={`#${getHallOfFameLevelSlug(level)}`}>
                        {HALL_OF_FAME_LEVEL_CONFIG[level].name}
                        <span className="text-xs font-medium tabular-nums">{byLevel.get(level)?.counts.total ?? 0} 人</span>
                      </a>
                    </Button>
                  </li>
                ))}
              </ul>
            </nav>
          </Card>

          <div className="min-w-0 space-y-4 sm:space-y-5">
            {HALL_OF_FAME_LEVEL_ORDER.map((level) => {
              const detail = byLevel.get(level);
              const slug = getHallOfFameLevelSlug(level);
              return (
                <Card asChild key={level} className="scroll-mt-4 gap-0 p-3.5 target:border-primary/50 sm:p-5">
                  <section
                    id={slug}
                    data-level={level}
                    aria-labelledby={`${slug}-title`}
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
                      <EmptyState title="该等级暂未公布公开成员。" />
                    )}
                  </section>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </PageMain>
  );
}
