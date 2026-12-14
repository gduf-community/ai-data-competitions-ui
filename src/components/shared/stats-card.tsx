import type { ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface StatsCardProps {
  label: string;
  value: string;
  description?: string;
  icon?: ReactNode;
}

export function StatsCard({ label, value, description, icon }: StatsCardProps) {
  return (
    <Card className="border-border/60">
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {label}
        </CardTitle>
        {icon}
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="text-3xl font-semibold tracking-tight font-tabular">{value}</div>
        {description && <p className="text-sm leading-6 text-muted-foreground">{description}</p>}
      </CardContent>
    </Card>
  );
}

export function StatsSummary({ title, items }: {
  title: string;
  items: { label: string; value: ReactNode }[];
}) {
  return (
    <Card asChild className="w-full gap-3 p-5 sm:min-w-80">
      <aside aria-label={title}>
        <dl className="flex flex-wrap justify-between gap-4 sm:gap-6">
          {items.map(({ label, value }) => (
            <div key={label} className="flex min-w-0 flex-col-reverse gap-2">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="break-words text-3xl leading-none font-semibold text-primary tabular-nums sm:text-4xl dark:text-secondary-foreground">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </aside>
    </Card>
  );
}
