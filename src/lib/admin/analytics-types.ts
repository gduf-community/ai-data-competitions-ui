export type AdminAnalyticsTabKey =
  | "overview"
  | "competitions"
  | "funnel"
  | "users"
  | "notifications"
  | "risk";

export interface AdminAnalyticsDistributionItem {
  label: string;
  value: number;
  [key: string]: string | number;
}

export interface AdminAnalyticsOverview {
  competitions: number;
  activeCompetitions: number;
  applications: number;
  pendingReviews: number;
  approvalRate: number;
  publishedNotices: number;
  thisWeekSubmissions: number;
  highRiskCompetitions: number;
  mediumRiskCompetitions: number;
}

export interface AdminAnalyticsCompetitionItem {
  competitionId: string;
  title: string;
  category: string;
  status: string;
  registrations: number;
  approved: number;
  detailViews: number;
  registerClicks: number;
  heatScore: number;
  conversionRate: number;
}

export interface AdminAnalyticsCompetitionSection {
  ranking: AdminAnalyticsCompetitionItem[];
  statusDistribution: AdminAnalyticsDistributionItem[];
  categoryDistribution: AdminAnalyticsDistributionItem[];
  registrationTrend: Array<{ period: string; value: number }>;
}

export interface AdminAnalyticsFunnelStep {
  key: string;
  label: string;
  count: number;
  rateFromPrev: number;
  rateFromTop: number;
}

export interface AdminAnalyticsUsersSection {
  totalUsers: number;
  activeApplicants: number;
  byCollege: AdminAnalyticsDistributionItem[];
  byMajor: AdminAnalyticsDistributionItem[];
  byGrade: AdminAnalyticsDistributionItem[];
  highIntentUsers: Array<{
    name: string;
    college: string;
    major: string;
    attempts: number;
    latestStatus: string;
  }>;
}

export interface AdminAnalyticsNotificationEffect {
  noticeId: string;
  title: string;
  competition: string;
  within24h: number;
  within72h: number;
}

export interface AdminAnalyticsNotificationsSection {
  publishedCount: number;
  draftCount: number;
  withdrawnCount: number;
  estimatedReadUsers: number;
  estimatedClicks: number;
  conversionRate: number;
  effects: AdminAnalyticsNotificationEffect[];
}

export interface AdminAnalyticsRiskItem {
  competitionId: string;
  title: string;
  status: string;
  registrations: number;
  pendingReviews: number;
  daysToDeadline: number;
  riskScore: number;
  riskLevel: "high" | "medium" | "low";
  reasons: string[];
}

export interface AdminAnalyticsRiskSection {
  high: number;
  medium: number;
  low: number;
  items: AdminAnalyticsRiskItem[];
}

export interface AdminAnalyticsMethodologySection {
  formula: string;
  factors: string[];
}

export interface AdminAnalyticsMethodology {
  heatScore: AdminAnalyticsMethodologySection;
  riskScore: AdminAnalyticsMethodologySection;
}

export interface AdminAnalyticsPayload {
  generatedAt: string;
  scope: "global" | "competition_scoped";
  assumptions: string[];
  methodology: AdminAnalyticsMethodology;
  overview: AdminAnalyticsOverview;
  competitions: AdminAnalyticsCompetitionSection;
  funnel: AdminAnalyticsFunnelStep[];
  users: AdminAnalyticsUsersSection;
  notifications: AdminAnalyticsNotificationsSection;
  risk: AdminAnalyticsRiskSection;
}

// competition-participation-v1 is a separate contract from the legacy notification dashboard.
export type ParticipationBasis = "current-effective" | "ever-submitted" | "approved" | "record";
export type AnalyticsDataStatus = "complete" | "partial" | "unavailable" | "notApplicable";
export interface ParticipationMetadata {
  metricVersion: string;
  asOf: string;
  dataThrough: string | null;
  timezone: "Asia/Shanghai";
  countingBasis: ParticipationBasis;
  statusScope: string[];
  snapshotToken: string;
  episodeId?: string | null;
  windowVersion?: number | null;
  populationAsOf?: string | null;
  cohort?: string;
  populationBasis?: "current-profile";
  coverage: { identity: AnalyticsDataStatus; history: AnalyticsDataStatus; demographics: "complete" | "partial" | "unavailable" };
  dataStatus: AnalyticsDataStatus;
}
export interface ParticipationCounts {
  recordCount: number;
  teamRegistrationRecordCount: number;
  teamCount: number | null;
  participantCount: number;
  platformParticipantCount: number;
  approvedParticipantCount: number;
  unresolvedMemberRecordCount: number;
}
export interface ParticipationCompetition {
  competitionId: string;
  title: string;
  category: string;
  competitionYear: number;
  competitionStatus: string;
  registrationMode: string;
  registrationStartAt: string | null;
  registrationEndAt: string | null;
  entryPublishedAt: string | null;
  episodeId: string | null;
  windowVersion: number | null;
  counts: ParticipationCounts;
  teamCoverage: "complete" | "partial" | "notApplicable";
  platformParticipationRate: number | null;
  populationCount: number;
  rateNumerator: number;
}
export interface ParticipationList extends ParticipationMetadata {
  competitions: ParticipationCompetition[];
  total: number;
  page: number;
  pageSize: number;
}
export interface ParticipationOverview extends ParticipationMetadata {
  competition: ParticipationCompetition;
  capabilities: { canReadParticipants: boolean; canExportParticipants: boolean };
}

export interface TrendObservation {
  value: number | null;
  status: "complete" | "incomplete" | "unavailable";
}
export interface ParticipationTrend extends ParticipationMetadata {
  availableWindows: Array<{ episodeId: string; windowVersion: number; startAt: string | null; endAt: string | null }>;
  entryPublishedAt: string | null;
  registrationStartAt: string | null;
  registrationEndAt: string | null;
  publicationTiming: "unknown" | "early" | "late" | "on-time";
  historyComplete: boolean;
  publicationSource: string | null;
  windowSource: string | null;
  recalculated: boolean;
  anomalies: { beforePublication: number | null; outsideWindow: number | null; reversedWindow: boolean };
  after24h: TrendObservation;
  after72h: TrendObservation;
  last24h: TrendObservation;
  daily: Array<{ date: string; cumulative: number; added: number; effective: number | null; drilldownFilter?: Record<string, string> }>;
  lifecycle: Array<{ tau: number; count: number; fraction: number | null }>;
  lag: {
    sampleSize: number; medianHours: number | null;
    buckets: Array<{ label: string; count: number }>;
    groups?: Array<{ label: string; sampleSize: number; medianHours: number | null }>;
  };
}

export interface ParticipationGroup {
  grade?: string;
  major?: string;
  count: number;
  share: number | null;
  rateNumerator: number;
  populationCount: number;
  platformParticipationRate: number | null;
  drilldownFilter?: Record<string, string>;
}
export interface ParticipationDistribution extends ParticipationMetadata {
  byGrade: ParticipationGroup[];
  byMajor: ParticipationGroup[];
  joint: ParticipationGroup[];
}

export interface ParticipationPerson {
  participantId: string;
  name: string | null;
  grade: string | null;
  major: string | null;
  college: string | null;
  firstSubmittedAt: string | null;
  roles: string[];
  statuses: string[];
  teamNames: string[];
  platformLinked: boolean;
  relationCount: number;
}
export interface ParticipationRoster extends ParticipationMetadata {
  participants: ParticipationPerson[];
  total: number;
  nextCursor: string | null;
  unresolvedMemberRecordCount: number;
}
export interface ParticipationDetail {
  participant: ParticipationPerson;
  relations: Array<{
    registrationNo: string; competitionId: string; title: string;
    role: string; status: string; teamName: string | null; submittedAt: string | null;
  }>;
}

export interface ParticipationComparison extends ParticipationMetadata {
  competitions: Array<ParticipationCompetition & {
    targetAudience: string | null;
    eligibility: string | null;
    coverage: ParticipationMetadata["coverage"];
    lifecycle: ParticipationTrend["lifecycle"];
    distribution: Pick<ParticipationDistribution, "byGrade" | "byMajor" | "joint">;
  }>;
}

export interface ParticipationPair {
  leftId: string;
  rightId: string;
  intersection: number;
  union: number;
  jaccard: number | null;
  canReadParticipants: boolean;
}
export interface ParticipationRelations extends ParticipationMetadata {
  nodes: Array<{ competitionId: string; title: string; count: number }>;
  pairs: ParticipationPair[];
}
export interface RelatedRoster extends ParticipationMetadata {
  participants: Array<Pick<ParticipationPerson, "name" | "grade" | "major" | "college">>;
  total: number;
  page: number;
  pageSize: number;
}
