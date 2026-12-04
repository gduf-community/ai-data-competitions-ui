import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { notFound } from "next/navigation";

import { PortalFooter } from "@/components/marketing/portal-footer";
import { PortalNavbar } from "@/components/marketing/portal-navbar";
import { Section } from "@/components/marketing/section";
import { AnswerForm } from "@/components/questions/answer-form";
import { QuestionDetail } from "@/components/questions/question-detail";
import { QuestionModerationBar } from "@/components/questions/question-moderation-bar";
import { Card, CardContent } from "@/components/ui/card";
import { getPublicCompetition as getCompetitionById, getQuestionDetail } from "@/lib/web-data";
import { CommentTree } from "@/components/questions/comment-tree";
import { QuestionDetailAnswers } from "./question-detail-answers";

export default async function QuestionDetailPage({
  params, searchParams,
}: {
  params: Promise<{ id: string; qid: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id, qid } = await params;
  const query = await searchParams;
  const answerPage = query.answerPage ?? "1", commentPage = query.commentPage ?? "1";
  if ([answerPage, commentPage].some(page => typeof page !== "string" || !/^[0-9]+$/.test(page) || !Number.isSafeInteger(Number(page)) || Number(page) < 1 || Number(page) > 50_001) ||
    (query.thread !== undefined && typeof query.thread !== "string") || (query.parent !== undefined && typeof query.parent !== "string")) notFound();

  const [competition, data] = await Promise.all([
    getCompetitionById(id),
    getQuestionDetail(id, qid, { answerPage: Number(answerPage), commentPage: Number(commentPage),
      commentAnswerId: query.thread as string | undefined, commentParentId: query.parent as string | undefined }),
  ]);

  if (!competition || !data) {
    notFound();
  }
  const {question, answers, comments, canModerate, canAccept} = data;
  const pagination = data.pagination;
  if (!pagination) throw new Error("问答分页接口版本不匹配，请检查配对部署。");

  return (
    <div className="min-h-screen bg-background">
      <PortalNavbar />
      <Section className="pb-10">
        <div className="mx-auto max-w-3xl space-y-6">
          <nav className="flex items-center gap-1 text-sm text-muted-foreground">
            <Link href="/competitions" className="hover:text-foreground">
              比赛列表
            </Link>
            <ChevronRight className="size-3.5" />
            <Link href={`/competitions/${id}`} className="hover:text-foreground">
              {competition.title}
            </Link>
            <ChevronRight className="size-3.5" />
            <Link
              href={`/competitions/${id}/questions`}
              className="hover:text-foreground"
            >
              问答讨论
            </Link>
            <ChevronRight className="size-3.5" />
            <span className="max-w-[200px] truncate text-foreground">
              {question.title}
            </span>
          </nav>

          {canModerate && (
            <QuestionModerationBar
              questionId={qid}
              competitionId={id}
              status={question.status}
              isPinned={question.isPinned}
            />
          )}

          <Card className="border-border/70">
            <CardContent className="pt-6">
              <QuestionDetail
                title={question.title}
                body={question.body}
                authorName={question.authorName}
                authorImage={question.authorImage ?? null}
                status={question.status}
                isPinned={question.isPinned}
                createdAt={question.createdAt}
              />
            </CardContent>
          </Card>

          <div id="answers" className="space-y-4">
            <h2 className="text-lg font-semibold">{pagination.answers.total} 个回答</h2>
            <QuestionDetailAnswers
              answers={answers}
              questionId={qid}
              competitionId={id}
              canAccept={canAccept}
              commentCounts={data.commentCounts ?? {}}
              answerPage={pagination.answers.page}
            />
            <nav aria-label="回答分页" className="flex items-center justify-between text-sm">
              {pagination.answers.page > 1 ? <Link prefetch={false} href={`?answerPage=${pagination.answers.page - 1}`}>上一页回答</Link> : <span />}
              <span>第 {pagination.answers.page} 页</span>
              {pagination.answers.hasMore ? <Link prefetch={false} href={`?answerPage=${pagination.answers.page + 1}`}>下一页回答</Link> : <span />}
            </nav>
          </div>
          {data.commentAnswer && !answers.some(answer => answer.id === data.commentAnswer!.id) ? <div className="rounded-xl bg-muted/40 p-4"><p className="text-sm text-muted-foreground">正在查看 {data.commentAnswer.authorName} 的回答评论</p></div> : null}
          <CommentTree comments={comments} parent={data.commentParent} replyCounts={data.replyCounts ?? {}}
            questionId={qid} competitionId={id} answerId={pagination.comments.answerId} answerPage={pagination.answers.page} pagination={pagination.comments} />
          {question.status === "open" ? (
            <div className="rounded-xl border border-border/70 p-5">
              <AnswerForm questionId={qid} competitionId={id} requireSession showHeading successHref={`?answerPage=${Math.floor(pagination.answers.total / pagination.answers.pageSize) + 1}#answers`} />
            </div>
          ) : null}
        </div>
      </Section>
      <PortalFooter />
    </div>
  );
}
