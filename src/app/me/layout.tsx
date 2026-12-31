import { redirect } from "next/navigation";
import { headers } from "next/headers";

import { NewFooter } from "@/components/marketing/new-footer";
import { NewNavbar } from "@/components/marketing/new-navbar";
import { MeSidebar } from "@/components/profile/me-sidebar";
import { getSessionUser } from "@/lib/web-session";

export const dynamic = "force-dynamic";

export default async function MeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getSessionUser();
  if (sessionUser.role === "teacher_user") redirect("/");

  if (!sessionUser.id) {
    const path = (await headers()).get("x-web-current-path") ?? "/me";
    const callbackUrl = path.startsWith("/me") ? path : "/me";
    redirect("/sign-in?callbackUrl=" + encodeURIComponent(callbackUrl));
  }

  return (
    <div className="relative min-h-screen bg-background">
      <NewNavbar
        currentUser={{ name: sessionUser.name, role: sessionUser.role }}
      />
      <div className="safe-nav-spacer" aria-hidden="true" />
      <div className="editorial editorial-workspace mx-auto max-w-7xl px-4 pt-4 pb-10 md:px-6 md:pt-8">
        <div className="flex flex-col gap-6 md:flex-row lg:gap-10">
          <aside className="hidden w-44 shrink-0 border-r pr-4 md:block lg:w-56">
            <MeSidebar />
          </aside>
          <div className="md:hidden">
            <MeSidebar variant="tabs" />
          </div>
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>
      <NewFooter />
    </div>
  );
}
