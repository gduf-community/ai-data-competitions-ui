import Link from "next/link";
import { ArrowRight, Quote } from "lucide-react";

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

const LEVEL_THEME: Record<HallOfFameLevel, {
  section: string;
  title: string;
  body: string;
  panel: string;
  panelText: string;
  secondary: string;
  badge: string;
  layout: string;
}> = {
  1: {
    section: "bg-[#102b3e] text-[#f4f7f8]",
    title: "text-[#f8fafb]",
    body: "text-[#c9d8e2]",
    panel: "bg-[#183b52]",
    panelText: "text-[#f8fafb]",
    secondary: "text-[#b7ccd9]",
    badge: "bg-[#d8e7ef] text-[#102b3e]",
    layout: "grid gap-5 lg:grid-cols-2",
  },
  2: {
    section: "bg-[#dfe9ed] text-[#183240]",
    title: "text-[#132d3b]",
    body: "text-[#3f6070]",
    panel: "bg-[#f2f7f8]",
    panelText: "text-[#132d3b]",
    secondary: "text-[#536b77]",
    badge: "bg-[#31586d] text-white",
    layout: "grid gap-5 sm:grid-cols-2 lg:grid-cols-3",
  },
  3: {
    section: "bg-[#eef1ef] text-[#233336]",
    title: "text-[#1e3033]",
    body: "text-[#526266]",
    panel: "bg-[#dde4e2]",
    panelText: "text-[#1e3033]",
    secondary: "text-[#5f7073]",
    badge: "bg-[#3f5d60] text-white",
    layout: "grid gap-4 sm:grid-cols-2 xl:grid-cols-3",
  },
};

function initial(name: string) {
  return name.trim().charAt(0) || "誉";
}

function testimonialExcerpt(bio: string) {
  const compact = bio.replace(/\s+/g, " ").trim();
  if (compact.length <= 92) return compact;
  return `${compact.slice(0, 92).trimEnd()}…`;
}

function memberCardClass(level: HallOfFameLevel) {
  if (level === 1) return "grid md:grid-cols-[minmax(12rem,0.72fr)_minmax(0,1fr)]";
  if (level === 3) return "grid grid-cols-[6.5rem_minmax(0,1fr)]";
  return "";
}

export function HallOfFamePersonCard({
  member,
  level,
}: {
  member: PublicHallOfFameLevelMember;
  level: HallOfFameLevel;
}) {
  const theme = LEVEL_THEME[level];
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
      className={`group block min-w-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current ${theme.panel}`}
    >
      <article className={`min-w-0 ${memberCardClass(level)}`}>
        <div
          className={
            level === 1
              ? "relative aspect-[4/5] w-full overflow-hidden md:aspect-auto md:min-h-[25rem]"
              : level === 2
                ? "relative aspect-[4/5] overflow-hidden"
                : "relative aspect-[4/5] overflow-hidden"
          }
        >
          {portrait ? (
            <LazyFillImage
              src={portrait}
              alt={`${member.displayName} 名人堂展示照片`}
              sizes={level === 1 ? "(max-width: 1024px) 100vw, 30vw" : "(max-width: 640px) 100vw, 33vw"}
              fallbackText={initial(member.displayName)}
              fallbackClassName={`${theme.panel} ${theme.secondary} text-3xl font-semibold`}
              nearViewport
              className="transition-transform duration-500 group-hover:scale-[1.02]"
            />
          ) : (
            <div className={`flex size-full items-center justify-center text-5xl font-semibold ${theme.panel} ${theme.secondary}`}>
              {initial(member.displayName)}
            </div>
          )}
        </div>

        <div className={`flex min-w-0 flex-col p-4 sm:p-5 ${level === 1 ? "md:justify-center md:p-7" : ""}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex min-h-7 items-center px-2.5 text-[13px] font-semibold ${theme.badge}`}>
              {HALL_OF_FAME_LEVEL_CONFIG[level].name}
            </span>
            <span className={`text-[13px] ${theme.secondary}`}>
              {HALL_OF_FAME_MEMBER_STATUS_LABELS[member.memberStatus]}
            </span>
          </div>

          <h3 className={`mt-3 break-words text-2xl font-semibold tracking-[-0.025em] ${theme.panelText}`}>
            {member.displayName}
          </h3>
          {title ? (
            <p className={`mt-2 break-words text-base font-medium leading-6 ${theme.body}`}>
              {title}
            </p>
          ) : null}
          {project ? (
            <p className={`mt-3 break-words text-[15px] leading-6 ${theme.body}`}>
              {project}
            </p>
          ) : null}
          {quote ? (
            <blockquote className={`mt-4 border-l-2 border-current pl-3 text-sm leading-6 ${theme.body}`}>
              <Quote aria-hidden="true" className="mb-1 size-3.5 opacity-60" />
              {quote}
            </blockquote>
          ) : null}

          <span className={`mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold ${theme.panelText}`}>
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
  const featured = HALL_OF_FAME_LEVEL_ORDER.flatMap((level) =>
    (byLevel.get(level)?.members ?? []).filter((member) => member.portraitThumbUrl || member.portraitUrl),
  ).slice(0, 4);
  const total = levels.reduce((sum, level) => sum + level.counts.total, 0);

  return (
    <div className="min-h-screen bg-[#f4f6f6] text-[#17292f]">
      <section className="mx-auto grid max-w-7xl gap-10 px-4 pb-16 pt-10 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(22rem,0.82fr)] md:items-end md:pb-24 md:pt-16 lg:px-8">
        <div className="hall-of-fame-enter min-w-0">
          <h1 className="max-w-[9ch] text-6xl font-semibold tracking-[-0.045em] sm:text-7xl lg:text-[7rem]">
            名人堂
          </h1>
          <p className="mt-5 max-w-[34rem] text-lg leading-8 text-[#40575c]">
            看见学院竞赛者的名字、老师授予的称号与获奖感言，也看见每一份成绩背后的长期投入。
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <span className="inline-flex min-h-11 items-center bg-[#102b3e] px-4 text-sm font-semibold text-white">
              共 {total} 位公开成员
            </span>
            <nav data-ui aria-label="名人堂等级" className="flex flex-wrap gap-2">
              {HALL_OF_FAME_LEVEL_ORDER.map((level) => (
                <a
                  key={level}
                  href={`#${getHallOfFameLevelSlug(level)}`}
                  className="inline-flex min-h-11 items-center bg-[#dde6e8] px-4 text-sm font-semibold text-[#213b45] hover:bg-[#ccdadd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102b3e]"
                >
                  {HALL_OF_FAME_LEVEL_CONFIG[level].name}
                </a>
              ))}
            </nav>
          </div>
        </div>

        <div className="hall-of-fame-shutter hall-of-fame-delay-2 grid min-w-0 grid-cols-2 gap-2">
          {(featured.length ? featured : [null, null, null, null]).map((member, index) => {
            const portrait = member
              ? sanitizePublicPortraitSrc(member.portraitThumbUrl ?? member.portraitUrl ?? null)
              : null;
            return (
              <div
                key={member?.id ?? index}
                className={`relative overflow-hidden ${index === 0 || index === 3 ? "aspect-[4/5]" : "aspect-square"} bg-[#d9e2e4]`}
              >
                {portrait && member ? (
                  <LazyFillImage
                    src={portrait}
                    alt={`${member.displayName} 名人堂展示照片`}
                    sizes="(max-width: 768px) 46vw, 22vw"
                    priority={index === 0}
                    fetchPriority={index === 0 ? "high" : "auto"}
                    fallbackText={initial(member.displayName)}
                  />
                ) : (
                  <div className="flex size-full items-center justify-center bg-[#d8e1e3] text-[#45616a]">
                    <span className="text-sm font-medium">人物照片待展示</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {HALL_OF_FAME_LEVEL_ORDER.map((level) => {
        const detail = byLevel.get(level);
        const theme = LEVEL_THEME[level];
        return (
          <section
            key={level}
            id={getHallOfFameLevelSlug(level)}
            className={`scroll-mt-24 px-4 py-16 sm:px-6 md:py-24 lg:px-8 ${theme.section}`}
          >
            <div className="mx-auto max-w-7xl">
              <header className="hall-of-fame-enter grid gap-6 md:grid-cols-[minmax(13rem,0.55fr)_minmax(0,1fr)] md:items-end">
                <div>
                  <p className={`text-[15px] font-medium ${theme.secondary}`}>名人堂等级</p>
                  <h2 className={`mt-2 text-5xl font-semibold tracking-[-0.04em] sm:text-7xl ${theme.title}`}>
                    {detail?.name || HALL_OF_FAME_LEVEL_CONFIG[level].name}
                  </h2>
                </div>
                <div className="max-w-[44rem]">
                  <p className={`text-base leading-7 ${theme.body}`}>
                    {detail?.description || HALL_OF_FAME_LEVEL_CONFIG[level].description}
                  </p>
                  <p className={`mt-3 text-[15px] ${theme.secondary}`}>
                    {detail?.counts.total ?? 0} 位成员，其中现役 {detail?.counts.serving ?? 0} 位、荣誉 {detail?.counts.honorary ?? 0} 位
                  </p>
                </div>
              </header>

              {detail?.members.length ? (
                <div className={`hall-of-fame-enter hall-of-fame-delay-2 mt-10 ${theme.layout}`}>
                  {detail.members.map((member, cardIndex) => (
                    <div key={member.id} className={`hall-of-fame-enter hall-of-fame-delay-${Math.min(6, cardIndex + 3)} min-w-0`}>
                      <HallOfFamePersonCard member={member} level={level} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className={`hall-of-fame-enter hall-of-fame-delay-2 mt-10 px-5 py-14 sm:px-8 ${theme.panel}`}>
                  <p className={`text-base ${theme.body}`}>该等级暂未公布公开成员。</p>
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
