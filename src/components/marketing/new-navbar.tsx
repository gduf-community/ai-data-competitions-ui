"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, ScrollText } from "lucide-react";
import { signOut } from "next-auth/react";

import { usePortalSession } from "@/contexts/portal-session";
import { Logo } from "@/components/logo";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { MessageLink } from "@/components/messaging/session";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { UserRole } from "@/lib/types";
import { cn } from "@/lib/utils";

const navLinks = [
  { href: "/competitions", label: "比赛列表" },
  { href: "/teams", label: "队伍广场" },
  { href: "/awards", label: "荣誉展示" },
  { href: "/clubs", label: "五大社团" },
  { href: "/hall-of-fame", label: "名人堂" },
  { href: "/team", label: "网站团队" },
];

interface PortalCurrentUser {
  name: string;
  role: UserRole;
}

interface NewNavbarProps {
  currentUser?: PortalCurrentUser | null;
}

function canAccessAdmin(role: UserRole) {
  return (
    role === "super_admin" ||
    role === "competition_admin" ||
    role === "security_admin" ||
    role === "business_admin" ||
    role === "analytics_viewer" ||
    role === "temporary_admin" ||
    role === "supervisor"
  );
}

function NavLink({
  href,
  label,
  className,
  active = false,
  onClick,
}: {
  href: string;
  label: string;
  className: string;
  active?: boolean;
  onClick?: () => void;
}) {
  if (href.includes("#")) {
    return (
      <a
        href={href}
        className={className}
        aria-current={active ? "page" : undefined}
        onClick={onClick}
      >
        {label}
      </a>
    );
  }
  return (
    <Link
      href={href}
      className={className}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
    >
      {label}
    </Link>
  );
}

export function NewNavbar({ currentUser }: NewNavbarProps) {
  const pathname = usePathname();
  const { navbarUser, status } = usePortalSession();
  const [hasScrolled, setHasScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const resolvedUser = navbarUser === undefined ? currentUser : navbarUser;
  const awaitingSession = status === "loading" && resolvedUser === undefined;
  const isCompact = pathname !== "/" || hasScrolled;
  const showAdminEntry = resolvedUser ? canAccessAdmin(resolvedUser.role) : false;
  const showPersonalEntry = resolvedUser && resolvedUser.role !== "teacher_user";

  useEffect(() => {
    if (pathname !== "/") return;

    const handleScroll = () => {
      setHasScrolled(window.scrollY > 28);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const closeOnHistoryNavigation = () => setMobileMenuOpen(false);
    window.addEventListener("popstate", closeOnHistoryNavigation);
    return () => window.removeEventListener("popstate", closeOnHistoryNavigation);
  }, [mobileMenuOpen]);

  async function handleSignOut() {
    // Auth.js may return the private API origin through the BFF.
    // Finish cookie invalidation before navigating within the current Web origin.
    await signOut({ redirect: false, callbackUrl: "/" });
    window.location.assign("/");
  }

  return (
    <header
      className={cn(
        "fixed left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-[1400px] -translate-x-1/2 transition-all duration-300 md:w-[calc(100%-3rem)]",
        isCompact ? "safe-nav-top" : "safe-nav-top-loose",
      )}
    >
      <nav
        aria-label="主导航"
        className={cn(
          "flex items-center gap-2 rounded-full backdrop-blur-md transition-all duration-300",
          isCompact
            ? "border border-border/60 bg-background/85 shadow-lg"
            : "border border-white/30 bg-[linear-gradient(110deg,rgba(255,255,255,0.88),rgba(176,198,255,0.48))] shadow-[0_18px_45px_-24px_rgba(42,84,224,0.75)]",
          isCompact ? "px-3 py-1.5" : "px-4 py-2.5",
        )}
      >
        <Link
          href="/"
          aria-label="学院竞赛中心首页"
          className={cn(
            "flex items-center gap-2 transition-all",
            isCompact ? "pr-1" : "pr-2",
          )}
        >
          <Logo size={32} className={cn("transition-all", isCompact ? "size-7" : "size-8")} />
          <span className={cn("hidden whitespace-nowrap font-semibold min-[360px]:inline", isCompact ? "text-xs" : "text-sm")}>
            学院竞赛中心
          </span>
        </Link>

        <div className={cn("hidden items-center lg:flex", isCompact ? "gap-0.5" : "gap-1")}>
          {navLinks.map((link) => (
            <NavLink
              key={link.href}
              href={link.href}
              label={link.label}
              className={cn(
                "whitespace-nowrap rounded-full font-medium transition-colors",
                isCompact
                  ? "text-muted-foreground hover:bg-accent hover:text-foreground"
                  : "text-slate-700 hover:bg-white/55 hover:text-slate-900",
                isCompact ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
              )}
              active={
                pathname === link.href || pathname.startsWith(`${link.href}/`)
              }
            />
          ))}
        </div>

        <div className="ml-auto flex items-center gap-1.5 md:gap-2">
          <MessageLink className="size-10" />
          <NotificationBell />
          {awaitingSession && <noscript><Link href="/sign-in">登录</Link></noscript>}
          <div className="hidden items-center gap-1.5 lg:flex xl:gap-2">
            {resolvedUser ? (
              <>
                <div
                className={cn(
                  "hidden items-center gap-2 rounded-full xl:flex",
                  isCompact
                    ? "border border-border/50 bg-card/80"
                    : "border border-white/40 bg-white/55",
                  isCompact ? "px-2.5 py-1" : "px-3 py-1.5",
                )}
              >
                <div className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <ScrollText className="size-3" />
                </div>
                <span className={cn("max-w-24 truncate font-medium", isCompact ? "text-[11px]" : "text-xs")}>
                  {resolvedUser.name}
                </span>
              </div>

              {showPersonalEntry && <Button
                variant="ghost"
                size="sm"
                asChild
                className={cn("rounded-full", isCompact ? "text-[11px]" : "text-xs")}
              >
                <Link href="/me">个人中心</Link>
              </Button>}

              {showAdminEntry && (
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className={cn("rounded-full", isCompact ? "text-[11px]" : "text-xs")}
                >
                  <Link href="/admin">管理台</Link>
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                aria-label="退出登录"
                title="退出登录"
                className={cn("rounded-full text-muted-foreground", isCompact ? "text-[11px]" : "text-xs")}
                onClick={() => void handleSignOut()}
              >
                <LogOut className="size-3" />
              </Button>
            </>
          ) : awaitingSession ? null : (
            <>
              <Button
                variant="ghost"
                size="sm"
                asChild
                className={cn("rounded-full", isCompact ? "text-[11px]" : "text-xs")}
              >
                <Link href="/sign-in">登录</Link>
              </Button>
              <Button
                size="sm"
                asChild
                className={cn("rounded-full", isCompact ? "text-[11px]" : "text-xs")}
              >
                <Link href="/competitions">查看比赛</Link>
              </Button>
            </>
          )}
          </div>
        </div>

        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="打开导航菜单"
              className="size-10 rounded-full lg:hidden"
            >
              <Menu className="size-4" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            className="w-[300px] overflow-y-auto overscroll-contain px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <SheetTitle>学院竞赛中心</SheetTitle>
            <SheetDescription className="sr-only">站点导航菜单</SheetDescription>
            <div className="mt-8 flex flex-col gap-4">
              {navLinks.map((link) => (
                <NavLink
                  key={link.href}
                  href={link.href}
                  label={link.label}
                  className="text-base font-medium text-foreground"
                  active={
                    pathname === link.href || pathname.startsWith(`${link.href}/`)
                  }
                  onClick={() => setMobileMenuOpen(false)}
                />
              ))}
              {showPersonalEntry && <Link
                href="/me"
                className="text-base font-medium text-foreground"
                aria-current={
                  pathname === "/me" || pathname.startsWith("/me/")
                    ? "page"
                    : undefined
                }
                onClick={() => setMobileMenuOpen(false)}
              >
                个人中心
              </Link>}
              {showAdminEntry && (
                <Link
                  href="/admin"
                  className="text-base font-medium text-foreground"
                  aria-current={
                    pathname === "/admin" || pathname.startsWith("/admin/")
                      ? "page"
                      : undefined
                  }
                  onClick={() => setMobileMenuOpen(false)}
                >
                  管理台
                </Link>
              )}
              <div className="mt-4 flex flex-col gap-3">
                {resolvedUser ? (
                  <Button
                    variant="outline"
                    className="min-h-11 w-full"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void handleSignOut();
                    }}
                  >
                    退出登录
                  </Button>
                ) : awaitingSession ? null : (
                  <>
                    <Button variant="outline" asChild className="min-h-11 w-full">
                      <Link href="/sign-in" onClick={() => setMobileMenuOpen(false)}>
                        登录
                      </Link>
                    </Button>
                    <Button variant="outline" asChild className="min-h-11 w-full">
                      <Link href="/sign-up" onClick={() => setMobileMenuOpen(false)}>注册</Link>
                    </Button>
                    <Button asChild className="min-h-11 w-full">
                      <Link href="/competitions" onClick={() => setMobileMenuOpen(false)}>
                        查看全部比赛
                      </Link>
                    </Button>
                  </>
                )}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </nav>
    </header>
  );
}
