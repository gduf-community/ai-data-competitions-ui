"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function HallOfFameError({ reset }: { reset: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <Card className="gap-0 rounded-3xl p-6 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">名人堂数据暂时无法加载</h1>
        <p className="mt-3 text-base leading-7 text-muted-foreground">请稍后重新加载页面。</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            disabled={pending}
            onClick={() => startTransition(() => {
              router.refresh();
              reset();
            })}
            className="min-h-11 rounded-full"
          >
            {pending ? "正在加载…" : "重新加载"}
          </Button>
          <Button asChild variant="outline" className="min-h-11 rounded-full">
            <Link href="/hall-of-fame">返回名人堂总览</Link>
          </Button>
        </div>
      </Card>
    </main>
  );
}
