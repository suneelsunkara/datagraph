"use client";

export const dynamic = 'force-dynamic';

import { useState, useEffect, Suspense } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Database, Download, Key, ArrowRight, AlertCircle, CheckCircle2, Loader2, Table as TableIcon, GitBranch } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";

import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { ERDDiagram } from "@/components/erd-diagram";

interface ERDColumn {
  name: string;
  data_type: string;
  is_nullable?: boolean;
  is_primary_key?: boolean;
  comment?: string;
}

interface ERDNode {
  id: string;
  type: string;
  name: string;
  columns?: ERDColumn[];
  metadata?: any;
  confidence?: number;
  source?: string;
}

interface ERDEdge {
  from: string;
  to: string;
  type: string;
  confidence?: number;
  from_column?: string;
  to_column?: string;
}

interface ERDData {
  catalog: string;
  schema: string;
  nodes: ERDNode[];
  edges: ERDEdge[];
  metadata: {
    table_count: number;
    view_count: number;
    function_count: number;
    procedure_count: number;
    foreign_key_count: number;
  };
  statistics: {
    total_nodes: number;
    total_edges: number;
    completeness_estimate: number;
    accuracy_estimate: number;
  };
}

function VisualizeERDPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [erdData, setErdData] = useState<ERDData | null>(null);
  const [selectedNode, setSelectedNode] = useState<ERDNode | null>(null);

  useEffect(() => {
    if (sessionId) {
      loadERDData();
    }
  }, [sessionId]);

  const loadERDData = async () => {
    setLoading(true);
    setError(null);

    try {
      // Load session data
      const response = await fetch(getApiUrl(`api/extraction-session/${sessionId}`));

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ detail: "Unknown error" }));
        throw new Error(`Failed to load ERD data: ${errorData.detail || response.statusText}`);
      }

      const session = await response.json();
      console.log("[ERD] Session data:", session);

      // Load result file
      const resultFileName = session.result_file_path;
      if (!resultFileName) {
        throw new Error("No result file found for this extraction");
      }

      // Construct result file URL based on usecase context
      let resultUrl = "";
      if (session.usecase_context) {
        const { customer_id, bu_id } = session.usecase_context;
        const usecase_id = session.usecase_id;
        resultUrl = `api/hierarchy/results/${customer_id}/${bu_id}/${usecase_id}/${resultFileName}`;
      } else {
        // Legacy mode
        resultUrl = `api/results/${resultFileName}`;
      }

      const resultResponse = await fetch(getApiUrl(resultUrl));
      if (!resultResponse.ok) {
        throw new Error("Failed to load extraction results");
      }

      const erdResult = await resultResponse.json();
      console.log("[ERD] Loaded ERD data:", erdResult);

      setErdData(erdResult);
      setLoading(false);
    } catch (err: any) {
      console.error("[ERD] Error loading data:", err);
      setError(err.message);
      setLoading(false);
    }
  };

  const downloadERD = () => {
    if (!erdData) return;
    
    const blob = new Blob([JSON.stringify(erdData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `erd_${erdData.catalog}_${erdData.schema}.json`;
    a.click();
  };

  const getNodeIcon = (type: string) => {
    switch (type) {
      case "table":
        return <TableIcon className="h-4 w-4" />;
      case "view":
        return <Database className="h-4 w-4" />;
      case "function":
      case "procedure":
        return <GitBranch className="h-4 w-4" />;
      default:
        return <Database className="h-4 w-4" />;
    }
  };

  const getNodeColor = (type: string) => {
    switch (type) {
      case "table":
        return "bg-blue-50 border-blue-200 hover:border-blue-400";
      case "view":
        return "bg-green-50 border-green-200 hover:border-green-400";
      case "function":
        return "bg-purple-50 border-purple-200 hover:border-purple-400";
      case "procedure":
        return "bg-orange-50 border-orange-200 hover:border-orange-400";
      default:
        return "bg-gray-50 border-gray-200 hover:border-gray-400";
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto py-8">
        <PageHeader
          title="ERD Visualization"
          description="Loading entity relationship diagram..."
        />
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto py-8">
        <PageHeader
          title="ERD Visualization"
          description="Error loading ERD data"
        />
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-red-800">
              <AlertCircle className="h-5 w-5" />
              <p>{error}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!erdData) {
    return null;
  }

  const tables = erdData.nodes.filter(n => n.type === "table");
  const views = erdData.nodes.filter(n => n.type === "view");
  const functions = erdData.nodes.filter(n => n.type === "function");
  const procedures = erdData.nodes.filter(n => n.type === "procedure");
  const models = erdData.nodes.filter(n => n.type === "model");
  const volumes = erdData.nodes.filter(n => n.type === "volume");

  return (
    <div className="container mx-auto py-8 max-w-7xl">
      <PageHeader
        title="Entity Relationship Diagram"
        description={`${erdData.catalog}.${erdData.schema}`}
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 mb-6">
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-sm text-gray-600">Tables</p>
              <p className="text-2xl font-bold text-blue-600">{tables.length}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-sm text-gray-600">Views</p>
              <p className="text-2xl font-bold text-green-600">{views.length}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-sm text-gray-600">Functions</p>
              <p className="text-2xl font-bold text-purple-600">{functions.length}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-sm text-gray-600">Procedures</p>
              <p className="text-2xl font-bold text-orange-600">{procedures.length}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-sm text-gray-600">Volumes</p>
              <p className="text-2xl font-bold text-cyan-600">{volumes.length}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-sm text-gray-600">Models</p>
              <p className="text-2xl font-bold text-pink-600">{models.length}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-sm text-gray-600">Dependencies</p>
              <p className="text-2xl font-bold text-gray-600">{erdData.edges.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Action Buttons */}
      <div className="flex justify-between items-center mb-6">
        <Button
          variant="outline"
          onClick={() => router.push(`/upload?usecase=${searchParams.get("usecase")}&source=databricks_catalog`)}
        >
          ← Back to Upload
        </Button>
        
        <Button onClick={downloadERD} variant="outline">
          <Download className="h-4 w-4 mr-2" />
          Download ERD JSON
        </Button>
      </div>

      {/* Main Content */}
      <Tabs defaultValue="diagram" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="diagram">ERD Diagram</TabsTrigger>
          <TabsTrigger value="tables">Object List</TabsTrigger>
          <TabsTrigger value="relationships">Relationships</TabsTrigger>
        </TabsList>

        {/* ERD Diagram Tab */}
        <TabsContent value="diagram" className="space-y-4">
          {erdData.nodes.length === 0 ? (
            <Card className="border-yellow-200 bg-yellow-50">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 text-yellow-800">
                  <AlertCircle className="h-5 w-5" />
                  <p>No tables found in {erdData.catalog}.{erdData.schema}</p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {/* Visual ERD Diagram */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Database className="h-5 w-5" />
                    Entity Relationship Diagram
                  </CardTitle>
                  <p className="text-sm text-gray-600">
                    Drag to move • Scroll to zoom • Click tables to view details
                  </p>
                </CardHeader>
                <CardContent>
                  <ERDDiagram nodes={erdData.nodes} edges={erdData.edges} />
                </CardContent>
              </Card>

              {/* Legend */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Legend</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-blue-500 rounded border-2 border-blue-600"></div>
                    <span>Table</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-green-500 rounded border-2 border-green-600"></div>
                    <span>View</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-purple-500 rounded border-2 border-purple-600"></div>
                    <span>Function</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-orange-500 rounded border-2 border-orange-600"></div>
                    <span>Procedure</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-cyan-500 rounded border-2 border-cyan-600"></div>
                    <span>Volume</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-pink-500 rounded border-2 border-pink-600"></div>
                    <span>Model</span>
                  </div>
                  <div className="flex items-center gap-2 ml-4">
                    <Key className="h-4 w-4 text-yellow-600" />
                    <span>Primary Key</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ArrowRight className="h-4 w-4 text-blue-600" />
                    <span>Foreign Key</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ArrowRight className="h-4 w-4 text-purple-600" />
                    <span>Lineage</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ArrowRight className="h-4 w-4 text-teal-600" />
                    <span>References</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        {/* Object List Tab */}
        <TabsContent value="tables" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>All Objects</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Columns</TableHead>
                    <TableHead>Confidence</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {erdData.nodes.map((node) => (
                    <TableRow key={node.id} className="cursor-pointer hover:bg-gray-50" onClick={() => setSelectedNode(node)}>
                      <TableCell className="font-medium">{node.name}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{node.type}</Badge>
                      </TableCell>
                      <TableCell>{node.columns?.length || 0}</TableCell>
                      <TableCell>
                        <Badge variant={node.confidence === 1.0 ? "default" : "secondary"}>
                          {((node.confidence || 0) * 100).toFixed(0)}%
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Relationships Tab */}
        <TabsContent value="relationships" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Relationships ({erdData.edges.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {erdData.edges.length === 0 ? (
                <p className="text-sm text-gray-500">No relationships found</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>From</TableHead>
                      <TableHead></TableHead>
                      <TableHead>To</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Confidence</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {erdData.edges.map((edge, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="font-medium">{edge.from}</TableCell>
                        <TableCell>
                          <ArrowRight className="h-4 w-4 text-gray-400" />
                        </TableCell>
                        <TableCell className="font-medium">{edge.to}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{edge.type}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={edge.confidence === 1.0 ? "default" : "secondary"}>
                            {((edge.confidence || 0) * 100).toFixed(0)}%
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Selected Node Detail */}
      {selectedNode && (
        <Card className="mt-6 border-blue-200">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {getNodeIcon(selectedNode.type)}
                <CardTitle>{selectedNode.name}</CardTitle>
                <Badge variant="outline">{selectedNode.type}</Badge>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedNode(null)}>
                ✕
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {selectedNode.columns && selectedNode.columns.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Column</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Nullable</TableHead>
                    <TableHead>Key</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedNode.columns.map((col, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-medium">{col.name}</TableCell>
                      <TableCell>{col.data_type}</TableCell>
                      <TableCell>
                        {col.is_nullable ? (
                          <Badge variant="secondary">Nullable</Badge>
                        ) : (
                          <Badge variant="outline">Not Null</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {col.is_primary_key && (
                          <Badge variant="default">
                            <Key className="h-3 w-3 mr-1" />
                            PK
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-gray-500">No column information available</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function VisualizeERDPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto py-8">
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        </div>
      }
    >
      <VisualizeERDPageContent />
    </Suspense>
  );
}
