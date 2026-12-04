import Link from "next/link";
import { AnswerCard } from "@/components/questions/answer-card";
import { AcceptAnswerButton } from "@/components/questions/accept-answer-button";
import type { AnswerWithAuthor } from "@/lib/contracts/questions";

export function QuestionDetailAnswers({ answers, questionId, competitionId, canAccept, commentCounts, answerPage }: {
  answers: AnswerWithAuthor[]; questionId: string; competitionId: string; canAccept: boolean;
  commentCounts: Record<string, number>; answerPage: number;
}) {
  if (!answers.length) return <p className="py-4 text-center text-sm text-muted-foreground">暂无回答</p>;
  return <div className="space-y-4">{answers.map(answer => (
    <div key={answer.id}>
      <AnswerCard {...answer} acceptAction={canAccept ? <AcceptAnswerButton answerId={answer.id} questionId={questionId} competitionId={competitionId} /> : null} />
      <Link prefetch={false} href={`?answerPage=${answerPage}&thread=${encodeURIComponent(answer.id)}#comments`} className="mt-2 inline-block text-sm text-primary hover:underline">
        查看评论（{commentCounts[answer.id] ?? 0}）
      </Link>
    </div>
  ))}</div>;
}
