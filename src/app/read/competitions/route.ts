import { renderCompetitionList } from "@/lib/read-html";
import {
  readNotFoundResponse,
  readPageResponse,
  readUnavailableResponse,
} from "@/lib/read-route-response";
import {
  isPublicCompetitionStatus,
  toReadableCompetitionSummary,
} from "@/lib/public-readable";
import { listReadableCompetitionPage } from "@/lib/data/competitions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PAGE_SIZE = 20;

function parsePage(raw: string | null): number | null {
  if (raw === null) return 1;
  if (!/^[1-9][0-9]*$/.test(raw)) return null;
  const page = Number(raw);
  if (!Number.isSafeInteger(page) || (page - 1) * PAGE_SIZE > 1_000_000) {
    return null;
  }
  return page;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const page = parsePage(url.searchParams.get("page"));
  if (page === null) return readNotFoundResponse();

  try {
    const result = await listReadableCompetitionPage(
      PAGE_SIZE,
      (page - 1) * PAGE_SIZE,
    );
    if (!Array.isArray(result.competitions)) {
      throw new Error("Competition list response is malformed");
    }
    const competitions = result.competitions;
    const items = competitions
      .filter((item) => isPublicCompetitionStatus(item.status))
      .map(toReadableCompetitionSummary);
    const total =
      Number.isSafeInteger(result.total) && result.total >= 0
        ? result.total
        : items.length;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (page > pages) return readNotFoundResponse();
    const bodyHtml = renderCompetitionList({
      items,
      page,
      pages,
      total,
    });

    return readPageResponse({
      title: "公开比赛",
      bodyHtml,
      readUrl: url.pathname + url.search,
    });
  } catch (error) {
    return readUnavailableResponse({
      retryHref: url.pathname + url.search,
      scope: "competitions",
      error,
    });
  }
}
