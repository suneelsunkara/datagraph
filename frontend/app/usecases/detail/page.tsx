"use client"

export const dynamic = 'force-dynamic';

import { useEffect, useState, Suspense, Fragment } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Upload, FileText, Settings, ArrowLeft, Loader2, AlertCircle, CheckCircle2, Clock, XCircle, Plus, GitMerge, Database, Image as ImageIcon, Network, FileCode, BarChart3, ChevronDown } from "lucide-react"
import { apiFetch } from "@/lib/api-config"
import { PageHeader } from "@/components/page-header"

interface UsecaseDetails {
  usecase_id: string
  usecase_name: string
  usecase_description: string
  expected_sources: string[]
  tags: string[]
  customer_id: string
  customer_name: string
  bu_id: string
  bu_name: string
}

interface Extraction {
  session_id: string
  source_type: string
  status: string
  file_count: number
  file_size_mb: number | null
  node_count: number | null
  edge_count: number | null
  confidence: number | null
  source_product: string | null
  model_name: string | null
  processing_time_seconds: number | null
  created_at: string
  created_by: string
  completed_at: string | null
  input_path: string
  result_file_path: string
}

interface GroupedExtractions {
  sql: Extraction[]
  nonSql: Extraction[]
  vision: Extraction[]
  databricks: Extraction[]
  merged: Extraction[]
}

interface EvaluationPRF {
  tp: number
  fp: number
  fn: number
  expected: number
  detected: number
  precision: number
  recall: number
  f1: number
}

interface EvaluationOverall {
  score: number
  pass: boolean
  config: {
    w_objects: number
    w_dependencies: number
    pass_score_threshold: number
    min_object_recall: number
    min_dependency_recall: number
  }
}

interface EvaluationDetails {
  objects: EvaluationPRF
  dependencies: EvaluationPRF
  overall: EvaluationOverall
  missed: {
    objects: Array<{ id: string; type: string }>
    dependencies: Array<{ from: string; to: string; type: string }>
  }
  extra: {
    objects: Array<{ id: string; type: string }>
    dependencies: Array<{ from: string; to: string; type: string }>
  }
  by_node_type: Record<string, EvaluationPRF>
  by_edge_type: Record<string, EvaluationPRF>
}

type TypeCoverageStatus = "pass" | "missed" | "not_exists" | "extra"

interface TypeCoverageSummary {
  exists: number
  pass: number
  missed: number
  extra: number
  coverage: number | null
}

interface TypeCoverageDetails {
  nodes: {
    summary: TypeCoverageSummary
    status_by_type: Record<string, TypeCoverageStatus>
    detected_counts_by_type: Record<string, number>
  }
  edges: {
    summary: TypeCoverageSummary
    status_by_type: Record<string, TypeCoverageStatus>
    detected_counts_by_type: Record<string, number>
  }
}

interface EvaluationRun {
  session_id: string
  source_type: string
  status: string
  created_at: string
  completed_at: string | null
  extraction_confidence: number
  result_file_path: string | null
  model_name?: string | null
  source_product?: string | null
  model_reported_confidence?: number | null
  input_path?: string | null
  type_coverage?: TypeCoverageDetails | null
  evaluation: EvaluationDetails | null
  result?: { status: "pass" | "fail" | "na"; reason?: string }
  diff?: {
    missed_objects: Array<{ id: string; type: string }>
    missed_dependencies: Array<{ from: string; to: string; type: string }>
    missed_objects_count: number
    missed_dependencies_count: number
  } | null
  artifacts?: {
    output_json: string
    input_files: string
  }
  recommendation?: { model: string; reason?: string } | null
  error?: string
}

interface EvaluationsResponse {
  usecase_id: string
  baseline?: { session_id: string; source_type: string; status: string; error?: string } | null
  ground_truth: { exists: boolean; path: string }
  evaluations: EvaluationRun[]
}

function getStatusIcon(status: string) {
  switch (status) {
    case "completed":
      return <CheckCircle2 className="h-4 w-4 text-green-600" />
    case "processing":
      return <Loader2 className="h-4 w-4 text-blue-600 animate-spin" />
    case "failed":
      return <XCircle className="h-4 w-4 text-red-600" />
    case "uploading":
      return <Upload className="h-4 w-4 text-yellow-600" />
    default:
      return <Clock className="h-4 w-4 text-gray-600" />
  }
}

function getStatusBadge(status: string) {
  const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    completed: "default",
    processing: "secondary",
    failed: "destructive",
    uploading: "outline"
  }
  return <Badge variant={variants[status] || "secondary"}>{status}</Badge>
}

function UsecasePageContent() {
  const searchParams = useSearchParams()
  const usecaseId = searchParams.get('id') || ''
  const router = useRouter()
  const [usecase, setUsecase] = useState<UsecaseDetails | null>(null)
  const [extractions, setExtractions] = useState<Extraction[]>([])
  const [evaluations, setEvaluations] = useState<EvaluationsResponse | null>(null)
  const [groupedExtractions, setGroupedExtractions] = useState<GroupedExtractions>({
    sql: [],
    nonSql: [],
    vision: [],
    databricks: [],
    merged: []
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [extractionsLoading, setExtractionsLoading] = useState(false)
  const [evaluationsLoading, setEvaluationsLoading] = useState(false)
  const [evaluationsError, setEvaluationsError] = useState<string | null>(null)
  const [expandedEvalSessionId, setExpandedEvalSessionId] = useState<string | null>(null)
  const [baselineSessionId, setBaselineSessionId] = useState<string | null>(null)

  useEffect(() => {
    loadUsecase()
    loadExtractions()
    loadEvaluations()
    
    // Listen for extraction completion events
    const handleHierarchyUpdate = () => {
      console.log('[UsecasePage] Received hierarchy update event, reloading extractions...')
      loadExtractions()
      loadEvaluations()
    }
    
    // Reload extractions when user returns to this page
    const handleFocus = () => {
      console.log('[UsecasePage] Window focused, reloading extractions...')
      loadExtractions()
    }
    
    window.addEventListener('hierarchyUpdated', handleHierarchyUpdate)
    window.addEventListener('focus', handleFocus)
    
    return () => {
      window.removeEventListener('hierarchyUpdated', handleHierarchyUpdate)
      window.removeEventListener('focus', handleFocus)
    }
  }, [usecaseId])

  const loadUsecase = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await apiFetch(`/api/hierarchy/usecases/${usecaseId}`)
      const data = await response.json()
      setUsecase(data)
    } catch (error) {
      console.error("Failed to load usecase:", error)
      setError("Failed to load use case details")
    } finally {
      setLoading(false)
    }
  }

  const loadExtractions = async () => {
    setExtractionsLoading(true)
    try {
      const response = await apiFetch(`/api/hierarchy/usecases/${usecaseId}/extractions`)
      const data = await response.json()
      const extractionList = data.extractions || []
      setExtractions(extractionList)
      
      // Group extractions by source type
      const grouped: GroupedExtractions = {
        sql: extractionList.filter((ext: Extraction) => 
          ext.source_type === "sql" || ext.source_type === "sql_sources"
        ),
        nonSql: extractionList.filter((ext: Extraction) => 
          ext.source_type === "non_sql" || ext.source_type === "non_sql_sources"
        ),
        vision: extractionList.filter((ext: Extraction) => 
          ext.source_type === "image" || ext.source_type === "image_sources" || ext.source_type === "vision"
        ),
        databricks: extractionList.filter((ext: Extraction) => 
          ext.source_type === "databricks" || ext.source_type === "databricks_catalog"
        ),
        merged: extractionList.filter((ext: Extraction) => 
          ext.source_type === "merged"
        )
      }
      setGroupedExtractions(grouped)
    } catch (error) {
      console.error("Failed to load extractions:", error)
      setGroupedExtractions({ sql: [], nonSql: [], vision: [], databricks: [], merged: [] })
    } finally {
      setExtractionsLoading(false)
    }
  }

  const loadEvaluations = async () => {
    if (!usecaseId) return
    setEvaluationsLoading(true)
    setEvaluationsError(null)
    try {
      const qs = baselineSessionId ? `?baseline_session_id=${encodeURIComponent(baselineSessionId)}` : ""
      const response = await apiFetch(`/api/hierarchy/usecases/${usecaseId}/evaluations${qs}`)
      if (!response.ok) {
        const text = await response.text()
        throw new Error(text || `Failed to load evaluations (${response.status})`)
      }
      const data = await response.json()
      setEvaluations(data)
    } catch (e) {
      console.error("Failed to load evaluations:", e)
      setEvaluations(null)
      setEvaluationsError("Failed to load evaluation suite")
    } finally {
      setEvaluationsLoading(false)
    }
  }

  useEffect(() => {
    if (usecaseId) loadEvaluations()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baselineSessionId])

  const formatFileSize = (mb: number | null) => {
    if (!mb) return "N/A"
    if (mb < 1) return `${(mb * 1024).toFixed(0)} KB`
    return `${mb.toFixed(2)} MB`
  }

  const formatDate = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleString()
    } catch {
      return dateString
    }
  }

  const handleViewExtraction = (sessionId: string, sourceType: string) => {
    // Route to ERD diagram for Databricks extractions, dependencies for others
    if (sourceType === 'databricks' || sourceType === 'databricks_catalog') {
      router.push(`/visualize-erd?session=${sessionId}`)
    } else {
      router.push(`/visualize-dependencies?session=${sessionId}`)
    }
  }

  const renderExtractionCard = (extraction: Extraction, isMerged: boolean = false) => {
    return (
      <Card key={extraction.session_id} className={`border hover:shadow-md transition-shadow ${isMerged ? 'bg-gradient-to-br from-amber-50 to-purple-50 border-amber-300' : ''}`}>
        <CardContent className="p-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate text-gray-900">
                  {extraction.session_id.length > 40 ? extraction.session_id.slice(0, 40) + '...' : extraction.session_id}
                </p>
                <p className="text-xs text-gray-500">
                  {formatDate(extraction.created_at)}
                </p>
              </div>
              {isMerged && (
                <Badge className="bg-amber-500 text-white font-bold flex-shrink-0">
                  M
                </Badge>
              )}
            </div>
            
            <div className="text-xs text-gray-600">
              <Badge variant="secondary" className="mb-2">
                {extraction.model_name || (isMerged ? "Merged Sources" : "AI Model")}
              </Badge>
            </div>
            
            <div className="flex gap-3 text-xs text-gray-600">
              <span>{extraction.node_count || 0} nodes</span>
              <span>{extraction.edge_count || 0} edges</span>
              <span>{extraction.confidence || 0}% conf</span>
            </div>

            <div className="flex gap-2 text-xs text-gray-500">
              <span>{extraction.file_count} files</span>
              <Badge
                variant={extraction.status === "completed" ? "default" : "secondary"}
                className="text-xs"
              >
                {extraction.status}
              </Badge>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => handleViewExtraction(extraction.session_id, extraction.source_type)}
              className="w-full"
            >
              {(extraction.source_type === 'databricks' || extraction.source_type === 'databricks_catalog') ? (
                <>
                  <BarChart3 className="h-3 w-3 mr-2" />
                  Visualize ERD
                </>
              ) : (
                <>
                  <Network className="h-3 w-3 mr-2" />
                  Visualize Dependencies
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  const formatPct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`)
  const formatScore = (v: number) => `${Math.round(v)}`
  const truncateId = (s: string) => (s.length > 22 ? `${s.slice(0, 10)}…${s.slice(-10)}` : s)
  const typeCoverageBadge = (tc: TypeCoverageDetails | null | undefined, kind: "nodes" | "edges") => {
    if (!tc) return <Badge variant="secondary">N/A</Badge>
    const summary = kind === "nodes" ? tc.nodes.summary : tc.edges.summary
    if (summary.exists === 0) return <Badge variant="secondary">N/A</Badge>
    const isPass = summary.missed === 0 && summary.extra === 0
    return isPass ? (
      <Badge className="bg-green-600 text-white">Pass</Badge>
    ) : (
      <Badge variant="destructive">Fail</Badge>
    )
  }
  const scoreBadge = (evalData: EvaluationDetails | null | undefined) => {
    if (!evalData) return <Badge variant="secondary">N/A</Badge>
    return evalData.overall.pass ? (
      <Badge className="bg-green-600 text-white">Pass</Badge>
    ) : (
      <Badge variant="destructive">Fail</Badge>
    )
  }

  const parseModel = (raw: string | null | undefined) => {
    const text = (raw || "").trim()
    const n = text.toLowerCase()
    const isDatabricks = n.includes("databricks")

    // Anthropic (Claude)
    if (n.includes("claude")) {
      // Handle "4-5" / "4_5" / "4.5" patterns
      const is45 = n.includes("4.5") || n.includes("4-5") || n.includes("4_5")
      const is40 = !is45 && (n.includes("sonnet 4") || n.includes("sonnet-4") || n.includes("sonnet_4") || n.includes("sonnet4"))
      const label = is45
        ? "Claude Sonnet 4.5"
        : is40
          ? "Claude Sonnet 4"
          : "Claude"
      const family = "anthropic" as const
      const tier = is45 ? 45 : is40 ? 40 : 0
      return { family, tier, label: isDatabricks ? `${label} (Databricks)` : label }
    }

    // OpenAI (GPT)
    if (n.includes("gpt")) {
      const is52 = n.includes("5.2") || n.includes("5-2") || n.includes("5_2")
      const is5 = !is52 && /\bgpt[\s\-_]?5\b/.test(n)
      const label = is52 ? "GPT 5.2" : is5 ? "GPT 5" : "GPT"
      const family = "openai" as const
      const tier = is52 ? 52 : is5 ? 50 : 0
      return { family, tier, label: isDatabricks ? `${label} (Databricks)` : label }
    }

    // Llama / Meta
    if (n.includes("llama") || n.includes("meta")) {
      // Match "-70b-" / " 70b " / "70b"
      const m = n.match(/(\d+)\s*b/)
      const size = m ? parseInt(m[1], 10) : 0
      const label = size ? `Llama ${size}B` : "Llama"
      return { family: "unknown" as const, tier: size, label: isDatabricks ? `${label} (Databricks)` : label }
    }

    return { family: "unknown" as const, tier: 0, label: text || "—" }
  }


  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error || !usecase) {
    return (
      <div className="p-8">
        <div className="flex items-center gap-2 text-destructive mb-4">
          <AlertCircle className="h-5 w-5" />
          <span>{error || "Use case not found"}</span>
        </div>
        <Button variant="outline" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Go Back
        </Button>
      </div>
    )
  }

  return (
    <div className="p-8">
      <div className="mb-6">
        <Button variant="ghost" size="sm" onClick={() => router.back()} className="mb-4">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        
        <PageHeader
          title={usecase.usecase_name}
          description={`${usecase.customer_name} • ${usecase.bu_name}`}
        />
        
        <p className="text-sm text-muted-foreground mt-2">
          {usecase.usecase_description}
        </p>
        
        <div className="flex gap-2 mt-3">
          {usecase.tags?.map((tag) => (
            <Badge key={tag} variant="outline">{tag}</Badge>
          ))}
        </div>
      </div>

      <Tabs defaultValue="extractions" className="w-full">
        <TabsList>
          <TabsTrigger value="extractions">
            <FileText className="h-4 w-4 mr-2" />
            Extractions ({extractions.length})
          </TabsTrigger>
          <TabsTrigger value="evaluations">
            <BarChart3 className="h-4 w-4 mr-2" />
            Evaluations
          </TabsTrigger>
          <TabsTrigger value="upload">
            <Upload className="h-4 w-4 mr-2" />
            Upload
          </TabsTrigger>
          <TabsTrigger value="settings">
            <Settings className="h-4 w-4 mr-2" />
            Settings
          </TabsTrigger>
        </TabsList>

        <TabsContent value="extractions" className="mt-6">
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle>Extractions History</CardTitle>
                  <CardDescription>
                    All extraction runs for this use case
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm">
                        <Plus className="h-4 w-4 mr-2" />
                        New Extraction
                        <ChevronDown className="h-4 w-4 ml-2" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-64">
                      <DropdownMenuItem onClick={() => router.push(`/upload?usecase=${usecaseId}&source=sql_sources`)}>
                        <FileCode className="h-4 w-4 mr-2 text-blue-600" />
                        <div>
                          <div className="font-medium">SQL Files</div>
                          <div className="text-xs text-muted-foreground">.sql, .ddl</div>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push(`/upload?usecase=${usecaseId}&source=non_sql_sources`)}>
                        <BarChart3 className="h-4 w-4 mr-2 text-amber-600" />
                        <div>
                          <div className="font-medium">Power BI Files</div>
                          <div className="text-xs text-muted-foreground">.pbix, .json</div>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push(`/upload?usecase=${usecaseId}&source=image_sources`)}>
                        <ImageIcon className="h-4 w-4 mr-2 text-purple-600" />
                        <div>
                          <div className="font-medium">Diagrams & Images</div>
                          <div className="text-xs text-muted-foreground">.png, .jpg, .pdf</div>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push(`/upload?usecase=${usecaseId}&source=databricks_catalog`)}>
                        <Database className="h-4 w-4 mr-2 text-teal-600" />
                        <div>
                          <div className="font-medium">Databricks Catalog</div>
                          <div className="text-xs text-muted-foreground">Unity Catalog ERD</div>
                        </div>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  {extractions.length >= 2 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => router.push(`/merge-extractions?usecase=${usecaseId}`)}
                    >
                      <GitMerge className="h-4 w-4 mr-2" />
                      Merge Extractions
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {extractionsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : extractions.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <FileText className="h-12 w-12 mx-auto mb-2 opacity-50" />
                  <p>No extractions yet</p>
                  <p className="text-sm">Upload files to create your first extraction</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                  {/* SQL Sources Column */}
                  <Card className="border-blue-200">
                    <CardHeader className="pb-3">
                      <div className="flex items-center gap-2">
                        <Database className="h-5 w-5 text-blue-600" />
                        <CardTitle className="text-base">SQL Extractions</CardTitle>
                        <Badge variant="secondary" className="ml-auto bg-blue-100 text-blue-700">
                          {groupedExtractions.sql.length}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                        {groupedExtractions.sql.length === 0 ? (
                          <div className="text-center py-8 text-sm text-muted-foreground">
                            <Database className="h-10 w-10 mx-auto mb-2 opacity-30" />
                            <p className="font-medium">No SQL extractions</p>
                            <p className="text-xs mt-1">Database schemas and SQL code</p>
                          </div>
                        ) : (
                          groupedExtractions.sql.map((ext) => renderExtractionCard(ext))
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Non-SQL Sources Column */}
                  <Card className="border-green-200">
                    <CardHeader className="pb-3">
                      <div className="flex items-center gap-2">
                        <FileText className="h-5 w-5 text-green-600" />
                        <CardTitle className="text-base">Non-SQL Extractions</CardTitle>
                        <Badge variant="secondary" className="ml-auto bg-green-100 text-green-700">
                          {groupedExtractions.nonSql.length}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                        {groupedExtractions.nonSql.length === 0 ? (
                          <div className="text-center py-8 text-sm text-muted-foreground">
                            <FileText className="h-10 w-10 mx-auto mb-2 opacity-30" />
                            <p className="font-medium">No Non-SQL extractions</p>
                            <p className="text-xs mt-1">PowerBI, JSON, and documents</p>
                          </div>
                        ) : (
                          groupedExtractions.nonSql.map((ext) => renderExtractionCard(ext))
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Vision Sources Column */}
                  <Card className="border-purple-200">
                    <CardHeader className="pb-3">
                      <div className="flex items-center gap-2">
                        <ImageIcon className="h-5 w-5 text-purple-600" />
                        <CardTitle className="text-base">Vision Extractions</CardTitle>
                        <Badge variant="secondary" className="ml-auto bg-purple-100 text-purple-700">
                          {groupedExtractions.vision.length}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                        {groupedExtractions.vision.length === 0 ? (
                          <div className="text-center py-8 text-sm text-muted-foreground">
                            <ImageIcon className="h-10 w-10 mx-auto mb-2 opacity-30" />
                            <p className="font-medium">No Vision extractions</p>
                            <p className="text-xs mt-1">Diagrams and visual models</p>
                          </div>
                        ) : (
                          groupedExtractions.vision.map((ext) => renderExtractionCard(ext))
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Databricks Catalog Column */}
                  <Card className="border-teal-200">
                    <CardHeader className="pb-3">
                      <div className="flex items-center gap-2">
                        <Database className="h-5 w-5 text-teal-600" />
                        <CardTitle className="text-base">Databricks Catalogs</CardTitle>
                        <Badge variant="secondary" className="ml-auto bg-teal-100 text-teal-700">
                          {groupedExtractions.databricks.length}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                        {groupedExtractions.databricks.length === 0 ? (
                          <div className="text-center py-8 text-sm text-muted-foreground">
                            <Database className="h-10 w-10 mx-auto mb-2 opacity-30" />
                            <p className="font-medium">No Databricks extractions</p>
                            <p className="text-xs mt-1">Unity Catalog metadata ERD</p>
                          </div>
                        ) : (
                          groupedExtractions.databricks.map((ext) => renderExtractionCard(ext))
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Merged Extractions Column */}
                  <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-purple-50">
                    <CardHeader className="pb-3">
                      <div className="flex items-center gap-2">
                        <GitMerge className="h-5 w-5 text-amber-600" />
                        <CardTitle className="text-base">Merged Extractions</CardTitle>
                        <Badge variant="secondary" className="ml-auto bg-amber-100 text-amber-700 border-amber-300">
                          {groupedExtractions.merged.length}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                        {groupedExtractions.merged.length === 0 ? (
                          <div className="text-center py-8 text-sm text-muted-foreground">
                            <GitMerge className="h-10 w-10 mx-auto mb-2 opacity-30" />
                            <p className="font-medium">No Merged extractions</p>
                            <p className="text-xs mt-1">Combined data from multiple sources</p>
                          </div>
                        ) : (
                          groupedExtractions.merged.map((ext) => renderExtractionCard(ext, true))
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="evaluations" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Evaluation Suite</CardTitle>
              <CardDescription>
                Domain metrics per extraction run (objects + dependencies, missed items, and custom scoring).
              </CardDescription>
            </CardHeader>
            <CardContent>
              {evaluationsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : evaluationsError ? (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Error</AlertTitle>
                  <AlertDescription>{evaluationsError}</AlertDescription>
                </Alert>
              ) : !evaluations ? (
                <div className="text-sm text-muted-foreground">No evaluation data loaded.</div>
              ) : evaluations.evaluations.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                  No extractions found for this use case.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="text-xs text-muted-foreground">
                      Baseline:{" "}
                      {evaluations.baseline?.session_id ? (
                        <code>{evaluations.baseline.session_id}</code>
                      ) : (
                        <span className="text-muted-foreground">Not selected</span>
                      )}
                      {evaluations.baseline?.error && (
                        <span className="ml-2 text-destructive">{evaluations.baseline.error}</span>
                      )}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="sm">
                          Select Baseline
                          <ChevronDown className="h-4 w-4 ml-2" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-80">
                        {evaluations.evaluations
                          .filter((r) => r.status === "completed" && !!r.result_file_path)
                          .slice(0, 30)
                          .map((r) => (
                            <DropdownMenuItem key={r.session_id} onClick={() => setBaselineSessionId(r.session_id)}>
                              <div className="flex flex-col">
                                <div className="font-medium">{r.session_id}</div>
                                <div className="text-xs text-muted-foreground">
                                  {r.source_type} • {formatDate(r.created_at)}
                                </div>
                              </div>
                            </DropdownMenuItem>
                          ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <Table className="border rounded-md">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Run</TableHead>
                        <TableHead>Source Type</TableHead>
                        <TableHead>Source Product</TableHead>
                        <TableHead className="w-[260px]">Model Used</TableHead>
                        <TableHead className="w-[120px] text-left">Success Rate</TableHead>
                        <TableHead className="text-left">Objects Detected</TableHead>
                        <TableHead className="text-left">Dependencies Detected</TableHead>
                        <TableHead>Model Recommended</TableHead>
                        <TableHead className="text-left">Result</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {evaluations.evaluations.map((run) => {
                        const tc = run.type_coverage
                        const isExpanded = expandedEvalSessionId === run.session_id
                        const missedObj = run.diff?.missed_objects_count
                        const missedDep = run.diff?.missed_dependencies_count
                        const sr = Math.max(0, Math.min(100, Math.round(run.extraction_confidence ?? 0)))
                        const resultStatus =
                          run.status === "completed"
                            ? sr <= 0
                              ? "failure"
                              : sr < 100
                                ? "partial"
                                : "success"
                            : run.status === "failed"
                              ? "failure"
                              : "na"
                        // Show the exact model name stored on the extraction record (no parsing/renaming).
                        const modelUsed = run.model_name || "—"
                        const sourceProduct = run.source_product || "—"
                        const rec = run.recommendation?.model || null
                        return (
                          <Fragment key={run.session_id}>
                            <TableRow
                              className="cursor-pointer"
                              onClick={() => setExpandedEvalSessionId(isExpanded ? null : run.session_id)}
                            >
                              <TableCell className="font-medium">{truncateId(run.session_id)}</TableCell>
                              <TableCell>
                                <Badge variant="secondary">{run.source_type}</Badge>
                              </TableCell>
                              <TableCell className="text-muted-foreground">{sourceProduct}</TableCell>
                              <TableCell className="text-muted-foreground w-[260px] max-w-[260px] truncate">
                                {modelUsed}
                              </TableCell>
                              <TableCell className="text-left w-[120px]">{sr}%</TableCell>
                              <TableCell className="text-left">
                                <div className="flex items-center justify-start gap-2">
                                  {missedObj === undefined || missedObj === null || missedObj === 0 ? (
                                    <Badge className="bg-green-600 text-white">Success</Badge>
                                  ) : (
                                    <Badge variant="destructive">Missed {missedObj}</Badge>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-left">
                                <div className="flex items-center justify-start gap-2">
                                  {missedDep === undefined || missedDep === null || missedDep === 0 ? (
                                    <Badge className="bg-green-600 text-white">Success</Badge>
                                  ) : (
                                    <Badge variant="destructive">Missed {missedDep}</Badge>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-muted-foreground">
                                {rec ? rec : "—"}
                              </TableCell>
                              <TableCell className="text-left">
                                <div className="flex items-center justify-start gap-2">
                                  {resultStatus === "na" ? (
                                    <Badge variant="secondary">N/A</Badge>
                                  ) : resultStatus === "success" ? (
                                    <Badge className="bg-green-600 text-white">Success</Badge>
                                  ) : resultStatus === "partial" ? (
                                    <Badge className="bg-amber-500 text-white">Partial</Badge>
                                  ) : (
                                    <Badge variant="destructive">Failure</Badge>
                                  )}
                                  {resultStatus === "na" ? (
                                    <span className="text-xs text-muted-foreground">{run.error || "N/A"}</span>
                                  ) : resultStatus === "success" ? (
                                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                                  ) : resultStatus === "partial" ? (
                                    <AlertCircle className="h-4 w-4 text-amber-500" />
                                  ) : (
                                    <XCircle className="h-4 w-4 text-red-600" />
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>

                            {isExpanded && (
                              <TableRow key={`${run.session_id}__details`}>
                                <TableCell colSpan={9} className="bg-muted/30">
                                  {run.error ? (
                                    <div className="text-sm text-muted-foreground">{run.error}</div>
                                  ) : (
                                    <div className="space-y-4 py-2">
                                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <Card>
                                          <CardContent className="p-4 space-y-1">
                                            <div className="text-xs text-muted-foreground">Artifacts</div>
                                            <div className="text-sm">
                                              <a
                                                className="underline text-primary"
                                                href={run.artifacts?.output_json || "#"}
                                                target="_blank"
                                                rel="noreferrer"
                                              >
                                                Output JSON
                                              </a>
                                              {" • "}
                                              <a
                                                className="underline text-primary"
                                                href={run.artifacts?.input_files || "#"}
                                                target="_blank"
                                                rel="noreferrer"
                                              >
                                                Input files
                                              </a>
                                            </div>
                                          </CardContent>
                                        </Card>
                                      </div>

                                      <Separator />

                                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                          <div className="text-sm font-medium">Missed Objects</div>
                                          <div className="max-h-48 overflow-auto rounded border bg-background">
                                            {!run.diff ? (
                                              <div className="p-3 text-sm text-muted-foreground">N/A</div>
                                            ) : run.diff.missed_objects.length === 0 ? (
                                              <div className="p-3 text-sm text-muted-foreground">None</div>
                                            ) : (
                                              <div className="p-3 space-y-1">
                                                {run.diff.missed_objects.slice(0, 200).map((o, idx) => (
                                                  <div key={idx} className="text-xs">
                                                    <Badge variant="outline" className="mr-2">{o.type}</Badge>
                                                    <span className="font-mono">{o.id}</span>
                                                  </div>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        </div>

                                        <div className="space-y-2">
                                          <div className="text-sm font-medium">Missed Dependencies</div>
                                          <div className="max-h-48 overflow-auto rounded border bg-background">
                                            {!run.diff ? (
                                              <div className="p-3 text-sm text-muted-foreground">N/A</div>
                                            ) : run.diff.missed_dependencies.length === 0 ? (
                                              <div className="p-3 text-sm text-muted-foreground">None</div>
                                            ) : (
                                              <div className="p-3 space-y-1">
                                                {run.diff.missed_dependencies.slice(0, 200).map((d, idx) => (
                                                  <div key={idx} className="text-xs font-mono">
                                                    <Badge variant="outline" className="mr-2 not-italic">{d.type}</Badge>
                                                    {d.from} → {d.to}
                                                  </div>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        </div>

                                      </div>
                                    </div>
                                  )}
                                </TableCell>
                              </TableRow>
                            )}
                          </Fragment>
                        )
                      })}
                    </TableBody>
                  </Table>

                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="upload" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Upload Files for Extraction</CardTitle>
              <CardDescription>
                Expected sources: {usecase.expected_sources.join(", ")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="border-2 border-dashed rounded-lg p-12 text-center text-muted-foreground">
                <Upload className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="mb-2">Upload functionality will be integrated here</p>
                <p className="text-sm">Will reuse existing upload component from /upload page</p>
                <p className="text-xs mt-4">
                  Files will be saved to: /customers/{usecase.customer_id}/{usecase.bu_id}/{usecase.usecase_id}/inputs/
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Use Case Settings</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium">Use Case ID</label>
                  <p className="text-sm text-muted-foreground">{usecase.usecase_id}</p>
                </div>
                <div>
                  <label className="text-sm font-medium">Description</label>
                  <p className="text-sm text-muted-foreground">{usecase.usecase_description}</p>
                </div>
                <div>
                  <label className="text-sm font-medium">Expected Sources</label>
                  <div className="flex gap-2 mt-1">
                    {usecase.expected_sources.map((source) => (
                      <Badge key={source} variant="secondary">{source}</Badge>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium">Hierarchy</label>
                  <p className="text-sm text-muted-foreground">
                    {usecase.customer_name} → {usecase.bu_name} → {usecase.usecase_name}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

export default function UsecasePage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <UsecasePageContent />
    </Suspense>
  )
}
