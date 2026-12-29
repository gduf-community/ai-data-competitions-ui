import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RichTextContent } from "@/components/shared/rich-text-content";

import { getOptionalWebSession as auth } from "@/lib/web-session";
import { canAccessDashboard } from "@/lib/auth/authorization";
import { CompetitionDetailHeader } from "@/components/competitions/competition-detail-header";
import { PortalFooter } from "@/components/marketing/portal-footer";
import { PortalNavbar } from "@/components/marketing/portal-navbar";
import { PageMain } from "@/components/shared/page-header";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { QuestionSummaryCard } from "@/components/questions/question-summary-card";
import { CompetitionExperienceSection } from "@/components/competitions/competition-experience-section";
import { CompetitionHallOfFameSection } from "@/components/competitions/competition-hall-of-fame-section";
import { getPublicCompetition } from "@/lib/web-data";

export default async function CompetitionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const competition = await getPublicCompetition(id);

  if (!competition) {
    notFound();
  }
  if (competition.status === "draft") {
    const session = await auth();
    if (!session?.user?.role || !canAccessDashboard(session.user.role)) notFound();
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalNavbar />
      <PageMain className="editorial">
        <CompetitionDetailHeader competition={competition} />
        <div className="editorial-grid mt-8">
          <div className="col-span-full space-y-8 lg:col-span-8">
            <section className="space-y-4">
              <h2 className="editorial-heading">比赛简介</h2>
              {competition.description?.trim() ? (
                <RichTextContent html={competition.description} className="text-base text-foreground" />
              ) : <p className="editorial-meta">暂无详细介绍。</p>}
            </section>

            <section className="space-y-4 border-t pt-6">
              <h2 className="editorial-heading">时间安排</h2>
              {competition.timeline.length ? (
                <ol className="divide-y">
                  {competition.timeline.map((item, index) => (
                    <li key={index} className="grid gap-2 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
                      <span className="text-sm font-medium text-primary tabular-nums">{item.date || "待定"}</span>
                      <div className="space-y-1">
                        <p className="font-medium">{item.label}</p>
                        <p className="editorial-meta">{item.description}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : <p className="editorial-meta">暂无分阶段安排。</p>}
            </section>

            <section className="space-y-4 border-t pt-6">
              <h2 className="editorial-heading">比赛材料</h2>
              {competition.attachments?.length ? (
                <ul className="space-y-2">
                  {competition.attachments.map((name, index) => {
                    const file = competition.attachmentLinks?.[index];
                    const canDownload = file && file.name === name && typeof file.id === "string" && /^[\w-]+$/.test(file.id) &&
                      file.href === `/api/portal/competitions/${encodeURIComponent(id)}/attachments/${file.id}`;
                    return (
                      <li key={index}>
                        {canDownload ? (
                          <a href={file.href} className="inline-block min-h-8 text-primary underline underline-offset-4">{name}</a>
                        ) : <span>{name}（未提供下载链接）</span>}
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="editorial-meta">暂无公开材料。</p>}
            </section>

            <section className="space-y-4 border-t pt-6">
              <h2 className="editorial-heading">常见问题</h2>
              {competition.faqs.length ? (
                <Accordion type="single" collapsible>
                  {competition.faqs.map((faq, index) => (
                    <AccordionItem key={index} value={`faq-${index}`}>
                      <AccordionTrigger>{faq.question}</AccordionTrigger>
                      <AccordionContent className="text-base leading-7">{faq.answer}</AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              ) : <p className="editorial-meta">暂无常见问题，可前往问答讨论区提问。</p>}
            </section>
          </div>
          <aside className="col-span-full space-y-6 lg:col-span-4">
            <Suspense fallback={<LoadingStatus>正在加载相关问答…</LoadingStatus>}>
              <QuestionSummaryCard competitionId={id} />
            </Suspense>
            <Suspense fallback={<LoadingStatus>正在加载比赛名人堂…</LoadingStatus>}>
              <CompetitionHallOfFameSection competitionId={id} />
            </Suspense>
            <Suspense fallback={<LoadingStatus>正在加载经验文章…</LoadingStatus>}>
              <CompetitionExperienceSection competitionId={id} />
            </Suspense>
          </aside>
        </div>
      </PageMain>
      <PortalFooter />
    </div>
  );
}
