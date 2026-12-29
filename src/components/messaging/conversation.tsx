"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Flag, MessageCircle, Send, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import {
  historySchema, mergeMessages, okSchema, peerLabel, resolveSchema, sentSchema,
  type ContactSource, type Message, type Thread,
} from "@/lib/contracts/messages";
import { accessLost, messageError, messageRequest } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { useMessagePoll, useMessaging } from "./session";

const clock = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});
const templates = [
  ["核对赛道", "你好，请确认一下报名表中的参赛赛道是否正确。"],
  ["补充说明", "你好，报名材料还需要补充说明，请在报名页查看审核意见。"],
];

type ConversationProps = { userId: string } & (
  | { source: ContactSource; threadId?: never; back?: never }
  | { source?: never; threadId: string; back: () => void }
);
type History = { thread: Thread; items: Message[]; hasMore: boolean };

export default function Conversation({ userId, source, threadId, back }: ConversationProps) {
  const { refresh, verifying } = useMessaging();
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [revision, setRevision] = useState(0);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState("");
  const [report, setReport] = useState<Message>();
  const [reason, setReason] = useState("");
  const command = useRef<AbortController | null>(null);
  const retry = useRef<{ text: string; key: string; json: unknown } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const lastBubble = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const beforeHeight = useRef(0);
  const thread = history?.thread;
  const items = history?.items ?? [];
  const id = thread?.id ?? threadId;
  const first = items[0]?.seq;
  const last = items[items.length - 1]?.seq;

  useEffect(() => () => command.current?.abort(), []);
  const reload = () => setRevision(n => n + 1);
  function fail(cause: unknown) {
    setError(messageError(cause));
    if (accessLost(cause)) {
      setHistory(undefined);
      setReport(undefined);
      setDraft("");
      setReason("");
      retry.current = null;
      refresh();
    }
  }

  // Opening a contact never creates a conversation. Only the send command can do that.
  useMessagePoll(verifying || busy ? null : String(revision), 4_000, async signal => {
    let target = id;
    if (!target && source) {
      const { thread } = await messageRequest(userId, "resolve", resolveSchema, { json: { source }, signal });
      if (signal.aborted) return;
      if (!thread.id) {
        setHistory({ thread, items: [], hasMore: false });
        setError("");
        return;
      }
      target = thread.id;
    }
    const page = await messageRequest(userId, "threads/" + target + (last ? "?after=" + last : ""), historySchema, { signal });
    if (signal.aborted) return;
    if (page.thread.id !== target) throw new Error("会话不匹配");
    setHistory(previous => !last || !previous ? page : {
      ...previous, thread: page.thread, items: mergeMessages(previous.items, page.items),
    });
    setError("");
  }, fail);

  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node) return;
    if (beforeHeight.current) {
      node.scrollTop += node.scrollHeight - beforeHeight.current;
      beforeHeight.current = 0;
    } else if (stickToBottom.current) node.scrollTop = node.scrollHeight;
  }, [first, last]);

  // A thread preview or hidden tab must never consume unread messages.
  const unread = Boolean(thread?.unread);
  useEffect(() => {
    const node = lastBubble.current;
    if (!id || !last || !unread || !node || verifying || report || !window.IntersectionObserver) return;
    const controller = new AbortController();
    const markRead = () => {
      if (document.hidden || !node.isConnected) return;
      observer.disconnect();
      void messageRequest(userId, "threads/" + id + "/read", okSchema, { signal: controller.signal, json: { seq: last } })
        .then(() => {
          if (controller.signal.aborted) return;
          refresh();
          reload();
        }).catch(() => { /* A subsequent history read can retry a missed acknowledgement. */ });
    };
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) markRead();
    });
    observer.observe(node);
    return () => { observer.disconnect(); controller.abort(); };
  }, [userId, id, last, unread, verifying, report, refresh, thread]);

  async function run(name: string, action: (signal: AbortSignal) => Promise<void>) {
    if (command.current || verifying) return;
    const controller = command.current = new AbortController();
    setBusy(name);
    setFeedback("");
    try { await action(controller.signal); }
    catch (cause) {
      if (!controller.signal.aborted) {
        if (accessLost(cause)) fail(cause);
        else setFeedback(messageError(cause));
      }
    } finally {
      command.current = null;
      if (!controller.signal.aborted) setBusy("");
    }
  }

  function older() {
    void run("older", async signal => {
      const page = await messageRequest(userId, "threads/" + id + "?before=" + first, historySchema, { signal });
      if (signal.aborted || page.thread.id !== id) return;
      beforeHeight.current = scroller.current?.scrollHeight ?? 0;
      setHistory(previous => previous && { ...page, items: mergeMessages(page.items, previous.items) });
    });
  }

  function send() {
    const text = draft.trim();
    if (!thread?.canSend || !text) return;
    void run("send", async signal => {
      // A timeout can leave a committed first message. Retry its original payload and key,
      // even if polling has already discovered the new thread.
      const attempt = retry.current?.text === text ? retry.current : {
        key: crypto.randomUUID(), text, json: id ? { threadId: id, text } : { source, text },
      };
      retry.current = attempt;
      const sent = await messageRequest(userId, "send", sentSchema, { signal, json: attempt.json, key: attempt.key });
      if (signal.aborted || (id && sent.threadId !== id)) return;
      retry.current = null;
      setDraft("");
      stickToBottom.current = true;
      // Never skip messages delivered between the last poll and this send.
      if (sent.message.seq === (last ?? 0) + 1) {
        setHistory(previous => previous && { ...previous, thread: { ...previous.thread, id: sent.threadId },
          items: mergeMessages(previous.items, [sent.message]) });
      }
      refresh();
    });
  }

  function configure(json: { blocked: boolean } | { muted: boolean }) {
    void run("settings", async signal => {
      await messageRequest(userId, "threads/" + id + "/settings", okSchema, { signal, json });
      if (!signal.aborted) {
        setHistory(previous => previous && { ...previous, thread: { ...previous.thread, ...json } });
        refresh();
      }
    });
  }
  function submitReport() {
    if (!report || !reason.trim()) return;
    void run("report", async signal => {
      await messageRequest(userId, "report", okSchema, { signal, json: { messageId: report.id, reason: reason.trim() } });
      if (signal.aborted) return;
      setReport(undefined);
      setReason("");
      setFeedback("举报已提交。");
    });
  }
  const backButton = back && <Button variant="ghost" size="icon" aria-label="返回会话列表" onClick={back}>
    <ArrowLeft />
  </Button>;
  if (!thread) return <div className="p-4">
    {backButton}
    {error ? <div role="alert">{error} <Button variant="link" onClick={reload}>重试</Button></div>
      : <LoadingStatus>正在读取私信…</LoadingStatus>}
  </div>;

  const asAdmin = (thread.kind === "admin" || thread.kind === "registration") && thread.peer.role !== "admin";
  const href = thread.kind === "team" && thread.sourceId ? "/teams/" + encodeURIComponent(thread.sourceId)
    : thread.kind === "registration" && !asAdmin && thread.sourceId ? "/me/applications/" + encodeURIComponent(thread.sourceId) : null;
  return <>
    <header className={cn("space-y-2 border-b p-4", source && "pr-14")}>
      <div className="flex items-center gap-2">
        {backButton}
        <h2 className="min-w-0 break-words font-semibold">{thread.peer.name}</h2>
        <Badge variant="secondary">{thread.peer.role === "admin" && <ShieldCheck />}{peerLabel(thread)}</Badge>
      </div>
      <p className="break-words text-sm text-muted-foreground">
        {href ? <Link className="text-primary hover:underline" href={href}>{thread.title} ›</Link> : thread.title}
      </p>
      {asAdmin && <p className="text-sm font-medium text-primary">
        你正在以{thread.kind === "admin" ? "平台" : "赛事"}管理员身份联系 {thread.peer.name}
      </p>}
    </header>
    {error && <p role="alert" className="px-4 text-sm text-destructive">{error} <Button variant="link" onClick={reload}>刷新</Button></p>}
    <div ref={scroller} role="log" aria-label="聊天记录" tabIndex={0} onScroll={event => {
      const node = event.currentTarget;
      stickToBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight < 48;
    }} className="min-h-24 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-muted/30 p-4 [overflow-anchor:none]">
      {history?.hasMore && <Button className="mx-auto flex" size="sm" variant="ghost" disabled={!!busy} onClick={older}>加载更早消息</Button>}
      {!items.length && <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground">
        <MessageCircle className="size-7 text-primary" />
        <p>发送第一条消息后，双方会在私信箱看到这段对话。</p>
      </div>}
      {items.map(item => <div key={item.id} className={cn("flex flex-col gap-1", item.mine ? "items-end" : "items-start")}>
        <p className={cn("max-w-[90%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere]",
          item.mine ? "rounded-tr-sm bg-primary text-primary-foreground" : "rounded-tl-sm border bg-card text-card-foreground")}>
          <span className="sr-only">{item.mine ? "我" : thread.peer.name}</span><span>{item.text}</span>
        </p>
        <div ref={item.seq === last ? lastBubble : null} className="flex items-center gap-2 text-xs text-muted-foreground">
          <time dateTime={item.createdAt}>{clock.format(new Date(item.createdAt))}</time>
          {item.mine ? (item.seq <= thread.peerReadSeq ? "已读" : "未读")
            : <Button variant="ghost" size="sm" className="gap-1 px-2 text-xs" onClick={() => {
              setFeedback(""); setReason(""); setReport(item);
            }}><Flag className="size-3" />举报</Button>}
        </div>
      </div>)}
    </div>
    <div className="space-y-2 border-t bg-card p-3">
      {id && <div className="flex flex-wrap gap-1">
        <Button size="sm" variant={thread.muted ? "secondary" : "ghost"} disabled={!!busy} onClick={() => configure({ muted: !thread.muted })}>
          {thread.muted ? "取消免打扰" : "免打扰"}
        </Button>
        <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => {
          if (thread.blocked || window.confirm("拉黑后，双方在所有会话中都将无法继续私聊。确认拉黑此人？")) configure({ blocked: !thread.blocked });
        }}>{thread.blocked ? "取消拉黑" : "拉黑"}</Button>
      </div>}
      {!report && feedback && <p role="status" className="text-sm text-foreground">{feedback}</p>}
      {thread.canSend && !thread.blocked ? <>
        {asAdmin && thread.kind === "registration" && <div className="flex flex-wrap gap-2">
          {templates.map(([label, text]) => <Button key={label} variant="outline" size="sm" disabled={!!busy || draft.length + text.length > 1000}
            onClick={() => setDraft(draft + text)}>{label}</Button>)}
        </div>}
        <Textarea aria-label="消息内容" placeholder="输入消息，请勿发送密码或验证码" maxLength={1000}
          className="max-h-32 min-h-16 resize-none" value={draft} disabled={busy === "send"} onChange={event => setDraft(event.target.value)} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {thread.remaining !== null ? `对方回复前还可发 ${thread.remaining} 条` : `${draft.length} / 1000`}
          </span>
          <Button loading={busy === "send"} disabled={!!busy || !draft.trim() || verifying} onClick={send}><Send />发送</Button>
        </div>
      </> : <p className="text-sm text-muted-foreground">{thread.reason || "当前会话仅可查看。"}</p>}
    </div>
    <Dialog open={!!report} onOpenChange={open => { if (!open && busy !== "report") setReport(undefined); }}>
      <DialogContent scrollable style={{ visibility: verifying ? "hidden" : "visible" }}>
        <DialogHeader>
          <DialogTitle>举报私信</DialogTitle>
          <DialogDescription>处理人员可以看到这条消息和你的举报原因。</DialogDescription>
        </DialogHeader>
        <blockquote className="max-h-40 overflow-y-auto rounded-lg bg-muted p-3 text-sm [overflow-wrap:anywhere]">{report?.text}</blockquote>
        <Textarea aria-label="举报原因" placeholder="说明举报原因，最多 500 字" maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
        {report && feedback && <p role="alert">{feedback}</p>}
        <Button disabled={!!busy || verifying || !reason.trim()} onClick={submitReport}>提交举报</Button>
      </DialogContent>
    </Dialog>
  </>;
}
