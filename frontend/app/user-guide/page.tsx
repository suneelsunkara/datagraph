"use client"

import { useEffect, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ExternalLink, BookOpen } from "lucide-react"

export default function UserGuidePage() {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/4 mb-4"></div>
          <div className="h-4 bg-gray-200 rounded w-full mb-2"></div>
          <div className="h-4 bg-gray-200 rounded w-full mb-2"></div>
        </div>
      </div>
    )
  }

  return (
    <div className="container mx-auto py-8 px-4">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-4">
          <BookOpen className="h-8 w-8 text-purple-600" />
          <h1 className="text-4xl font-bold text-gray-900">User Guide</h1>
        </div>
        <p className="text-lg text-gray-600 mb-6">
          Complete guide to using DataGraph AI V2 - from setup to extraction, visualization, and export.
        </p>
        
        {/* Action Buttons */}
        <div className="flex gap-4">
          <Button 
            onClick={() => window.open('/USER_GUIDE.html', '_blank')}
            variant="default"
            className="gap-2"
          >
            <ExternalLink className="h-4 w-4" />
            Open in New Tab
          </Button>
        </div>
      </div>

      {/* Quick Navigation */}
      <Card className="mb-8">
        <CardContent className="pt-6">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <span>📑</span> Quick Navigation
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <button
              onClick={() => window.open('/USER_GUIDE.html#system-architecture', '_blank')}
              className="p-3 border rounded-lg hover:bg-gray-50 transition-colors text-left"
            >
              <div className="font-semibold text-purple-600">System Architecture</div>
              <div className="text-sm text-gray-600">Layers, components & data flow</div>
            </button>
            <button
              onClick={() => window.open('/USER_GUIDE.html#detailed-workflow', '_blank')}
              className="p-3 border rounded-lg hover:bg-gray-50 transition-colors text-left"
            >
              <div className="font-semibold text-purple-600">Detailed Workflow</div>
              <div className="text-sm text-gray-600">End-to-end process flow</div>
            </button>
            <button
              onClick={() => window.open('/USER_GUIDE.html#getting-started', '_blank')}
              className="p-3 border rounded-lg hover:bg-gray-50 transition-colors text-left"
            >
              <div className="font-semibold text-purple-600">Getting Started</div>
              <div className="text-sm text-gray-600">Access, dashboard, navigation</div>
            </button>
            <button
              onClick={() => window.open('/USER_GUIDE.html#uploading-sources', '_blank')}
              className="p-3 border rounded-lg hover:bg-gray-50 transition-colors text-left"
            >
              <div className="font-semibold text-purple-600">Upload Sources</div>
              <div className="text-sm text-gray-600">SQL, Databricks, Power BI, Images</div>
            </button>
            <button
              onClick={() => window.open('/USER_GUIDE.html#extraction-process', '_blank')}
              className="p-3 border rounded-lg hover:bg-gray-50 transition-colors text-left"
            >
              <div className="font-semibold text-purple-600">Extraction</div>
              <div className="text-sm text-gray-600">AI models, processing, status</div>
            </button>
            <button
              onClick={() => window.open('/USER_GUIDE.html#visualization', '_blank')}
              className="p-3 border rounded-lg hover:bg-gray-50 transition-colors text-left"
            >
              <div className="font-semibold text-purple-600">Visualization</div>
              <div className="text-sm text-gray-600">ERD diagrams, graph view</div>
            </button>
            <button
              onClick={() => window.open('/USER_GUIDE.html#merging-extractions', '_blank')}
              className="p-3 border rounded-lg hover:bg-gray-50 transition-colors text-left"
            >
              <div className="font-semibold text-purple-600">Merge Extractions</div>
              <div className="text-sm text-gray-600">Combine multiple sources</div>
            </button>
            <button
              onClick={() => window.open('/USER_GUIDE.html#exporting-results', '_blank')}
              className="p-3 border rounded-lg hover:bg-gray-50 transition-colors text-left"
            >
              <div className="font-semibold text-purple-600">Export</div>
              <div className="text-sm text-gray-600">JSON export options</div>
            </button>
            <button
              onClick={() => window.open('/USER_GUIDE.html#troubleshooting', '_blank')}
              className="p-3 border rounded-lg hover:bg-gray-50 transition-colors text-left"
            >
              <div className="font-semibold text-purple-600">Troubleshooting</div>
              <div className="text-sm text-gray-600">Common issues & solutions</div>
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Embedded User Guide - Full Height to show all 13 pages */}
      <Card>
        <CardContent className="p-0">
          <iframe
            src="/USER_GUIDE.html"
            className="w-full border-0"
            style={{ height: '20000px' }}
            title="DataGraph AI User Guide"
          />
        </CardContent>
      </Card>
    </div>
  )
}

