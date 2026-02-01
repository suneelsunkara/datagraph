import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import { Suspense } from 'react'
import './globals.css'
import { AppSidebar } from '@/components/app-sidebar'
import { SidebarProvider } from '@/components/ui/sidebar'
import { BackendStatusIndicator } from '@/components/backend-status-indicator'
import { OrganizationProvider } from '@/contexts/organization-context'
import { OrganizationDetailPanel } from '@/components/organization-detail-panel'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'DataGraph AI V2',
  description: 'AI-Powered Data Model Dependency Extraction - Hierarchical Multi-Tenant',
}

// Force dynamic rendering for the entire app since layout uses client components with search params
export const dynamic = 'force-dynamic'

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <BackendStatusIndicator />
        <OrganizationProvider>
        <SidebarProvider>
          <div className="flex min-h-screen w-full">
            <Suspense fallback={null}>
              <AppSidebar />
            </Suspense>
              <OrganizationDetailPanel />
            <main className="flex-1 overflow-auto">
              <Suspense fallback={null}>{children}</Suspense>
            </main>
          </div>
        </SidebarProvider>
        </OrganizationProvider>
      </body>
    </html>
  )
}
