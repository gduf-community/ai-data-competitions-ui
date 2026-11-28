import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { LazyFillImage } from "@/components/shared/lazy-fill-image";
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
  type HallOfFameLevel,
} from "@/lib/hall-of-fame";

function initial(name: string) {
  return name.trim().charAt(0) || "誉";
}

function testimonialExcerpt(bio: string) {
  const compact = bio.replace(/\s+/g, " ").trim();
  if (compact.length <= 84) return compact;
  return `${compact.slice(0, 84).trimEnd()}…`;
}

function levelGridClass(level: HallOfFameLevel) {
  return level === 1
    ? "grid gap-4 lg:grid-cols-2"
    : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";
}

export function HallOfFamePersonCard({
  member,
  level,
}: {
  member: PublicHallOfFameLevelMember;
  level: HallOfFameLevel;
}) {
  const portrait = sanitizePublicPortraitSrc(
    member.portraitThumbUrl ?? member.portraitUrl ?? null,
  );
  const title = member.honorTitle?.trim();
  const project = member.awardProject?.trim();
  const quote = testimonialExcerpt(member.bio);

  return (
    <Link
      href={`/hall-of-fame/people/${encodeURIComponent(member.userId)}`}
      aria-label={`查看${member.displayName}的名人堂人物档案`}
      className="group block min-w-0 bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
    >
      <article
        className={
          level === 1
            ? "grid min-w-0 sm:grid-cols-[minmax(10rem,0.68fr)_minmax(0,1fr)]"
            : "min-w-0"
        }
      >
        <div
          className={
            level === 1
              ? "relative aspect-[4/5] w-full overflow-hidden bg-[#dfe5e7] sm:aspect-auto sm:min-h-[21rem]"
              : "relative aspect-[4/5] overflow-hidden bg-[#dfe5e7]"
          }
        >
          {portrait ? (
            <LazyFillImage
              src={portrait}
              alt={`${member.displayName} 名人堂展示照片`}
              sizes={level === 1 ? "(max-width: 1024px) 100vw, 30vw" : "(max-width: 640px) 100vw, 33vw"}
              fallbackText={initial(member.displayName)}
              fallbackClassName="bg-[#dfe5e7] text-3xl font-semibold text-[#53666b]"
              nearViewport
              className="transition-transform duration-500 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="flex size-full items-center justify-center bg-[#dfe5e7] text-5xl font-semibold text-[#53666b]">
              {initial(member.displayName)}
            </div>
          )}
        </div>

        <div className={`flex min-w-0 flex-col p-5 sm:p-6 ${level === 1 ? "sm:justify-center" : ""}`}>
          <p className="text-sm text-slate-600">
            {HALL_OF_FAME_MEMBER_STATUS_LABELS[member.memberStatus]}
          </p>

          <h3 className="mt-2 break-words text-2xl font-semibold tracking-[-0.025em] text-slate-950">
            {member.displayName}
          </h3>
          {title ? (
            <p className="mt-2 break-words text-base font-medium leading-6 text-slate-700">
              {title}
            </p>
          ) : null}
          {project ? (
            <p className="mt-2 break-words text-sm leading-6 text-slate-600">
              {project}
            </p>
          ) : null}
          {quote ? (
            <blockquote className="mt-4 border-l-4 border-slate-900 pl-4 text-sm leading-6 text-slate-700">
              {quote}
            </blockquote>
          ) : null}

          <span className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-950">
            查看人物档案
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </span>
        </div>
      </article>
    </Link>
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
        {HALL_OF_FAME_LEVEL_ORDER.map((level) => {
          const detail = byLevel.get(level);
          return (
            <section
              key={level}
              id={getHallOfFameLevelSlug(level)}
              className="scroll-mt-24 py-12 sm:py-16"
            >
              <header className="hall-of-fame-enter grid gap-4 md:grid-cols-[12rem_minmax(0,1fr)] md:items-end">
                <h2 className="text-4xl font-semibold tracking-[-0.035em] sm:text-5xl">
                  {detail?.name || HALL_OF_FAME_LEVEL_CONFIG[level].name}
                </h2>
                <div>
                  <p className="max-w-[52ch] text-base leading-7 text-slate-700">
                    {detail?.description || HALL_OF_FAME_LEVEL_CONFIG[level].description}
                  </p>
                  <p className="mt-2 text-sm text-slate-600">
                    共 {detail?.counts.total ?? 0} 位成员，现役 {detail?.counts.serving ?? 0} 位，荣誉 {detail?.counts.honorary ?? 0} 位
                  </p>
                </div>
              </header>

              {detail?.members.length ? (
                <div className={`hall-of-fame-enter hall-of-fame-delay-2 mt-8 ${levelGridClass(level)}`}>
                  {detail.members.map((member, cardIndex) => (
                    <div
                      key={member.id}
                      className={`hall-of-fame-enter hall-of-fame-delay-${Math.min(3, cardIndex + 1)} min-w-0`}
                    >
                      <HallOfFamePersonCard member={member} level={level} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="hall-of-fame-enter hall-of-fame-delay-2 mt-8 bg-[#e8ecef] px-6 py-10">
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
