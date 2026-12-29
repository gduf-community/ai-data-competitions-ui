import { z } from "zod";

export type ContactSource = { kind: "team" | "application" | "membership" | "registration" | "admin" | "site"; id: string };
const count = z.number().int().nonnegative();
export const unreadSchema = z.object({
  enabled: z.boolean(), team: z.boolean(), registration: z.boolean(), admin: z.boolean(),
  site: z.boolean().default(false),
  readOnly: z.boolean().default(false),
  canContactUsers: z.boolean(), canModerate: z.boolean(), unread: count,
});
const thread = z.object({
  id: z.uuid().nullable(), kind: z.enum(["team", "registration", "admin", "site"]), sourceId: z.string().nullable(),
  title: z.string(), peer: z.object({ name: z.string(), role: z.enum(["captain", "student", "admin", "staff"]) }),
  canSend: z.boolean(), reason: z.string().nullable(), remaining: count.nullable(),
  blocked: z.boolean(), muted: z.boolean(), unread: count, readSeq: count, peerReadSeq: count,
  updatedAt: z.string(), lastText: z.string().nullable(),
});
const existingThread = thread.extend({ id: z.uuid() });
const message = z.object({
  id: z.uuid(), seq: count.positive(), mine: z.boolean(), text: z.string(), createdAt: z.string(),
});

export const resolveSchema = z.object({ thread });
const summary = existingThread.pick({
  id: true, kind: true, title: true, peer: true, muted: true, unread: true, updatedAt: true, lastText: true,
});
export const threadsSchema = z.object({
  items: z.array(summary).max(20), hasMore: z.boolean(),
  nextCursor: z.templateLiteral([z.uuid(), "~", z.iso.datetime({ precision: 6 })]).nullish(),
});
export const historySchema = z.object({ thread: existingThread, items: z.array(message).max(50), hasMore: z.boolean() });
export const sentSchema = z.object({ threadId: z.uuid(), message });
export const okSchema = z.object({ ok: z.literal(true) });
export const reportsSchema = z.object({ items: z.array(z.object({
  id: z.uuid(), reason: z.string(), text: z.string(), createdAt: z.string(),
})).max(20) });

export type Message = z.infer<typeof message>;
export type Thread = z.infer<typeof thread>;
export type MessagingAccess = z.infer<typeof unreadSchema>;

export function peerLabel({ kind, peer }: Pick<Thread, "kind" | "peer">) {
  if (kind === "site") return peer.role === "staff" ? "网站团队" : "咨询人";
  if (peer.role === "admin") return kind === "registration" ? "赛事管理员" : "平台管理员";
  if (peer.role === "captain") return "队长";
  return kind === "registration" ? "报名人" : "用户";
}

export function mergeMessages(current: Message[], updates: Message[]) {
  if (!updates.length) return current;
  const messages = new Map(current.map(item => [item.seq, item]));
  for (const item of updates) messages.set(item.seq, item);
  return [...messages.values()].sort((a, b) => a.seq - b.seq);
}
