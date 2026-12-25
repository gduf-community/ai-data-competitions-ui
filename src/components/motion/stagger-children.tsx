"use client";

import React, { useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";

import { useInViewWithFallback } from "@/components/motion/fade-in-on-scroll";

import { cn } from "@/lib/utils";

interface StaggerChildrenProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
  duration?: number;
  once?: boolean;
}

const containerVariants = (staggerDelay: number) => ({
  hidden: {},
  visible: {
    transition: {
      staggerChildren: staggerDelay,
    },
  },
});

const itemVariants = (duration: number) => ({
  hidden: { opacity: 1, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration, ease: [0.25, 0.1, 0.25, 1] as const },
  },
});

export function StaggerChildren({
  children,
  className,
  staggerDelay = 0.1,
  duration = 0.5,
  once = true,
}: StaggerChildrenProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInViewWithFallback(ref, { once, margin: "-60px 0px" });
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      ref={ref}
      className={cn(className)}
      // Keep the server/client tree identical; the preference is unknown in SSR.
      variants={containerVariants(prefersReducedMotion ? 0 : staggerDelay)}
      initial="hidden"
      animate={prefersReducedMotion || isInView ? "visible" : "hidden"}
    >
      {React.Children.map(children, (child) => {
        if (!React.isValidElement(child)) return child;
        return (
          <motion.div className="motion-reduce:transform-none!" variants={itemVariants(prefersReducedMotion ? 0 : duration)}>{child}</motion.div>
        );
      })}
    </motion.div>
  );
}
