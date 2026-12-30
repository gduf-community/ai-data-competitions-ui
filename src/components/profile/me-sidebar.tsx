"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { User, FileSpreadsheet, Trophy, Award, BookOpen, Users, MessageCircle, Medal } from "lucide-react";
import { useMessaging } from "@/components/messaging/session";

import { cn } from "@/lib/utils";

const items = [
  { href: "/me/profile", label: "我的信息", icon: User },
  { href: "/me/messages", label: "我的私信", icon: MessageCircle },
  { href: "/me/teams", label: "我的队伍", icon: Users },
  { href: "/me/applications", label: "我的报名", icon: FileSpreadsheet },
  { href: "/me/achievements", label: "我的证书", icon: Award },
  { href: "/me/official-awards", label: "官方获奖", icon: Medal },
  { href: "/me/experiences", label: "经验文章", icon: BookOpen },
  { href: "/me/hall-of-fame", label: "名人堂展示", icon: Trophy },
];

interface MeSidebarProps {
  variant?: "sidebar" | "tabs";
}

export function MeSidebar({ variant = "sidebar" }: MeSidebarProps) {
  const pathname = usePathname();
  const enabled = useMessaging().access?.enabled;
  const menuItems = enabled ? items : items.filter(item => item.href !== "/me/messages");
  const tabNavRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const nav = tabNavRef.current;
    if (!nav) return;
    const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
    if (!active) return;
    const navRect = nav.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    if (activeRect.left < navRect.left) {
      nav.scrollLeft -= navRect.left - activeRect.left + 8;
    } else if (activeRect.right > navRect.right) {
      nav.scrollLeft += activeRect.right - navRect.right + 8;
    }
  }, [pathname, enabled]);

  if (variant === "tabs") {
    return (
      <nav
        ref={tabNavRef}
        aria-label="个人中心导航"
        className="flex gap-1 overflow-x-auto border-b px-1 py-1"
      >
        {menuItems.map((item) => {
          const isActive = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center justify-center gap-1.5 min-h-11 whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "border-primary text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <item.icon className="size-3.5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="个人中心导航" className="space-y-1">
      {menuItems.map((item) => {
        const isActive = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 border-l-2 border-transparent px-3 py-2.5 text-sm font-medium transition-colors",
              isActive
                ? "border-primary bg-secondary text-secondary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            <item.icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
