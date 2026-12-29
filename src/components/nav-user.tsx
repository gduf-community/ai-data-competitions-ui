"use client"

import { EllipsisVertical, LogOut } from "lucide-react"
import { useRef, useState } from "react"
import { signOut } from "next-auth/react"

import { Logo } from "@/components/logo"
import { fetchClientSessionUser, invalidateClientSession, type ClientSessionUser } from "@/lib/auth/client-session"
import { toast } from "@/lib/i18n/toast"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { EulerBridgeLoader } from "@/components/shared/euler-bridge-loader";

export function NavUser({
  user,
}: {
  user: Pick<ClientSessionUser, "name" | "studentNo">
}) {
  const { isMobile } = useSidebar()
  const signingOut = useRef(false)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const summary = (
    <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
      <span className="truncate font-medium">{user.name}</span>
      {user.studentNo && <span className="text-muted-foreground truncate text-xs">{user.studentNo}</span>}
    </div>
  )

  async function handleSignOut() {
    if (signingOut.current) return
    signingOut.current = true
    setIsSigningOut(true)
    try {
      await signOut({ redirect: false, callbackUrl: "/sign-in" })
      invalidateClientSession()
      if (await fetchClientSessionUser()) {
        throw new Error("会话仍然有效")
      }
      window.location.assign("/sign-in")
    } catch {
      toast.error("退出登录失败，请稍后重试。")
    } finally {
      signingOut.current = false
      setIsSigningOut(false)
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              aria-label={`账户菜单，${user.name}`}
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground cursor-pointer"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                <Logo size={28} />
              </div>
              <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">{summary}</div>
              <EllipsisVertical className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <div className="h-8 w-8 rounded-lg">
                  <Logo size={28} />
                </div>
                {summary}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="cursor-pointer"
              disabled={isSigningOut}
              onSelect={() => void handleSignOut()}
            >
              {isSigningOut ? <EulerBridgeLoader size={16} tone="inherit" /> : <LogOut />}
              {isSigningOut ? "退出中..." : "退出登录"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
