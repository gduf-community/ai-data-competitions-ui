import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function SecurityDetailField({
  label, children, wide, valueClassName = "mt-1 font-medium",
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
  valueClassName?: string;
}) {
  return (
    <div className={cn("rounded-lg border border-border/60 p-3", wide && "md:col-span-2")}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={valueClassName}>{children}</p>
    </div>
  );
}
