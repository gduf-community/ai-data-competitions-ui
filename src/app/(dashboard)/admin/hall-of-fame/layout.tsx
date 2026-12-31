import { redirect } from "next/navigation";

import { getSessionUser } from "@/lib/web-session";

export default async function HallOfFameAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getSessionUser();

  if (!sessionUser.id) {
    redirect("/sign-in?callbackUrl=/admin/hall-of-fame");
  }

  if (!("capabilities" in sessionUser) || sessionUser.capabilities?.canReadRestrictedContentManagement !== true) {
    redirect("/errors/forbidden");
  }

  return <>{children}</>;
}
