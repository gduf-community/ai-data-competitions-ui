import { cn } from "@/lib/utils";

interface MarqueeProps {
  children: (duplicate: boolean) => React.ReactNode;
  className?: string;
  speed?: number;
  direction?: "left" | "right";
  pauseOnHover?: boolean;
}

export function Marquee({
  children,
  className,
  speed = 40,
  direction = "left",
  pauseOnHover = true,
}: MarqueeProps) {
  const animationDirection = direction === "left" ? "normal" : "reverse";

  return (
    <div
      data-pause-on-hover={pauseOnHover}
      className={cn("flex gap-4 overflow-hidden", className)}
    >
      {[0, 1].map((i) => (
        <div
          key={i}
          className={cn(
            "flex min-w-full shrink-0 justify-around gap-4 animate-marquee",
            i === 0 ? "motion-reduce:w-full motion-reduce:flex-wrap motion-reduce:justify-center" : "motion-reduce:hidden",
          )}
          style={{
            animationDuration: `${speed}s`,
            animationDirection,
          }}
          aria-hidden={i === 1}
        >
          {children(i === 1)}
        </div>
      ))}
    </div>
  );
}
