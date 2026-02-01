"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { ChevronRight, Database, PlayCircle, BarChart3, GitCompare, Settings, FileCode, CheckCircle, Network, GitBranch, MessageSquare, Lightbulb, Server, Shield, TrendingUp, BookOpen, Rocket, AlertCircle } from "lucide-react"
import { fetchCurrentUser, type User } from "@/lib/auth"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarHeader,
} from "@/components/ui/sidebar"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { UserBadge } from "@/components/user-badge"
import { OrganizationsTree } from "@/components/organizations-tree"

const developmentItems = [
  { name: "Training Data Overview", href: "/", icon: Database },
  { name: "Generate Data", href: "/generate", icon: FileCode },
  { name: "Ground Truth", href: "/ground-truth", icon: CheckCircle },
  { name: "Validate Data", href: "/validate", icon: CheckCircle },
  { name: "Visualize Dependencies", href: "/visualize", icon: Network },
  { name: "Graphical View", href: "/graph-view", icon: GitBranch },
  { name: "Run Tests", href: "/run-tests", icon: PlayCircle },
  { name: "Test Results", href: "/test-results", icon: BarChart3 },
  { name: "Model Comparison", href: "/model-comparison", icon: GitCompare },
  { name: "Available Models", href: "/available-models", icon: Server },
]

const adminItems = [
  { name: "User Analytics", href: "/admin/analytics", icon: TrendingUp },
  { name: "Security Framework", href: "/admin/security", icon: Shield },
  { name: "Settings", href: "/settings", icon: Settings },
]

const helpItems = [
  { name: "User Guide", href: "/user-guide", icon: BookOpen },
]

function AdminSection({ pathname }: { pathname: string }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadUser = async () => {
      const currentUser = await fetchCurrentUser()
      setUser(currentUser)
      setLoading(false)
    }
    loadUser()
  }, [])

  // Don't render anything while loading or if user is not admin
  // Admin status is determined by workspace group membership (checked in backend)
  if (loading || !user || user.role !== "admin") {
    return null
  }

  return (
    <Collapsible defaultOpen={false} className="group/admin">
      <SidebarGroup>
        <SidebarGroupLabel asChild>
          <CollapsibleTrigger className="flex w-full items-center justify-between hover:bg-accent rounded-md px-2 py-1.5">
            <span className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-red-500" />
              <span>ADMIN</span>
              <Badge variant="destructive" className="text-xs px-1.5 py-0">
                Restricted
              </Badge>
            </span>
            <ChevronRight className="h-4 w-4 transition-transform group-data-[state=open]/admin:rotate-90" />
          </CollapsibleTrigger>
        </SidebarGroupLabel>
        <CollapsibleContent>
          <SidebarGroupContent>
            <SidebarMenu>
              {adminItems.map((item) => {
                const Icon = item.icon
                const isActive = pathname === item.href
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton asChild isActive={isActive}>
                      <Link href={item.href}>
                        <Icon className="h-4 w-4" />
                        <span>{item.name}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
            
            {/* Model Evaluation Section */}
            <div className="mt-3 pt-3 border-t">
              <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground flex items-center gap-2">
                🔧 MODEL EVALUATION
              </div>
              <SidebarMenu>
                {developmentItems.map((item) => {
                  const Icon = item.icon
                  const isActive = pathname === item.href
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton asChild isActive={isActive}>
                        <Link href={item.href}>
                          <Icon className="h-4 w-4" />
                          <span>{item.name}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </div>
          </SidebarGroupContent>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  )
}

export function AppSidebar() {
  const pathname = usePathname()
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    const loadUser = async () => {
      const currentUser = await fetchCurrentUser()
      setUser(currentUser)
    }
    loadUser()
  }, [])

  return (
    <Sidebar className="border-r">
      <SidebarHeader className="border-b p-6">
        <div>
          <h2 className="text-lg font-bold text-foreground">
            DataGraph AI V2
          </h2>
          <p className="text-sm text-muted-foreground">
            AI-Powered Data Model Dependency Extraction
          </p>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-3">
        {/* Organizations - Hierarchical Multi-Tenant Structure */}
        <Collapsible defaultOpen={true} className="group/organizations">
          <SidebarGroup>
            <SidebarGroupLabel asChild>
              <CollapsibleTrigger className="flex w-full items-center justify-between hover:bg-accent rounded-md px-2 py-1.5">
                <span>🏢 ORGANIZATIONS</span>
                <ChevronRight className="h-4 w-4 transition-transform group-data-[state=open]/organizations:rotate-90" />
              </CollapsibleTrigger>
            </SidebarGroupLabel>
            <CollapsibleContent>
              <SidebarGroupContent>
                <OrganizationsTree />
              </SidebarGroupContent>
            </CollapsibleContent>
          </SidebarGroup>
        </Collapsible>

        <Separator className="my-2" />

        {/* Feedback Section */}
        <Collapsible defaultOpen={false} className="group/feedback">
          <SidebarGroup>
            <SidebarGroupLabel asChild>
              <CollapsibleTrigger className="flex w-full items-center justify-between hover:bg-accent rounded-md px-2 py-1.5">
                <span>💬 FEEDBACK</span>
                <ChevronRight className="h-4 w-4 transition-transform group-data-[state=open]/feedback:rotate-90" />
              </CollapsibleTrigger>
            </SidebarGroupLabel>
            <CollapsibleContent>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild isActive={pathname === "/product-backlog"}>
                      <Link href="/product-backlog">
                        <Lightbulb className="h-4 w-4" />
                        <span>Product Backlog</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild isActive={pathname === "/feedback"}>
                      <Link href="/feedback">
                        <MessageSquare className="h-4 w-4" />
                        <span>Share Feedback</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </CollapsibleContent>
          </SidebarGroup>
        </Collapsible>

        <Separator className="my-2" />

        {/* Help & Resources Section */}
        <Collapsible defaultOpen={false} className="group/help">
          <SidebarGroup>
            <SidebarGroupLabel asChild>
              <CollapsibleTrigger className="flex w-full items-center justify-between hover:bg-accent rounded-md px-2 py-1.5">
                <span className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-purple-500" />
                  <span>HELP & RESOURCES</span>
                </span>
                <ChevronRight className="h-4 w-4 transition-transform group-data-[state=open]/help:rotate-90" />
              </CollapsibleTrigger>
            </SidebarGroupLabel>
            <CollapsibleContent>
              <SidebarGroupContent>
                <SidebarMenu>
                  {helpItems.map((item) => {
                    const Icon = item.icon
                    const isActive = pathname === item.href || (item.href.includes('#') && pathname === item.href.split('#')[0])
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton asChild isActive={isActive}>
                          <Link href={item.href}>
                            <Icon className="h-4 w-4" />
                            <span>{item.name}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </CollapsibleContent>
          </SidebarGroup>
        </Collapsible>

        <Separator className="my-2" />

        {/* Admin Section - Only for admin users */}
        <AdminSection pathname={pathname} />
      </SidebarContent>

      {/* User Badge */}
      <UserBadge />
    </Sidebar>
  )
}

