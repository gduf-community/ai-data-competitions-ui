import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { LazyFillImage } from "@/components/shared/lazy-fill-image";
import type { PublicProfile } from "@/lib/contracts/profiles";
import {
  getHallOfFameLevelHref,
  getHallOfFameLevelMeta,
  HALL_OF_FAME_MILESTONE_TYPE_LABELS,
  sanitizePublicPortraitSrc,
} from "@/lib/hall-of-fame";

export function HallOfFamePersonProfile({ profile }: { profile: PublicProfile }) {
  const entry = profile.hallOfFame;
  if (!entry.level) return null;
  const levelMeta = getHallOfFameLevelMeta(entry.level);
  const portrait = sanitizePublicPortraitSrc(entry.portraitUrl ?? entry.portraitThumbUrl ?? null);
  const displayName = entry.displayName?.trim() || entry.userName || profile.name;
  const identity = [
    entry.displayGrade,
    entry.displayCollege ?? profile.college,
    entry.displayMajor ?? profile.major,
  ].filter(Boolean).join(" · ");
  const inductionYear = entry.milestones?.find((item) => item.eventType === "inducted")?.eventYear
    ?? entry.inductionYear
    ?? null;

  return (
    <main className="min-h-screen bg-[#f4f6f6] text-[#17292f]">
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-12 lg:px-8">
        <Link
          href={getHallOfFameLevelHref(entry.level)}
          className="hall-of-fame-enter inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#40575c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102b3e]"
        >
          <ArrowLeft className="size-4" />
          返回{levelMeta.name}光荣榜
        </Link>

        <div className="mt-6 grid gap-8 md:grid-cols-[minmax(18rem,0.78fr)_minmax(0,1.22fr)] md:items-start">
          <div className="hall-of-fame-enter hall-of-fame-delay-1 relative aspect-[4/5] overflow-hidden bg-[#d9e2e4]">
            {portrait ? (
              <LazyFillImage
                src={portrait}
                alt={`${displayName} 名人堂展示照片`}
                sizes="(max-width: 768px) 100vw, 42vw"
                priority
                fetchPriority="high"
                fallbackText={displayName.charAt(0)}
              />
            ) : (
              <div className="flex size-full items-center justify-center text-7xl font-semibold text-[#45616a]">
                {displayName.charAt(0)}
              </div>
            )}
          </div>

          <div className="hall-of-fame-enter hall-of-fame-delay-2 min-w-0 md:pt-3">
            <p className="inline-flex min-h-8 items-center bg-[#102b3e] px-3 text-sm font-semibold text-white">
              {levelMeta.name}
            </p>
            <h1 className="mt-4 break-words text-5xl font-semibold tracking-[-0.045em] sm:text-7xl">
              {displayName}
            </h1>
            {entry.honorTitle ? (
              <p className="mt-4 break-words text-xl font-medium leading-8 text-[#31586d]">
                {entry.honorTitle}
              </p>
            ) : null}
            {entry.awardProject ? (
              <p className="mt-5 max-w-[38rem] break-words text-lg leading-8 text-[#30494f]">
                {entry.awardProject}
              </p>
            ) : null}
            {identity ? <p className="mt-4 text-base leading-7 text-[#5b6d71]">{identity}</p> : null}
            {inductionYear ? <p className="mt-2 text-[15px] text-[#5b6d71]">{inductionYear} 年入选名人堂</p> : null}
          </div>
        </div>

        {entry.bio ? (
          <section className="hall-of-fame-enter hall-of-fame-delay-3 mt-14 bg-[#dfe9ed] px-6 py-10 sm:px-10 md:py-14">
            <h2 className="text-base font-semibold text-[#31586d]">获奖感言</h2>
            <blockquote className="mt-4 max-w-[52rem] whitespace-pre-wrap text-2xl leading-[1.35] font-medium tracking-[-0.02em] text-[#183240] sm:text-4xl">
              “{entry.bio}”
            </blockquote>
          </section>
        ) : null}

        {entry.milestones?.length ? (
          <section className="hall-of-fame-enter hall-of-fame-delay-4 mt-12">
            <h2 className="text-2xl font-semibold">名人堂履历</h2>
            <ol className="mt-5 grid gap-3 md:grid-cols-2">
              {entry.milestones.map((milestone) => (
                <li key={milestone.id} className="bg-white px-5 py-5">
                  <p className="text-sm font-semibold text-[#31586d]">
                    {HALL_OF_FAME_MILESTONE_TYPE_LABELS[milestone.eventType]}
                    {milestone.eventType === "promoted"
                      ? `：${getHallOfFameLevelMeta(milestone.fromLevel!).name} → ${getHallOfFameLevelMeta(milestone.toLevel).name}`
                      : `：${getHallOfFameLevelMeta(milestone.toLevel).name}`}
                  </p>
                  <p className="mt-1 text-[15px] text-[#526266]">
                    成绩 {milestone.achievementYear} 年 · 事件 {milestone.eventYear} 年
                  </p>
                  <p className="mt-3 whitespace-pre-wrap text-base leading-7 text-[#263b40]">
                    {milestone.reason}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </section>
    </main>
  );
}
