import { buildAwardPictureSources } from "@/components/marketing/certificate-card";
import { PageMain } from "@/components/shared/page-header";
import { LazyFillImage } from "@/components/shared/lazy-fill-image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Award, Calendar, Trophy } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { displayAwardLevel } from "@/lib/award-level";
import { getVisibleAwardById } from "@/lib/data/honors";

interface AwardDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}

export default async function AwardDetailPage({
  params, searchParams,
}: AwardDetailPageProps) {
  const { id } = await params;
  const { from } = (await searchParams) ?? {};
  const returnTo = typeof from === "string" && /^\/awards(?:\/year\/[1-9]\d{3}(?:\/[0-9a-f-]{36})?)?\?[^#\\]+$/.test(from)
    ? `${from}#hit-${encodeURIComponent(id)}` : "/awards";
  const award = await getVisibleAwardById(id);

  if (!award) {
    notFound();
  }


  return (
    <>
      <PageMain className="max-w-6xl md:pt-8">
        <div className="space-y-6">
          <nav aria-label="荣誉导航" className="text-sm text-muted-foreground">
            <Link href={returnTo} className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary">{returnTo === "/awards" ? "返回荣誉展示" : "返回搜索结果"}</Link>
          </nav>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_360px]">
            <Card className="overflow-hidden border-border bg-card shadow-sm">
              <CardContent className="p-0">
                <div className="relative aspect-[4/3] w-full bg-muted">
                  <LazyFillImage
                    src={award.imageUrl || award.imageSources?.find(source => source.imageUrl)?.imageUrl}
                    sourceSets={buildAwardPictureSources(award.imageSources, "detail")}
                    fallbackSrc={award.imageSources?.find(source => source.maxDimension === 960)?.imageUrl}
                    alt={`${award.competitionTitle} 奖状`}
                    sizes="(max-width: 1024px) 100vw, 60vw"
                    className="object-contain"
                    priority
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="border-border bg-card shadow-sm">
              <CardContent className="flex h-full flex-col gap-5 p-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                    <Trophy className="size-5" />
                    <span className="text-sm font-medium">奖状详情</span>
                  </div>
                  <div className="space-y-2">
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                      {award.competitionTitle}
                    </h1>
                    <p className="text-sm leading-6 text-muted-foreground">
                      荣誉展示中的获奖证书，可查看证书大图与基础获奖信息。
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {displayAwardLevel(award) ? (
                    <Badge
                      variant="secondary"
                      className="rounded-full bg-amber-50 text-amber-800 hover:bg-amber-50 dark:bg-amber-400/10 dark:text-amber-300"
                    >
                      <Award className="size-3" />
                      {displayAwardLevel(award)}
                    </Badge>
                  ) : null}
                  {award.awardYear != null ? (
                    <Badge
                      variant="outline"
                      className="rounded-full border-border bg-muted/50 text-muted-foreground"
                    >
                      <Calendar className="size-3" />
                      年份：{award.awardYear}
                    </Badge>
                  ) : null}
                  {(award.memberNames.length > 0
                    ? award.memberNames
                    : [award.userName]
                  )
                    .slice(0, 6)
                    .map((name) => (
                      <Badge
                        key={name}
                        variant="outline"
                        className="rounded-full border-border bg-muted/50 text-muted-foreground"
                      >
                        获奖人：{name}
                      </Badge>
                    ))}
                  {award.memberNames.length > 6 ? (
                    <Badge
                      variant="outline"
                      className="rounded-full border-border bg-muted/50 text-muted-foreground"
                    >
                      +{award.memberNames.length - 6} 人
                    </Badge>
                  ) : null}
                  <Badge
                    variant="outline"
                    className="rounded-full border-border bg-muted/50 text-muted-foreground"
                  >
                    <Calendar className="size-3" />
                    上传日期：{new Date(award.createdAt).toLocaleDateString("zh-CN")}
                  </Badge>
                </div>

                <div className="rounded-2xl border border-border bg-muted/50 p-4 text-sm text-muted-foreground">
                  该奖状已通过审核，并展示在荣誉展示中。
                </div>

                <div className="mt-auto flex flex-wrap gap-3">
                  <Button asChild>
                    <Link
                      href={`/competitions/${award.competitionId}`}
                      className="scroll-mt-24"
                    >
                      查看相关比赛
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/hall-of-fame" className="scroll-mt-24">
                      查看名人堂
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </PageMain>
    </>
  );
}
