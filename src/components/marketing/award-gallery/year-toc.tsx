"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface AwardYearTocItem {
  year: number;
  competitionCount: number;
}

export function AwardYearToc({ years }: { years: AwardYearTocItem[] }) {
  const [active, setActive] = useState(years[0]?.year ?? null);

  useEffect(() => {
    const sections = years
      .map(item => document.getElementById(`award-year-${item.year}`))
      .filter((element): element is HTMLElement => element !== null);
    if (!sections.length || typeof IntersectionObserver === "undefined") return;
    // Each callback reports only changed sections. Keep the first visible year
    // selected even when a lower section enters or we jump back to the top.
    const visible = new Set<Element>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      const current = sections.find(section => visible.has(section));
      if (current) setActive(Number(current.getAttribute("data-award-year")));
    }, { rootMargin: "-96px 0px 0px" });
    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, [years]);

  // Scroll without writing a location hash: a hash history entry makes the
  // browser restore "#award-year-…" after returning from a certificate page.
  function jumpTo(year: number) {
    setActive(year);
    const target = document.getElementById(`award-year-${year}`);
    if (!target) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }

  if (!years.length) return null;

  return (
    <Card asChild className="gap-0 p-2">
      <nav aria-label="获奖年份目录">
        <p className="px-3 py-2 text-xs font-medium tracking-wide text-muted-foreground">按年份浏览</p>
        <ul className="space-y-0.5">
          {years.map(({ year, competitionCount }) => {
            const isActive = year === active;
            return (
              <li key={year}>
                <Button
                  variant="ghost"
                  type="button"
                  aria-current={isActive ? "location" : undefined}
                  onClick={() => jumpTo(year)}
                  className={cn(
                    "w-full justify-between border-l-2 px-3",
                    isActive
                      ? "border-primary bg-primary/10 font-semibold text-primary dark:text-secondary-foreground"
                      : "border-transparent text-muted-foreground hover:border-primary/40 hover:bg-primary/5 hover:text-foreground",
                  )}
                >
                  <span className="tabular-nums">{year}年</span>
                  <span className="text-xs tabular-nums">{competitionCount}项</span>
                </Button>
              </li>
            );
          })}
        </ul>
      </nav>
    </Card>
  );
}
