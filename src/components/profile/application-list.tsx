"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/i18n/toast";

import type { ApplicationRecord } from "@/lib/types";
import { fetchWithCsrf } from "@/lib/security/csrf-client";
import { ApplicationStatusTimeline } from "@/components/competitions/application-status-timeline";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";

interface ApplicationListProps {
  applications: ApplicationRecord[];
}

export function ApplicationList({ applications }: ApplicationListProps) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const deleteButtonRefs = useRef(new Map<string, HTMLButtonElement>());

  async function handleDelete(id: string, title: string) {
    if (!window.confirm(`确定删除「${title}」的报名记录吗？删除后无法恢复。`)) return;
    const currentIndex = applications.findIndex((item) => item.id === id);
    const next =
      applications.slice(currentIndex + 1).find((item) => !item.readOnly) ??
      applications.slice(0, currentIndex).reverse().find((item) => !item.readOnly) ??
      applications.find((item) => item.id !== id && !item.readOnly) ??
      null;
    setDeletingId(id);
    try {
      const res = await fetchWithCsrf(`/api/me/applications/${id}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "删除失败" }));
        throw new Error(err.message);
      }

      toast.success("报名记录已删除");
      router.refresh();
      requestAnimationFrame(() => {
        const target = next ? deleteButtonRefs.current.get(next.id) : null;
        (target ?? listRef.current)?.focus();
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div
      ref={listRef}
      tabIndex={-1}
      aria-label="我的报名列表"
      className="space-y-4 outline-none"
    >
      {applications.map((application) => (
        <div key={application.id} className="group space-y-1.5">
          {!application.readOnly ? (
            <Button
              ref={(node) => {
                if (node) deleteButtonRefs.current.set(application.id, node);
                else deleteButtonRefs.current.delete(application.id);
              }}
              loading={deletingId === application.id}
              variant="ghost"
              size="icon"
              aria-label={`删除报名：${application.competitionTitle}`}
              title="删除报名"
              className="ml-auto flex size-11 transition-opacity md:size-8 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
              disabled={deletingId === application.id}
              onClick={() => void handleDelete(application.id, application.competitionTitle)}
            >
              <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
            </Button>
          ) : null}
          <ApplicationStatusTimeline application={application} />
        </div>
      ))}
    </div>
  );
}
