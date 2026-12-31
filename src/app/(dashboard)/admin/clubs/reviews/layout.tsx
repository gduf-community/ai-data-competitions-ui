import { redirect } from "next/navigation";

import { getSessionUser } from "@/lib/web-session";

/** 内容审核页仅平台管理员可访问（含 business_admin）。 */
export default async function AdminClubReviewsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getSessionUser();
  if (!("capabilities" in sessionUser) || sessionUser.capabilities?.canModerateClubContent !== true) {
    redirect("/errors/forbidden");
  }

  return children;
}
