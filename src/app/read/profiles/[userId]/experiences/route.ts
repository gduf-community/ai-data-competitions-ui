import { renderExperienceList } from "@/lib/read-html";
import {
  readNotFoundResponse,
  readPageResponse,
  readUnavailableResponse,
} from "@/lib/read-route-response";
import { toReadableExperienceSummary } from "@/lib/public-readable";
import { getPublicProfile } from "@/lib/data/profiles";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const url = new URL(request.url);
  try {
    const { userId } = await params;
    const profile = await getPublicProfile(userId);
    if (!profile) return readNotFoundResponse();

    const posts = profile.experiencePosts.map(toReadableExperienceSummary);
    const bodyHtml = renderExperienceList({
      userId: profile.id,
      userName: profile.name || "未命名用户",
      posts,
    });
    return readPageResponse({
      title: "经验分享",
      bodyHtml,
      readUrl: url.pathname + url.search,
    });
  } catch (error) {
    return readUnavailableResponse({
      scope: "profiles/[userId]/experiences",
      retryHref: url.pathname + url.search,
      error,
    });
  }
}
