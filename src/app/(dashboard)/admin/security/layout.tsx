import { redirect } from "next/navigation";

import { getSessionUser } from "@/lib/web-session";

export default async function SecurityLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getSessionUser();
  if (!sessionUser.id) {
    redirect("/sign-in?callbackUrl=/admin/security");
  }

  if (!("capabilities" in sessionUser) || sessionUser.capabilities?.canManageSecurityCenter !== true) {
    redirect("/admin");
  }

  return <>{children}</>;
}
