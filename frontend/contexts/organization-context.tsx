"use client"

import { createContext, useContext, useState, ReactNode } from 'react'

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

type SelectedItem = 
  | { type: 'customer'; data: Customer }
  | { type: 'bu'; data: BusinessUnit; customer: Customer }
  | { type: 'usecase'; data: Usecase; bu: BusinessUnit; customer: Customer }
  | null

interface OrganizationContextType {
  selectedItem: SelectedItem
  setSelectedItem: (item: SelectedItem) => void
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(undefined)

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const [selectedItem, setSelectedItem] = useState<SelectedItem>(null)

  return (
    <OrganizationContext.Provider value={{ selectedItem, setSelectedItem }}>
      {children}
    </OrganizationContext.Provider>
  )
}

export function useOrganization() {
  const context = useContext(OrganizationContext)
  if (context === undefined) {
    throw new Error('useOrganization must be used within an OrganizationProvider')
  }
  return context
}

