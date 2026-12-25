"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { teamSizeError, verifiedTeamFormSchema } from "@/lib/contracts/teams";
import type { Competition } from "@/lib/types";
import { Form } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTeamCommand } from "@/hooks/use-team-command";
import { CommandFeedback, TeamRegistrationFields } from "@/components/teams/team-workspace";

type Values = z.infer<ReturnType<typeof verifiedTeamFormSchema>>;
export function buildVerifiedTeamSubmission(values: Values, team: { id: string; version: number; selectedSubTrack: string | null }, competitionId?: string) {
  return {
    ...(competitionId ? { competitionId, mode: "team" as const } : {}),
    teamId: team.id, expectedTeamVersion: team.version,
    selectedSubTrack: team.selectedSubTrack ?? undefined, statement: values.statement, advisors: values.advisors,
  };
}
export function VerifiedTeamApplicationForm({ competition, team, members, registrationId, initialData }: {
  competition: Pick<Competition, "id" | "minTeamSize" | "maxTeamSize" | "advisorsRequired" | "maxAdvisors">;
  team: { id: string; name: string; version: number; selectedSubTrack: string | null };
  members: Array<{ name: string; role: "captain" | "member" }>;
  registrationId?: string; initialData?: Values;
}) {
  const router = useRouter();
  const command = useTeamCommand(router.refresh);
  const { advisorsRequired = false, maxAdvisors = 5 } = competition;
  const sizeError = teamSizeError(members.length, competition);
  const schema = useMemo(() => verifiedTeamFormSchema(advisorsRequired, maxAdvisors), [advisorsRequired, maxAdvisors]);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initialData ?? { statement: "", advisors: [] } });
  return <Card asChild className="gap-5 p-5"><section>
    <h2 className="text-xl font-semibold">{registrationId ? "修改已确认队伍的报名" : "确认队伍名单并报名"}</h2>
    <div className="space-y-2 rounded-lg bg-muted p-4 text-sm">
      <p className="break-words font-semibold">{team.name}{team.selectedSubTrack ? " · " + team.selectedSubTrack : ""}</p>
      <p>成员来自本人入队确认，提交时由服务器保存资料快照；这里不能代填或修改身份信息。</p>
      <p>{registrationId ? "补交保留原成员快照和历史修订。" : initialData ? "已带入建队时填写的报名资料。请核对后提交，提交后名单将冻结。" : "正式提交后冻结队伍名单。"}</p>
      <ul className="space-y-1">{members.map((member, index) => <li key={index}>{member.name} · {member.role === "captain" ? "队长" : "正式成员"}</li>)}</ul>
      <Link className="inline-flex min-h-11 items-center underline" href={"/teams/" + encodeURIComponent(team.id)}>返回队伍管理</Link>
    </div>
    <Form {...form}><form className="space-y-5" onSubmit={form.handleSubmit(async values => {
      if (sizeError) return;
      const payload = buildVerifiedTeamSubmission(values, team, registrationId ? undefined : competition.id);
      const result = await command.run<{ application: { id: string } }>(registrationId ? "/api/applications/" + encodeURIComponent(registrationId) : "/api/applications", payload, registrationId ? "PUT" : "POST");
      if (result) router.push("/me/applications/" + encodeURIComponent(result.application.id));
    })}>
      <fieldset className="min-w-0 space-y-5" disabled={command.pending}>
        <TeamRegistrationFields advisorsRequired={advisorsRequired} maxAdvisors={maxAdvisors} />
        {sizeError && <p role="alert">{sizeError}</p>}
        <Button className="min-h-11" loading={command.pending} disabled={Boolean(sizeError)} type="submit">{command.pending ? "正在提交…" : registrationId ? "重新提交报名" : "确认名单并提交报名"}</Button>
      </fieldset>
      <CommandFeedback {...command} />
    </form></Form>
  </section></Card>;
}
