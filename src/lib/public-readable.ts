import type { PublicClubContent } from "@/lib/contracts/clubs";
import type { PublishedNoticeRecord } from "@/lib/contracts/portal";
import type { PublicExperiencePost, PublicProfile } from "@/lib/contracts/profiles";
import type {
  PublicReadableClubContent,
  PublicReadableCompetition,
  PublicReadableCompetitionSummary,
  PublicReadableExperience,
  PublicReadableExperienceSummary,
  PublicReadableNotice,
} from "@/lib/contracts/public-readable";
import type {
  PublicCompetitionDetail,
  PublicCompetitionSummary,
} from "@/lib/contracts/public-portal";
import { publicCompetitionFilterStatuses } from "@/lib/competition-status";
import {
  extractPlainTextFromHtml,
  sanitizeRichTextHtml,
} from "@/lib/security/html-sanitize";

const PUBLIC_COMPETITION_STATUSES = new Set<string>(publicCompetitionFilterStatuses);
const READABLE_HTML_OPTIONS = {
  allowPublicAssets: true,
  allowTables: true,
  preserveInvalidLinkText: true,
} as const;

/** Only the statuses the public portal itself exposes may enter /read. */
export function isPublicCompetitionStatus(status: string): boolean {
  return PUBLIC_COMPETITION_STATUSES.has(status);
}

function segment(value: string): string {
  return encodeURIComponent(value);
}

/** API public profiles may include the full body; read lists only need a bounded excerpt. */
export function deriveReadableExcerpt(
  content: string | undefined,
  excerpt: string | undefined,
): string {
  if (excerpt) return excerpt;
  const plain = extractPlainTextFromHtml(content ?? "");
  return plain.length > 200 ? `${plain.slice(0, 200)}…` : plain;
}

function readableAttachmentHref(href: string): string | null {
  try {
    const parsed = new URL(href, "https://read.invalid");
    if (parsed.origin !== "https://read.invalid" || parsed.search || parsed.hash) {
      return null;
    }
    if (
      !/^\/api\/portal\/competitions\/[A-Za-z0-9_-]+\/attachments\/[A-Za-z0-9_-]+$/.test(
        parsed.pathname,
      )
    ) {
      return null;
    }
    return parsed.pathname;
  } catch {
    return null;
  }
}

function toIso(value: Date | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Field whitelist for the readable competition list. Do not spread the API
 * object here; detail-only, attachment and admin fields must stay out.
 */
export function toReadableCompetitionSummary(
  competition: PublicCompetitionSummary,
): PublicReadableCompetitionSummary {
  return {
    kind: "competition",
    id: competition.id,
    title: competition.title,
    status: competition.status,
    competitionYear: competition.competitionYear,
    category: competition.category,
    summary: competition.summary,
    department: competition.department,
    registrationMode: competition.registrationMode,
    registrationStartAt: competition.registrationStartAt ?? null,
    registrationEndAt: competition.registrationEndAt ?? null,
    eventStartAt: competition.eventStartAt ?? null,
    eventEndAt: competition.eventEndAt ?? null,
    canonicalHref: `/competitions/${segment(competition.id)}`,
    readHref: `/read/competitions/${segment(competition.id)}`,
  };
}

/**
 * Detail projection for /read. Draft/archived rows are rejected even if an API
 * or cache regression returns them with a 200 response.
 */
export function toReadableCompetitionDetail(
  competition: PublicCompetitionDetail,
): PublicReadableCompetition | null {
  if (!isPublicCompetitionStatus(competition.status)) return null;

  return {
    ...toReadableCompetitionSummary(competition),
    location: competition.location,
    descriptionHtml: sanitizeRichTextHtml(
      competition.description ?? "",
      READABLE_HTML_OPTIONS,
    ),
    timeline: Array.isArray(competition.timeline)
      ? competition.timeline.map((item) => ({
          label: item.label,
          date: item.date,
          description: item.description,
        }))
      : [],
    faqs: Array.isArray(competition.faqs)
      ? competition.faqs.map((item) => ({
          question: item.question,
          answer: item.answer,
        }))
      : [],
    attachments: (competition.attachmentLinks ?? []).flatMap((item) => {
      const href = readableAttachmentHref(item.href);
      return href
        ? [{ id: item.id, name: item.name, href }]
        : [];
    }),
  };
}

/**
 * Club content projection for /read. The caller still checks that the returned
 * clubSlug matches the route; this function only enforces publication state.
 */
export function toReadableClubContent(
  content: PublicClubContent,
  clubName: string,
): PublicReadableClubContent | null {
  if (content.status !== "published") return null;

  return {
    kind: "club_content",
    id: content.id,
    clubSlug: content.clubSlug,
    clubName,
    contentType: content.contentType,
    title: content.title,
    contentHtml: sanitizeRichTextHtml(
      content.content ?? "",
      READABLE_HTML_OPTIONS,
    ),
    publishedAt: toIso(content.publishedAt),
    recruitmentStartAt: toIso(content.recruitmentStartAt),
    recruitmentEndAt: toIso(content.recruitmentEndAt),
    eventStartAt: toIso(content.eventStartAt),
    eventEndAt: toIso(content.eventEndAt),
    eventLocation: content.eventLocation,
    canonicalHref: `/clubs/${segment(content.clubSlug)}/${segment(content.id)}`,
    readHref: `/read/clubs/${segment(content.clubSlug)}/${segment(content.id)}`,
  };
}

export function toReadableNotice(
  notice: PublishedNoticeRecord,
): PublicReadableNotice {
  return {
    kind: "notice",
    id: notice.id,
    title: notice.title,
    contentHtml: sanitizeRichTextHtml(
      notice.content ?? "",
      READABLE_HTML_OPTIONS,
    ),
    priority: notice.priority,
    deliveryScope: notice.deliveryScope,
    competitionTitle: notice.competitionTitle,
    publishedAt: notice.publishedAt,
    canonicalHref: "/notifications",
    readHref: `/read/notifications#notice-${segment(notice.id)}`,
  };
}

export function toReadableExperience(
  post: PublicExperiencePost,
): PublicReadableExperience {
  return {
    kind: "experience",
    id: post.id,
    userId: post.userId,
    userName: post.userName,
    title: post.title,
    contentHtml: sanitizeRichTextHtml(
      post.content ?? "",
      READABLE_HTML_OPTIONS,
    ),
    competitionTitle: post.competitionTitle,
    awardLevel: post.awardLevel,
    publishedAt: post.publishedAt,
    canonicalHref: `/profile/${segment(post.userId)}/experiences/${segment(post.id)}`,
    readHref: `/read/profiles/${segment(post.userId)}/experiences/${segment(post.id)}`,
  };
}

export function toReadableExperienceSummary(
  post: PublicProfile["experiencePosts"][number],
): PublicReadableExperienceSummary {
  return {
    kind: "experience_summary",
    id: post.id,
    userId: post.userId,
    userName: post.userName,
    title: post.title,
    excerpt: post.excerpt ?? "",
    competitionTitle: post.competitionTitle,
    awardLevel: post.awardLevel,
    publishedAt: post.publishedAt,
    canonicalHref: `/profile/${segment(post.userId)}/experiences/${segment(post.id)}`,
    readHref: `/read/profiles/${segment(post.userId)}/experiences/${segment(post.id)}`,
  };
}
