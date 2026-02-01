"use client"

import { useState, useEffect } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import Link from "next/link"
import { ChevronRight, ChevronDown, Building2, Folder, Loader2, Sparkles, BarChart3, Home } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"
import { apiFetch } from "@/lib/api-config"
import { useOrganization } from "@/contexts/organization-context"

interface Usecase {
  usecase_id: string
  usecase_name: string
  usecase_description: string
  expected_sources: string[]
  tags: string[]
  extraction_count: number
  sql_count?: number
  vision_count?: number
  nonsql_count?: number
  merged_count?: number
}

interface BusinessUnit {
  bu_id: string
  bu_name: string
  description: string
  usecase_count: number
  total_extractions?: number
  usecases: Usecase[]
}

interface Customer {
  customer_id: string
  customer_name: string
  industry: string
  region: string
  business_units: BusinessUnit[]
}

export function OrganizationsTree() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { selectedItem, setSelectedItem } = useOrganization()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [expandedCustomers, setExpandedCustomers] = useState<Set<string>>(new Set())
  const [expandedBUs, setExpandedBUs] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadCustomers()
    
    // Listen for hierarchy updates from other components
    const handleHierarchyUpdate = () => {
      console.log('[OrganizationsTree] Received hierarchy update event, reloading immediately...')
      loadCustomers()
    }
    
    window.addEventListener('hierarchyUpdated', handleHierarchyUpdate)
    
    return () => {
      window.removeEventListener('hierarchyUpdated', handleHierarchyUpdate)
    }
  }, [])

  const loadCustomers = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await apiFetch("/api/hierarchy/customers")
      const customerList = await response.json()
      
      if (!customerList || customerList.length === 0) {
        setCustomers([])
        return
      }
      
      // Load full tree for each customer
      const customersWithTree = await Promise.all(
        customerList.map(async (c: any) => {
          try {
            const treeResponse = await apiFetch(`/api/hierarchy/customers/${c.customer_id}`)
            const tree = await treeResponse.json()
            return tree
          } catch (err) {
            console.error(`Failed to load tree for customer ${c.customer_id}:`, err)
            return {
              ...c,
              business_units: []
            }
          }
        })
      )
      
      setCustomers(customersWithTree)
    } catch (error) {
      console.error("Failed to load customers:", error)
      setError("Failed to load organizations")
    } finally {
      setLoading(false)
    }
  }

  const toggleCustomer = (customerId: string) => {
    const newExpanded = new Set(expandedCustomers)
    if (newExpanded.has(customerId)) {
      newExpanded.delete(customerId)
    } else {
      newExpanded.add(customerId)
    }
    setExpandedCustomers(newExpanded)
  }

  const toggleBU = (buId: string) => {
    const newExpanded = new Set(expandedBUs)
    if (newExpanded.has(buId)) {
      newExpanded.delete(buId)
    } else {
      newExpanded.add(buId)
    }
    setExpandedBUs(newExpanded)
  }

  const handleCustomerClick = (customer: Customer) => {
    setSelectedItem({ type: 'customer', data: customer })
  }

  const handleBUClick = (bu: BusinessUnit, customer: Customer) => {
    setSelectedItem({ type: 'bu', data: bu, customer })
  }

  const handleUsecaseClick = (usecase: Usecase, bu: BusinessUnit, customer: Customer) => {
    setSelectedItem({ type: 'usecase', data: usecase, bu, customer })
  }

  if (loading) {
    return (
      <div className="p-4 flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-4">
        <p className="text-sm text-destructive mb-2">{error}</p>
        <button 
          onClick={loadCustomers}
          className="text-xs text-blue-600 hover:underline"
        >
          Retry
        </button>
      </div>
    )
  }

  if (customers.length === 0) {
    return (
      <div className="p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <p className="text-sm font-medium">Welcome to Hierarchical Structure!</p>
        </div>
        
        <div className="space-y-3 text-xs text-muted-foreground">
          <div className="flex items-start gap-2">
            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-500/10 text-blue-600 font-medium text-[10px] mt-0.5">
              1
            </div>
            <div>
              <p className="font-medium text-foreground">Create Customer</p>
              <p className="text-muted-foreground">Add your organization or client</p>
            </div>
          </div>
          
          <div className="flex items-start gap-2">
            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-green-500/10 text-green-600 font-medium text-[10px] mt-0.5">
              2
            </div>
            <div>
              <p className="font-medium text-foreground">Add Business Units</p>
              <p className="text-muted-foreground">Organize by departments</p>
            </div>
          </div>
          
          <div className="flex items-start gap-2">
            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-purple-500/10 text-purple-600 font-medium text-[10px] mt-0.5">
              3
            </div>
            <div>
              <p className="font-medium text-foreground">Define Use Cases</p>
              <p className="text-muted-foreground">Create extraction projects</p>
            </div>
          </div>
        </div>
        
        <button 
          onClick={() => {
            router.push("/customers/new")
          }}
          className="flex items-center justify-center gap-2 w-full px-3 py-2 text-sm bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
        >
          <Building2 className="h-4 w-4" />
          Create First Customer
        </button>
        
        <p className="text-xs text-muted-foreground text-center">
          Or contact your admin to get access
        </p>
      </div>
    )
  }

  return (
    <SidebarMenu>
      {/* Start Here Link */}
      <SidebarMenuItem>
        <SidebarMenuButton
          asChild
          isActive={pathname === '/welcome'}
          className="flex items-center gap-2 font-semibold text-sm h-9 mb-2"
        >
          <Link href="/welcome">
            <Home className="h-4 w-4 flex-shrink-0" />
            <span className="truncate">Start Here</span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>

      {/* Customer List */}
      {customers.map((customer) => {
        const isCustomerActive = pathname === `/customers/detail` && searchParams?.get('id') === customer.customer_id
        const isCustomerSelected = selectedItem?.type === 'customer' && selectedItem.data.customer_id === customer.customer_id
        
        return (
          <SidebarMenuItem key={customer.customer_id}>
            <SidebarMenuButton
              asChild
              isActive={isCustomerActive || isCustomerSelected}
              className="flex items-center gap-2 font-semibold text-sm h-9"
              title={customer.customer_name}
            >
              <Link 
                href={`/customers/detail?id=${customer.customer_id}`}
                onClick={() => handleCustomerClick(customer)}
              >
                <span 
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    toggleCustomer(customer.customer_id)
                  }}
                  className="cursor-pointer hover:bg-accent rounded p-0.5"
                >
                  {expandedCustomers.has(customer.customer_id) ? (
                    <ChevronDown className="h-4 w-4 flex-shrink-0" />
                  ) : (
                    <ChevronRight className="h-4 w-4 flex-shrink-0" />
                  )}
                </span>
                <Building2 className="h-4 w-4 flex-shrink-0 text-blue-600" />
                <span className="truncate">{customer.customer_name}</span>
              </Link>
            </SidebarMenuButton>
            
            {expandedCustomers.has(customer.customer_id) && customer.business_units.length > 0 && (
              <SidebarMenuSub>
                {customer.business_units.map((bu) => {
                  const isBUActive = pathname === `/business-units/detail` && searchParams?.get('id') === bu.bu_id
                  const isBUSelected = selectedItem?.type === 'bu' && selectedItem.data.bu_id === bu.bu_id
                  
                  return (
                    <SidebarMenuSubItem key={bu.bu_id}>
                      <SidebarMenuSubButton
                        asChild
                        isActive={isBUActive || isBUSelected}
                        className="flex items-center gap-2 font-medium"
                        title={bu.bu_name}
                      >
                        <Link
                          href={`/business-units/detail?id=${bu.bu_id}`}
                          onClick={() => handleBUClick(bu, customer)}
                        >
                          <span 
                            onClick={(e) => {
                              e.preventDefault()
                              e.stopPropagation()
                              toggleBU(bu.bu_id)
                            }}
                            className="cursor-pointer hover:bg-accent rounded p-0.5"
                          >
                            {expandedBUs.has(bu.bu_id) ? (
                              <ChevronDown className="h-3 w-3 flex-shrink-0" />
                            ) : (
                              <ChevronRight className="h-3 w-3 flex-shrink-0" />
                            )}
                          </span>
                          <Folder className="h-4 w-4 flex-shrink-0 text-amber-600" />
                          <span className="truncate text-sm">{bu.bu_name}</span>
                          {bu.usecase_count > 0 && (
                            <Badge variant="secondary" className="ml-auto text-[10px] px-1.5 py-0 h-4">
                              {bu.usecase_count}
                            </Badge>
                          )}
                        </Link>
                      </SidebarMenuSubButton>
                      
                      {expandedBUs.has(bu.bu_id) && bu.usecases.length > 0 && (
                        <SidebarMenuSub>
                          {bu.usecases.map((uc) => {
                            const isUsecaseActive = pathname === `/usecases/${uc.usecase_id}`
                            const isUsecaseSelected = selectedItem?.type === 'usecase' && selectedItem.data.usecase_id === uc.usecase_id
                            const hasExtractions = uc.extraction_count > 0
                            
                            return (
                              <SidebarMenuSubItem key={uc.usecase_id}>
                                <SidebarMenuSubButton
                                  asChild
                                  isActive={isUsecaseActive || isUsecaseSelected}
                                  className="flex items-center gap-2 group hover:bg-accent cursor-pointer"
                                  title={uc.usecase_name}
                                >
                                  <Link
                                    href={`/usecases/detail?id=${uc.usecase_id}`}
                                    onClick={() => handleUsecaseClick(uc, bu, customer)}
                                  >
                                    <BarChart3 className={`h-4 w-4 flex-shrink-0 ${hasExtractions ? 'text-green-600' : 'text-gray-400'}`} />
                                    <span className={`flex-1 truncate text-sm ${hasExtractions ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>
                                      {uc.usecase_name}
                                    </span>
                                  </Link>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            )
                          })}
                        </SidebarMenuSub>
                      )}
                    </SidebarMenuSubItem>
                  )
                })}
              </SidebarMenuSub>
            )}
          </SidebarMenuItem>
        )
      })}
    </SidebarMenu>
  )
}
