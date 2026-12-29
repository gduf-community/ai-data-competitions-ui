import {
  readNotFoundResponse,
  readPageResponse,
  readUnavailableResponse,
} from "@/lib/read-route-response";
import { renderExperienceRead } from "@/lib/read-html";
import { toReadableExperience } from "@/lib/public-readable";
import { getPublishedExperiencePost } from "@/lib/data/profiles";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ userId: string; postId: string }> },
) {
  const url = new URL(request.url);
  const { userId, postId } = await params;

  try {
    const post = await getPublishedExperiencePost(userId, postId);
    if (!post) return readNotFoundResponse();

    const readable = toReadableExperience(post);
    const bodyHtml = renderExperienceRead(readable);
    return readPageResponse({
      title: readable.title,
      bodyHtml,
      readUrl: url.pathname + url.search,
    });
  } catch (error) {
    return readUnavailableResponse({
      retryHref: url.pathname + url.search,
      scope: "profiles/[userId]/experiences/[postId]",
      error,
    });
  }
}
