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

function initial(name: string) {
  return name.trim().charAt(0) || "誉";
}

export function HallOfFamePersonCard({
  member,
}: {
  member: PublicHallOfFameLevelMember;
}) {
  const portrait = sanitizePublicPortraitSrc(
    member.portraitThumbUrl ?? member.portraitUrl ?? null,
  );
  const title = member.honorTitle?.trim();
  const project = member.awardProject?.trim();

  return (
    <Card data-ui className="group h-full min-w-0 gap-0 overflow-hidden rounded-xl bg-background p-0 transition-colors hover:border-slate-400">
      <Link
        href={`/hall-of-fame/people/${encodeURIComponent(member.userId)}`}
        aria-label={`查看${member.displayName}的名人堂人物档案`}
        className="grid h-full min-w-0 grid-cols-[auto_minmax(0,1fr)] content-start items-start gap-x-2.5 gap-y-2.5 p-3.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-slate-900 sm:flex sm:gap-4 sm:p-4"
      >
        <Avatar className="size-14 shrink-0 border border-slate-200/80 bg-[#dfe5e7] sm:size-16">
          {portrait ? (
            <AvatarImage
              src={portrait}
              alt={`${member.displayName} 名人堂头像`}
              loading="lazy"
              decoding="async"
              className="object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]"
            />
          ) : null}
          <AvatarFallback className="bg-[#dfe5e7] text-lg font-semibold text-[#53666b]">
              {initial(member.displayName)}
          </AvatarFallback>
        </Avatar>

        <div className="contents sm:flex sm:min-w-0 sm:flex-1 sm:flex-col">
          <h3 className="min-w-0 self-center break-words text-base font-semibold text-slate-950 sm:self-auto">
            {member.displayName}
          </h3>
          {title ? (
            <p className="col-span-2 min-w-0 break-words text-sm font-medium leading-5 text-primary sm:mt-1">
              {title}
            </p>
          ) : null}
          {project ? (
            <p className="col-span-2 line-clamp-2 min-w-0 break-words text-[13px] sm:mt-1.5 leading-5 text-slate-600">
              {project}
            </p>
          ) : null}

          <div className="col-span-2 mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t pt-2 sm:border-0 sm:pt-3">
            <span className="text-[13px] text-slate-500">
              {HALL_OF_FAME_MEMBER_STATUS_LABELS[member.memberStatus]}
            </span>
            <span className="inline-flex min-h-8 items-center gap-1.5 text-[13px] font-medium text-slate-700">
              查看档案
              <ArrowRight className="size-3.5 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>
      </Link>
    </Card>
  );
}

export function HallOfFameWall({ levels }: { levels: PublicHallOfFameLevelDetail[] }) {
  const byLevel = new Map(levels.map((level) => [level.level, level]));
  const total = levels.reduce((sum, level) => sum + level.counts.total, 0);

  return (
    <div className="min-h-svh bg-[#f3f5f5] text-slate-950">
      <header className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="hall-of-fame-enter bg-[#e8ecef] px-5 py-7 sm:px-7">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div>
              <h1 className="max-w-[8ch] text-5xl font-semibold tracking-[-0.04em] sm:text-6xl">
                名人堂
              </h1>
              <p className="mt-3 max-w-[48ch] text-base leading-7 text-slate-700">
                按天骄、地英、人杰查看公开成员、老师授予称号与获奖项目。
              </p>
            </div>
            <dl className="grid grid-cols-4 gap-3 text-sm text-slate-600 lg:min-w-[21rem]">
              <div>
                <dt>公开成员</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">{total}</dd>
              </div>
              {HALL_OF_FAME_LEVEL_ORDER.map((level) => (
                <div key={level}>
                  <dt>{HALL_OF_FAME_LEVEL_CONFIG[level].name}</dt>
                  <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">
                    {byLevel.get(level)?.counts.total ?? 0}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <nav data-ui aria-label="名人堂等级" className="hall-of-fame-enter hall-of-fame-delay-1 mt-4 grid grid-cols-3 gap-2">
          {HALL_OF_FAME_LEVEL_ORDER.map((level) => (
            <a
              key={level}
              href={`#${getHallOfFameLevelSlug(level)}`}
              className="inline-flex min-h-11 items-center justify-center bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-[#e8ecef] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {HALL_OF_FAME_LEVEL_CONFIG[level].name}
            </a>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        {total === 0 && (
          <p className="py-8 text-base text-slate-600">名人堂暂未公布公开成员。</p>
        )}
        {HALL_OF_FAME_LEVEL_ORDER.map((level) => {
          const detail = byLevel.get(level);
          const meta = HALL_OF_FAME_LEVEL_CONFIG[level];
          return (
            <section
              key={level}
              id={getHallOfFameLevelSlug(level)}
              data-level={level}
              className="scroll-mt-24 py-10 sm:py-12"
            >
              <header className="hall-of-fame-enter mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-2 bg-[#e8ecef] px-4 py-4 sm:px-5">
                <h2 className="text-3xl font-semibold tracking-[-0.03em]">
                  {meta.name}
                </h2>
                <p className="text-sm text-slate-600">
                  共 {detail?.counts.total ?? 0} 人 · 现役 {detail?.counts.serving ?? 0} · 荣誉 {detail?.counts.honorary ?? 0}
                </p>
                <p className="w-full max-w-[52ch] text-sm leading-6 text-slate-600 md:ml-auto md:w-auto">
                  {meta.description}
                </p>
              </header>

              {detail?.members.length ? (
                <div className="hall-of-fame-enter hall-of-fame-delay-2 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                  {detail.members.map((member, cardIndex) => (
                    <div
                      key={member.id}
                      className={`hall-of-fame-enter hall-of-fame-delay-${Math.min(3, cardIndex + 1)} min-w-0`}
                    >
                      <HallOfFamePersonCard member={member} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="hall-of-fame-enter hall-of-fame-delay-2 bg-[#e8ecef] px-6 py-10">
                  <p className="text-base text-slate-600">该等级暂未公布公开成员。</p>
                </div>
              )}
            </section>
          );
        })}
      </main>
    </div>
  );
}
