import type { ReactNode, Ref } from "react";

import { cn } from "@/lib/utils";

export function PageMain({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <main className={cn("mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-14 md:px-6 md:pt-12", className)}>
      {children}
    </main>
  );
}

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  headingRef?: Ref<HTMLHeadingElement>;
  description?: string;
  actions?: ReactNode;
  className?: string;
  /** 允许页面在结果被筛选移除等场景把焦点移回标题。 */
  titleRef?: Ref<HTMLHeadingElement>;
  titleTabIndex?: number;
  /** 页面可在移动端隐藏说明以压缩首屏高度。 */
  descriptionClassName?: string;
}

export function PageHeader({
  eyebrow,
  title,
  headingRef,
  description,
  actions,
  className,
  titleRef,
  titleTabIndex,
  descriptionClassName,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 border-b border-border/60 pb-6 md:flex-row md:items-end md:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-2">
        {eyebrow ? (
          <p className="text-xs font-semibold tracking-[0.24em] text-muted-foreground uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1
          ref={titleRef ?? headingRef}
          tabIndex={titleTabIndex ?? (headingRef ? -1 : undefined)}
          className="w-fit max-w-full break-words text-3xl font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary md:text-4xl"
        >
          {title}
        </h1>
        {description ? (
          <p className={cn("max-w-3xl text-sm leading-6 text-muted-foreground md:text-base", descriptionClassName)}>
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap items-center gap-3">{actions}</div> : null}
    </div>
  );
}
