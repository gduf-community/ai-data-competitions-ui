"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitQuestionCommand } from "@/lib/http-client";
import { toast } from "@/lib/i18n/toast";

export function AcceptAnswerButton({ answerId, questionId, competitionId }: {
  answerId: string; questionId: string; competitionId: string;
}) {
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  const router = useRouter();
  return <button type="button" disabled={pending} aria-busy={pending} className="text-xs text-muted-foreground hover:text-primary" onClick={() => {
    if (inFlight.current) return;
    inFlight.current = true;
    startTransition(async () => {
      try {
        await submitQuestionCommand({ operation: "accept", answerId, questionId, competitionId });
        router.push("?answerPage=1#answers");
        router.refresh();
        toast.success("已采纳该回答");
      } catch (error) { toast.error(error instanceof Error ? error.message : "操作失败，请重试。"); }
      finally { inFlight.current = false; }
    });
  }}>{pending ? "正在采纳…" : "采纳此回答"}</button>;
}
