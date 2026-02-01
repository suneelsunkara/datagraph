"use client";

export const dynamic = 'force-dynamic';

import { useState, useEffect, Suspense } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Clock, FileCode, BarChart3, Eye, Database, FileText, Image, Loader2, ChevronRight, Home, GitMerge } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";
import { useRouter, useSearchParams } from "next/navigation";

interface ExtractionJob {
  id: string;
  timestamp: string;
  source_type: string;
  file_count: number;
  models_used: string[];
  nodes: number;
  edges: number;
  confidence: number;
  status: "completed" | "failed" | "running";
}

interface GroupedJobs {
  sql: ExtractionJob[];
  nonSql: ExtractionJob[];
  vision: ExtractionJob[];
  merged: ExtractionJob[];
}

function HistoryPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const usecaseId = searchParams.get("usecase");
  
  const [jobs, setJobs] = useState<ExtractionJob[]>([]);
  const [groupedJobs, setGroupedJobs] = useState<GroupedJobs>({
    sql: [],
    nonSql: [],
    vision: [],
    merged: []
  });
  const [loading, setLoading] = useState(true);
  const [usecaseContext, setUsecaseContext] = useState<{
    usecase_name: string;
    bu_name: string;
    customer_name: string;
  } | null>(null);

  useEffect(() => {
    fetchJobs();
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

  const fetchJobs = async () => {
    setLoading(true);
    try {
      // Note: Authentication handled automatically by Databricks Apps OAuth
      let url = "api/extraction-history";
      // If usecase filter is provided, get extractions for that usecase
      if (usecaseId) {
        url = `api/hierarchy/usecases/${usecaseId}/extractions`;
      }
      
      const response = await fetch(getApiUrl(url));
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      const historyJobs: ExtractionJob[] = (data.extractions || data.jobs || data || []).map((session: any) => ({
        id: session.id || session.session_id || session.extraction_id,
        timestamp: session.created_at || new Date().toISOString(),
        source_type: session.source_type || "sql",
        file_count: session.file_count || session.files?.length || 0,
        models_used: session.models_used || session.models || [],
        nodes: session.result?.nodes || session.nodes || 0,
        edges: session.result?.edges || session.edges || 0,
        confidence: session.result?.confidence || 0,
        status: session.status || "completed",
      }));
      setJobs(historyJobs);
      
      // Group jobs by source type
      const grouped: GroupedJobs = {
        sql: historyJobs.filter(job => 
          job.source_type === "sql" || job.source_type === "sql_sources"
        ),
        nonSql: historyJobs.filter(job => 
          job.source_type === "non_sql" || job.source_type === "non_sql_sources"
        ),
        vision: historyJobs.filter(job => 
          job.source_type === "image" || job.source_type === "image_sources" || job.source_type === "vision"
        ),
        merged: historyJobs.filter(job => 
          job.source_type === "merged"
        )
      };
      setGroupedJobs(grouped);
    } catch (error) {
      console.error("Failed to fetch extraction history:", error);
      setJobs([]);
      setGroupedJobs({ sql: [], nonSql: [], vision: [], merged: [] });
    } finally {
      setLoading(false);
    }
  };

  const handleViewJob = (jobId: string) => {
    router.push(`/review-graph?session=${jobId}`);
  };

  const formatDate = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleString();
    } catch {
      return dateString;
    }
  };

  const renderExtractionCard = (job: ExtractionJob, isMerged: boolean = false) => {
    return (
      <Card key={job.id} className={`border hover:shadow-md transition-shadow ${isMerged ? 'bg-gradient-to-br from-amber-50 to-purple-50 border-amber-300' : ''}`}>
        <CardContent className="p-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate text-gray-900">
                {job.id.length > 40 ? job.id.slice(0, 40) + '...' : job.id}
              </p>
              <p className="text-xs text-gray-500">
                {formatDate(job.timestamp)}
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
                {job.models_used.join(", ") || (isMerged ? "Merged Sources" : "AI Model")}
              </Badge>
            </div>
            
            <div className="flex gap-3 text-xs text-gray-600">
              <span>{job.nodes} nodes</span>
              <span>{job.edges} edges</span>
              <span>{job.confidence}% conf</span>
            </div>

            <div className="flex gap-2 text-xs text-gray-500">
              <span>{job.file_count} files</span>
              <Badge
                variant={job.status === "completed" ? "default" : "secondary"}
                className="text-xs"
              >
                {job.status}
              </Badge>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => handleViewJob(job.id)}
              className="w-full"
            >
              <Eye className="h-3 w-3 mr-2" />
              View Graph
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="flex h-full">
      <div className="w-80 border-r bg-muted/30 p-6">
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold mb-2">Extraction History</h2>
            {usecaseContext ? (
              <div className="flex items-center gap-1 text-xs text-muted-foreground mb-2 flex-wrap">
                <span className="truncate max-w-[100px]">{usecaseContext.customer_name}</span>
                <ChevronRight className="h-3 w-3 flex-shrink-0" />
                <span className="truncate max-w-[100px]">{usecaseContext.bu_name}</span>
                <ChevronRight className="h-3 w-3 flex-shrink-0" />
                <span className="truncate max-w-[100px] font-semibold text-foreground">{usecaseContext.usecase_name}</span>
              </div>
            ) : null}
            <p className="text-sm text-muted-foreground">
              {usecaseContext ? `Extractions for ${usecaseContext.usecase_name}` : "View past extraction jobs"}
            </p>
          </div>

          <Card>
            <CardContent className="p-4">
              <h3 className="font-semibold mb-3 text-sm">📊 Stats</h3>
              <div className="space-y-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total:</span>
                  <span className="font-semibold">{jobs.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Completed:</span>
                  <span className="font-semibold">
                    {jobs.filter((j) => j.status === "completed").length}
                  </span>
                </div>
                <div className="border-t pt-3 mt-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Database className="h-3 w-3 text-blue-500" />
                        <span className="text-muted-foreground">SQL:</span>
                      </div>
                      <span className="font-semibold">{groupedJobs.sql.length}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="h-3 w-3 text-green-500" />
                        <span className="text-muted-foreground">Non-SQL:</span>
                      </div>
                      <span className="font-semibold">{groupedJobs.nonSql.length}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Image className="h-3 w-3 text-purple-500" />
                        <span className="text-muted-foreground">Vision:</span>
                      </div>
                      <span className="font-semibold">{groupedJobs.vision.length}</span>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-8">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Extraction History</h1>
            <p className="text-muted-foreground mt-2">
              Review and manage past extractions organized by source type
            </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => router.push("/")}
              >
                <Home className="h-4 w-4 mr-2" />
                Home
              </Button>
            </div>
          </div>

          {loading ? (
            <Card>
              <CardContent className="p-12 text-center">
                <Loader2 className="h-12 w-12 mx-auto text-muted-foreground mb-4 animate-spin" />
                <h3 className="text-lg font-semibold mb-2">Loading Extraction History</h3>
                <p className="text-sm text-muted-foreground">
                  Fetching your past extractions...
                </p>
              </CardContent>
            </Card>
          ) : jobs.length === 0 ? (
            <Card>
              <CardContent className="p-12 text-center">
                <Clock className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">No Extraction History Available</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  There are no completed extractions to display yet. Run an extraction to see results here.
                </p>
                <Button onClick={() => router.push("/extract")}>Go to Extract Page</Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-4 gap-4">
              {/* SQL Sources Column */}
              <Card className="border-blue-200">
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2">
                    <Database className="h-5 w-5 text-blue-600" />
                    <CardTitle className="text-base">SQL Extractions</CardTitle>
                    <Badge variant="secondary" className="ml-auto bg-blue-100 text-blue-700">
                      {groupedJobs.sql.length}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                    {groupedJobs.sql.length === 0 ? (
                      <div className="text-center py-8 text-sm text-muted-foreground">
                        <Database className="h-10 w-10 mx-auto mb-2 opacity-30" />
                        <p className="font-medium">No SQL extractions</p>
                        <p className="text-xs mt-1">Database schemas and SQL code</p>
                      </div>
                    ) : (
                      groupedJobs.sql.map((job) => renderExtractionCard(job))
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
                      {groupedJobs.nonSql.length}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                    {groupedJobs.nonSql.length === 0 ? (
                      <div className="text-center py-8 text-sm text-muted-foreground">
                        <FileText className="h-10 w-10 mx-auto mb-2 opacity-30" />
                        <p className="font-medium">No Non-SQL extractions</p>
                        <p className="text-xs mt-1">PowerBI, JSON, and documents</p>
                      </div>
                    ) : (
                      groupedJobs.nonSql.map((job) => renderExtractionCard(job))
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Vision Sources Column */}
              <Card className="border-purple-200">
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2">
                    <Image className="h-5 w-5 text-purple-600" />
                    <CardTitle className="text-base">Vision Extractions</CardTitle>
                    <Badge variant="secondary" className="ml-auto bg-purple-100 text-purple-700">
                      {groupedJobs.vision.length}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                    {groupedJobs.vision.length === 0 ? (
                      <div className="text-center py-8 text-sm text-muted-foreground">
                        <Image className="h-10 w-10 mx-auto mb-2 opacity-30" />
                        <p className="font-medium">No Vision extractions</p>
                        <p className="text-xs mt-1">Diagrams and visual models</p>
                      </div>
                    ) : (
                      groupedJobs.vision.map((job) => renderExtractionCard(job))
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
                      {groupedJobs.merged.length}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                    {groupedJobs.merged.length === 0 ? (
                      <div className="text-center py-8 text-sm text-muted-foreground">
                        <GitMerge className="h-10 w-10 mx-auto mb-2 opacity-30" />
                        <p className="font-medium">No Merged extractions</p>
                        <p className="text-xs mt-1">Combined data from multiple sources</p>
                      </div>
                    ) : (
                      groupedJobs.merged.map((job) => renderExtractionCard(job, true))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><Loader2 className="h-8 w-8 animate-spin" /></div>}>
      <HistoryPageContent />
    </Suspense>
  );
}
