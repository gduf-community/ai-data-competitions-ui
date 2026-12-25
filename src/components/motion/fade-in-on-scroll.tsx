"use client";

import { useRef, useSyncExternalStore } from "react";
import {
  motion,
  useInView,
  useReducedMotion,
} from "framer-motion";

import { cn } from "@/lib/utils";

const subscribeToCapability = () => () => {};
const readObserverSupport = () => typeof IntersectionObserver !== "undefined";
const readServerObserverSupport = () => null;
const unobservedRef = { current: null };

/** Framer's observer assumes IO exists; unsupported browsers show the final state. */
export function useInViewWithFallback(
  ref: Parameters<typeof useInView>[0],
  options: Parameters<typeof useInView>[1],
) {
  const supported = useSyncExternalStore<boolean | null>(
    subscribeToCapability, readObserverSupport, readServerObserverSupport,
  );
  const visible = useInView(supported === true ? ref : unobservedRef, options);
  return supported === false || visible;
}

type Direction = "up" | "down" | "left" | "right" | "none";

interface FadeInOnScrollProps {
  children: React.ReactNode;
  className?: string;
  direction?: Direction;
  delay?: number;
  duration?: number;
  distance?: number;
  once?: boolean;
}

function getInitial(direction: Direction, distance: number) {
  const map: Record<Direction, { opacity: number; x?: number; y?: number }> = {
    up: { opacity: 1, y: distance },
    down: { opacity: 1, y: -distance },
    left: { opacity: 1, x: distance },
    right: { opacity: 1, x: -distance },
    none: { opacity: 1 },
  };
  return map[direction];
}

export function FadeInOnScroll({
  children,
  className,
  direction = "up",
  delay = 0,
  duration = 0.6,
  distance = 24,
  once = true,
}: FadeInOnScrollProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInViewWithFallback(ref, { once, margin: "-60px 0px" });
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      ref={ref}
      className={cn("motion-reduce:transform-none!", className)}
      initial={getInitial(direction, distance)}
      animate={prefersReducedMotion || isInView ? { opacity: 1, x: 0, y: 0 } : undefined}
      transition={{ duration: prefersReducedMotion ? 0 : duration, delay: prefersReducedMotion ? 0 : delay, ease: [0.25, 0.1, 0.25, 1] }}
    >
      {children}
    </motion.div>
  );
}
