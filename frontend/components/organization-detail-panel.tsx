"use client"

import { useOrganization } from "@/contexts/organization-context"
import { Building2, Folder, BarChart3, Database, FileText, Image, GitMerge } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"

export function OrganizationDetailPanel() {
  const { selectedItem, setSelectedItem } = useOrganization()

  if (!selectedItem) {
    return null
  }

  return (
    <div className="w-80 border-r bg-muted/30 p-6 overflow-auto h-full">
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h2 className="text-lg font-bold mb-2">Organization Details</h2>
          <p className="text-sm text-muted-foreground">
            View selected item information
          </p>
        </div>

        {/* Customer Details */}
        {selectedItem.type === 'customer' && (
          <Card className="border-blue-200 bg-blue-50">
            <CardContent className="p-4 space-y-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Building2 className="h-5 w-5 text-blue-600" />
                  <h3 className="font-semibold text-blue-900">{selectedItem.data.customer_name}</h3>
                </div>
                <p className="text-sm text-blue-800">
                  {selectedItem.data.industry} • {selectedItem.data.region}
                </p>
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-blue-700">Business Units</span>
                  <Badge variant="secondary" className="bg-blue-100 border-blue-300">
                    {selectedItem.data.business_units.length}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-blue-700">Total Use Cases</span>
                  <Badge variant="secondary" className="bg-blue-100 border-blue-300">
                    {selectedItem.data.business_units.reduce((sum, bu) => sum + bu.usecase_count, 0)}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-blue-700">Total Extractions</span>
                  <Badge variant="secondary" className="bg-green-100 text-green-700 border-green-300">
                    {selectedItem.data.business_units.reduce((sum, bu) => sum + (bu.total_extractions || 0), 0)}
                  </Badge>
                </div>
              </div>

            </CardContent>
          </Card>
        )}

        {/* Business Unit Details */}
        {selectedItem.type === 'bu' && (
          <Card className="border-amber-200 bg-amber-50">
            <CardContent className="p-4 space-y-4">
              <div>
                <p className="text-xs text-amber-700 mb-2">
                  {selectedItem.customer.customer_name}
                </p>
                <div className="flex items-center gap-2 mb-2">
                  <Folder className="h-5 w-5 text-amber-600" />
                  <h3 className="font-semibold text-amber-900">{selectedItem.data.bu_name}</h3>
                </div>
                {selectedItem.data.description && (
                  <p className="text-sm text-amber-800">{selectedItem.data.description}</p>
                )}
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-amber-700">Use Cases</span>
                  <Badge variant="secondary" className="bg-amber-100 border-amber-300">
                    {selectedItem.data.usecase_count}
                  </Badge>
                </div>
                
                {selectedItem.data.usecases.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-amber-200">
                    <p className="text-xs font-medium text-amber-700">Active Use Cases:</p>
                    {selectedItem.data.usecases.slice(0, 4).map((uc) => (
                      <div key={uc.usecase_id} className="flex items-center gap-2 text-sm bg-white p-2 rounded">
                        <BarChart3 className={`h-4 w-4 flex-shrink-0 ${uc.extraction_count > 0 ? 'text-green-600' : 'text-gray-400'}`} />
                        <span className="flex-1 truncate text-xs">{uc.usecase_name}</span>
                        {uc.extraction_count > 0 && (
                          <Badge variant="secondary" className="bg-green-100 text-green-700 text-[10px] px-1.5 py-0 h-4">
                            {uc.extraction_count}
                          </Badge>
                        )}
                      </div>
                    ))}
                    {selectedItem.data.usecases.length > 4 && (
                      <p className="text-xs text-amber-700 italic">
                        +{selectedItem.data.usecases.length - 4} more...
                      </p>
                    )}
                  </div>
                )}
              </div>

            </CardContent>
          </Card>
        )}

        {/* Usecase Details */}
        {selectedItem.type === 'usecase' && (
          <Card className="border-green-200 bg-green-50">
            <CardContent className="p-4 space-y-4">
              <div>
                <p className="text-xs text-green-700 mb-2">
                  {selectedItem.customer.customer_name} › {selectedItem.bu.bu_name}
                </p>
                <div className="flex items-center gap-2 mb-2">
                  <BarChart3 className={`h-5 w-5 ${selectedItem.data.extraction_count > 0 ? 'text-green-600' : 'text-gray-400'}`} />
                  <h3 className="font-semibold text-green-900">{selectedItem.data.usecase_name}</h3>
                </div>
                {selectedItem.data.usecase_description && (
                  <p className="text-sm text-green-800">{selectedItem.data.usecase_description}</p>
                )}
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-green-700">Total Extractions</span>
                  <Badge variant="secondary" className="bg-green-100 text-green-700 border-green-300">
                    {selectedItem.data.extraction_count}
                  </Badge>
                </div>
                
                {selectedItem.data.extraction_count > 0 && (
                  <div className="space-y-2 pt-2 border-t border-green-200">
                    <p className="text-xs font-medium text-green-700">Extraction Types:</p>
                    <div className="grid grid-cols-2 gap-2">
                      {(selectedItem.data.sql_count || 0) > 0 && (
                        <div className="flex items-center gap-2 text-sm bg-white p-2 rounded">
                          <Database className="h-4 w-4 text-blue-600" />
                          <span className="text-xs">SQL</span>
                          <Badge variant="secondary" className="ml-auto text-[10px] px-1.5 py-0 h-4">
                            {selectedItem.data.sql_count}
                          </Badge>
                        </div>
                      )}
                      {(selectedItem.data.vision_count || 0) > 0 && (
                        <div className="flex items-center gap-2 text-sm bg-white p-2 rounded">
                          <Image className="h-4 w-4 text-purple-600" />
                          <span className="text-xs">Vision</span>
                          <Badge variant="secondary" className="ml-auto text-[10px] px-1.5 py-0 h-4">
                            {selectedItem.data.vision_count}
                          </Badge>
                        </div>
                      )}
                      {(selectedItem.data.nonsql_count || 0) > 0 && (
                        <div className="flex items-center gap-2 text-sm bg-white p-2 rounded">
                          <FileText className="h-4 w-4 text-green-600" />
                          <span className="text-xs">Non-SQL</span>
                          <Badge variant="secondary" className="ml-auto text-[10px] px-1.5 py-0 h-4">
                            {selectedItem.data.nonsql_count}
                          </Badge>
                        </div>
                      )}
                      {(selectedItem.data.merged_count || 0) > 0 && (
                        <div className="flex items-center gap-2 text-sm bg-white p-2 rounded">
                          <GitMerge className="h-4 w-4 text-amber-600" />
                          <span className="text-xs">Merged</span>
                          <Badge variant="secondary" className="ml-auto text-[10px] px-1.5 py-0 h-4">
                            {selectedItem.data.merged_count}
                          </Badge>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                
                {selectedItem.data.tags && selectedItem.data.tags.length > 0 && (
                  <div className="pt-2 border-t border-green-200">
                    <p className="text-xs font-medium text-green-700 mb-2">Tags:</p>
                    <div className="flex flex-wrap gap-1">
                      {selectedItem.data.tags.slice(0, 4).map((tag, i) => (
                        <Badge key={i} variant="outline" className="text-[10px] px-2 py-0.5">
                          {tag}
                        </Badge>
                      ))}
                      {selectedItem.data.tags.length > 4 && (
                        <Badge variant="outline" className="text-[10px] px-2 py-0.5">
                          +{selectedItem.data.tags.length - 4}
                        </Badge>
                      )}
                    </div>
                  </div>
                )}
              </div>

            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}

