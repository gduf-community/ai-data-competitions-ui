import { clubsData } from "@/lib/data/clubs";
import { renderClubContentRead } from "@/lib/read-html";
import {
  readNotFoundResponse,
  readPageResponse,
  readUnavailableResponse,
} from "@/lib/read-route-response";
import { toReadableClubContent } from "@/lib/public-readable";
import { getPublishedClubContentById } from "@/lib/data/club-content";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string; contentId: string }> },
) {
  const url = new URL(request.url);
  const { slug, contentId } = await params;

  const club = clubsData.find((item) => item.id === slug);
  if (!club) return readNotFoundResponse();

  try {
    const content = await getPublishedClubContentById(contentId, slug);
    if (!content || content.clubSlug !== slug) return readNotFoundResponse();

    const readable = toReadableClubContent(content, club.name);
    if (!readable) return readNotFoundResponse();

    const bodyHtml = renderClubContentRead(readable);
    return readPageResponse({
      title: readable.title,
      bodyHtml,
      readUrl: url.pathname + url.search,
    });
  } catch (error) {
    return readUnavailableResponse({
      retryHref: url.pathname + url.search,
      scope: "clubs/[slug]/[contentId]",
      error,
    });
  }
}
