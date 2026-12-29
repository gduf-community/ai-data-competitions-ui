import Link from "next/link";

import { FadeInOnScroll } from "@/components/motion/fade-in-on-scroll";
import { Button } from "@/components/ui/button";
import type { AwardShowcaseRow } from "@/lib/contracts/profiles";
import type { PublicHallOfFameEntry } from "@/lib/contracts/profiles";

import { AwardWall } from "./award-wall";
import { HallOfFameCompact } from "./hall-of-fame-compact";

interface HonorShowcaseProps {
  awards: AwardShowcaseRow[];
  hallOfFameEntries: PublicHallOfFameEntry[];
}

export function HonorShowcase({
  awards,
  hallOfFameEntries,
}: HonorShowcaseProps) {
  const hasContent = awards.length > 0 || hallOfFameEntries.length > 0;

  return (
    <section id="honor-showcase" className="border-t-2 border-foreground">
      <div className="mb-6 flex flex-wrap items-center gap-2 border-b py-4">
        <h2 className="editorial-heading mr-auto">荣誉展示</h2>
        <Button size="sm" variant="ghost" asChild><Link href="/awards">历年荣誉</Link></Button>
        <Button size="sm" variant="ghost" asChild><Link href="/hall-of-fame">名人堂</Link></Button>
      </div>
      {hasContent ? (
        <div className="space-y-12">
          {awards.length > 0 && (
            <FadeInOnScroll direction="up" delay={0.1}>
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">奖状作品墙</h3>
                <AwardWall awards={awards} />
              </div>
            </FadeInOnScroll>
          )}
          <HallOfFameCompact entries={hallOfFameEntries} />
        </div>
      ) : <p className="editorial-meta">暂无公开的获奖记录或人物档案。</p>}
    </section>
  );
}
