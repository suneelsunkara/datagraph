"use client";

export const dynamic = 'force-dynamic';

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, GitMerge, FileCode, BarChart3, Image as ImageIcon, CheckCircle, AlertTriangle, ChevronRight, Building2, Building, Target } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";

interface ExtractionSession {
  id: string;
  session_id: string;
  source_type: string; // "sql_sources", "non_sql_sources", "image_sources", or "merged"
  status: string;
  created_at: string;
  result?: {
    nodes: number;
    edges: number;
    confidence: number;
    source_product: string;
  };
}

function MergeExtractionsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const usecaseId = searchParams.get("usecase");
  
  const [allSessions, setAllSessions] = useState<ExtractionSession[]>([]);
  
  const [selected1, setSelected1] = useState<ExtractionSession | null>(null);
  const [selected2, setSelected2] = useState<ExtractionSession | null>(null);
  
  const [loading, setLoading] = useState(true);
  const [merging, setMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  
  const [usecaseContext, setUsecaseContext] = useState<{
    usecase_name: string;
    bu_name: string;
    customer_name: string;
  } | null>(null);

  useEffect(() => {
    fetchSessions();
    if (usecaseId) {
      fetchUsecaseContext();
    }
  }, [usecaseId]);
  
  const fetchUsecaseContext = async () => {
    if (!usecaseId) return;
    try {
      const response = await apiFetch(`/api/hierarchy/usecases/${usecaseId}`);
      if (response.ok) {
        const data = await response.json();
        setUsecaseContext({
          usecase_name: data.usecase_name,
          bu_name: data.bu_name,
          customer_name: data.customer_name,
        });
      }
    } catch (error) {
      console.error("Failed to fetch usecase context:", error);
    }
  };

  const fetchSessions = async () => {
    setLoading(true);
    setError(null);
    
    try {
      // Note: Authentication handled automatically by Databricks Apps OAuth
      let url = "api/extraction-history";
      
      // If usecase filter is provided, get extractions for that usecase only
      if (usecaseId) {
        url = `api/hierarchy/usecases/${usecaseId}/extractions`;
        console.log("[MERGE] Fetching extractions for usecase:", usecaseId);
      }
      
      const response = await fetch(getApiUrl(url));
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      
      // Map Lakebase API response format to our interface
      const sessions = (data.extractions || data.jobs || [])
        .filter((s: any) => s.status === "completed" && s.source_type !== "merged") // Exclude already merged extractions
        .map((s: any) => ({
          id: s.session_id,
          session_id: s.session_id,
          source_type: s.source_type,
          status: s.status,
          created_at: s.created_at,
          result: {
            nodes: s.node_count || 0,
            edges: s.edge_count || 0,
            confidence: s.confidence || 0,  // NEW: confidence from Lakebase
            source_product: s.source_product || "Unknown"
          }
        }));
      
      setAllSessions(sessions);
      
      console.log("[MERGE] Found", sessions.length, "completed extraction sessions");
      
    } catch (err: any) {
      console.error("[MERGE] Failed to fetch sessions:", err);
      setError(err.message || "Failed to load extraction history");
    } finally {
      setLoading(false);
    }
  };

  const handleMerge = async () => {
    if (!selected1 || !selected2) {
      setError("Please select two extractions to merge");
      return;
    }
    
    if (selected1.source_type === selected2.source_type) {
      setError("Cannot merge two extractions from the same source type. Please select different types (e.g., SQL + Image)");
      return;
    }
    
    setMerging(true);
    setError(null);
    setSuccess(false);
    
    try {
      const formData = new FormData();
      formData.append("session_id_1", selected1.session_id);
      formData.append("source_type_1", selected1.source_type);
      formData.append("session_id_2", selected2.session_id);
      formData.append("source_type_2", selected2.source_type);
      
      // Include usecase_id if available (hierarchical mode)
      if (usecaseId) {
        formData.append("usecase_id", usecaseId);
        console.log("[MERGE] Merging with usecase context:", usecaseId);
      }
      
      console.log("[MERGE] Merging:", selected1.source_type, "+", selected2.source_type);
      
      // Note: Authentication handled automatically by Databricks Apps OAuth
      const response = await fetch(getApiUrl("api/merge-extractions"), {
        method: "POST",
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ detail: "Unknown error" }));
        throw new Error(errorData.detail || response.statusText);
      }
      
      const result = await response.json();
      console.log("[MERGE] Merge result:", result);
      
      setSuccess(true);
      
      // Dispatch event to refresh navigation menu
      window.dispatchEvent(new CustomEvent('hierarchyUpdated'));
      
      // Redirect back to extraction history (filtered by usecase if applicable)
      setTimeout(() => {
        if (usecaseId) {
          router.push(`/history?usecase=${usecaseId}`);
        } else {
          router.push("/history");
        }
      }, 2000);
      
    } catch (err: any) {
      console.error("[MERGE] Merge failed:", err);
      setError(err.message || "Merge failed");
    } finally {
      setMerging(false);
    }
  };

  const formatDate = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleString();
    } catch {
      return dateString;
    }
  };

  const getSourceTypeLabel = (sourceType: string) => {
    switch (sourceType) {
      case "sql_sources": return "SQL";
      case "non_sql_sources": return "Non-SQL (JSON/PBIX)";
      case "image_sources": return "Image";
      default: return sourceType;
    }
  };

  const getSourceTypeIcon = (sourceType: string) => {
    switch (sourceType) {
      case "sql_sources": return <FileCode className="h-5 w-5" />;
      case "non_sql_sources": return <BarChart3 className="h-5 w-5" />;
      case "image_sources": return <ImageIcon className="h-5 w-5" />;
      default: return <FileCode className="h-5 w-5" />;
    }
  };

  const getSourceTypeColor = (sourceType: string) => {
    switch (sourceType) {
      case "sql_sources": return "bg-blue-600 border-blue-600";
      case "non_sql_sources": return "bg-green-600 border-green-600";
      case "image_sources": return "bg-purple-600 border-purple-600";
      default: return "bg-gray-600 border-gray-600";
    }
  };

  const renderSessionCard = (
    session: ExtractionSession,
    selectedSlot: number | null // 1 or 2
  ) => {
    const selected = (selectedSlot === 1 && selected1?.session_id === session.session_id) ||
                     (selectedSlot === 2 && selected2?.session_id === session.session_id);
    
    const onSelect = () => {
      if (selected1?.session_id === session.session_id) {
        setSelected1(null);
      } else if (selected2?.session_id === session.session_id) {
        setSelected2(null);
      } else if (!selected1) {
        setSelected1(session);
      } else if (!selected2) {
        setSelected2(session);
      }
    };
    
    const icon = getSourceTypeIcon(session.source_type);
    const colorClass = getSourceTypeColor(session.source_type);
    const result = session.result || {
      nodes: 0,
      edges: 0,
      confidence: 0,
      source_product: "Unknown"
    };
    
    return (
      <button
        key={session.session_id}
        onClick={onSelect}
        className={`w-full text-left rounded-lg border-2 p-4 transition-all ${
          selected
            ? `${colorClass} border-opacity-100 shadow-lg`
            : "border-gray-200 hover:border-gray-300 bg-white"
        }`}
      >
        <div className="flex items-start gap-3">
          <div className={`mt-1 ${selected ? "text-white" : "text-gray-600"}`}>
            {icon}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-semibold truncate ${selected ? "text-white" : "text-gray-900"}`}>
                  {session.session_id.slice(0, 30)}...
                </p>
                <p className={`text-xs ${selected ? "text-white/80" : "text-gray-500"}`}>
                  {formatDate(session.created_at)}
                </p>
              </div>
              {selected && (
                <CheckCircle className="h-5 w-5 text-white flex-shrink-0 ml-2" />
              )}
            </div>
            
            <div className={`text-xs ${selected ? "text-white/90" : "text-gray-600"}`}>
              <Badge 
                variant="secondary" 
                className={`mb-2 ${selected ? "bg-white/20 text-white" : ""}`}
              >
                {result.source_product}
              </Badge>
            </div>
            
            <div className={`flex gap-4 text-xs ${selected ? "text-white/90" : "text-gray-600"}`}>
              <span>{result.nodes} nodes</span>
              <span>{result.edges} edges</span>
              <span>{result.confidence}% confidence</span>
            </div>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        {usecaseContext && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3 flex-wrap">
            <Building2 className="h-4 w-4" />
            <span className="font-medium">{usecaseContext.customer_name}</span>
            <ChevronRight className="h-3 w-3" />
            <Building className="h-4 w-4" />
            <span className="font-medium">{usecaseContext.bu_name}</span>
            <ChevronRight className="h-3 w-3" />
            <Target className="h-4 w-4" />
            <span className="font-medium text-foreground">{usecaseContext.usecase_name}</span>
          </div>
        )}
        
        <div className="flex items-center gap-3 mb-2">
          <GitMerge className="h-8 w-8 text-purple-600" />
          <h1 className="text-3xl font-bold tracking-tight">Merge Extractions</h1>
        </div>
        <p className="text-muted-foreground">
          {usecaseContext 
            ? `Combine extractions from ${usecaseContext.usecase_name} into a unified dependency graph`
            : "Combine dependency graphs from SQL files and diagram images into a unified view"
          }
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          {/* Info Card */}
          <Card className="mb-6 border-purple-200 bg-purple-50">
            <CardContent className="p-4">
              <div className="flex gap-2">
                <AlertTriangle className="h-5 w-5 text-purple-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-purple-900">
                  <p className="font-semibold mb-1">How it works:</p>
                  <ul className="space-y-1">
                    <li>• Select any two extractions from different source types</li>
                    <li>• Supports: SQL + Image, SQL + Non-SQL, Image + Non-SQL</li>
                    <li>• Duplicate nodes and edges are automatically removed</li>
                    <li>• View the combined dependency graph</li>
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>

          {error && (
            <Card className="mb-6 border-red-200 bg-red-50">
              <CardContent className="p-4">
                <div className="flex gap-2 items-start">
                  <AlertTriangle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-900">{error}</p>
                </div>
              </CardContent>
            </Card>
          )}

          {success && (
            <Card className="mb-6 border-green-200 bg-green-50">
              <CardContent className="p-4">
                <div className="flex gap-2 items-start">
                  <CheckCircle className="h-5 w-5 text-green-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-green-900">
                    Merge successful! Redirecting to graph view...
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Extractions by Source Type - Horizontal Columns */}
          <div className="mb-6">
            <div className="mb-4">
              <h2 className="text-lg font-semibold">Available Extractions</h2>
              <p className="text-sm text-muted-foreground">
                Select any two extractions from different source types to merge
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4">
              {/* SQL Sources Column */}
              <Card className="border-blue-200">
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2">
                    <FileCode className="h-5 w-5 text-blue-600" />
                    <CardTitle className="text-base">SQL Sources</CardTitle>
                    <Badge variant="secondary" className="ml-auto bg-blue-100 text-blue-700">
                      {allSessions.filter(s => s.source_type === "sql_sources").length}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
                    {allSessions.filter(s => s.source_type === "sql_sources").length === 0 ? (
                      <div className="text-center py-8 text-sm text-muted-foreground">
                        <FileCode className="h-10 w-10 mx-auto mb-2 opacity-30" />
                        <p className="font-medium">No SQL extractions</p>
                        <p className="text-xs mt-1">Upload .sql or .ddl files</p>
                      </div>
                    ) : (
                      allSessions
                        .filter(s => s.source_type === "sql_sources")
                        .map((session) =>
                          renderSessionCard(
                            session,
                            selected1?.session_id === session.session_id ? 1 :
                            selected2?.session_id === session.session_id ? 2 :
                            null
                          )
                        )
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Non-SQL Sources Column */}
              <Card className="border-green-200">
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-green-600" />
                    <CardTitle className="text-base">Non-SQL (JSON)</CardTitle>
                    <Badge variant="secondary" className="ml-auto bg-green-100 text-green-700">
                      {allSessions.filter(s => s.source_type === "non_sql_sources").length}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
                    {allSessions.filter(s => s.source_type === "non_sql_sources").length === 0 ? (
                      <div className="text-center py-8 text-sm text-muted-foreground">
                        <BarChart3 className="h-10 w-10 mx-auto mb-2 opacity-30" />
                        <p className="font-medium">No Non-SQL extractions</p>
                        <p className="text-xs mt-1">Upload Power BI JSON files</p>
                      </div>
                    ) : (
                      allSessions
                        .filter(s => s.source_type === "non_sql_sources")
                        .map((session) =>
                          renderSessionCard(
                            session,
                            selected1?.session_id === session.session_id ? 1 :
                            selected2?.session_id === session.session_id ? 2 :
                            null
                          )
                        )
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Image Sources Column */}
              <Card className="border-purple-200">
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="h-5 w-5 text-purple-600" />
                    <CardTitle className="text-base">Images</CardTitle>
                    <Badge variant="secondary" className="ml-auto bg-purple-100 text-purple-700">
                      {allSessions.filter(s => s.source_type === "image_sources").length}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
                    {allSessions.filter(s => s.source_type === "image_sources").length === 0 ? (
                      <div className="text-center py-8 text-sm text-muted-foreground">
                        <ImageIcon className="h-10 w-10 mx-auto mb-2 opacity-30" />
                        <p className="font-medium">No Image extractions</p>
                        <p className="text-xs mt-1">Upload .png, .jpg, or .pdf files</p>
                      </div>
                    ) : (
                      allSessions
                        .filter(s => s.source_type === "image_sources")
                        .map((session) =>
                          renderSessionCard(
                            session,
                            selected1?.session_id === session.session_id ? 1 :
                            selected2?.session_id === session.session_id ? 2 :
                            null
                          )
                        )
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Merge Button */}
          <div className="flex justify-center">
            <Button
              size="lg"
              onClick={handleMerge}
              disabled={!selected1 || !selected2 || merging}
              className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
            >
              {merging ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Merging...
                </>
              ) : (
                <>
                  <GitMerge className="mr-2 h-5 w-5" />
                  Merge & View Graph
                </>
              )}
            </Button>
          </div>

          {/* Selection Summary */}
          {(selected1 || selected2) && (
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="text-sm">Selection Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="font-semibold text-gray-700 mb-1">Source 1:</p>
                    {selected1 ? (
                      <div>
                        <Badge variant="secondary" className="mb-1">{getSourceTypeLabel(selected1.source_type)}</Badge>
                        <p className="text-gray-600">
                          {selected1.result?.nodes || 0} nodes, {selected1.result?.edges || 0} edges
                        </p>
                      </div>
                    ) : (
                      <p className="text-muted-foreground italic">None selected</p>
                    )}
                  </div>
                  <div>
                    <p className="font-semibold text-gray-700 mb-1">Source 2:</p>
                    {selected2 ? (
                      <div>
                        <Badge variant="secondary" className="mb-1">{getSourceTypeLabel(selected2.source_type)}</Badge>
                        <p className="text-gray-600">
                          {selected2.result?.nodes || 0} nodes, {selected2.result?.edges || 0} edges
                        </p>
                      </div>
                    ) : (
                      <p className="text-muted-foreground italic">None selected</p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

export default function MergeExtractionsPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <MergeExtractionsContent />
    </Suspense>
  );
}
