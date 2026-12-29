import "server-only";
import { readAPI, readOptionalAPI } from "@/lib/web-api";
import type { ApplicationRecord } from "@/lib/types";
import type { ApplicationAuditLog, ApplicationDetailForReview, ApplicationForEdit } from "@/lib/contracts/applications";

export async function listMyApplications() {
  const { applications } = await readAPI<{ applications: ApplicationRecord[] }>("/api/me/applications");
  return applications;
}

export function getMyApplication(applicationId: string) {
  return readOptionalAPI<{
    application: ApplicationDetailForReview;
    logs: ApplicationAuditLog[];
    editData: ApplicationForEdit | null;
  }>("/api/me/applications/" + encodeURIComponent(applicationId));
}
