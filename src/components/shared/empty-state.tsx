import type { ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <Card className="border-dashed">
      <CardContent className={description ? "flex min-h-48 flex-col items-center justify-center gap-3 text-center" : "text-center"}>
        <div className="space-y-2">
          <h3 className={description ? "text-lg font-semibold" : "text-sm text-muted-foreground"}>{title}</h3>
          {description && <p className="max-w-md text-sm leading-6 text-muted-foreground">{description}</p>}
        </div>
        {action}
      </CardContent>
    </Card>
  );
}
