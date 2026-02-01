"use client";

export const dynamic = 'force-dynamic';

import { useState, useEffect, Suspense } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GitBranch, Download, FileText, ArrowRight, AlertCircle, CheckCircle2, Loader2, Workflow } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";

import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { ExtractionWorkflow } from "@/components/extraction-workflow";
import * as XLSX from "xlsx";

interface DependencyNode {
  id: string;
  type: string;
  source_file?: string;
  confidence?: number;
  columns?: string[];
  parameters?: { name: string; type: string; direction?: string; default?: string }[];
  return_type?: string;
  schema?: string;
}

interface DependencyEdge {
  from: string;
  to: string;
  type: string;
  confidence?: number;
}

function VisualizeDependenciesPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nodes, setNodes] = useState<DependencyNode[]>([]);
  const [edges, setEdges] = useState<DependencyEdge[]>([]);
  const [summary, setSummary] = useState({
    total_nodes: 0,
    total_edges: 0,
    confidence: 0,
    node_types: {} as Record<string, number>,
    edge_types: {} as Record<string, number>,
    source_product: "Unknown" as string,
    models: [] as string[],
  });
  const [workflowData, setWorkflowData] = useState<{
    uploadedFiles: { name: string; size: number }[];
    expectedObjects?: any;
    sourceType: string;
  } | null>(null);
  
  // NOTE: These variables are read-only and retrieved from base data tables (session metadata).
  // They cannot be edited within this page - they represent the hierarchical context 
  // (Customer > Business Unit > Use Case) assigned during the upload/extraction process.
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [buName, setBuName] = useState<string | null>(null);
  const [usecaseName, setUsecaseName] = useState<string | null>(null);

  useEffect(() => {
    if (sessionId) {
      loadDependencies();
    }
  }, [sessionId]);

  const loadDependencies = async () => {
    setLoading(true);
    setError(null);

    try {
      // Note: Authentication handled automatically by Databricks Apps OAuth
      const response = await fetch(getApiUrl(`api/extraction-session/${sessionId}`));

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ detail: "Unknown error" }));
        console.error("API Error:", response.status, errorData);
        throw new Error(`Failed to load extraction results: ${errorData.detail || response.statusText}`);
      }

      const session = await response.json();
      console.log("Session data:", session);
      const result = session.result || {};
      const details = result.details || {};

      const extractedNodes: DependencyNode[] = details.nodes || [];
      const extractedEdges: DependencyEdge[] = details.edges || [];
      
      // Set customer, BU, and usecase names for filename
      setCustomerName(session.customer_name || null);
      setBuName(session.bu_name || null);
      setUsecaseName(session.usecase_name || null);
      
      // Set workflow data
      setWorkflowData({
        uploadedFiles: session.uploaded_files || [],
        expectedObjects: result.expected_objects,
        sourceType: session.source_type || "sql_sources",
      });

      setNodes(extractedNodes);
      setEdges(extractedEdges);

      // Calculate summary
      const nodeTypes: Record<string, number> = {};
      const edgeTypes: Record<string, number> = {};

      extractedNodes.forEach((node) => {
        nodeTypes[node.type] = (nodeTypes[node.type] || 0) + 1;
      });

      extractedEdges.forEach((edge) => {
        const type = edge.type || "unknown";
        edgeTypes[type] = (edgeTypes[type] || 0) + 1;
      });

      // Get source product from result or session
      const sourceProduct = result.source_product || session.source_product || "Unknown";
      
      // Get models used for extraction
      const modelsUsed = session.models || [];

      setSummary({
        total_nodes: extractedNodes.length,
        total_edges: extractedEdges.length,
        confidence: result.confidence || 0,
        node_types: nodeTypes,
        edge_types: edgeTypes,
        source_product: sourceProduct,
        models: modelsUsed,
      });
    } catch (err) {
      console.error("Failed to load dependencies:", err);
      setError(err instanceof Error ? err.message : "Failed to load dependencies");
    } finally {
      setLoading(false);
    }
  };

  const handleViewGraph = () => {
    router.push(`/review-graph?session=${sessionId}`);
  };

  const handleDownloadJSON = () => {
    const data = {
      session_id: sessionId,
      nodes,
      edges,
      summary,
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dependencies_${sessionId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadExcel = () => {
    // Create a new workbook
    const workbook = XLSX.utils.book_new();

    // Sheet 1: Objects (Nodes)
    const objectsData = nodes.map((node, index) => ({
      "#": index + 1,
      "Object Name": node.id,
      "Type": node.type,
      "Source File": node.source_file || "N/A",
      "Confidence": node.confidence ? `${Math.round(node.confidence * 100)}%` : "N/A",
    }));
    const objectsSheet = XLSX.utils.json_to_sheet(objectsData);
    XLSX.utils.book_append_sheet(workbook, objectsSheet, "Objects");

    // Sheet 2: Relationships (Edges)
    const relationshipsData = edges.map((edge, index) => ({
      "#": index + 1,
      "From": edge.from,
      "To": edge.to,
      "Relationship Type": (edge.type || "unknown").replace(/_/g, " "),
      "Confidence": edge.confidence ? `${Math.round(edge.confidence * 100)}%` : "N/A",
    }));
    const relationshipsSheet = XLSX.utils.json_to_sheet(relationshipsData);
    XLSX.utils.book_append_sheet(workbook, relationshipsSheet, "Relationships");

    // Sheet 3: Summary
    const summaryData = [
      { "Metric": "Total Objects", "Value": summary.total_nodes },
      { "Metric": "Total Relationships", "Value": summary.total_edges },
      { "Metric": "Confidence", "Value": `${summary.confidence > 1 ? summary.confidence : Math.round(summary.confidence * 100)}%` },
      { "Metric": "Source Product", "Value": summary.source_product },
      { "Metric": "AI Models", "Value": summary.models.join(", ") || "N/A" },
      { "Metric": "", "Value": "" }, // Empty row
      { "Metric": "Object Types Distribution", "Value": "" },
      ...Object.entries(summary.node_types).map(([type, count]) => ({
        "Metric": `  ${type}`,
        "Value": `${count} (${Math.round((count / summary.total_nodes) * 100)}%)`,
      })),
      { "Metric": "", "Value": "" }, // Empty row
      { "Metric": "Relationship Types Distribution", "Value": "" },
      ...Object.entries(summary.edge_types).map(([type, count]) => ({
        "Metric": `  ${type.replace(/_/g, " ")}`,
        "Value": `${count} (${Math.round((count / summary.total_edges) * 100)}%)`,
      })),
    ];
    const summarySheet = XLSX.utils.json_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(workbook, summarySheet, "Summary");

    // Sheet 4: Columns (detailed column/parameter information for each object)
    const columnsData: any[] = [];
    nodes.forEach((node) => {
      // For objects with columns (tables, views, etc.)
      if (node.columns && node.columns.length > 0) {
        node.columns.forEach((column, idx) => {
          columnsData.push({
            "Object Name": node.id,
            "Object Type": node.type,
            "Schema": node.schema || "N/A",
            "Column/Parameter": column,
            "Sequence": idx + 1,
            "Data Type": "", // Not available in current extraction
            "Source File": node.source_file || "N/A",
          });
        });
      }
      
      // For objects with parameters (procedures, functions)
      if (node.parameters && node.parameters.length > 0) {
        node.parameters.forEach((param, idx) => {
          columnsData.push({
            "Object Name": node.id,
            "Object Type": node.type,
            "Schema": node.schema || "N/A",
            "Column/Parameter": param.name,
            "Sequence": idx + 1,
            "Data Type": param.type || "N/A",
            "Direction": param.direction || "N/A",
            "Default": param.default || "",
            "Source File": node.source_file || "N/A",
          });
        });
        
        // Add return type for functions
        if (node.return_type) {
          columnsData.push({
            "Object Name": node.id,
            "Object Type": node.type,
            "Schema": node.schema || "N/A",
            "Column/Parameter": "RETURN VALUE",
            "Sequence": "",
            "Data Type": node.return_type,
            "Direction": "OUT",
            "Default": "",
            "Source File": node.source_file || "N/A",
          });
        }
      }
    });
    
    if (columnsData.length > 0) {
      const columnsSheet = XLSX.utils.json_to_sheet(columnsData);
      XLSX.utils.book_append_sheet(workbook, columnsSheet, "Columns");
    }

    // Generate Excel file and download
    // Use customer_name, bu_name, and usecase_name if available, otherwise use "dependencies"
    let filename = "dependencies";
    if (customerName && buName && usecaseName) {
      // Sanitize names to remove spaces and special characters for filename
      const sanitizedCustomer = customerName.replace(/[^a-zA-Z0-9]/g, "_");
      const sanitizedBU = buName.replace(/[^a-zA-Z0-9]/g, "_");
      const sanitizedUsecase = usecaseName.replace(/[^a-zA-Z0-9]/g, "_");
      filename = `${sanitizedCustomer}_${sanitizedBU}_${sanitizedUsecase}`;
    }
    XLSX.writeFile(workbook, `${filename}_${sessionId}.xlsx`);
  };

  const getNodeTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      table: "bg-blue-100 text-blue-800 border-blue-300",
      view: "bg-green-100 text-green-800 border-green-300",
      cte: "bg-purple-100 text-purple-800 border-purple-300",
      function: "bg-amber-100 text-amber-800 border-amber-300",
      procedure: "bg-pink-100 text-pink-800 border-pink-300",
      trigger: "bg-red-100 text-red-800 border-red-300",
      materialized_view: "bg-teal-100 text-teal-800 border-teal-300",
    };
    return colors[type] || "bg-gray-100 text-gray-800 border-gray-300";
  };

  const getConfidenceBadge = (confidence?: number) => {
    if (!confidence) return null;
    const percent = Math.round(confidence * 100);
    const variant = percent >= 90 ? "default" : percent >= 75 ? "secondary" : "destructive";
    return (
      <Badge variant={variant as any} className="text-xs">
        {percent}%
      </Badge>
    );
  };

  const getSourceProductBadge = (product: string) => {
    const badges: Record<string, { icon: string; color: string; bgColor: string }> = {
      ORACLE: { icon: "🔴", color: "text-red-700", bgColor: "bg-red-50 border-red-300" },
      POSTGRESQL: { icon: "🐘", color: "text-blue-700", bgColor: "bg-blue-50 border-blue-300" },
      MYSQL: { icon: "🐬", color: "text-orange-700", bgColor: "bg-orange-50 border-orange-300" },
      SQLSERVER: { icon: "Ⓜ️", color: "text-gray-700", bgColor: "bg-gray-50 border-gray-300" },
      "Power BI": { icon: "📊", color: "text-yellow-700", bgColor: "bg-yellow-50 border-yellow-300" },
    };
    return badges[product] || { icon: "📁", color: "text-gray-700", bgColor: "bg-gray-50 border-gray-300" };
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Card className="w-96">
          <CardContent className="p-6 text-center">
            <div className="mb-4 text-4xl">🔄</div>
            <h2 className="text-lg font-semibold mb-2">Loading Dependencies</h2>
            <p className="text-sm text-muted-foreground">
              Retrieving extraction results...
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center">
        <Card className="w-96 border-red-200">
          <CardContent className="p-6 text-center">
            <div className="mb-4 text-4xl">⚠️</div>
            <h2 className="text-lg font-semibold mb-2 text-red-900">Failed to Load</h2>
            <p className="text-sm text-red-700 mb-4">{error}</p>
            <Button onClick={loadDependencies} variant="outline">
              Try Again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!sessionId) {
    return (
      <div className="flex h-full items-center justify-center">
        <Card className="w-96">
          <CardContent className="p-6 text-center">
            <div className="mb-4 text-4xl">📋</div>
            <h2 className="text-lg font-semibold mb-2">No Session Selected</h2>
            <p className="text-sm text-muted-foreground mb-4">
              Please upload files and run extraction first.
            </p>
            <Button onClick={() => router.push("/upload")}>
              Go to Upload
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Visualize Dependencies"
        description={
          <div className="flex items-center gap-3">
            <span>{summary.total_nodes} objects • {summary.total_edges} relationships • {summary.confidence}% confidence</span>
            {summary.source_product && summary.source_product !== "Unknown" && (
              <Badge 
                variant="outline" 
                className={`text-sm px-2 py-1 font-semibold ${getSourceProductBadge(summary.source_product).bgColor} ${getSourceProductBadge(summary.source_product).color}`}
              >
                {getSourceProductBadge(summary.source_product).icon} {summary.source_product}
              </Badge>
            )}
          </div>
        }
      />

      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-2xl font-bold text-blue-600">{summary.total_nodes}</div>
                <div className="text-sm text-muted-foreground">Total Objects</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-2xl font-bold text-green-600">{summary.total_edges}</div>
                <div className="text-sm text-muted-foreground">Relationships</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-2xl font-bold text-purple-600">{Object.keys(summary.node_types).length}</div>
                <div className="text-sm text-muted-foreground">Object Types</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-2xl font-bold text-amber-600">
                  {summary.confidence > 1 ? summary.confidence : Math.round(summary.confidence * 100)}%
                </div>
                <div className="text-sm text-muted-foreground">Confidence</div>
              </CardContent>
            </Card>
          </div>

          {/* AI Model Info */}
          {summary.models && summary.models.length > 0 && (
            <Card className="bg-gradient-to-r from-purple-50 to-blue-50 border-purple-200">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="flex-shrink-0">
                    <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center">
                      <span className="text-xl">🤖</span>
                    </div>
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-semibold text-purple-900">AI Model Used for Extraction</div>
                    <div className="text-sm text-purple-700 mt-0.5">
                      {summary.models.join(", ")}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3">
            <Button onClick={handleViewGraph} size="lg" className="flex-1">
              <GitBranch className="h-5 w-5 mr-2" />
              View Interactive Graph
              <ArrowRight className="h-5 w-5 ml-2" />
            </Button>
            <Button onClick={handleDownloadExcel} variant="outline" size="lg">
              <Download className="h-5 w-5 mr-2" />
              Download Excel
            </Button>
            <Button onClick={handleDownloadJSON} variant="outline" size="lg">
              <Download className="h-5 w-5 mr-2" />
              Download JSON
            </Button>
          </div>

          {/* Tabs for Nodes and Edges */}
          <Tabs defaultValue="workflow" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="workflow">
                <Workflow className="h-4 w-4 mr-2" />
                Workflow
              </TabsTrigger>
              <TabsTrigger value="nodes">
                Objects ({summary.total_nodes})
              </TabsTrigger>
              <TabsTrigger value="edges">
                Relationships ({summary.total_edges})
              </TabsTrigger>
              <TabsTrigger value="summary">
                Summary
              </TabsTrigger>
            </TabsList>
            
            {/* Workflow Tab */}
            <TabsContent value="workflow" className="mt-4">
              {workflowData && (
                <ExtractionWorkflow
                  sessionId={sessionId || ""}
                  sourceType={workflowData.sourceType}
                  uploadedFiles={workflowData.uploadedFiles}
                  extractionData={{
                    nodes,
                    edges,
                    confidence: summary.confidence,
                    metadata: {},
                  }}
                  expectedObjects={workflowData.expectedObjects}
                  modelName={summary.models[0]}
                  isExtracting={false}
                />
              )}
              {!workflowData && (
                <Card>
                  <CardContent className="p-8 text-center">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto mb-3 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">Loading workflow data...</p>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* Nodes Tab */}
            <TabsContent value="nodes" className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Extracted Objects</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>Object Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Source File</TableHead>
                        <TableHead className="text-right">Confidence</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {nodes.map((node, index) => (
                        <TableRow key={index}>
                          <TableCell className="text-muted-foreground">{index + 1}</TableCell>
                          <TableCell className="font-mono font-semibold">{node.id}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={getNodeTypeColor(node.type)}>
                              {node.type}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            <FileText className="h-3 w-3 inline mr-1" />
                            {node.source_file || "N/A"}
                          </TableCell>
                          <TableCell className="text-right">
                            {getConfidenceBadge(node.confidence)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Edges Tab */}
            <TabsContent value="edges" className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Extracted Relationships</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>From</TableHead>
                        <TableHead className="w-12"></TableHead>
                        <TableHead>To</TableHead>
                        <TableHead>Relationship Type</TableHead>
                        <TableHead className="text-right">Confidence</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {edges.map((edge, index) => (
                        <TableRow key={index}>
                          <TableCell className="text-muted-foreground">{index + 1}</TableCell>
                          <TableCell className="font-mono text-sm">{edge.from}</TableCell>
                          <TableCell className="text-center">
                            <ArrowRight className="h-4 w-4 text-muted-foreground" />
                          </TableCell>
                          <TableCell className="font-mono text-sm">{edge.to}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-xs">
                              {(edge.type || "unknown").replace(/_/g, " ")}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            {getConfidenceBadge(edge.confidence)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Summary Tab */}
            <TabsContent value="summary" className="mt-4">
              <div className="grid grid-cols-2 gap-4">
                {/* Object Types Summary */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Object Types Distribution</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {Object.entries(summary.node_types).map(([type, count]) => (
                        <div key={type} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className={getNodeTypeColor(type)}>
                              {type}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="text-sm font-semibold">{count}</div>
                            <div className="text-xs text-muted-foreground">
                              ({Math.round((count / summary.total_nodes) * 100)}%)
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Relationship Types Summary */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Relationship Types Distribution</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {Object.entries(summary.edge_types).map(([type, count]) => (
                        <div key={type} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-xs">
                              {type.replace(/_/g, " ")}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="text-sm font-semibold">{count}</div>
                            <div className="text-xs text-muted-foreground">
                              ({Math.round((count / summary.total_edges) * 100)}%)
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          </Tabs>

          {/* Low Confidence Warning */}
          {edges.some(e => (e.confidence || 1) < 0.75) && (
            <Card className="border-yellow-200 bg-yellow-50">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5" />
                  <div className="flex-1">
                    <h3 className="font-semibold text-yellow-900 mb-1">
                      Low Confidence Relationships Detected
                    </h3>
                    <p className="text-sm text-yellow-800 mb-2">
                      {edges.filter(e => (e.confidence || 1) < 0.75).length} relationship(s) have confidence below 75%.
                      Consider reviewing these in the graph view.
                    </p>
                    <Button variant="outline" size="sm" onClick={handleViewGraph} className="text-yellow-900">
                      Review in Graph
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VisualizeDependenciesPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    }>
      <VisualizeDependenciesPageContent />
    </Suspense>
  );
}
