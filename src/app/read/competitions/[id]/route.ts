import { renderCompetitionRead } from "@/lib/read-html";
import {
  readNotFoundResponse,
  readPageResponse,
  readUnavailableResponse,
} from "@/lib/read-route-response";
import { toReadableCompetitionDetail } from "@/lib/public-readable";
import { getPublicCompetition } from "@/lib/data/competitions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const url = new URL(request.url);
  const { id } = await params;

  try {
    const competition = await getPublicCompetition(id, { trackView: false });
    const readable = competition
      ? toReadableCompetitionDetail(competition)
      : null;
    if (!readable) return readNotFoundResponse();

    const bodyHtml = renderCompetitionRead(readable);
    return readPageResponse({
      title: readable.title,
      bodyHtml,
      readUrl: url.pathname + url.search,
    });
  } catch (error) {
    return readUnavailableResponse({
      retryHref: url.pathname + url.search,
      scope: "competitions/[id]",
      error,
    });
  }
}
