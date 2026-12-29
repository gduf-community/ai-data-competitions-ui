import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import "./globals.css";

import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { SidebarConfigProvider } from "@/contexts/sidebar-context";
import { PortalSessionProvider } from "@/contexts/portal-session";
import { NoticeProvider } from "@/contexts/notices";
import { NoticePopup } from "@/components/notifications/notice-popup";
import { MessagingProvider } from "@/components/messaging/session";
import { SecurityFetchProvider } from "@/components/security/security-fetch-provider";
import { BrowserSupportNotice } from "@/components/shared/browser-support-notice";
import { assessBrowser } from "@/lib/browser-support";
import { inter, mono } from "@/lib/fonts";
import { normalizeLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "学院竞赛管理与问答平台",
  description: "面向学院竞赛发布、报名、审核与问答沉淀的一体化平台骨架。",
  icons: {
    icon: { url: "/gduf-community-icon-256.png", type: "image/png", sizes: "256x256" },
    shortcut: "/gduf-community-icon-256.png",
    apple: "/gduf-community-icon-256.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const disabledScriptNoticeStyle = {
  borderBottom: "2px solid #b45309",
  background: "#fffbeb",
  color: "#1f2937",
  padding: "8px 16px",
  fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  fontSize: "14px",
  lineHeight: 1.5,
  textAlign: "center",
} satisfies CSSProperties;

const disabledScriptLinkStyle = {
  color: "#0b57d0",
  textDecoration: "underline",
} satisfies CSSProperties;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const requestHeaders = await headers();
  const locale = normalizeLocale(requestHeaders.get("accept-language"));
  const browserSupport = assessBrowser(requestHeaders.get("user-agent"));

  return (
    <html
      suppressHydrationWarning
      lang={locale}
      data-browser-support={browserSupport.level}
      className={`${inter.variable} ${mono.variable} antialiased`}
    >
      <body className={inter.className}>
        <noscript>
          <div style={disabledScriptNoticeStyle}>
            JavaScript 已禁用或未加载：登录、报名、管理不可用；公开比赛可阅读{" "}
            <Link href="/read/competitions" style={disabledScriptLinkStyle}>
              简洁阅读
            </Link>
            。
          </div>
        </noscript>
        <BrowserSupportNotice assessment={browserSupport} locale={locale} />
        <ThemeProvider defaultTheme="system" storageKey="nextjs-ui-theme">
          <SidebarConfigProvider>
            <PortalSessionProvider>
              <NoticeProvider>
                <SecurityFetchProvider />
                <MessagingProvider>{children}</MessagingProvider>
                <NoticePopup />
                <Toaster richColors position="top-center" />
              </NoticeProvider>
            </PortalSessionProvider>
          </SidebarConfigProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
