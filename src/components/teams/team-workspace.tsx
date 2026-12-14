"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormTextField, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { TeamCard } from "@/components/teams/team-card";
import { useJSONResource } from "@/hooks/use-json-resource";
import { useTeamCommand } from "@/hooks/use-team-command";
import {
  createTeamSchema, myTeamsSchema, teamReviewListSchema, teamCompetitionOptionsSchema, personalTeamApplicationListSchema, teamNotificationListSchema,
  teamApplicationStatusLabels, teamApplicationStatuses, formatTeamTime,
  type TeamApplication, type TeamDetail, type TeamCompetitionOption,
} from "@/lib/contracts/teams";

export function CommandFeedback({ error, success }: { error?: string; success?: string }) {
  return <>{error ? <p className="break-words text-sm text-destructive" role="alert">{error} {error.includes("登录") ? <Link className="underline" href={"/sign-in?callbackUrl=" + encodeURIComponent(typeof window === "undefined" ? "/me/teams" : window.location.pathname + window.location.search)}>重新登录</Link> : null}</p> : null}
    {success ? <p className="text-sm" role="status">{success}</p> : null}</>;
}

export function TeamCreateForm({ options, enabled }: { options: TeamCompetitionOption[]; enabled: boolean }) {
  const router = useRouter();
  const command = useTeamCommand(router.refresh);
  const form = useForm<z.infer<typeof createTeamSchema>>({
    resolver: zodResolver(createTeamSchema),
    defaultValues: { competitionId: "", selectedSubTrack: "", name: "", description: "", recruitmentText: "", capacity: 2 },
  });
  const competitionId = useWatch({ control: form.control, name: "competitionId" });
  const competition = options.find(item => item.id === competitionId);
  return <Card asChild className="gap-4 p-5"><section>
    <h2 className="text-lg font-semibold">创建队伍</h2>
    <p className="text-sm text-muted-foreground">创建后你成为队长并占一个名额。其他同学需经队长初审和管理员复审；待审核不预留名额。简介和招募要求公开展示，请勿填写学号、电话或邮箱。</p>
    {!enabled ? <p role="status">组队功能尚未开放，现有队伍可继续查看。</p> : null}
    <Form {...form}><form className="space-y-4" onSubmit={form.handleSubmit(async values => {
      const result = await command.run<{ teamId: string }>("/api/teams", values);
      if (result) router.push("/teams/" + encodeURIComponent(result.teamId));
    })}>
      <fieldset disabled={!enabled || command.pending || !options.length} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <FormField control={form.control} name="competitionId" render={({ field }) => <FormItem><FormLabel>比赛</FormLabel><FormControl>
          <NativeSelect {...field} className="min-h-11" onChange={event => { field.onChange(event); form.setValue("selectedSubTrack", ""); }}>
            <option value="">请选择比赛</option>{options.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </NativeSelect>
        </FormControl><FormMessage /></FormItem>} />
        <FormField control={form.control} name="selectedSubTrack" render={({ field }) => <FormItem><FormLabel>子赛道</FormLabel><FormControl>
          <NativeSelect {...field} value={field.value ?? ""} className="min-h-11">
            <option value="">{competition?.subTracks.length ? "请选择子赛道" : "不分子赛道"}</option>
            {competition?.subTracks.map(track => <option key={track} value={track}>{track}</option>)}
          </NativeSelect>
        </FormControl><FormMessage /></FormItem>} />
        <FormTextField control={form.control} name="name" label="队伍名称" maxLength={80} />
        <FormField control={form.control} name="capacity" render={({ field }) => <FormItem><FormLabel>人数上限（含队长）</FormLabel><FormControl>
          <Input type="number" min={2} max={competition?.maxTeamSize ?? 100} value={field.value} onChange={event => field.onChange(Number(event.target.value))} />
        </FormControl><FormMessage /></FormItem>} />
        {(["description", "recruitmentText"] as const).map(name => <FormField key={name} control={form.control} name={name} render={({ field }) => <FormItem className="sm:col-span-2">
          <FormLabel>{name === "description" ? "队伍简介" : "招募要求"}</FormLabel><FormControl><Textarea {...field} maxLength={2000} /></FormControl><FormMessage />
        </FormItem>} />)}
        <Button className="min-h-11 w-fit" type="submit" loading={command.pending}>{command.pending ? "正在创建…" : "创建队伍"}</Button>
      </fieldset>
      {enabled && !options.length ? <p>暂无开放组队的比赛。</p> : null}
      <CommandFeedback {...command} />
    </form></Form>
  </section></Card>;
}

function ApplicationCard({ application, mode, enabled, refresh }: {
  application: TeamApplication; mode: "mine" | "leader" | "admin"; enabled: boolean; refresh: () => void;
}) {
  const command = useTeamCommand(refresh);
  const [reason, setReason] = useState("");
  const pending = application.status === "pending_leader_review" || application.status === "pending_admin_review";
  const reviewable = mode === "leader" ? application.status === "pending_leader_review" : application.status === "pending_admin_review";
  const path = mode === "admin" ? "/api/admin/team-applications/" + encodeURIComponent(application.id) + "/review"
    : "/api/team-applications/" + encodeURIComponent(application.id) + "/leader-review";
  return <Card asChild className="min-w-0 gap-3 p-5"><article>
    <div className="flex flex-wrap justify-between gap-2"><h3 className="min-w-0 break-words font-semibold">{application.applicantName} · {application.teamName}</h3>
      <Badge variant={pending ? "secondary" : "outline"}>{teamApplicationStatusLabels[application.status]}</Badge></div>
    <p className="break-words text-sm text-muted-foreground">{application.competitionTitle} · {formatTeamTime(application.createdAt)}</p>
    <p className="whitespace-pre-wrap break-words text-sm">{application.message || "未填写申请说明"}</p>
    <Button asChild variant="link" className="min-h-11 self-start px-0"><Link href={"/teams/" + encodeURIComponent(application.teamId)}>查看队伍与审核记录</Link></Button>
    {mode === "mine" && pending ? <div><Button className="min-h-11" variant="outline" disabled={!enabled || command.pending} onClick={() => void command.run("/api/team-applications/" + encodeURIComponent(application.id) + "/cancel", { expectedVersion: application.version })}>
      {command.pending ? "正在取消…" : "取消申请"}
    </Button></div> : null}
    {mode !== "mine" && reviewable ? <form className="space-y-3" onSubmit={event => event.preventDefault()}>
      <Label htmlFor={"reason-" + application.id}>审核说明（驳回必填）</Label>
      <Textarea id={"reason-" + application.id} value={reason} maxLength={1000} onChange={event => setReason(event.target.value)} disabled={command.pending} />
      <div className="flex flex-wrap gap-3">
        <Button className="min-h-11" disabled={!enabled || command.pending} onClick={() => void command.run(path, { action: "approve", reason: reason.trim(), expectedVersion: application.version })}>{mode === "leader" ? "通过初审" : "确认加入队伍"}</Button>
        <Button className="min-h-11" variant="outline" disabled={!enabled || command.pending || !reason.trim()} onClick={() => void command.run(path, { action: "reject", reason: reason.trim(), expectedVersion: application.version })}>驳回申请</Button>
      </div>
    </form> : null}
    <CommandFeedback {...command} />
  </article></Card>;
}

export function TeamApplications({ items, ...props }: {
  items: TeamApplication[]; mode: "mine" | "leader" | "admin"; enabled: boolean; refresh: () => void;
}) {
  return items.length ? <div className="grid min-w-0 gap-4">{items.map(application => <ApplicationCard key={application.id} application={application} {...props} />)}</div>
    : <EmptyState title="暂无申请记录。" />;
}

export function MyTeamsWorkspace() {
  const resource = useJSONResource("/api/me/teams", myTeamsSchema.parse);
  const options = useJSONResource("/api/teams/competition-options", teamCompetitionOptionsSchema.parse);
  const enabled = resource.data?.enabled === true && !resource.loading && !resource.error;
  return <div className="space-y-8">
    <PageHeader
      eyebrow="个人中心"
      title="我的队伍"
      description="初审和待复审均不占名额。管理员确认后才加入队伍，正式报名需另行审核。"
      actions={<Button asChild variant="outline"><Link href="/teams">浏览队伍广场</Link></Button>}
    />
    {resource.loading && <LoadingStatus>正在读取队伍状态…</LoadingStatus>}
    {resource.error && <div role="alert"><p>{resource.error}</p><Button variant="outline" onClick={resource.reload}>重新读取</Button></div>}
    {resource.data && <>
      {!resource.data.enabled && <p role="status">组队写入尚未开放，当前仅可查看。</p>}
      <Tabs defaultValue="teams" className="gap-5">
        <TabsList aria-label="队伍工作台" className="h-12 max-w-full">
          <TabsTrigger value="teams">我的队伍</TabsTrigger>
          <TabsTrigger value="mine">加入申请</TabsTrigger>
          <TabsTrigger value="leader">队长初审</TabsTrigger>
        </TabsList>
        <TabsContent value="teams" className="space-y-6">
          {resource.data.teams.length ? (
            <div className="grid gap-4 lg:grid-cols-2">{resource.data.teams.map(team => <TeamCard key={team.id} team={team} />)}</div>
          ) : <EmptyState title="你还没有加入队伍。" description="可以到队伍广场申请加入，或在下方创建队伍。" />}
          {options.error && <div role="alert">{options.error}<Button onClick={options.reload}>重试比赛选项</Button></div>}
          {options.data ? <TeamCreateForm options={options.data.items} enabled={enabled && options.data.enabled} /> : options.loading && <LoadingStatus>正在读取可组队比赛…</LoadingStatus>}
        </TabsContent>
        <TabsContent value="mine"><PersonalApplicationQueue mode="mine" /></TabsContent>
        <TabsContent value="leader"><PersonalApplicationQueue mode="leader" /></TabsContent>
      </Tabs>
    </>}
    <TeamNotifications />
  </div>;
}

export function TeamDetailActions({ detail }: { detail: TeamDetail & { enabled: boolean } }) {
  const router = useRouter();
  const command = useTeamCommand(router.refresh);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(false);
  const team = detail.team;
  const open = detail.enabled && !["frozen", "dissolved"].includes(team.status);
  return <section className="space-y-5">
    {!detail.enabled ? <p role="status">当前比赛尚未开放组队写入。</p> : null}
    {!detail.isMember ? <Card asChild className="gap-3 p-5"><form onSubmit={async event => {
      event.preventDefault();
      await command.run("/api/teams/" + encodeURIComponent(team.id) + "/applications", { message, expectedVersion: team.version });
    }}>
      <Label className="text-base font-semibold" htmlFor="join-message">申请加入</Label>
      <p className="text-sm text-muted-foreground">需经队长初审和管理员复审。请勿在申请说明中填写身份证、手机号或学号。</p>
      <Textarea id="join-message" value={message} maxLength={2000} onChange={event => setMessage(event.target.value)} disabled={command.pending} />
      <Button className="min-h-11 self-start" loading={command.pending} disabled={!open || team.status !== "recruiting" || command.pending || team.memberCount >= team.capacity} type="submit">提交入队申请</Button>
    </form></Card> : null}
    {detail.isCaptain && open ? <Card className="gap-3 p-5">
      <h2 className="font-semibold">队长管理</h2>
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => setEditing(value => !value)}>修改招募信息</Button>
        <Button variant="outline" disabled={command.pending} onClick={() => void command.run("/api/teams/" + encodeURIComponent(team.id), { expectedVersion: team.version, name: team.name, description: team.description, recruitmentText: team.recruitmentText, capacity: team.capacity, status: team.status === "recruiting" ? "closed" : "recruiting" }, "PATCH")}>{team.status === "recruiting" ? "停止招募" : "恢复招募"}</Button>
        <Button variant="outline" disabled={command.pending || team.memberCount !== 1} onClick={() => {
          if (window.confirm("解散后不能恢复，申请和审核记录会保留。确定解散？")) void command.run("/api/teams/" + encodeURIComponent(team.id) + "/dissolve", { expectedVersion: team.version });
        }}>解散队伍</Button>
        <Button asChild><Link href={"/competitions/" + encodeURIComponent(team.competitionId) + "/apply?teamId=" + encodeURIComponent(team.id)}>确认名单并正式报名</Link></Button>
      </div>
      {editing ? <form className="space-y-3" onSubmit={async event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        await command.run("/api/teams/" + encodeURIComponent(team.id), {
          expectedVersion: team.version, name: String(fields.get("name")), description: String(fields.get("description")),
          recruitmentText: String(fields.get("recruitmentText")), capacity: Number(fields.get("capacity")),
        }, "PATCH");
      }}>
        <div><Label htmlFor="team-edit-name" className="mb-2">队伍名称</Label><Input id="team-edit-name" name="name" defaultValue={team.name} required minLength={1} maxLength={80} /></div>
        <div><Label htmlFor="team-edit-description" className="mb-2">队伍简介</Label><Textarea id="team-edit-description" name="description" defaultValue={team.description} maxLength={2000} /></div>
        <div><Label htmlFor="team-edit-recruitment" className="mb-2">招募要求</Label><Textarea id="team-edit-recruitment" name="recruitmentText" defaultValue={team.recruitmentText} maxLength={2000} /></div>
        <div><Label htmlFor="team-edit-capacity" className="mb-2">人数上限</Label><Input id="team-edit-capacity" name="capacity" type="number" defaultValue={team.capacity} min={Math.max(2, team.memberCount)} max={100} required /></div>
        <Button type="submit" disabled={command.pending}>保存修改</Button>
      </form> : null}
      <p className="text-sm text-muted-foreground">队长转交和报名后解冻暂不开放；有其他成员时不能直接解散。</p>
    </Card> : null}
    {detail.isMember && !detail.isCaptain && open ? <Button variant="outline" disabled={command.pending} onClick={() => {
      if (window.confirm("确定退出队伍？原审核记录会保留。")) void command.run("/api/teams/" + encodeURIComponent(team.id) + "/leave", { expectedVersion: team.version });
    }}>退出队伍</Button> : null}
    <CommandFeedback {...command} />
    {detail.applications.length ? <section className="space-y-3"><h2 className="font-semibold">{detail.isCaptain ? "加入申请与初审" : "我的加入申请"}（最近 20 条）</h2><Link className="text-sm underline" href="/me/teams">查看完整申请队列</Link>
      <TeamApplications items={detail.applications} mode={detail.isCaptain ? "leader" : "mine"} enabled={detail.enabled} refresh={router.refresh} />
    </section> : null}
  </section>;
}

export function TeamReviewWorkspace() {
  const [status, setStatus] = useState("pending_admin_review");
  const [competitionId, setCompetitionId] = useState("");
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page), status });
  if (competitionId) params.set("competitionId", competitionId);
  const resource = useJSONResource("/api/admin/team-applications?" + params, teamReviewListSchema.parse);
  const options = useJSONResource("/api/teams/competition-options", teamCompetitionOptionsSchema.parse);
  return <div className="space-y-6 px-4 lg:px-6">
    <PageHeader
      eyebrow="审核管理"
      title="管理员复审"
      description="仅展示当前授权比赛的入队申请。确认加入后仍需另行报名，队长不能复审自己的队伍。"
    />
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-2 text-sm">申请状态<NativeSelect value={status} className="min-h-11" onChange={event => { setStatus(event.target.value); setPage(1); }}>
        {teamApplicationStatuses.map(value => <option key={value} value={value}>{teamApplicationStatusLabels[value]}</option>)}
      </NativeSelect></label>
      <label className="grid gap-2 text-sm">比赛<NativeSelect value={competitionId} className="min-h-11" onChange={event => { setCompetitionId(event.target.value); setPage(1); }}>
        <option value="">全部有权比赛</option>{options.data?.items.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </NativeSelect></label>
    </div>
    <ApplicationQueue mode="admin" resource={resource} onPage={setPage} />
  </div>;
}

function PersonalApplicationQueue({ mode }: { mode: "mine" | "leader" }) {
  const [page, setPage] = useState(1);
  const role = mode === "leader" ? "leader" : "applicant";
  const resource = useJSONResource(`/api/me/team-applications?role=${role}&page=${page}`, personalTeamApplicationListSchema.parse);
  return <ApplicationQueue mode={mode} resource={resource} onPage={setPage} />;
}

function ApplicationQueue({ mode, resource, onPage }: {
  mode: "mine" | "leader" | "admin";
  resource: ReturnType<typeof useJSONResource<z.infer<typeof personalTeamApplicationListSchema>>>;
  onPage: (page: number) => void;
}) {
  const { data, loading, error, reload } = resource;
  const admin = mode === "admin";
  return <section className="space-y-4">
    {loading && <LoadingStatus>{admin ? "正在核验权限并读取申请…" : "正在读取申请…"}</LoadingStatus>}
    {error && <div role="alert"><p>{error}</p><Button variant="outline" onClick={reload}>重新读取</Button></div>}
    {data && <>
      {admin && !data.enabled && <p role="status">复审写入尚未开放，当前仅可查看记录。</p>}
      <TeamApplications items={data.items} mode={mode} enabled={data.enabled && !loading && !error} refresh={reload} />
      <nav aria-label={admin ? "复审分页" : "申请分页"} className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span>共 {data.total} 条 · 第 {data.page} 页</span>
        <div className="flex gap-2">
          <Button variant="outline" disabled={data.page <= 1 || loading} onClick={() => onPage(data.page - 1)}>上一页</Button>
          <Button variant="outline" disabled={data.page * data.pageSize >= data.total || loading} onClick={() => onPage(data.page + 1)}>下一页</Button>
        </div>
      </nav>
    </>}
  </section>;
}

function TeamNotifications() {
  const resource = useJSONResource("/api/me/team-notifications", teamNotificationListSchema.parse);
  const command = useTeamCommand(resource.reload);
  return <Card asChild className="gap-3 p-5"><section>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">组队站内通知（最近 50 条）</h2><Button variant="outline" disabled={resource.loading} onClick={resource.reload}>刷新通知</Button></div>
    {resource.loading ? <LoadingStatus>正在读取组队通知…</LoadingStatus> : null}
    {resource.error ? <p role="alert">{resource.error}</p> : null}
    {resource.data ? resource.data.items.length ? <ul className="space-y-3">{resource.data.items.map(item => <li className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 text-sm last:border-0" key={item.id}>
      <div><Link className="underline" href={"/teams/" + encodeURIComponent(item.teamId)}>{teamApplicationStatusLabels[item.status]}</Link><p className="text-xs text-muted-foreground">{formatTeamTime(item.createdAt)} · {item.readAt ? "已读" : "未读"}</p></div>
      {!item.readAt ? <Button variant="outline" disabled={command.pending || resource.loading || Boolean(resource.error)} onClick={() => void command.run("/api/me/team-notifications/read", { ids: [item.id] })}>标为已读</Button> : null}
    </li>)}</ul> : <p className="text-sm text-muted-foreground">暂无组队通知。</p> : null}
    <CommandFeedback {...command} />
  </section></Card>;
}
