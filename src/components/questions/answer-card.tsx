import { Check } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MarkdownContent } from "./markdown-content";

interface AnswerCardProps {
  id: string;
  authorName: string;
  authorImage?: string | null;
  body: string;
  isAccepted: boolean;
  createdAt: string;
  acceptAction?: React.ReactNode;
}

function getNameInitial(name: string) {
  const normalized = name.trim();
  return normalized ? normalized.charAt(0).toUpperCase() : "U";
}

export function AnswerCard({
  authorName,
  authorImage,
  body,
  isAccepted,
  createdAt,
  acceptAction,
}: AnswerCardProps) {
  const timeLabel = new Date(createdAt).toLocaleDateString("zh-CN", {
    month: "short",
    day: "numeric",
  });

  return (
    <article className={isAccepted ? "border-t-2 border-emerald-600 pt-5" : "border-t pt-5"}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Avatar className="size-7 border border-border/70">
            <AvatarImage src={authorImage ?? undefined} alt={`${authorName} 头像`} />
            <AvatarFallback className="text-[10px]">
              {getNameInitial(authorName)}
            </AvatarFallback>
          </Avatar>
          <span>
            {authorName} · {timeLabel}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {isAccepted && (
            <Badge variant="outline" className="border-green-500/40 text-emerald-800 dark:text-emerald-300">
              <Check className="mr-1 size-3" />
              已采纳
            </Badge>
          )}
          {!isAccepted ? acceptAction : null}
        </div>
      </div>
      <MarkdownContent content={body} />
    </article>
  );
}
