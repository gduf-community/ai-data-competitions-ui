import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Award, Calendar } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { RichTextContent } from "@/components/shared/rich-text-content";
import { getPublishedExperiencePost } from "@/lib/web-data";

interface ExperiencePostPageProps {
  params: Promise<{ id: string; postId: string }>;
}

export default async function ExperiencePostPage({
  params,
}: ExperiencePostPageProps) {
  const { id, postId } = await params;
  const post = await getPublishedExperiencePost(id, postId);

  if (!post) {
    notFound();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-4">
        <Button asChild variant="ghost">
          <Link href={`/profile/${id}`}><ArrowLeft />返回个人主页</Link>
        </Button>
        <Button asChild variant="link">
          <Link href={`/read/profiles/${encodeURIComponent(id)}/experiences/${encodeURIComponent(postId)}`}>简洁阅读</Link>
        </Button>
      </div>

      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-foreground">{post.title}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted-foreground">{post.userName}</span>
          {post.awardLevel && (
            <Badge
              variant="secondary"
              className="rounded-full"
            >
              <Award className="mr-1 size-3" />
              {post.awardLevel}
            </Badge>
          )}
          {post.competitionTitle && (
            <span className="text-sm text-muted-foreground">
              {post.competitionTitle}
            </span>
          )}
          {post.publishedAt && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Calendar className="size-3" />
              {post.publishedAt}
            </span>
          )}
        </div>
      </div>

      <Card className="py-0 shadow-sm">
        <CardContent className="p-6 sm:p-8">
          <RichTextContent
            html={post.content}
            className="text-sm leading-7 text-foreground"
          />
        </CardContent>
      </Card>
    </div>
  );
}
