import { notFound } from "next/navigation";
import { cookies, headers } from "next/headers";

import { clubsData } from "@/lib/data/clubs";
import { normalizeLocale, type AppLocale } from "@/lib/i18n";
import { ClubContentTabs } from "@/components/clubs/club-content-tabs";
import { ClubDetailHero } from "@/components/clubs/club-detail-hero";
import { NewFooter } from "@/components/marketing/new-footer";
import { NewNavbar } from "@/components/marketing/new-navbar";
import { getClubContentPage } from "@/lib/data/club-content";
import type { ClubContentType } from "@/lib/types";

const CONTENT_LIST_LIMIT = 20;

export default async function ClubDetailPage({
  params, searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;

  const club = await Promise.resolve(clubsData.find((c) => c.id === slug) ?? null);

  if (!club) {
    notFound();
  }

  const query = await searchParams;
  const rawType = query.type ?? "recruitment";
  const rawPage = query.page ?? "1";
  if (typeof rawType !== "string" || !["recruitment", "activity", "announcement", "event_summary"].includes(rawType) ||
    typeof rawPage !== "string" || !/^[0-9]+$/.test(rawPage) || !Number.isSafeInteger(Number(rawPage)) ||
    Number(rawPage) < 1 || (Number(rawPage) - 1) * CONTENT_LIST_LIMIT > 1_000_000) notFound();
  const contentType = rawType as ClubContentType;
  const page = Number(rawPage);
  const { contacts, data: items, counts, pagination } = await getClubContentPage(
    slug, contentType, CONTENT_LIST_LIMIT, (page - 1) * CONTENT_LIST_LIMIT,
  );

  const locale: AppLocale = normalizeLocale(
    (await cookies()).get("locale")?.value ??
      (await headers()).get("Accept-Language")
  );

  return (
    <div className="relative min-h-screen bg-background">
      <NewNavbar />
      <main>
        <ClubDetailHero club={club} contacts={contacts} />
        <section className="py-6 sm:py-10">
          <div className="mx-auto max-w-[1400px] px-4 md:px-6">
            <ClubContentTabs
              clubSlug={slug}
              contentType={contentType}
              items={items}
              counts={counts}
              pagination={pagination}
              locale={locale}
            />
          </div>
        </section>
      </main>
      <NewFooter />
    </div>
  );
}
