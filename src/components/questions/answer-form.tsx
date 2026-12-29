"use client";

import { useState, useTransition, useRef } from "react";
import { toast } from "@/lib/i18n/toast";

import { submitQuestionCommand } from "@/lib/http-client";
import { usePortalSession } from "@/contexts/portal-session";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

interface AnswerFormProps {
  questionId: string;
  competitionId: string;
  onSuccess?: () => void;
  requireSession?: boolean;
  successHref?: string;
  showHeading?: boolean;
}

export function AnswerForm({
  questionId,
  competitionId,
  onSuccess,
  requireSession = false,
  successHref,
  showHeading = false,
}: AnswerFormProps) {
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const inFlight = useRef(false);
  const session = usePortalSession();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) {
      setError("回答不能为空");
      return;
    }

    setError("");
    if (inFlight.current) return;
    inFlight.current = true;
    startTransition(async () => {
      try {
        await submitQuestionCommand({
          operation: "answer",
          questionId,
          competitionId,
          body: trimmed,
        });
        if (successHref) router.push(successHref);
        router.refresh();
        setBody("");
        toast.success("回答已发布");
        onSuccess?.();
      } catch (err) {
        setError(err instanceof Error ? err.message : "提交失败，请重试。");
      } finally { inFlight.current = false; }
    });
  }

  if (session.user?.role === "teacher_user") return null;
  if (requireSession && !session.user) return <p className="text-sm text-muted-foreground">{session.status === "loading" ? "正在确认登录状态…" : <Link href="/sign-in">登录后可参与讨论</Link>}</p>;

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {showHeading ? <h2 className="mb-4 font-medium">写下你的回答</h2> : null}
      <Textarea
        disabled={isPending}
        aria-label="回答内容"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="写下你的回答（支持 Markdown）"
        rows={4}
        className="resize-none"
        required
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button loading={isPending} type="submit" disabled={isPending}>
        {isPending ? "提交中..." : "发布回答"}
      </Button>
    </form>
  );
}
