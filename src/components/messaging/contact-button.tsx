"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePortalSession } from "@/components/notifications/notice-popup";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { okSchema, type ContactSource } from "@/lib/contracts/messages";
import { messageError, messageRequest } from "@/lib/messages";
import { useMessaging } from "./session";

const Conversation = dynamic(() => import("./conversation"), {
  loading: () => <LoadingStatus>正在打开私聊…</LoadingStatus>,
});
const label = { team: "联系队长", application: "私聊申请人", membership: "私聊队员", registration: "联系报名人", admin: "私聊此人", site: "私聊" };

export function ContactButton({ source, className }: { source: ContactSource; className?: string }) {
  const { userId, access, verifying } = useMessaging();
  const session = usePortalSession();
  if (source.kind === "site" && session.status === "ready" && !session.user) {
    return <Button asChild className={className} size="sm" variant="outline">
      <Link href={"/sign-in?callbackUrl=" + encodeURIComponent("/team#member-" + source.id)}>
        <MessageCircle />登录后私聊
      </Link>
    </Button>;
  }
  if (!access?.enabled) return null;
  if (source.kind === "site" || source.kind === "admin") {
    if (!access[source.kind] || source.id === userId) return null;
    if (source.kind === "admin" && !access.canContactUsers) return null;
  } else if (source.kind === "registration" ? !access.registration : !access.team) return null;
  return <Sheet key={userId + source.kind + source.id}>
    <SheetTrigger asChild>
      <Button disabled={verifying} type="button" className={className ?? (source.kind === "admin" ? undefined : "min-h-10 self-start")} variant="outline" size="sm">
        <MessageCircle />{label[source.kind]}
      </Button>
    </SheetTrigger>
    <SheetContent className="h-dvh w-full gap-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:max-w-lg">
      <SheetTitle className="sr-only">私聊</SheetTitle>
      <SheetDescription className="sr-only">通过当前事项单独联系对方，关闭后返回原页面。</SheetDescription>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" style={{ visibility: verifying ? "hidden" : "visible" }}>
        <Conversation userId={userId} source={source} />
      </div>
    </SheetContent>
  </Sheet>;
}

export function TeamContactPreference({ teamId, initial }: { teamId: string; initial: boolean }) {
  const { userId, access, verifying } = useMessaging();
  const [accepts, setAccepts] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  if (!access?.enabled || !access.team) return null;
  async function change(acceptsMessages: boolean) {
    setPending(true);
    setError("");
    try {
      await messageRequest(userId, "preferences", okSchema, { json: { teamId, acceptsMessages } });
      setAccepts(acceptsMessages);
    } catch (cause) { setError(messageError(cause)); }
    finally { setPending(false); }
  }
  return <div>
    <label className="flex items-center gap-2 text-sm">
      <Switch checked={accepts} disabled={pending || verifying || access.readOnly} onCheckedChange={change} />接受新组队咨询
      {access.readOnly && <span className="text-muted-foreground">私聊暂时只读</span>}
    </label>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
