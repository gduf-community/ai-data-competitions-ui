import {
  readPageResponse,
  readUnavailableResponse,
} from "@/lib/read-route-response";
import { renderNoticeList } from "@/lib/read-html";
import { toReadableNotice } from "@/lib/public-readable";
import { listPublishedNoticePage } from "@/lib/data/portal";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PAGE_SIZE = 20;
const MAX_PAGE = 10_000 / PAGE_SIZE + 1;

function parsePage(raw: string | null) {
  if (!raw) return 1;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return Math.min(MAX_PAGE, parsed);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    let page = parsePage(url.searchParams.get("page"));
    let result = await listPublishedNoticePage(PAGE_SIZE, (page - 1) * PAGE_SIZE);
    const total =
      Number.isFinite(result.total) && result.total >= 0
        ? result.total
        : result.notices.length;
    const pages = Math.min(MAX_PAGE, Math.max(1, Math.ceil(total / PAGE_SIZE)));
    if (page > pages) {
      page = pages;
      result = await listPublishedNoticePage(PAGE_SIZE, (page - 1) * PAGE_SIZE);
    }
    const notices = result.notices.map(toReadableNotice);
    const bodyHtml = renderNoticeList(notices, { page, pages, total });
    return readPageResponse({
      title: "通知公告",
      bodyHtml,
      readUrl: url.pathname + url.search,
    });
  } catch (error) {
    return readUnavailableResponse({
      retryHref: url.pathname + url.search,
      scope: "notifications",
      error,
    });
  }
}
