"use client";

import { useRouter } from "next/navigation";
import { useTransition, type ReactElement } from "react";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

export function PageLoadError({ title, description, reset, children }: {
  title: string;
  description: string;
  reset: () => void;
  children?: ReactElement;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div role="alert" className="space-y-6">
      <PageHeader title={title} description={description} />
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          disabled={pending}
          loading={pending}
          onClick={() => startTransition(() => {
            router.refresh();
            reset();
          })}
          className="min-h-11"
        >
          {pending ? "正在加载…" : "重新加载"}
        </Button>
        {children && <Button asChild variant="outline" className="min-h-11">{children}</Button>}
      </div>
    </div>
  );
}
