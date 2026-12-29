import { ChevronDown } from "lucide-react";
import { redirect } from "next/navigation";
import { getWebSession } from "@/lib/web-session";
import { listPublishedClubContentsForModeration } from "@/lib/data/club-content";
import { ClubContentManageList } from "@/components/clubs-admin/club-content-manage-list";

export default async function ClubGovernancePage() {
  const session = await getWebSession();
  if (!session?.user.capabilities.canModerateClubContent) redirect("/errors/forbidden");
  const data = await listPublishedClubContentsForModeration();
  const groups = new Map<string, typeof data>();
  for (const row of data) {
    const group = groups.get(row.clubSlug);
    if (group) group.push(row);
    else groups.set(row.clubSlug, [row]);
  }

  return (
    <div className="space-y-5 px-4 lg:px-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold">已发布社团内容治理</h1>
        <p className="text-sm text-muted-foreground">
          可在此下线已发布的内容。编辑内容需要对应社团的授权。
        </p>
      </header>

      {groups.size === 0 ? <p>暂无已发布内容。</p> : null}
      {Array.from(groups, ([slug, contents]) => (
        <details key={slug} open className="group overflow-hidden rounded-lg border bg-card text-card-foreground">
          <summary className="cursor-pointer list-none bg-secondary/60 px-4 py-3 hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
            <h2 className="flex items-center gap-3 text-base font-semibold">
              <span className="min-w-0 break-words">{contents[0].clubName || slug}</span>
              <span className="ml-auto shrink-0 text-sm font-normal tabular-nums text-secondary-foreground">
                {contents.length} 条
              </span>
              <ChevronDown aria-hidden="true" className="size-4 shrink-0 -rotate-90 group-open:rotate-0" />
            </h2>
          </summary>
          <ClubContentManageList clubId={slug} contents={contents} governance />
        </details>
      ))}
    </div>
  );
}
