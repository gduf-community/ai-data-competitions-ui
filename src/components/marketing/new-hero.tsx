"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef } from "react";

import Glow from "@/components/ui/glow";
import { NewCta } from "./new-cta";
import { CompetitionCalendar } from "./competition-calendar";

const heroVars = {
  "--hero-mx": "50%",
  "--hero-my": "36%",
} as CSSProperties;

export function NewHero({ today }: { today: string }) {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    let rafId = 0;
    let pointer: { x: number; y: number } | null = null;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce), (pointer: coarse)");
    const pauseEffects = () => {
      const paused = document.visibilityState === "hidden" || reducedMotion.matches;
      section.dataset.effectsPaused = String(paused);
      if (paused) { cancelAnimationFrame(rafId); rafId = 0; }
    };
    pauseEffects();
    const updatePointer = (xPercent: number, yPercent: number) => {
      section.style.setProperty("--hero-mx", `${xPercent}%`);
      section.style.setProperty("--hero-my", `${yPercent}%`);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (section.dataset.effectsPaused === "true") return;
      pointer = { x: event.clientX, y: event.clientY };
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (!pointer) { updatePointer(50, 36); return; }
        const rect = section.getBoundingClientRect();
        updatePointer(((pointer.x - rect.left) / rect.width) * 100, ((pointer.y - rect.top) / rect.height) * 100);
      });
    };

    const handlePointerLeave = () => {
      cancelAnimationFrame(rafId);
      pointer = null;
      rafId = requestAnimationFrame(() => { rafId = 0; updatePointer(50, 36); });
    };

    section.addEventListener("pointermove", handlePointerMove);
    section.addEventListener("pointerleave", handlePointerLeave);
    document.addEventListener("visibilitychange", pauseEffects);
    reducedMotion.addEventListener("change", pauseEffects);

    return () => {
      cancelAnimationFrame(rafId);
      section.removeEventListener("pointermove", handlePointerMove);
      section.removeEventListener("pointerleave", handlePointerLeave);
      document.removeEventListener("visibilitychange", pauseEffects);
      reducedMotion.removeEventListener("change", pauseEffects);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      style={heroVars}
      className="hero-gradient-surface safe-nav-hero dark relative overflow-hidden pb-10 text-foreground md:pb-14"
    >
      <div className="hero-dot-matrix pointer-events-none absolute inset-0 opacity-60" />
      <div className="hero-scanline pointer-events-none absolute inset-0 opacity-35" />
      <div className="hero-band-drift pointer-events-none absolute inset-0 mix-blend-screen" />
      <div className="hero-orb-float pointer-events-none absolute -left-40 top-[-28%] h-[480px] w-[480px] rounded-full bg-primary/30 blur-3xl" />
      <div className="hero-orb-float-delayed pointer-events-none absolute -right-24 bottom-[-34%] h-[520px] w-[520px] rounded-full bg-indigo-400/25 blur-3xl" />
      <div className="hero-pointer-glow pointer-events-none absolute inset-0 transition-opacity duration-300" />
      <Glow variant="below" className="opacity-60" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 md:grid-cols-[minmax(0,1fr)_minmax(21rem,40%)] md:px-6 lg:gap-16">
        <div className="min-w-0">
          <p className="flex animate-appear items-center gap-3 text-sm font-medium tracking-widest text-blue-200">
            <span aria-hidden="true" className="h-px w-9 bg-current" />
            大数据与人工智能学院
          </p>
          <h1 className="mt-5 animate-appear text-[clamp(1.875rem,4.4vw,3.75rem)] leading-tight font-bold tracking-tight delay-100">
            竞赛综合服务中心
          </h1>
          <p className="mt-4 animate-appear text-base leading-7 text-blue-100 delay-200 md:text-lg">
            查找比赛、组建队伍，跟进报名与审核进度。
          </p>
          <NewCta />
        </div>
        <div className="min-w-0 animate-appear rounded-3xl border border-white/15 bg-white/[0.04] p-2 shadow-[0_30px_80px_rgba(4,10,32,0.55)] backdrop-blur-xl delay-300">
          <CompetitionCalendar today={today} />
        </div>
      </div>
    </section>
  );
}
