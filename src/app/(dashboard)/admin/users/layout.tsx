import { redirect } from "next/navigation";

import { getSessionUser } from "@/lib/web-session";

export default async function AdminUsersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getSessionUser();
  if (!("capabilities" in sessionUser) || sessionUser.capabilities?.canReadUserManagement !== true) {
    redirect("/errors/forbidden");
  }

  return children;
}
