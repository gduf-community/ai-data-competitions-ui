"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { useJSONResource } from "@/hooks/use-json-resource";
import { cn } from "@/lib/utils";

const kinds = {
  registrationStartAt: { label: "报名开始", color: "bg-emerald-300" },
  registrationEndAt: { label: "报名截止", color: "bg-amber-300" },
  eventStartAt: { label: "比赛开始", color: "bg-sky-300" },
  eventEndAt: { label: "比赛结束", color: "bg-violet-300" },
};
const calendar = z.object({
  events: z.array(z.object({
    id: z.string(), title: z.string(), at: z.iso.datetime(),
    kind: z.enum(["registrationStartAt", "registrationEndAt", "eventStartAt", "eventEndAt"]),
  })),
});
const localTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function parseMonth(payload: unknown) {
  const { events } = calendar.parse(payload);
  return events.map(event => {
    const parts = localTime.formatToParts(new Date(event.at));
    const part = (type: string) => parts.find(p => p.type === type)!.value;
    return { ...event, day: Number(part("day")), time: part("hour") + ":" + part("minute") };
  });
}

export function CompetitionCalendar({ today }: { today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [picked, setPicked] = useState<number | null>(null);
  const { data, error, loading, reload } = useJSONResource("/api/competitions/calendar?month=" + month, parseMonth);
  const [year, number] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const dayCount = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const current = today.startsWith(month) ? Number(today.slice(-2)) : null;
  const days = Array.from({ length: dayCount }, (_, i) => i + 1);
  const selected = picked ?? data?.find(event => event.day >= (current ?? 1))?.day ?? data?.[0]?.day ?? current ?? 1;
  const agenda = data?.filter(event => event.day === selected) ?? [];

  function moveMonth(offset: number) {
    setMonth(new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7));
    setPicked(null);
  }

  return (
    <section aria-label="赛程日历" className="min-w-0 rounded-2xl border border-white/10 bg-black/25 px-2 py-3 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="flex flex-wrap items-baseline gap-x-3 text-sm font-semibold tabular-nums sm:text-lg">
          <span aria-live="polite">{year} 年 {number} 月</span>
          <span className="hidden text-xs font-normal tracking-widest text-blue-200 min-[380px]:inline md:hidden lg:inline">赛程日历</span>
        </h2>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => { setMonth(today.slice(0, 7)); setPicked(Number(today.slice(-2))); }}>今天</Button>
          <Button size="icon" variant="ghost" aria-label="上个月" disabled={month === "1900-01"} onClick={() => moveMonth(-1)}><ChevronLeft /></Button>
          <Button size="icon" variant="ghost" aria-label="下个月" disabled={month === "2199-12"} onClick={() => moveMonth(1)}><ChevronRight /></Button>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-7 justify-items-center gap-y-1.5 text-center tabular-nums">
        {Array.from("一二三四五六日", day => <span key={day} className="py-1 text-xs text-blue-200">{day}</span>)}
        {days.map(day => {
          const events = data?.filter(event => event.day === day) ?? [];
          const markers = [...new Set(events.map(event => event.kind))];
          return (
            <Button key={day} size="icon" variant={day === selected ? "default" : "ghost"}
              style={day === 1 ? { gridColumnStart: (first.getUTCDay() + 6) % 7 + 1 } : undefined}
              className={cn("relative w-full max-w-11 rounded-lg pb-1", current === day && "ring-1 ring-inset ring-blue-200")}
              aria-pressed={day === selected} aria-current={current === day ? "date" : undefined}
              aria-label={`${number}月${day}日` + (events.length ? `，${events.length} 项赛程` : "")}
              onClick={() => setPicked(day)}>
              {day}
              <span className="absolute bottom-1 flex gap-0.5" aria-hidden="true">
                {markers.map(kind => <span key={kind} className={cn("size-1 rounded-full", kinds[kind].color)} />)}
              </span>
            </Button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-1 text-[11px] text-blue-100 sm:text-xs">
        {Object.values(kinds).map(({ label, color }) => (
          <span key={label} className="inline-flex items-center gap-1"><span className={cn("size-1.5 rounded-full", color)} />{label}</span>
        ))}
      </div>
      <div className="mt-4 min-h-16 border-t border-white/15 pt-3 text-sm" aria-live="polite">
        {loading ? <LoadingStatus>正在加载赛程…</LoadingStatus> : error ? (
          <p>赛程暂时无法加载。<Button size="sm" variant="outline" onClick={reload}>重试</Button></p>
        ) : agenda.length ? (
          <ul key={month + selected} className="max-h-32 divide-y divide-white/10 overflow-y-auto">
            {agenda.map(event => (
              <li key={event.id + event.kind}>
                <Link href={`/competitions/${encodeURIComponent(event.id)}`} className="group flex items-center justify-between gap-3 py-1 focus-visible:outline-offset-[-2px]">
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-xs text-blue-100 tabular-nums">
                      <span className={cn("size-1.5 rounded-full", kinds[event.kind].color)} />
                      {number} 月 {selected} 日 {event.time} · {kinds[event.kind].label}
                    </span>
                    <span className="mt-1 block wrap-anywhere font-medium group-hover:underline">{event.title}</span>
                  </span>
                  <ArrowUpRight className="size-4 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="pt-3 text-blue-100">{number} 月 {selected} 日暂无赛程</p>}
      </div>
    </section>
  );
}
