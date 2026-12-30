"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useFormContext, useFieldArray, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormTextField, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { MAX_APPLICATION_ADVISORS } from "@/lib/contracts/applications";
import { TeamCard } from "@/components/teams/team-card";
import { ContactButton, TeamContactPreference } from "@/components/messaging/contact-button";
import { useJSONResource } from "@/hooks/use-json-resource";
import { useTeamCommand } from "@/hooks/use-team-command";
import {
  createTeamSchema, myTeamsSchema, verifiedTeamFormSchema, teamCompetitionOptionsSchema, personalTeamApplicationListSchema, teamNotificationListSchema,
  canApplyToTeam, canRegisterTeam, teamSeats, teamSizeError, teamApplicationStatusLabels, formatTeamTime,
  type TeamApplication, type TeamDetail, type TeamCompetitionOption,
} from "@/lib/contracts/teams";

export function CommandFeedback({ error, success }: { error?: string; success?: string }) {
  return <>{error ? <p className="break-words text-sm text-destructive" role="alert">{error} {error.includes("登录") ? <Link className="underline" href={"/sign-in?callbackUrl=" + encodeURIComponent(typeof window === "undefined" ? "/me/teams" : window.location.pathname + window.location.search)}>重新登录</Link> : null}</p> : null}
    {success ? <p className="text-sm" role="status">{success}</p> : null}</>;
}

export function TeamRegistrationFields({ advisorsRequired, maxAdvisors }: { advisorsRequired: boolean; maxAdvisors: number }) {
  const form = useFormContext<z.infer<ReturnType<typeof verifiedTeamFormSchema>>>();
  const advisors = useFieldArray({ control: form.control, name: "advisors" });
  return <div className="min-w-0 space-y-4">
    <FormField control={form.control} name="statement" render={({ field }) => <FormItem><FormLabel>报名说明</FormLabel><FormControl><Textarea {...field} maxLength={10000} /></FormControl><FormMessage /></FormItem>} />
    <div className="space-y-3"><h3 className="font-semibold">指导老师{advisorsRequired ? "（必填）" : "（可选）"}</h3>
      {advisors.fields.length > 0 && <p className="text-sm text-muted-foreground">填写老师的注册邮箱，正式报名时会自动关联教师账号。未注册的老师可直接填写常用邮箱。</p>}
      {advisors.fields.map((advisor, index) => <fieldset key={advisor.id} className="grid min-w-0 gap-3 rounded-lg border p-4 sm:grid-cols-2">
        <legend className="px-1 text-sm">指导老师 {index + 1}</legend>
        <FormTextField control={form.control} name={`advisors.${index}.name`} label="姓名" />
        <FormTextField control={form.control} name={`advisors.${index}.college`} label="学院" />
        <FormTextField control={form.control} name={`advisors.${index}.major`} label="专业" />
        <FormTextField control={form.control} name={`advisors.${index}.phone`} label="手机号" type="tel" />
        <FormTextField control={form.control} name={`advisors.${index}.email`} label="邮箱" type="email" />
        <Button className="w-fit self-end" variant="outline" type="button" onClick={() => advisors.remove(index)}>移除老师</Button>
      </fieldset>)}
      <Button variant="outline" type="button" disabled={advisors.fields.length >= Math.min(maxAdvisors, MAX_APPLICATION_ADVISORS)} onClick={() => advisors.append({ name: "", college: "", major: "", phone: "", email: "" })}>添加指导老师</Button>
      {form.formState.errors.advisors?.message ? <p role="alert" className="text-sm text-destructive">{form.formState.errors.advisors.message}</p> : null}
    </div>
  </div>;
}

function ProfileNotice({ complete }: { complete: boolean }) {
  return <p className="text-sm text-muted-foreground">
    {complete ? "报名时会使用你的姓名、学号、学院、专业、年级和联系方式。" : "请先补齐姓名、学号、学院、专业、年级、手机号和邮箱，再创建或加入队伍。"}{" "}
    <Link className="underline" href="/me/profile">{complete ? "核对个人资料" : "完善个人资料"}</Link>
  </p>;
}

export function TeamCreateForm({ options, enabled, profileComplete }: { options: TeamCompetitionOption[]; enabled: boolean; profileComplete: boolean }) {
  const router = useRouter();
  const command = useTeamCommand(router.refresh);
  const form = useForm<z.infer<typeof createTeamSchema>>({
    resolver: zodResolver(createTeamSchema.superRefine((values, ctx) => {
      const selected = options.find(item => item.id === values.competitionId);
      if (!selected) return;
      if (selected.subTracks.length && !values.selectedSubTrack)
        ctx.addIssue({ code: "custom", path: ["selectedSubTrack"], message: "请选择子赛道" });
      if (selected.advisorsRequired && !values.advisors.length)
        ctx.addIssue({ code: "custom", path: ["advisors"], message: "本比赛要求至少一位指导老师" });
      if (values.advisors.length > selected.maxAdvisors)
        ctx.addIssue({ code: "custom", path: ["advisors"], message: "指导老师人数超过比赛上限" });
    })),
    defaultValues: { competitionId: "", selectedSubTrack: "", name: "", description: "", recruitmentText: "", capacity: 2, statement: "", advisors: [] },
  });
  const competitionId = useWatch({ control: form.control, name: "competitionId" });
  const competition = options.find(item => item.id === competitionId);
  return <Card asChild className="gap-4 p-5"><section>
    <h2 className="text-lg font-semibold">创建队伍</h2>
    <p className="text-sm text-muted-foreground">你将担任队长并占一个名额。队名、简介和招募要求会公开展示，请勿填写学号或联系方式。</p>
    <ProfileNotice complete={profileComplete} />
    {!enabled ? <p role="status">组队功能尚未开放，现有队伍可继续查看。</p> : null}
    <Form {...form}><form className="space-y-4" onSubmit={form.handleSubmit(async ({ statement, advisors, ...values }) => {
      const result = await command.run<{ teamId: string }>("/api/teams", { ...values, registrationDraft: { statement, advisors } });
      if (result) router.push("/teams/" + encodeURIComponent(result.teamId));
    })}>
      <fieldset disabled={!enabled || !profileComplete || command.pending || !options.length} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <FormField control={form.control} name="competitionId" render={({ field }) => <FormItem><FormLabel>比赛</FormLabel><FormControl>
          <NativeSelect {...field} className="min-h-11" onChange={event => {
            const selected = options.find(item => item.id === event.target.value);
            field.onChange(event);
            form.setValue("selectedSubTrack", "");
            if (selected) form.setValue("capacity", Math.min(selected.maxTeamSize,
              Math.max(form.getValues("capacity"), selected.minCapacity ?? selected.minTeamSize ?? 2, 2)));
          }}>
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
          <Input type="number" min={competition?.minCapacity ?? Math.max(2, competition?.minTeamSize ?? 2)} max={competition?.maxTeamSize ?? 100} value={field.value} onChange={event => field.onChange(Number(event.target.value))} />
        </FormControl><FormMessage /></FormItem>} />
        {(["description", "recruitmentText"] as const).map(name => <FormField key={name} control={form.control} name={name} render={({ field }) => <FormItem className="sm:col-span-2">
          <FormLabel>{name === "description" ? "队伍简介" : "招募要求"}</FormLabel><FormControl><Textarea {...field} maxLength={2000} /></FormControl><FormMessage />
        </FormItem>} />)}
        {competition && <div className="min-w-0 space-y-4 border-t pt-4 sm:col-span-2">
          <h3 className="font-semibold">报名资料</h3>
          <p className="text-sm text-muted-foreground">只有你能查看这份草稿。组队完成后，报名表会自动带入以下内容和已确认的成员名单。</p>
          <TeamRegistrationFields advisorsRequired={competition.advisorsRequired} maxAdvisors={competition.maxAdvisors} />
        </div>}
        <Button className="min-h-11 w-fit" type="submit" loading={command.pending}>{command.pending ? "正在创建…" : "创建队伍"}</Button>
      </fieldset>
      {enabled && !options.length ? <p>暂无开放组队的比赛。</p> : null}
      <CommandFeedback {...command} />
    </form></Form>
  </section></Card>;
}

function ApplicationCard({ application, mode, enabled, refresh }: {
  application: TeamApplication; mode: "mine" | "leader"; enabled: boolean; refresh: () => void;
}) {
  const command = useTeamCommand(refresh);
  const [reason, setReason] = useState("");
  const path = "/api/team-applications/" + encodeURIComponent(application.id) + "/leader-review";
  return <Card asChild className="min-w-0 gap-3 p-5"><article>
    <div className="flex flex-wrap justify-between gap-2"><h3 className="min-w-0 break-words font-semibold">{application.applicantName} · {application.teamName}</h3>
      <StatusBadge tone="warning">{teamApplicationStatusLabels[application.status]}</StatusBadge></div>
    <p className="break-words text-sm text-muted-foreground">{application.competitionTitle} · {formatTeamTime(application.createdAt)}</p>
    <p className="whitespace-pre-wrap break-words text-sm">{application.message || "未填写申请说明"}</p>
    {mode === "leader" && <ContactButton source={{ kind: "application", id: application.id }} />}
    <Button asChild variant="link" className="min-h-11 self-start px-0"><Link href={"/teams/" + encodeURIComponent(application.teamId)}>查看队伍</Link></Button>
    {mode === "mine" ? <div><Button className="min-h-11" variant="outline" disabled={!enabled || command.pending} onClick={() => void command.run("/api/team-applications/" + encodeURIComponent(application.id) + "/cancel", { expectedVersion: application.version })}>
      {command.pending ? "正在取消…" : "取消申请"}
    </Button></div> : <form className="space-y-3" onSubmit={event => event.preventDefault()}>
      <Label htmlFor={"reason-" + application.id}>审核说明（仅内部留存，驳回必填）</Label>
      <Textarea id={"reason-" + application.id} value={reason} maxLength={1000} onChange={event => setReason(event.target.value)} disabled={command.pending} />
      <div className="flex flex-wrap gap-3">
        <Button className="min-h-11" disabled={!enabled || command.pending} onClick={() => void command.run(path, { action: "approve", reason: reason.trim(), expectedVersion: application.version })}>确认加入队伍</Button>
        <Button className="min-h-11" variant="outline" disabled={!enabled || command.pending || !reason.trim()} onClick={() => void command.run(path, { action: "reject", reason: reason.trim(), expectedVersion: application.version })}>驳回申请</Button>
      </div>
    </form>}
    <CommandFeedback {...command} />
  </article></Card>;
}

export function TeamApplications({ items, ...props }: {
  items: TeamApplication[]; mode: "mine" | "leader"; enabled: boolean; refresh: () => void;
}) {
  return items.length ? <div className="grid min-w-0 gap-4">{items.map(application => <ApplicationCard key={application.id} application={application} {...props} />)}</div>
    : <EmptyState title="暂无待处理的申请。" />;
}

export function MyTeamsWorkspace() {
  const resource = useJSONResource("/api/me/teams?view=overview", myTeamsSchema.parse);
  const notifications = useJSONResource("/api/me/team-notifications", teamNotificationListSchema.parse);
  function refreshWorkspace() {
    resource.reload();
    notifications.reload();
  }
  const options = useJSONResource("/api/teams/competition-options", teamCompetitionOptionsSchema.parse);
  const enabled = resource.data?.enabled === true && !resource.loading && !resource.error;
  return <div className="space-y-8">
    <PageHeader
      eyebrow="个人中心"
      title="我的队伍"
      description="队长审核入队申请，待审核的申请不占名额。组队完成后，由队长提交正式报名。"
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
          <TabsTrigger value="leader">队长审核</TabsTrigger>
        </TabsList>
        <TabsContent value="teams" className="space-y-6">
          {resource.data.teams.length ? (
            <div className="grid gap-4 lg:grid-cols-2">{resource.data.teams.map(team => <TeamCard key={team.id} team={team} />)}</div>
          ) : <EmptyState title="你还没有加入队伍。" description="可以到队伍广场申请加入，或在下方创建队伍。" />}
          {options.error && <div role="alert">{options.error}<Button onClick={options.reload}>重试比赛选项</Button></div>}
          {options.data ? <TeamCreateForm options={options.data.items} profileComplete={resource.data.profileComplete} enabled={enabled && options.data.enabled} /> : options.loading && <LoadingStatus>正在读取可组队比赛…</LoadingStatus>}
        </TabsContent>
        <TabsContent value="mine"><PersonalApplicationQueue mode="mine" refreshWorkspace={refreshWorkspace} /></TabsContent>
        <TabsContent value="leader"><PersonalApplicationQueue mode="leader" refreshWorkspace={refreshWorkspace} /></TabsContent>
      </Tabs>
    </>}
    <TeamNotifications resource={notifications} />
  </div>;
}

export function TeamDetailActions({ detail }: { detail: TeamDetail }) {
  const router = useRouter();
  const command = useTeamCommand(router.refresh);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(false);
  const team = detail.team;
  const sizeError = teamSizeError(team.memberCount, { minTeamSize: detail.minTeamSize, maxTeamSize: teamSeats(team).limit });
  const minCapacity = detail.minCapacity ?? Math.max(2, team.memberCount, detail.minTeamSize ?? 2);
  const maxCapacity = detail.maxTeamSize ?? 100;
  const open = detail.enabled && detail.inWindow && !["frozen", "dissolved"].includes(team.status);
  const recruiting = team.status === "recruiting";
  const teamPath = "/api/teams/" + encodeURIComponent(team.id);
  function setRecruitment(status: "recruiting" | "closed") {
    return command.run(teamPath, {
      expectedVersion: team.version, name: team.name, description: team.description,
      recruitmentText: team.recruitmentText, capacity: team.capacity, status,
    }, "PATCH");
  }
  async function goToRegistration() {
    if (recruiting && !await setRecruitment("closed")) return;
    router.push("/competitions/" + encodeURIComponent(team.competitionId) + "/apply?teamId=" + encodeURIComponent(team.id));
  }
  return <section className="space-y-5">
    {(!detail.enabled || !detail.inWindow) && <p role="status">当前比赛未开放组队或已截止。</p>}
    {canApplyToTeam(detail) ? <Card asChild className="gap-3 p-5"><form onSubmit={async event => {
      event.preventDefault();
      await command.run(teamPath + "/applications", { message, expectedVersion: team.version });
    }}>
      <Label className="text-base font-semibold" htmlFor="join-message">申请加入</Label>
      <p className="text-sm text-muted-foreground">由队长审核。请勿在申请说明中填写身份证号、手机号或学号。</p>
      <ProfileNotice complete={detail.profileComplete} />
      <Textarea id="join-message" value={message} maxLength={2000} onChange={event => setMessage(event.target.value)} disabled={command.pending} />
      <Button className="min-h-11 self-start" loading={command.pending} disabled={!detail.profileComplete || command.pending} type="submit">提交入队申请</Button>
    </form></Card> : null}
    {detail.isCaptain && open ? <Card className="gap-3 p-5">
      <h2 className="font-semibold">队长管理</h2>
      <TeamContactPreference teamId={team.id} initial={detail.acceptsMessages ?? true} />
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => setEditing(value => !value)}>修改招募信息</Button>
        <Button variant="outline" disabled={command.pending} onClick={() => void setRecruitment(recruiting ? "closed" : "recruiting")}>{recruiting ? "停止招募" : "恢复招募"}</Button>
        <Button variant="outline" disabled={command.pending || team.memberCount !== 1} onClick={() => {
          if (window.confirm("解散后不能恢复，确定解散队伍？")) void command.run(teamPath + "/dissolve", { expectedVersion: team.version });
        }}>解散队伍</Button>
        {canRegisterTeam(detail) && <Button disabled={command.pending || editing} onClick={goToRegistration}>
          {recruiting ? "确认组队，前往报名" : "前往报名"}
        </Button>}
      </div>
      {editing ? <form className="space-y-3" onSubmit={async event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        await command.run(teamPath, {
          expectedVersion: team.version, name: String(fields.get("name")), description: String(fields.get("description")),
          recruitmentText: String(fields.get("recruitmentText")), capacity: Number(fields.get("capacity")),
        }, "PATCH");
      }}>
        <div><Label htmlFor="team-edit-name" className="mb-2">队伍名称</Label><Input id="team-edit-name" name="name" defaultValue={team.name} required minLength={1} maxLength={80} /></div>
        <div><Label htmlFor="team-edit-description" className="mb-2">队伍简介</Label><Textarea id="team-edit-description" name="description" defaultValue={team.description} maxLength={2000} /></div>
        <div><Label htmlFor="team-edit-recruitment" className="mb-2">招募要求</Label><Textarea id="team-edit-recruitment" name="recruitmentText" defaultValue={team.recruitmentText} maxLength={2000} /></div>
        <div><Label htmlFor="team-edit-capacity" className="mb-2">人数上限</Label>
          <Input id="team-edit-capacity" name="capacity" type="number" defaultValue={team.capacity}
            min={Math.min(minCapacity, team.capacity)} max={Math.max(maxCapacity, team.capacity)} required
            onChange={event => {
              const field = event.currentTarget;
              const value = field.valueAsNumber;
              field.setCustomValidity(value === team.capacity || (value >= minCapacity && value <= maxCapacity)
                ? "" : `请保留原容量，或改为 ${minCapacity} 到 ${maxCapacity} 人。`);
            }} readOnly={minCapacity > maxCapacity} />
        </div>
        <Button type="submit" disabled={command.pending}>保存修改</Button>
      </form> : null}
      <p className="text-sm text-muted-foreground">{sizeError ?? "确认组队后停止招募，报名页会自动带入成员名单和报名资料。正式提交前仍可恢复招募。"}</p>
    </Card> : null}
    {detail.isMember && !detail.isCaptain && open ? <Button variant="outline" disabled={command.pending} onClick={() => {
      if (window.confirm("确定退出队伍？")) void command.run(teamPath + "/leave", { expectedVersion: team.version });
    }}>退出队伍</Button> : null}
    <CommandFeedback {...command} />
    {detail.applications.length ? <section className="space-y-3"><h2 className="font-semibold">{detail.isCaptain ? "待审核的入队申请" : "我的加入申请"}</h2>
      {detail.applications.length === 20 && <Link className="text-sm underline" href="/me/teams">前往我的队伍查看全部待审申请</Link>}
      <TeamApplications items={detail.applications} mode={detail.isCaptain ? "leader" : "mine"} enabled={detail.enabled && (!detail.isCaptain || detail.inWindow)} refresh={router.refresh} />
    </section> : null}
  </section>;
}

export function PersonalApplicationQueue({ mode, refreshWorkspace }: { mode: "mine" | "leader"; refreshWorkspace: () => void }) {
  const [page, setPage] = useState(1);
  const role = mode === "leader" ? "leader" : "applicant";
  const resource = useJSONResource(`/api/me/team-applications?role=${role}&page=${page}`, personalTeamApplicationListSchema.parse);
  const { data, loading, error, reload } = resource;
  return <section className="space-y-4">
    {loading && <LoadingStatus>正在读取申请…</LoadingStatus>}
    {error && <div role="alert"><p>{error}</p><Button variant="outline" onClick={reload}>重新读取</Button></div>}
    {data && <>
      <TeamApplications items={data.items} mode={mode} enabled={data.enabled && !loading && !error} refresh={() => { reload(); refreshWorkspace(); }} />
      {(data.page > 1 || data.total > data.pageSize) && <nav aria-label="申请分页" className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span>共 {data.total} 条 · 第 {data.page} 页</span>
        <div className="flex gap-2">
          <Button variant="outline" disabled={data.page <= 1 || loading} onClick={() => setPage(data.page - 1)}>上一页</Button>
          <Button variant="outline" disabled={data.page * data.pageSize >= data.total || loading} onClick={() => setPage(data.page + 1)}>下一页</Button>
        </div>
      </nav>}
    </>}
  </section>;
}

function TeamNotifications({ resource }: { resource: ReturnType<typeof useJSONResource<z.infer<typeof teamNotificationListSchema>>> }) {
  const command = useTeamCommand(resource.reload);
  return <Card asChild className="gap-3 p-5"><section>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">未读组队通知</h2><Button variant="outline" disabled={resource.loading} onClick={resource.reload}>刷新通知</Button></div>
    {resource.loading ? <LoadingStatus>正在读取组队通知…</LoadingStatus> : null}
    {resource.error ? <p role="alert">{resource.error}</p> : null}
    {resource.data ? resource.data.items.length ? <ul className="space-y-3">{resource.data.items.map(item => <li className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 text-sm last:border-0" key={item.id}>
      <div className="min-w-0 break-words"><Link className="underline" href={"/teams/" + encodeURIComponent(item.teamId)}>{item.teamName && item.teamName + " · "}{teamApplicationStatusLabels[item.status]}</Link><p className="text-xs text-muted-foreground">{formatTeamTime(item.createdAt)}</p></div>
      <Button variant="outline" disabled={command.pending || resource.loading || Boolean(resource.error)} onClick={() => void command.run("/api/me/team-notifications/read", { ids: [item.id] })}>标为已读</Button>
    </li>)}</ul> : <p className="text-sm text-muted-foreground">暂无未读组队通知。</p> : null}
    <CommandFeedback {...command} />
  </section></Card>;
}
