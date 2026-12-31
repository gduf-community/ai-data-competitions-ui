import { redirect } from "next/navigation";

import { getSessionUser } from "@/lib/web-session";

export default async function ExperienceReviewsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getSessionUser();

  if (!sessionUser.id) {
    redirect("/sign-in?callbackUrl=/admin/experience-reviews");
  }

  if (!("capabilities" in sessionUser) || sessionUser.capabilities?.canReadRestrictedContentManagement !== true) {
    redirect("/admin");
  }

  return <>{children}</>;
}
