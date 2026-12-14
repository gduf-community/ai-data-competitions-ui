import type { ReactNode } from "react";

import PortalLayout from "@/components/marketing/portal-layout";
import { PageMain } from "@/components/shared/page-header";

export default function TeamsLayout({ children }: { children: ReactNode }) {
  return (
    <PortalLayout>
      <PageMain>{children}</PageMain>
    </PortalLayout>
  );
}
