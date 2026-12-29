"use client";

import Link from "next/link";
import { useState } from "react";
import { BellOff, MessagesSquare } from "lucide-react";
import Conversation from "@/components/messaging/conversation";
import { useMessagePoll, useMessaging } from "@/components/messaging/session";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { invalidateClientSession } from "@/lib/auth/client-session";
import { okSchema, peerLabel, reportsSchema, threadsSchema } from "@/lib/contracts/messages";
import { accessLost, messageError, messageRequest } from "@/lib/messages";
import { cn } from "@/lib/utils";

const filters = [["", "全部"], ["team", "组队"], ["admin", "管理员"], ["site", "网站团队"]];

function ThreadList({ kind, before, selected, select, paginate }: {
  kind: string; before?: string; selected?: string;
  select: (id: string) => void; paginate: (next?: string) => void;
}) {
  const { userId, revision, verifying, refresh } = useMessaging();
  const [page, setPage] = useState<ReturnType<typeof threadsSchema.parse>>();
  const [error, setError] = useState("");
  useMessagePoll(verifying ? null : String(revision), 12_000, async signal => {
    const query = new URLSearchParams();
    if (kind) query.set("kind", kind);
    if (before) query.set("before", before);
    const result = await messageRequest(userId, "threads" + (query.size ? "?" + query : ""), threadsSchema, { signal });
    if (signal.aborted) return;
    setPage(result);
    setError("");
  }, cause => {
    if (accessLost(cause)) setPage(undefined);
    setError(messageError(cause));
  });
  const next = page?.hasMore ? page.nextCursor ?? page.items[page.items.length - 1]?.id : undefined;
  return <>
    <div className="min-h-0 flex-1 overflow-y-auto p-2">
      {error && <p role="alert" className="p-3 text-sm">{error} <Button variant="link" onClick={refresh}>重试</Button></p>}
      {!page && !error && <LoadingStatus>正在读取会话…</LoadingStatus>}
      {page?.items.length === 0 && <p className="p-4 text-sm text-muted-foreground">暂无会话</p>}
      {page?.items.map(item => <Button key={item.id} variant={item.id === selected ? "secondary" : "ghost"}
        aria-pressed={item.id === selected} className="block h-auto w-full space-y-1 rounded-xl p-3 text-left"
        onClick={() => select(item.id)}>
        <span className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{item.peer.name}</span>
          <Badge variant="outline">{peerLabel(item)}</Badge>
          {item.muted && <BellOff aria-label="免打扰" className="text-muted-foreground" />}
          {item.unread > 0 && <Badge className="ml-auto" aria-label={item.unread + " 条未读"}>{item.unread}</Badge>}
        </span>
        <span className="block truncate text-xs text-muted-foreground">{item.title}</span>
        <span className="block truncate font-normal">{item.lastText}</span>
      </Button>)}
    </div>
    {(before || next) && <div className="flex justify-between border-t p-2">
      <Button variant="ghost" size="sm" disabled={!before} onClick={() => paginate()}>上一页</Button>
      <Button variant="ghost" size="sm" disabled={!next} onClick={() => paginate(next)}>下一页</Button>
    </div>}
  </>;
}

function Inbox() {
  const { userId } = useMessaging();
  const [selected, select] = useState<string>();
  const [kind, setKind] = useState("");
  const [cursors, setCursors] = useState<string[]>([]);
  const before = cursors[cursors.length - 1];
  return <div className="flex h-[min(72dvh,52rem)] min-h-[32rem] overflow-hidden rounded-2xl border bg-card">
    <section aria-label="会话列表" className={cn("w-full min-w-0 flex-col lg:flex lg:w-72 lg:shrink-0 lg:border-r", selected ? "hidden" : "flex")}>
      <div className="flex flex-wrap gap-1 border-b p-2">
        {filters.map(([key, label]) => <Button key={key} className="flex-1 px-2" size="sm" variant={key === kind ? "secondary" : "ghost"}
          aria-pressed={key === kind} onClick={() => { setKind(key); setCursors([]); select(undefined); }}>{label}</Button>)}
      </div>
      <ThreadList key={kind + before} kind={kind} before={before} selected={selected} select={select}
        paginate={next => setCursors(previous => next ? [...previous, next] : previous.slice(0, -1))} />
    </section>
    {selected ? <section aria-label="当前会话" className="flex min-w-0 flex-1 flex-col overflow-y-auto">
      <Conversation key={selected} userId={userId} threadId={selected} back={() => select(undefined)} />
    </section> : <div className="hidden flex-1 flex-col items-center justify-center gap-3 text-sm text-muted-foreground lg:flex">
      <MessagesSquare className="size-8 text-primary" />选择一条会话，查看聊天记录
    </div>}
  </div>;
}

function Reports() {
  const { userId, verifying, revision, refresh } = useMessaging();
  const [page, setPage] = useState<ReturnType<typeof reportsSchema.parse>>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useMessagePoll(verifying || pending ? null : String(revision), 30_000, async signal => {
    const result = await messageRequest(userId, "reports", reportsSchema, { signal });
    if (signal.aborted) return;
    setPage(result);
    setError("");
  }, cause => { setPage(undefined); setError(messageError(cause)); });

  async function decide(id: string, action: "dismiss" | "restrict") {
    if (pending || verifying || (action === "restrict" && !window.confirm("确认将这条消息的发送人禁言 24 小时？"))) return;
    setPending(true);
    try {
      await messageRequest(userId, "reports", okSchema, { json: { id, action } });
      setPage(undefined);
      refresh();
    } catch (cause) {
      window.alert(messageError(cause));
    } finally { setPending(false); }
  }
  return <section aria-label="举报处理" className="space-y-4">
    <p className="text-sm text-muted-foreground">仅展示被举报的单条消息和举报原因，优先处理最早的 20 条。</p>
    {error && <p role="alert">{error} <Button variant="link" onClick={refresh}>重试</Button></p>}
    {!page && !error && <LoadingStatus>正在读取举报…</LoadingStatus>}
    {page?.items.length === 0 && <p>暂无待处理举报。</p>}
    {page?.items.map(item => <article key={item.id} className="space-y-3 rounded-xl border bg-card p-4 [overflow-wrap:anywhere]">
      <time className="text-sm text-muted-foreground" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString("zh-CN")}</time>
      <blockquote className="whitespace-pre-wrap rounded-lg bg-muted p-3">{item.text}</blockquote>
      <p>举报原因：{item.reason}</p>
      <div className="flex gap-2">
        <Button variant="outline" disabled={pending} onClick={() => decide(item.id, "dismiss")}>忽略</Button>
        <Button variant="destructive" disabled={pending} onClick={() => decide(item.id, "restrict")}>禁言 24 小时</Button>
      </div>
    </article>)}
  </section>;
}

function Workspace() {
  const { access } = useMessaging();
  const [reports, setReports] = useState(false);
  return <div className="space-y-4">
    <PageHeader title="我的私信" actions={access?.canModerate &&
      <Button variant="outline" onClick={() => setReports(!reports)}>{reports ? "返回私信" : "举报处理"}</Button>} />
    {access?.canModerate && reports ? <Reports /> : <Inbox />}
  </div>;
}

export default function MessagesPage() {
  const { access, userId, verifying, error, refresh } = useMessaging();
  if (!access) {
    if (verifying) return <LoadingStatus>正在确认身份…</LoadingStatus>;
    if (!error) return <Link href="/sign-in?callbackUrl=%2Fme%2Fmessages">请重新登录后查看私信</Link>;
    return <p role="alert">暂时无法读取私信。<Button variant="link" onClick={userId ? refresh : invalidateClientSession}>重试</Button></p>;
  }
  if (!access.enabled) return <p>私信暂未开放。</p>;
  return <div style={{ visibility: verifying ? "hidden" : "visible" }}><Workspace key={userId} /></div>;
}
