import Link from "next/link";
import { ArrowUpRight, Crown, Shield, Mail, MessageCircle, Trophy } from "lucide-react";

import { getSiteTeam } from "@/lib/data/site-team";
import { ContactButton } from "@/components/messaging/contact-button";
import { NewFooter } from "@/components/marketing/new-footer";
import { NewNavbar } from "@/components/marketing/new-navbar";
import { Section } from "@/components/marketing/section";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const joinContacts = [
  {
    label: "微信",
    value: "-84025375",
    note: "添加请备注：专业 + 姓名",
  },
  {
    label: "校内邮箱",
    value: "241615220@m.gduf.edu.cn",
    note: "面向校内同学、老师，用于加入网站建设、资料维护、赛事信息整理等共建工作。",
  },
  {
    label: "共建反馈入口",
    value: "GitHub Issues",
    href: "https://github.com/GDUF-quantitative/ai-data-competitions-ui/issues",
    note: "用于提交功能建议、问题反馈、文档改进与协作共建需求。",
  },
  {
    label: "电话",
    value: "19210109091",
    note: "工作日 09:00 - 18:00",
  },
];

const platformHighlights = [
  {
    label: "平台定位",
    value: "学院竞赛管理与问答平台",
    className:
      "border-sky-200/80 bg-[linear-gradient(135deg,rgba(240,249,255,0.98),rgba(224,242,254,0.9))]",
    labelClassName: "text-sky-700",
  },
  {
    label: "核心链路",
    value: "发布通知、组织报名、审核流转与资料沉淀",
    className:
      "border-cyan-200/80 bg-[linear-gradient(135deg,rgba(236,254,255,0.98),rgba(207,250,254,0.88))]",
    labelClassName: "text-cyan-700",
  },
  {
    label: "团队职责",
    value: "产品规划、技术实现、内容维护与日常运营",
    className:
      "border-indigo-200/80 bg-[linear-gradient(135deg,rgba(238,242,255,0.98),rgba(224,231,255,0.9))]",
    labelClassName: "text-indigo-700",
  },
];

type Member = Awaited<ReturnType<typeof getSiteTeam>>[number];

function MemberName({ member }: { member: Member }) {
  return (
    <div id={"member-" + member.id} className="flex flex-wrap items-center gap-3 scroll-mt-28">
      <h3 className={cn("font-semibold", member.bio && "text-xl")}>
        <Link href={`/profile/${member.id}`} className="inline-flex items-center gap-1 hover:text-primary hover:underline after:absolute after:inset-0 after:rounded-xl">
          {member.name} <ArrowUpRight aria-hidden="true" className="size-4 text-muted-foreground" />
        </Link>
      </h3>
      {member.contactId && <ContactButton className="relative" source={{ kind: "site", id: member.contactId }} />}
    </div>
  );
}

export default async function TeamPage() {
  const members = await getSiteTeam();
  const founders = members.filter(member => member.bio);

  return (
    <div className="relative min-h-screen bg-[linear-gradient(180deg,#f8fbff_0%,#f3f8fd_42%,#edf4fb_100%)]">
      <NewNavbar />
      <main className="safe-nav-pt">
        <Section className="pb-16 pt-6 sm:pt-10">
          <div className="mx-auto max-w-4xl space-y-10">
            <div className="space-y-3 text-center">
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                网站团队
              </h1>
              <p className="text-sm text-muted-foreground sm:text-base">
                学院竞赛管理与问答平台的建设与运营团队
              </p>
            </div>

            <Card className="overflow-hidden border-slate-200/80 bg-[linear-gradient(145deg,rgba(248,250,252,0.94),rgba(239,246,255,0.9),rgba(236,254,255,0.84))] shadow-[0_24px_60px_-48px_rgba(51,65,85,0.4)]">
              <CardContent className="space-y-6 p-6 sm:p-8">
                <div className="space-y-3">
                  <p className="text-sm leading-7 text-slate-700">
                    学院竞赛管理与问答平台围绕比赛信息发布、通知触达、报名审核和经验沉淀搭建统一入口，面向学生、指导老师与赛事管理员提供清晰稳定的竞赛服务。
                  </p>
                  <p className="text-sm leading-7 text-slate-600">
                    网站团队负责平台规划、系统开发、内容维护与日常运营，持续优化竞赛服务链路，减少信息分散和流程割裂。
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  {platformHighlights.map((item) => (
                    <div
                      key={item.label}
                      className={cn(
                        "rounded-2xl border px-5 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]",
                        item.className,
                      )}
                    >
                      <p
                        className={cn(
                          "text-xs font-semibold tracking-[0.18em] uppercase",
                          item.labelClassName,
                        )}
                      >
                        {item.label}
                      </p>
                      <p className="mt-2 text-base font-semibold leading-7 text-slate-900">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <div className="space-y-4">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Crown className="size-5 text-amber-600" />
                创始人
              </h2>
              {founders.map((member) => (
                <Card
                  key={member.key}
                  className="relative border-border/70 bg-[linear-gradient(135deg,rgba(183,140,64,0.04),rgba(17,24,39,0.02))]"
                >
                  <CardContent className="p-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
                      <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
                        <Crown className="size-7" />
                      </div>
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <MemberName member={member} />
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            {member.title}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {member.role} · {member.college}
                        </p>
                        <p className="text-sm leading-6 text-slate-700">
                          {member.bio}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Mail className="size-3.5" />
                          {member.email}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="space-y-4">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Trophy className="size-5 text-amber-600" />
                比赛管理员
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {members.filter(member => member.title === "比赛管理员").map((admin) => (
                  <Card key={admin.key} className="relative border-border/70">
                    <CardContent className="p-4">
                      <MemberName member={admin} />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Shield className="size-5 text-indigo-600" />
                安全管理员
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {members.filter(member => member.title === "安全管理员").map((admin) => (
                  <Card key={admin.key} className="relative border-border/70">
                    <CardContent className="p-4">
                      <MemberName member={admin} />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <MessageCircle className="size-5 text-emerald-600" />
                加入我们
              </h2>
              <Card className="border-border/70">
                <CardContent className="space-y-4 p-6">
                  <p className="text-sm leading-6 text-slate-700">
                    欢迎对竞赛组织、平台运营和技术建设感兴趣的老师与同学加入我们，一起把学院竞赛服务做得更好。
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {joinContacts.map((contact) => (
                      <div
                        key={contact.label}
                        className="rounded-lg border border-border/70 bg-background p-3"
                      >
                        <p className="text-xs font-medium text-muted-foreground">
                          {contact.label}
                        </p>
                        {contact.href ? (
                          <a
                            className="break-all text-sm font-semibold text-primary underline-offset-4 hover:underline"
                            href={contact.href}
                            rel="noreferrer"
                            target="_blank"
                          >
                            {contact.value}
                          </a>
                        ) : (
                          <p className="text-sm font-semibold">{contact.value}</p>
                        )}
                        <p className="mt-1 text-xs text-muted-foreground">{contact.note}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </Section>
      </main>
      <NewFooter />
    </div>
  );
}
