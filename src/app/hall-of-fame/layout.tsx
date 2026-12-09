import type { ReactNode } from "react";

import { PortalFooter } from "@/components/marketing/portal-footer";
import { PortalNavbar } from "@/components/marketing/portal-navbar";

export default function HallOfFameLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-[#f8f5ef] text-foreground dark:bg-background">
      <PortalNavbar />
      {children}
      <PortalFooter />
    </div>
  );
}
