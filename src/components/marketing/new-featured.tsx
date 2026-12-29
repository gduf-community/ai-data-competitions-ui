import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import { CompetitionStatusBadge } from "@/components/competitions/competition-status-badge";
import { HomepageNotices } from "@/components/notifications/homepage-notices";
import { Button } from "@/components/ui/button";
import { formatCompetitionDateTime } from "@/lib/competition-date";
import { isCompetitionRegistrationAvailable } from "@/lib/competition-status";
import type { PublicCompetitionSummary } from "@/lib/contracts/public-portal";

export function NewFeatured({ competitions }: { competitions: PublicCompetitionSummary[] }) {
  return (
    <div className="editorial-grid pb-12">
      <section id="featured-competitions" className="col-span-full border-t-2 border-foreground lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b py-4">
          <h2 className="editorial-heading">重点赛事</h2>
          <Button variant="ghost" size="sm" className="text-primary" asChild>
            <Link href="/competitions">全部比赛 <ArrowRight /></Link>
          </Button>
        </div>
        {competitions.length ? (
          <ul className="divide-y">
            {competitions.map((item, index) => {
              const open = isCompetitionRegistrationAvailable(item.status);
              const date = open ? item.registrationEndAt : item.status === "upcoming" ? item.registrationStartAt : item.eventStartAt;
              return (
                <li key={item.id}>
                  <Link href={`/competitions/${item.id}`}
                    className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 py-5 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]">
                    <span aria-hidden="true" className="row-span-2 pt-1 font-mono text-sm text-primary">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="text-balance font-semibold leading-7 group-hover:text-primary sm:text-lg">{item.title}</span>
                    <span className="col-start-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                      <span>{item.category}</span>
                      <span>{item.registrationMode === "team" ? "团队报名" : "个人报名"}</span>
                    </span>
                    <span className="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:flex-col sm:items-end">
                      <CompetitionStatusBadge status={item.status} />
                      <span className="editorial-meta">
                        {open ? "报名截止" : item.status === "upcoming" ? "报名开始" : "比赛开始"} {formatCompetitionDateTime(date) ?? "待公布"}
                      </span>
                    </span>
                    <ArrowUpRight className="col-start-3 row-start-1 mt-1 size-4 text-muted-foreground group-hover:text-primary sm:col-start-4" />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <p className="editorial-meta py-8">暂无重点赛事，可查看全部比赛。</p>}
      </section>
      <section className="col-span-full border-t-2 border-foreground lg:col-span-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b py-4">
          <h2 className="editorial-heading">通知公告</h2>
          <Button variant="ghost" size="sm" className="text-primary" asChild>
            <Link href="/notifications">全部通知 <ArrowRight /></Link>
          </Button>
        </div>
        <HomepageNotices />
      </section>
    </div>
  );
}
