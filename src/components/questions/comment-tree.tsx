import Link from "next/link";
import type { CommentWithAuthor } from "@/lib/contracts/questions";
import { MarkdownContent } from "./markdown-content";
import { CommentForm } from "./comment-form";

export function CommentTree({ comments, parent, replyCounts, questionId, competitionId, answerId, answerPage, pagination }: {
  comments: CommentWithAuthor[]; parent?: CommentWithAuthor | null; replyCounts: Record<string, number>;
  questionId: string; competitionId: string; answerId: string | null; answerPage: number;
  pagination: { page: number; pageSize: number; total: number; hasMore: boolean; parentId: string | null };
}) {
  const href = (page: number, parentId = pagination.parentId) => {
    const params = new URLSearchParams({ answerPage: String(answerPage), commentPage: String(page) });
    if (answerId) params.set("thread", answerId);
    if (parentId) params.set("parent", parentId);
    return `?${params}#comments`;
  };
  return <section id="comments" className="space-y-4 border-t-2 border-foreground pt-5">
    <h2 className="editorial-heading">{answerId ? "回答评论" : "问题评论"} · 共 {pagination.total} 条{parent ? "回复" : "根评论"}</h2>
    <Link prefetch={false} href={`?answerPage=${answerPage}#comments`} className="inline-block py-1 text-sm text-primary hover:underline">查看问题评论</Link>
    {parent ? <div className="border-l-2 border-primary bg-muted p-3">
      <p className="mb-2 text-sm text-muted-foreground">回复 {parent.authorName}</p><MarkdownContent content={parent.body} />
      <Link prefetch={false} href={href(1, null)} className="mt-2 inline-block text-sm text-primary hover:underline">返回当前线程根评论</Link>
    </div> : null}
    {comments.map(comment => <article key={comment.id} className="border-t py-3">
      <p className="mb-2 text-xs text-muted-foreground">{comment.authorName} · {new Date(comment.createdAt).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" })}</p>
      <MarkdownContent content={comment.body} />
      <Link prefetch={false} href={href(1, comment.id)} className="mt-2 inline-block py-1 text-sm text-primary hover:underline">查看回复（{replyCounts[comment.id] ?? 0}）/ 回复</Link>
    </article>)}
    {!comments.length ? <p className="text-sm text-muted-foreground">暂无评论</p> : null}
    <nav aria-label="评论分页" className="flex flex-wrap items-center justify-between gap-2 text-sm [&_a]:py-2">
      {pagination.page > 1 ? <Link prefetch={false} href={href(pagination.page - 1)}>上一页评论</Link> : <span />}
      <span>第 {pagination.page} 页</span>
      {pagination.hasMore ? <Link prefetch={false} href={href(pagination.page + 1)}>下一页评论</Link> : <span />}
    </nav>
    <CommentForm key={`${answerId ?? "question"}-${pagination.parentId ?? "root"}`} questionId={questionId} competitionId={competitionId}
      answerId={answerId} parentId={pagination.parentId} requireSession successHref={href(Math.floor(pagination.total / pagination.pageSize) + 1)} />
  </section>;
}
