import "server-only";
import { readAPI, readOptionalAPI } from "@/lib/web-api";
import { withPublicationDates, type Wire } from "@/lib/data/publication";
import { publicProfileSchema } from "@/lib/contracts/profiles";
import type {
  ExperiencePostRow, ExperiencePostSummaryRow, MeProfileData, PublicExperiencePost, TitleInfo,
} from "@/lib/contracts/profiles";
import { deriveReadableExcerpt } from "@/lib/public-readable";

export function getMeProfile() {
  return readAPI<{ data: MeProfileData; titles: TitleInfo[] }>("/api/me/profile");
}

export async function listMyExperiencePosts() {
  const { data } = await readAPI<{ data: Wire<ExperiencePostSummaryRow>[] }>("/api/me/experience-posts");
  return data.map(withPublicationDates);
}

export async function getMyExperiencePost(postId: string) {
  const payload = await readOptionalAPI<{ data: Wire<ExperiencePostRow> }>(
    "/api/me/experience-posts/" + encodeURIComponent(postId),
  );
  return payload ? withPublicationDates(payload.data) : null;
}

export async function getPublicProfile(userId: string) {
  const payload = await readOptionalAPI<{ profile: unknown }>("/api/profiles/" + encodeURIComponent(userId));
  if (!payload?.profile) return null;
  const profile = publicProfileSchema.parse(payload.profile);
  return {
    ...profile,
    experiencePosts: profile.experiencePosts.map((post) => ({
      ...post,
      excerpt: deriveReadableExcerpt(post.content, post.excerpt),
    })),
  };
}

export async function getPublishedExperiencePost(userId: string, postId: string) {
  const payload = await readOptionalAPI<{ post: PublicExperiencePost }>(
    "/api/profiles/" + encodeURIComponent(userId) + "/experiences/" + encodeURIComponent(postId),
  );
  return payload?.post ?? null;
}
