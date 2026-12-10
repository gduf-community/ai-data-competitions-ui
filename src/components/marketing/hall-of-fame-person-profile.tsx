import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-14 sm:px-6 sm:pt-9">
      <Link
        href={getHallOfFameLevelHref(entry.level)}
        className="hall-of-fame-enter inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-secondary-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        返回{levelMeta.name}光荣榜
      </Link>

      <Card className="hall-of-fame-enter hall-of-fame-delay-1 mt-4 rounded-3xl border-[#e7dfd3] bg-[#fffdf9] p-5 sm:p-8 dark:border-border dark:bg-card">
        <div className="flex flex-wrap items-start gap-4 sm:items-center sm:gap-7">
          <Avatar className="size-20 shrink-0 sm:size-28">
            {portrait && <AvatarImage src={portrait} alt="" className="object-cover" />}
            <AvatarFallback aria-hidden="true" className="bg-[#f0ebe1] text-3xl font-semibold text-[#6a5142] dark:bg-secondary dark:text-secondary-foreground">
              {displayName.charAt(0) || "誉"}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-[1_1_12rem]">
            <h1 className="break-words text-3xl leading-tight font-semibold tracking-tight sm:text-5xl">
              {displayName}
            </h1>
            <p className="mt-2 text-sm font-medium text-muted-foreground">
              {[levelMeta.name, memberStatusLabel].filter(Boolean).join(" · ")}
            </p>
            {entry.honorTitle && (
              <p className="mt-3 break-words text-lg font-medium text-primary dark:text-secondary-foreground">
                {entry.honorTitle}
              </p>
            )}
            {identity && <p className="mt-3 break-words text-sm leading-6 text-muted-foreground">{identity}</p>}
          </div>
          {inductionYear && (
            <dl className="flex min-w-0 flex-col-reverse gap-1 rounded-2xl bg-[#f6f1e8] px-4 py-3 dark:bg-secondary">
              <dt className="text-sm text-muted-foreground">入选年份</dt>
              <dd className="text-2xl font-semibold text-primary tabular-nums dark:text-secondary-foreground">{inductionYear}</dd>
            </dl>
          )}
        </div>
      </Card>

      {entry.awardProject && (
        <Card className="hall-of-fame-enter hall-of-fame-delay-2 mt-4 gap-0 rounded-3xl bg-card p-0">
          <CardContent className="px-5 py-6 sm:px-8">
            <h2 className="text-lg font-semibold tracking-tight">代表获奖项目</h2>
            <p className="mt-2 break-words text-base leading-7">{entry.awardProject}</p>
          </CardContent>
        </Card>
      )}

      {entry.bio && (
        <Card className="hall-of-fame-enter hall-of-fame-delay-2 mt-4 gap-0 rounded-3xl border-[#e7dfd3] bg-[#fffdf9] p-0 dark:border-border dark:bg-card">
          <CardContent className="px-5 py-6 sm:px-8">
            <h2 className="text-lg font-semibold tracking-tight">获奖感言</h2>
            <blockquote className="mt-3 max-w-[60ch] whitespace-pre-wrap break-words text-lg leading-8 sm:text-xl">
              {entry.bio}
            </blockquote>
          </CardContent>
        </Card>
      )}

      {entry.milestones?.length ? (
        <section className="mt-8">
          <h2 className="hall-of-fame-enter text-2xl font-semibold tracking-tight">名人堂履历</h2>
          <ol className="hall-of-fame-enter hall-of-fame-delay-2 mt-4 grid gap-3 md:grid-cols-2">
            {entry.milestones.map((milestone) => (
              <li key={milestone.id} className="min-w-0">
                <Card className="h-full gap-0 rounded-2xl bg-card p-0">
                  <CardContent className="px-5 py-5">
                    <p className="text-sm font-semibold">
                      {HALL_OF_FAME_MILESTONE_TYPE_LABELS[milestone.eventType]}
                      {milestone.eventType === "promoted"
                        ? `：${getHallOfFameLevelMeta(milestone.fromLevel!).name} → ${getHallOfFameLevelMeta(milestone.toLevel).name}`
                        : `：${getHallOfFameLevelMeta(milestone.toLevel).name}`}
                    </p>
                    <p className="mt-1 text-sm tabular-nums text-muted-foreground">
                      成绩 {milestone.achievementYear} 年 · 事件 {milestone.eventYear} 年
                    </p>
                    <p className="mt-3 whitespace-pre-wrap break-words text-base leading-7">
                      {milestone.reason}
                    </p>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </main>
  );
}
