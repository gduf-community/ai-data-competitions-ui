import "server-only";
import { cache } from "react";
import { readAPI, readOptionalAPI } from "@/lib/web-api";
import { withPublicationDates, type Wire } from "@/lib/data/publication";
import type { ClubContentType } from "@/lib/types";
import type {
  ClubContactRow, ClubContentRow, ClubContentSummaryRow, ManagedClubContentSummary, PublicClubContent,
} from "@/lib/contracts/clubs";

function clubDates<T extends Wire<ClubContentSummaryRow>>(row: T) {
  return {
    ...withPublicationDates(row),
    recruitmentStartAt: row.recruitmentStartAt ? new Date(row.recruitmentStartAt) : null,
    recruitmentEndAt: row.recruitmentEndAt ? new Date(row.recruitmentEndAt) : null,
    eventStartAt: row.eventStartAt ? new Date(row.eventStartAt) : null,
    eventEndAt: row.eventEndAt ? new Date(row.eventEndAt) : null,
  };
}

export async function getClubContentPage(slug: string, type: ClubContentType, limit: number, offset: number) {
  const result = await readAPI<{
    data: Wire<ClubContentSummaryRow>[]; counts: Record<ClubContentType, number>;
    contacts: Pick<ClubContactRow, "contactType" | "label" | "value">[];
    pagination: { total: number; limit: number; offset: number };
  }>(`/api/clubs/${encodeURIComponent(slug)}/contents?overview=1&type=${type}&limit=${limit}&offset=${offset}`);
  return { ...result, data: result.data.map(clubDates) };
}

export async function getPublishedClubContentById(contentId: string, slug: string) {
  const payload = await readOptionalAPI<{ data: Wire<PublicClubContent> }>(
    `/api/clubs/${encodeURIComponent(slug)}/contents/${encodeURIComponent(contentId)}`,
  );
  return payload ? clubDates(payload.data) : null;
}

export const getManagedClubs = cache(async () => {
  const { data } = await readAPI<{
    data: { slug: string; name: string; shortName: string; canManageContent: boolean }[];
  }>("/api/admin/clubs");
  return data.filter(club => club.canManageContent);
});

export async function listManagedClubContents(slug: string) {
  const { data } = await readAPI<{ data: Wire<ManagedClubContentSummary>[] }>(
    `/api/admin/clubs/${encodeURIComponent(slug)}/contents`,
  );
  return data.map(clubDates);
}

export async function listPublishedClubContentsForModeration() {
  const { data } = await readAPI<{ data: Wire<ManagedClubContentSummary & { clubName: string }>[] }>(
    "/api/admin/clubs/contents?status=published",
  );
  return data.map(clubDates);
}

export async function getManagedClubContent(slug: string, contentId: string) {
  const result = await readOptionalAPI<{ data: Wire<ClubContentRow>; canEdit: boolean }>(
    `/api/admin/clubs/${encodeURIComponent(slug)}/contents/${encodeURIComponent(contentId)}`,
  );
  if (!result) return null;
  const { reviewedAt, archivedAt } = result.data;
  return {
    ...result,
    data: {
      ...clubDates(result.data),
      reviewedAt: reviewedAt ? new Date(reviewedAt) : null,
      archivedAt: archivedAt ? new Date(archivedAt) : null,
    },
  };
}

export async function getAdminClubContacts(slug: string) {
  const { data } = await readAPI<{ data: ClubContactRow[] }>(`/api/admin/clubs/${encodeURIComponent(slug)}/contacts`);
  return data;
}
