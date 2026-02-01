"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Maximize2 } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";
import {
  ReactFlow,
  Node,
  Edge,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  MarkerType,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

interface Schema {
  name: string;
  database: string;
  node_count: number;
  edge_count: number;
  dependencies: {
    nodes: Array<{ id: string; type: string; source_file?: string }>;
    edges: Array<{ from: string; to: string; type: string }>;
  };
}

export default function GraphViewPage() {
  const [schemas, setSchemas] = useState<Schema[]>([]);
  const [selectedSchema, setSelectedSchema] = useState<Schema | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [split, setSplit] = useState("test");
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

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
      table: "#3b82f6",           // blue
      view: "#10b981",            // green
      cte: "#8b5cf6",             // purple
      function: "#f59e0b",        // orange
      procedure: "#ec4899",       // pink
      trigger: "#ef4444",         // red
      materialized_view: "#14b8a6", // teal
      foreign_key: "#6b7280",     // gray
    };
    return colors[type] || "#9ca3af";
  };

  const getNodeLabel = (id: string) => {
    const parts = id.split(".");
    return parts[parts.length - 1]; // Get last part (object name)
  };

  const createGraphLayout = useCallback((schema: Schema) => {
    if (!schema.dependencies) return;

    const nodeTypes = schema.dependencies.nodes.map((n) => n.type);
    const uniqueTypes = Array.from(new Set(nodeTypes));

    // Group nodes by type for better layout
    const nodesByType: Record<string, typeof schema.dependencies.nodes> = {};
    schema.dependencies.nodes.forEach((node) => {
      if (!nodesByType[node.type]) {
        nodesByType[node.type] = [];
      }
      nodesByType[node.type].push(node);
    });

    // Create nodes with positions
    const flowNodes: Node[] = [];
    let yOffset = 0;
    const typeSpacing = 150;
    const nodeSpacing = 200;

    uniqueTypes.forEach((type) => {
      const nodesOfType = nodesByType[type] || [];
      const xStart = -(nodesOfType.length * nodeSpacing) / 2;

      nodesOfType.forEach((node, index) => {
        flowNodes.push({
          id: node.id,
          type: "default",
          position: { x: xStart + index * nodeSpacing, y: yOffset },
          data: {
            label: (
              <div className="text-center">
                <div className="font-semibold text-sm">{getNodeLabel(node.id)}</div>
                <div className="text-xs text-gray-500">{node.type}</div>
              </div>
            ),
          },
          style: {
            background: getNodeColor(node.type),
            color: "white",
            border: "2px solid #fff",
            borderRadius: "8px",
            padding: "10px",
            minWidth: "150px",
          },
          sourcePosition: Position.Right,
          targetPosition: Position.Left,
        });
      });

      yOffset += typeSpacing;
    });

    // Create edges
    const flowEdges: Edge[] = schema.dependencies.edges.map((edge, index) => ({
      id: `edge-${index}`,
      source: edge.from,
      target: edge.to,
      type: "smoothstep",
      animated: true,
      label: edge.type.replace(/_/g, " "),
      labelStyle: { fontSize: 10, fill: "#666" },
      labelBgStyle: { fill: "#fff", fillOpacity: 0.8 },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 20,
        height: 20,
      },
      style: {
        strokeWidth: 2,
        stroke: "#94a3b8",
      },
    }));

    setNodes(flowNodes);
    setEdges(flowEdges);
  }, [setNodes, setEdges]);

  const handleSchemaSelect = (schema: Schema) => {
    setSelectedSchema(schema);
    createGraphLayout(schema);
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="flex h-full">
      {/* Schema List Panel */}
      <div className="w-80 border-r bg-muted/30 p-6 overflow-auto">
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold mb-2">Graphical Dependencies</h2>
            <p className="text-sm text-muted-foreground">
              Visual graph of SQL object relationships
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

          {/* Info Card */}
          <Card className="border-blue-200 bg-blue-50">
            <CardContent className="p-4">
              <h3 className="font-semibold text-blue-900 mb-2 text-sm">🔍 How to Use</h3>
              <ul className="text-xs text-blue-800 space-y-1">
                <li>• Click a schema to see its graph</li>
                <li>• Drag nodes to rearrange</li>
                <li>• Scroll to zoom in/out</li>
                <li>• Use controls in bottom-left</li>
              </ul>
            </CardContent>
          </Card>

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
                    onClick={() => handleSchemaSelect(schema)}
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

      {/* Main Content - Graph View */}
      <div className="flex-1 flex flex-col">
        {!selectedSchema ? (
          <div className="flex h-full items-center justify-center">
            <div className="text-center max-w-md">
              <div className="text-6xl mb-4">🕸️</div>
              <h2 className="text-2xl font-bold mb-2">Select a Schema</h2>
              <p className="text-muted-foreground">
                Choose a schema from the list to see its dependency graph
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="border-b p-6">
              <div className="flex items-start justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight">{selectedSchema.name}</h1>
                  <p className="text-sm text-muted-foreground mt-1">
                    {selectedSchema.database} • {selectedSchema.node_count} objects • {selectedSchema.edge_count} connections
                  </p>
                </div>
                <Badge className="bg-primary text-primary-foreground">
                  {selectedSchema.database}
                </Badge>
              </div>

              {/* Legend */}
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="text-xs font-semibold text-muted-foreground mr-2">Objects:</span>
                {["table", "view", "cte", "function", "procedure", "trigger"].map((type) => (
                  <Badge
                    key={type}
                    variant="outline"
                    className="text-xs"
                    style={{ borderColor: getNodeColor(type), color: getNodeColor(type) }}
                  >
                    <div
                      className="w-2 h-2 rounded-full mr-1"
                      style={{ backgroundColor: getNodeColor(type) }}
                    />
                    {type}
                  </Badge>
                ))}
              </div>
            </div>

            {/* React Flow Graph */}
            <div className="flex-1 bg-gray-50">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                fitView
                attributionPosition="bottom-right"
              >
                <Controls />
                <Background />
              </ReactFlow>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

