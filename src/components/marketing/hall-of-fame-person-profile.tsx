import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { LazyFillImage } from "@/components/shared/lazy-fill-image";
import { Card, CardContent } from "@/components/ui/card";
import type { PublicProfile } from "@/lib/contracts/profiles";
import {
  getHallOfFameLevelHref,
  getHallOfFameLevelMeta,
  HALL_OF_FAME_MEMBER_STATUS_LABELS,
  HALL_OF_FAME_MILESTONE_TYPE_LABELS,
  sanitizePublicPortraitSrc,
} from "@/lib/hall-of-fame";

export function HallOfFamePersonProfile({ profile }: { profile: PublicProfile }) {
  const entry = profile.hallOfFame;
  if (!entry.level) return null;
  const levelMeta = getHallOfFameLevelMeta(entry.level);
  const memberStatusLabel = entry.memberStatus
    ? HALL_OF_FAME_MEMBER_STATUS_LABELS[entry.memberStatus]
    : null;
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
    <main className="min-h-svh bg-[#f3f5f5] text-slate-950">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 md:py-10 lg:px-8">
        <Link
          href={getHallOfFameLevelHref(entry.level)}
          className="hall-of-fame-enter inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <ArrowLeft className="size-4" />
          返回{levelMeta.name}光荣榜
        </Link>

        <Card className="mt-5 gap-0 overflow-hidden rounded-xl border-0 bg-background p-0">
          <article className="grid md:grid-cols-[18rem_minmax(0,1fr)]">
            <div className="hall-of-fame-enter hall-of-fame-delay-1 relative aspect-[4/3] overflow-hidden bg-[#dfe5e7] md:aspect-auto md:min-h-[26rem]">
              {portrait ? (
                <LazyFillImage
                  src={portrait}
                  alt={`${displayName} 名人堂展示照片`}
                  sizes="(max-width: 768px) 100vw, 36vw"
                  priority
                  fetchPriority="high"
                  fallbackText={displayName.charAt(0)}
                  fallbackClassName="bg-[#dfe5e7] text-[#53666b]"
                />
              ) : (
                <div className="flex size-full items-center justify-center bg-[#dfe5e7] text-7xl font-semibold text-[#53666b]">
                  {displayName.charAt(0)}
                </div>
              )}
            </div>

            <div className="hall-of-fame-enter hall-of-fame-delay-2 min-w-0 px-5 py-7 sm:px-8">
              <h1 className="break-words text-4xl font-semibold tracking-[-0.04em] sm:text-7xl lg:text-[7rem]">
                {displayName}
              </h1>
              <p className="mt-3 text-base font-medium text-slate-700">
                {[levelMeta.name, memberStatusLabel].filter(Boolean).join(" · ")}
              </p>
              {entry.honorTitle ? (
                <p className="mt-4 break-words text-xl font-medium leading-8 text-primary">
                  {entry.honorTitle}
                </p>
              ) : null}
              {identity ? <p className="mt-5 text-sm leading-6 text-slate-500">{identity}</p> : null}
              {inductionYear ? <p className="mt-1 text-sm text-slate-500">{inductionYear} 年入选名人堂</p> : null}
            </div>
          </article>
        </Card>

        {entry.awardProject ? (
          <Card data-ui className="hall-of-fame-enter hall-of-fame-delay-2 mt-4 gap-0 rounded-xl bg-background p-0">
            <CardContent className="px-5 py-6 sm:px-8">
              <h2 className="text-lg font-semibold">代表获奖项目</h2>
              <p className="mt-3 break-words text-base leading-7 text-slate-700">
                {entry.awardProject}
              </p>
            </CardContent>
          </Card>
        ) : null}

        {entry.bio ? (
          <Card data-ui className="hall-of-fame-enter hall-of-fame-delay-2 mt-4 gap-0 rounded-xl bg-muted/30 p-0">
            <CardContent className="px-5 py-7 sm:px-8">
              <h2 className="text-lg font-semibold">获奖感言</h2>
              <blockquote className="mt-3 max-w-[62ch] whitespace-pre-wrap text-xl leading-8 text-slate-700 sm:text-2xl sm:leading-9">
                {entry.bio}
              </blockquote>
            </CardContent>
          </Card>
        ) : null}

        {entry.milestones?.length ? (
          <section className="mt-8">
            <h2 className="hall-of-fame-enter hall-of-fame-delay-1 text-2xl font-semibold">名人堂履历</h2>
            <ol className="hall-of-fame-enter hall-of-fame-delay-2 mt-4 grid gap-3 md:grid-cols-2">
              {entry.milestones.map((milestone) => (
                <li key={milestone.id}>
                  <Card data-ui className="h-full gap-0 rounded-xl bg-background p-0">
                    <CardContent className="px-5 py-5">
                      <p className="text-sm font-semibold text-slate-800">
                        {HALL_OF_FAME_MILESTONE_TYPE_LABELS[milestone.eventType]}
                        {milestone.eventType === "promoted"
                          ? `：${getHallOfFameLevelMeta(milestone.fromLevel!).name} → ${getHallOfFameLevelMeta(milestone.toLevel).name}`
                          : `：${getHallOfFameLevelMeta(milestone.toLevel).name}`}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        成绩 {milestone.achievementYear} 年 · 事件 {milestone.eventYear} 年
                      </p>
                      <p className="mt-3 whitespace-pre-wrap text-base leading-7 text-slate-700">
                        {milestone.reason}
                      </p>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    </main>
  );
}
