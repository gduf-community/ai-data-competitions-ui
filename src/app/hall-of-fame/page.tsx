import Link from "next/link";

import { HallOfFameWall } from "@/components/marketing/hall-of-fame-wall";
import { resolvePublicHallOfFamePortraitSrc } from "@/components/profile/hall-of-fame-milestone-list";
import { PortalFooter } from "@/components/marketing/portal-footer";
import { PortalNavbar } from "@/components/marketing/portal-navbar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  getHallOfFameLevelMeta,
  HALL_OF_FAME_LEVEL_ORDER,
  HALL_OF_FAME_MEMBER_STATUS_LABELS,
  isHallOfFameHierarchyEnabled,
} from "@/lib/hall-of-fame";
import {
  getHallOfFameEntries,
  getHallOfFameLevelDetail,
} from "@/lib/web-data";

export default async function HallOfFamePage() {
  const hierarchyEnabled = isHallOfFameHierarchyEnabled();

  if (hierarchyEnabled) {
    const levels = (await Promise.all(
      HALL_OF_FAME_LEVEL_ORDER.map((level) => getHallOfFameLevelDetail(level)),
    )).filter((level) => level !== null);

    return (
      <div className="min-h-svh bg-[#f3f5f5]">
        <PortalNavbar />
        <HallOfFameWall levels={levels} />
        <PortalFooter separated={false} />
      </div>
    );
  }

  const entries = await getHallOfFameEntries();

  return (
    <div className="min-h-svh bg-[#f3f5f5]">
      <PortalNavbar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="bg-[#e8ecef] px-5 py-7 sm:px-7">
          <h1 className="text-5xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-6xl">
            名人堂
          </h1>
          <p className="mt-3 text-base leading-7 text-slate-700">
            查看已公开的名人堂成员和竞赛信息。
          </p>
        </header>

        {entries.length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {entries.map((entry) => {
                const initial = entry.userName.charAt(0);
                const safeSrc =
                  resolvePublicHallOfFamePortraitSrc(entry) ?? undefined;
                return (
                  <Link
                    key={entry.id}
                    href={`/profile/${encodeURIComponent(entry.userId)}`}
                    className="group flex min-w-0 gap-4 bg-white p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                  >
                    <Avatar className="size-16 shrink-0 rounded-none">
                      <AvatarImage
                        src={safeSrc}
                        alt={`${entry.userName} 头像`}
                        className="object-cover"
                      />
                      <AvatarFallback className="rounded-none bg-[#dfe5e7] text-xl font-semibold text-slate-700">
                        {initial}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h2 className="break-words text-xl font-semibold text-slate-950">
                          {entry.userName}
                        </h2>
                        {entry.level ? (
                          <span className="text-sm font-medium text-slate-700">
                            {getHallOfFameLevelMeta(entry.level).name}
                          </span>
                        ) : null}
                        {entry.memberStatus ? (
                          <span className="text-sm text-slate-500">
                            {HALL_OF_FAME_MEMBER_STATUS_LABELS[entry.memberStatus]}
                          </span>
                        ) : null}
                      </div>
                      {entry.tag ? (
                        <p className="break-words text-sm text-slate-700">{entry.tag}</p>
                      ) : null}
                      {entry.bio ? (
                        <p className="break-words text-sm leading-6 text-slate-600">
                          {entry.bio}
                        </p>
                      ) : null}
                      <p className="text-sm text-slate-500">
                        {[entry.college, entry.inductionYear ? `入选 ${entry.inductionYear} 年` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </Link>
                );
              })}
          </div>
        ) : (
          <div className="mt-4 bg-[#e8ecef] px-6 py-10">
            <p className="text-sm text-slate-600">当前暂无公开名人堂成员</p>
          </div>
        )}
      </main>
      <PortalFooter separated={false} />
    </div>
  );
}
