"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { applicationAdvisorSchema, MAX_APPLICATION_ADVISORS } from "@/lib/contracts/applications";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage, FormTextField } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useTeamCommand } from "@/hooks/use-team-command";
import { CommandFeedback } from "@/components/teams/team-workspace";

export function verifiedTeamFormSchema(advisorsRequired: boolean, maxAdvisors: number) {
  return z.object({
    statement: z.string().trim().max(10000),
    advisors: z.array(applicationAdvisorSchema).min(advisorsRequired ? 1 : 0, "本比赛要求至少一位指导老师").max(Math.min(maxAdvisors, MAX_APPLICATION_ADVISORS)),
  });
}
type Values = { statement: string; advisors: Array<z.infer<typeof applicationAdvisorSchema>> };
export function buildVerifiedTeamSubmission(values: Values, team: { id: string; version: number; selectedSubTrack: string | null }, competitionId?: string) {
  return {
    ...(competitionId ? { competitionId, mode: "team" as const } : {}),
    teamId: team.id, expectedTeamVersion: team.version,
    selectedSubTrack: team.selectedSubTrack ?? undefined, statement: values.statement, advisors: values.advisors,
  };
}
export function VerifiedTeamApplicationForm({ competitionId, team, members, advisorsRequired, maxAdvisors, registrationId, initialData }: {
  competitionId: string;
  team: { id: string; name: string; version: number; selectedSubTrack: string | null };
  members: Array<{ name: string; role: "captain" | "member" }>;
  advisorsRequired: boolean; maxAdvisors: number;
  registrationId?: string; initialData?: Values;
}) {
  const router = useRouter();
  const command = useTeamCommand(router.refresh);
  const schema = useMemo(() => verifiedTeamFormSchema(advisorsRequired, maxAdvisors), [advisorsRequired, maxAdvisors]);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initialData ?? { statement: "", advisors: [] } });
  const advisors = useFieldArray({ control: form.control, name: "advisors" });
  return <Card asChild className="gap-5 p-5"><section>
    <h2 className="text-xl font-semibold">{registrationId ? "修改已确认队伍的报名" : "确认队伍名单并报名"}</h2>
    <div className="space-y-2 rounded-lg bg-muted p-4 text-sm">
      <p className="break-words font-semibold">{team.name}{team.selectedSubTrack ? " · " + team.selectedSubTrack : ""}</p>
      <p>成员来自本人入队确认，提交时由服务器保存资料快照；这里不能代填或修改身份信息。</p>
      <p>名单版本 {team.version}。{registrationId ? "补交保留原成员快照和历史修订。" : "正式提交后冻结队伍名单。"}</p>
      <ul className="space-y-1">{members.map((member, index) => <li key={index}>{member.name} · {member.role === "captain" ? "队长" : "正式成员"}</li>)}</ul>
      <Link className="inline-flex min-h-11 items-center underline" href={"/teams/" + encodeURIComponent(team.id)}>返回队伍管理与审核记录</Link>
    </div>
    <Form {...form}><form className="space-y-5" onSubmit={form.handleSubmit(async values => {
      const payload = buildVerifiedTeamSubmission(values, team, registrationId ? undefined : competitionId);
      const result = await command.run<{ application: { id: string } }>(registrationId ? "/api/applications/" + encodeURIComponent(registrationId) : "/api/applications", payload, registrationId ? "PUT" : "POST");
      if (result) router.push("/me/applications/" + encodeURIComponent(result.application.id));
    })}>
      <fieldset className="min-w-0 space-y-5" disabled={command.pending}>
        <FormField control={form.control} name="statement" render={({ field }) => <FormItem><FormLabel>报名说明</FormLabel><FormControl><Textarea {...field} maxLength={10000} /></FormControl><FormMessage /></FormItem>} />
        <div className="space-y-3"><h3 className="font-semibold">指导老师{advisorsRequired ? "（必填）" : "（可选）"}</h3>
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
        <Button className="min-h-11" loading={command.pending} disabled={members.length < 2} type="submit">{command.pending ? "正在提交…" : registrationId ? "重新提交报名" : "确认名单并提交报名"}</Button>
      </fieldset>
      <CommandFeedback {...command} />
    </form></Form>
  </section></Card>;
}
