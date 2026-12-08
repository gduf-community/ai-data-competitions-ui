import type {
  ClubContentType,
  CompetitionStatus,
  NoticeDeliveryScope,
  NoticePriority,
  RegistrationMode,
} from "@/lib/types";

/**
 * Data-only contract for the public read-only fallback. Every field here is
 * explicitly selected; internal rows, attachments, author ids and review data
 * never enter this shape.
 */
export interface PublicReadableCompetitionSummary {
  kind: "competition";
  id: string;
  title: string;
  status: CompetitionStatus;
  competitionYear: number;
  category: string;
  summary: string;
  department: string;
  registrationMode: RegistrationMode;
  registrationStartAt: string | null;
  registrationEndAt: string | null;
  eventStartAt: string | null;
  eventEndAt: string | null;
  canonicalHref: string;
  readHref: string;
}

export interface PublicReadableAttachment {
  id: string;
  name: string;
  href: string;
}

export interface PublicReadableCompetition extends PublicReadableCompetitionSummary {
  location: string;
  descriptionHtml: string;
  timeline: Array<{ label: string; date: string; description: string }>;
  faqs: Array<{ question: string; answer: string }>;
  attachments: PublicReadableAttachment[];
}

export interface PublicReadableClubContent {
  kind: "club_content";
  id: string;
  clubSlug: string;
  clubName: string;
  contentType: ClubContentType;
  title: string;
  contentHtml: string;
  publishedAt: string | null;
  recruitmentStartAt: string | null;
  recruitmentEndAt: string | null;
  eventStartAt: string | null;
  eventEndAt: string | null;
  eventLocation: string | null;
  canonicalHref: string;
  readHref: string;
}

export interface PublicReadableNotice {
  kind: "notice";
  id: string;
  title: string;
  contentHtml: string;
  priority: NoticePriority;
  deliveryScope: NoticeDeliveryScope;
  competitionTitle: string | null;
  publishedAt: string | null;
  canonicalHref: string;
  readHref: string;
}

export interface PublicReadableExperienceSummary {
  kind: "experience_summary";
  id: string;
  userId: string;
  userName: string;
  title: string;
  excerpt: string;
  competitionTitle: string;
  awardLevel: string;
  publishedAt: string;
  canonicalHref: string;
  readHref: string;
}

export interface PublicReadableExperience {
  kind: "experience";
  id: string;
  userId: string;
  userName: string;
  title: string;
  contentHtml: string;
  competitionTitle: string;
  awardLevel: string;
  publishedAt: string | null;
  canonicalHref: string;
  readHref: string;
}

export type PublicReadableContent =
  | PublicReadableCompetition
  | PublicReadableClubContent
  | PublicReadableNotice
  | PublicReadableExperienceSummary
  | PublicReadableExperience;
