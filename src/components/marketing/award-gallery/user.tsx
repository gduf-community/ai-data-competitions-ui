import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import type { AwardUserCertificates } from "@/lib/contracts/award-gallery";
import { CertificateGallery } from "./certificates";

export function userAwardsHref(
  userId: string,
  selection: { page?: number; levels?: string[]; excludeLevels?: string[] } = {},
) {
  const base = `/profile/${encodeURIComponent(userId)}/awards`;
  const params = new URLSearchParams();
  if (selection.page !== undefined && selection.page > 1) {
    params.set("page", String(selection.page));
  }
  for (const level of selection.levels ?? []) params.append("levels", level);
  for (const level of selection.excludeLevels ?? []) {
    params.append("excludeLevels", level);
  }
  return params.size ? `${base}?${params}` : base;
}

export function UserAwardGallery({
  data,
  selectedLevels,
  excludedLevels,
}: {
  data: AwardUserCertificates;
  selectedLevels?: string[];
  excludedLevels?: string[];
}) {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="名人堂"
        title={`${data.userName} 的获奖证书`}
        actions={<Button asChild variant="outline"><Link href={`/profile/${encodeURIComponent(data.userId)}`}>返回个人名人堂</Link></Button>}
      />
      <CertificateGallery
        data={data}
        selectedLevels={selectedLevels}
        excludedLevels={excludedLevels}
        href={query => userAwardsHref(data.userId, query)}
      />
    </div>
  );
}
