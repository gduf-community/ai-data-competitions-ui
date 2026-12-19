import { StatusBadge } from "@/components/ui/badge";
import type { CompetitionStatus } from "@/lib/types";

const statusMap: Record<
  CompetitionStatus,
  { label: string; tone: React.ComponentProps<typeof StatusBadge>["tone"] }
> = {
  draft: {
    label: "草稿",
    tone: "draft",
  },
  registration_open: {
    label: "报名中",
    tone: "success",
  },
  upcoming: {
    label: "即将开始",
    tone: "warning",
  },
  in_progress: {
    label: "进行中",
    tone: "info",
  },
  finished: {
    label: "已结束",
    tone: "muted",
  },
  previous_recording: {
    label: "往期比赛补录中",
    tone: "violet",
  },
  archived: {
    label: "已归档",
    tone: "muted",
  },
};

interface CompetitionStatusBadgeProps {
  status: CompetitionStatus;
}

export function CompetitionStatusBadge({
  status,
}: CompetitionStatusBadgeProps) {
  const config = statusMap[status];

  return <StatusBadge tone={config.tone}>{config.label}</StatusBadge>;
}
