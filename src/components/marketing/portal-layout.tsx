import type { ReactNode } from "react";

import { PortalFooter } from "@/components/marketing/portal-footer";
import { PortalNavbar } from "@/components/marketing/portal-navbar";

// 公开页面共用客户端导航会话，布局不额外读取用户身份。
export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <PortalNavbar />
      {children}
      <PortalFooter />
    </div>
  );
}
