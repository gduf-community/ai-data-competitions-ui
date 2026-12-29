import Link from "next/link";
import { APPLICATION_STATUS_LABEL } from "@/lib/admin-applications";

import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ApplicationRecord } from "@/lib/types";

const statusTone = {
  submitted: "info", draft: "draft", approved: "success",
  rejected: "danger", withdrawn: "warning", cancelled: "muted",
} as const;

export function ApplicationStatusBadge({ status }: { status: ApplicationRecord["status"] }) {
  if (!Object.prototype.hasOwnProperty.call(statusTone, status)) return <StatusBadge tone="muted">未知状态</StatusBadge>;
  return <StatusBadge tone={statusTone[status]}>{APPLICATION_STATUS_LABEL[status]}</StatusBadge>;
}

interface ApplicationStatusTimelineProps {
  application: ApplicationRecord;
}

export function ApplicationStatusTimeline({
  application,
}: ApplicationStatusTimelineProps) {
  const modeLabel = application.mode === "team" ? "团队报名" : "个人报名";

  return (
    <Link href={`/me/applications/${application.id}`} className="block transition-colors hover:[&_[data-slot=card]]:border-primary">
      <Card className="gap-4 border-border py-4">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 px-4">
          <div className="min-w-0 space-y-2">
            <CardTitle className="text-lg leading-7">{application.competitionTitle}</CardTitle>
            {application.readOnly ? (
              <Badge variant="secondary" className="w-fit text-xs">
                组员只读
              </Badge>
            ) : null}
            <p className="text-sm text-muted-foreground">
              提交时间：{application.submittedAt} · {modeLabel}
            </p>
          </div>
          <ApplicationStatusBadge status={application.status} />
        </CardHeader>
        <CardContent className="space-y-4 px-4 text-sm">
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <p className="text-muted-foreground">申请人</p>
              <p className="font-medium">{application.applicantName}</p>
            </div>
            <div>
              <p className="text-muted-foreground">学院与专业</p>
              <p className="font-medium">
                {application.college} · {application.major}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">审核人</p>
              <p className="font-medium">{application.reviewer || "—"}</p>
            </div>
          </div>
          {application.note ? (
            <div className="border-t pt-3">
              <p className="text-muted-foreground">处理备注</p>
              <p className="mt-2 leading-7">{application.note}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </Link>
  );
}
