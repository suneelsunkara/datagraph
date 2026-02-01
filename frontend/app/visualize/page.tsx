"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Network, Database, ChevronLeft, ChevronRight, FileCode, Eye } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";

interface Node {
  id: string;
  type: string;
  source_file?: string;
}

interface Edge {
  from: string;
  to: string;
  type: string;
}

interface Schema {
  name: string;
  database: string;
  node_count: number;
  edge_count: number;
  dependencies: {
    nodes: Node[];
    edges: Edge[];
  };
}

export default function VisualizePage() {
  const [schemas, setSchemas] = useState<Schema[]>([]);
  const [selectedSchema, setSelectedSchema] = useState<Schema | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [split, setSplit] = useState("test");
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);

  const limit = 10;

  useEffect(() => {
    fetchSchemas();
  }, [page, split]);

  const fetchSchemas = async () => {
    setLoading(true);
    try {
      const response = await fetch(
        getApiUrl(`api/schemas?split=${split}&limit=${limit}&offset=${page * limit}`)
      );
      const data = await response.json();
      setSchemas(data.schemas);
      setTotal(data.total);
    } catch (error) {
      console.error("Failed to fetch schemas:", error);
    } finally {
      setLoading(false);
    }
  };

  const getNodeColor = (type: string) => {
    const colors: Record<string, string> = {
      table: "bg-blue-100 text-blue-800 border-blue-300",
      view: "bg-green-100 text-green-800 border-green-300",
      cte: "bg-purple-100 text-purple-800 border-purple-300",
      function: "bg-orange-100 text-orange-800 border-orange-300",
      procedure: "bg-pink-100 text-pink-800 border-pink-300",
      trigger: "bg-red-100 text-red-800 border-red-300",
      materialized_view: "bg-teal-100 text-teal-800 border-teal-300",
      foreign_key: "bg-gray-100 text-gray-800 border-gray-300",
    };
    return colors[type] || "bg-gray-100 text-gray-800 border-gray-300";
  };

  const getEdgeLabel = (type: string) => {
    const labels: Record<string, string> = {
      view_dependency: "uses",
      function_dependency: "calls",
      procedure_dependency: "executes",
      cte_dependency: "from",
      subquery_dependency: "subquery",
      trigger_on_table: "on",
      trigger_executes_function: "executes",
      foreign_key: "references",
      mview_dependency: "from",
    };
    return labels[type] || type;
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="flex h-full">
      {/* Schema List Panel */}
      <div className="w-80 border-r bg-muted/30 p-6 overflow-auto">
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold mb-2">Dependency Visualization</h2>
            <p className="text-sm text-muted-foreground">
              Explore SQL object dependencies
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Data Split
            </label>
            <div className="flex gap-2">
              {["train", "val", "test"].map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    setSplit(s);
                    setPage(0);
                    setSelectedSchema(null);
                  }}
                  className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                    split === s
                      ? "bg-primary text-primary-foreground"
                      : "border border-input bg-background hover:bg-accent"
                  }`}
                >
                  {s.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Schemas ({total})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {loading ? (
                <div className="text-center py-8 text-sm text-muted-foreground">
                  Loading schemas...
                </div>
              ) : schemas.length === 0 ? (
                <div className="text-center py-8 text-sm text-muted-foreground">
                  No schemas found
                </div>
              ) : (
                schemas.map((schema) => (
                  <button
                    key={schema.name}
                    onClick={() => setSelectedSchema(schema)}
                    className={`w-full text-left rounded-lg border p-3 transition-colors ${
                      selectedSchema?.name === schema.name
                        ? "bg-primary/10 border-primary"
                        : "bg-card hover:bg-accent"
                    }`}
                  >
                    <div className="flex items-start justify-between mb-1">
                      <p className="text-xs font-semibold truncate">{schema.name}</p>
                      <Badge variant="secondary" className="text-xs">
                        {schema.database}
                      </Badge>
                    </div>
                    <div className="flex gap-3 text-xs text-muted-foreground">
                      <span>{schema.node_count} nodes</span>
                      <span>{schema.edge_count} edges</span>
                    </div>
                  </button>
                ))
              )}

              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    disabled={page === 0}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Page {page + 1} of {totalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                    disabled={page >= totalPages - 1}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8">
        {!selectedSchema ? (
          <div className="flex h-full items-center justify-center">
            <div className="text-center max-w-md">
              <Network className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">Select a Schema</h2>
              <p className="text-muted-foreground">
                Choose a schema from the list to visualize its dependencies
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-3xl font-bold tracking-tight">{selectedSchema.name}</h1>
                <p className="text-muted-foreground mt-2">
                  {selectedSchema.database} • {selectedSchema.node_count} nodes • {selectedSchema.edge_count} edges
                </p>
              </div>
              <Badge className="bg-primary text-primary-foreground">
                {selectedSchema.database}
              </Badge>
            </div>

            {/* Summary Cards */}
            <div className="grid gap-4 md:grid-cols-4">
              <Card>
                <CardContent className="p-6 text-center">
                  <div className="text-3xl font-bold text-blue-600">
                    {selectedSchema.dependencies.nodes.filter((n) => n.type === "table").length}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">Tables</div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 text-center">
                  <div className="text-3xl font-bold text-green-600">
                    {selectedSchema.dependencies.nodes.filter((n) => n.type === "view").length}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">Views</div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 text-center">
                  <div className="text-3xl font-bold text-orange-600">
                    {selectedSchema.dependencies.nodes.filter((n) => n.type === "function").length}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">Functions</div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 text-center">
                  <div className="text-3xl font-bold text-purple-600">
                    {selectedSchema.dependencies.nodes.filter((n) => n.type === "cte").length}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">CTEs</div>
                </CardContent>
              </Card>
            </div>

            {/* Nodes & Edges */}
            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Database className="h-5 w-5" />
                    Nodes ({selectedSchema.dependencies.nodes.length})
                  </CardTitle>
                  <CardDescription>SQL objects in this schema</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 max-h-96 overflow-auto">
                    {selectedSchema.dependencies.nodes.map((node, idx) => (
                      <button
                        key={idx}
                        onClick={() => setSelectedNode(node)}
                        className={`w-full text-left rounded-lg border p-3 transition-colors ${
                          selectedNode?.id === node.id
                            ? "bg-primary/10 border-primary"
                            : "bg-card hover:bg-accent"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{node.id}</p>
                            {node.source_file && (
                              <p className="text-xs text-muted-foreground truncate">
                                {node.source_file}
                              </p>
                            )}
                          </div>
                          <Badge className={getNodeColor(node.type)}>{node.type}</Badge>
                        </div>
                      </button>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Network className="h-5 w-5" />
                    Edges ({selectedSchema.dependencies.edges.length})
                  </CardTitle>
                  <CardDescription>Dependencies between objects</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 max-h-96 overflow-auto">
                    {selectedSchema.dependencies.edges.map((edge, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border bg-card p-3"
                      >
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-medium truncate flex-1 min-w-0">
                            {edge.from.split(".").pop()}
                          </span>
                          <Badge variant="secondary" className="text-xs shrink-0">
                            {getEdgeLabel(edge.type)}
                          </Badge>
                          <span className="font-medium truncate flex-1 min-w-0 text-right">
                            {edge.to.split(".").pop()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Node Detail */}
            {selectedNode && (
              <Card className="border-primary">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Eye className="h-5 w-5" />
                    Node Details
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Object ID
                    </label>
                    <p className="text-sm font-mono mt-1">{selectedNode.id}</p>
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Type
                    </label>
                    <div className="mt-1">
                      <Badge className={getNodeColor(selectedNode.type)}>{selectedNode.type}</Badge>
                    </div>
                  </div>
                  {selectedNode.source_file && (
                    <div>
                      <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Source File
                      </label>
                      <p className="text-sm font-mono mt-1">{selectedNode.source_file}</p>
                    </div>
                  )}
                  
                  {/* Show incoming and outgoing edges */}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2 block">
                        Incoming ({selectedSchema.dependencies.edges.filter((e) => e.to === selectedNode.id).length})
                      </label>
                      <div className="space-y-1">
                        {selectedSchema.dependencies.edges
                          .filter((e) => e.to === selectedNode.id)
                          .map((edge, idx) => (
                            <div key={idx} className="text-xs p-2 rounded bg-muted">
                              <span className="font-medium">{edge.from.split(".").pop()}</span>
                              <span className="text-muted-foreground"> → {getEdgeLabel(edge.type)}</span>
                            </div>
                          ))}
                      </div>
                    </div>
                    
                    <div>
                      <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2 block">
                        Outgoing ({selectedSchema.dependencies.edges.filter((e) => e.from === selectedNode.id).length})
                      </label>
                      <div className="space-y-1">
                        {selectedSchema.dependencies.edges
                          .filter((e) => e.from === selectedNode.id)
                          .map((edge, idx) => (
                            <div key={idx} className="text-xs p-2 rounded bg-muted">
                              <span className="text-muted-foreground">{getEdgeLabel(edge.type)} → </span>
                              <span className="font-medium">{edge.to.split(".").pop()}</span>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

