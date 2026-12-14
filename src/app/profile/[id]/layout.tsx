import type { ReactNode } from "react";

import PortalLayout from "@/components/marketing/portal-layout";
import { PageMain } from "@/components/shared/page-header";

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return (
    <PortalLayout>
      <PageMain className="max-w-5xl">{children}</PageMain>
    </PortalLayout>
  );
}
