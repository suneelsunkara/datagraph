"use client";

export const dynamic = 'force-dynamic';

import { useState, useEffect, useCallback, Suspense } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, ArrowLeft, List, ArrowRight, Grid3x3, CircleDot, Home, Loader2, Calendar, Database } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";
import { useRouter, useSearchParams } from "next/navigation";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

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

interface DependencyNode {
  id: string;
  type: string;
  source_file?: string;
  confidence?: number;
  columns?: string[];
  parameters?: Array<{
    name: string;
    type: string;
    direction?: 'IN' | 'OUT' | 'INOUT';
  }>;
  return_type?: string;
  expression?: string;
}

interface DependencyEdge {
  from: string;
  to: string;
  type: string;
  confidence?: number;
  extraction_source?: string; // 'sql' or 'image' for merged results
}

interface Summary {
  total_nodes: number;
  total_edges: number;
  confidence: number;
  node_types: Record<string, number>;
  edge_types: Record<string, number>;
  source_product: string;
  models: string[];
  is_merged?: boolean;
  merged_metadata?: {
    sql_source: string;
    image_source: string;
    sql_confidence: number;
    image_confidence: number;
  };
}

function ReviewGraphPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");

  const [compareSheetOpen, setCompareSheetOpen] = useState(false);
  const [autoTestAttempted, setAutoTestAttempted] = useState(false);
  const [databricksConnection, setDatabricksConnection] = useState({
    serverHostname: "",
    httpPath: "",
    accessToken: "",
    workspaceUrl: "",
    catalog: "",
    schema: "",
    connectionStatus: "idle" as "idle" | "testing" | "connected" | "error",
    catalogs: [] as string[],
    schemas: [] as string[],
    errorMessage: "",
  });

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [layout, setLayout] = useState<"vertical" | "horizontal" | "grid" | "circular">("vertical");
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<DependencyNode | null>(null);
  const [graphData, setGraphData] = useState<{ nodes: DependencyNode[]; edges: DependencyEdge[] }>({
    nodes: [],
    edges: [],
  });
  const [summary, setSummary] = useState<Summary>({
    total_nodes: 0,
    total_edges: 0,
    confidence: 0,
    node_types: {},
    edge_types: {},
    source_product: "Unknown",
    models: [],
    is_merged: false,
    merged_metadata: undefined,
  });

  const loadDatabricksConfig = useCallback(async () => {
    try {
      const response = await apiFetch("/api/databricks/config");
      const config = await response.json();
      if (config?.is_configured) {
        const serverHostname = (config.server_hostname || "").toString();
        const httpPath = (config.http_path || "").toString();
        const workspaceUrl = (config.workspace_url || "").toString();
        setDatabricksConnection((prev) => ({
          ...prev,
          serverHostname,
          httpPath,
          workspaceUrl,
        }));
      }
    } catch (e) {
      // Best-effort; user can fill manually.
      console.warn("[DATABRICKS] Failed to load config", e);
    }
  }, []);

  const loadSchemas = useCallback(
    async (server_hostname: string, http_path: string, access_token: string, catalog: string) => {
      try {
        const params = new URLSearchParams({
          server_hostname,
          http_path,
          access_token: access_token || "USE_OAUTH",
          catalog,
        });
        const response = await apiFetch(`/api/databricks/schemas?${params.toString()}`);
        const result = await response.json();
        setDatabricksConnection((prev) => ({
          ...prev,
          schemas: result.schemas || [],
          schema: (result.schemas?.[0] as string) || "",
        }));
      } catch (e: any) {
        setDatabricksConnection((prev) => ({
          ...prev,
          errorMessage: `Failed to load schemas: ${e?.message || "unknown error"}`,
        }));
      }
    },
    []
  );

  const testDatabricksConnection = useCallback(
    async (overrideConfig?: { serverHostname?: string; httpPath?: string; workspaceUrl?: string; accessToken?: string }) => {
      setDatabricksConnection((prev) => ({ ...prev, connectionStatus: "testing", errorMessage: "" }));
      try {
        const serverHostname = overrideConfig?.serverHostname ?? databricksConnection.serverHostname;
        const httpPath = overrideConfig?.httpPath ?? databricksConnection.httpPath;
        const workspaceUrl = overrideConfig?.workspaceUrl ?? databricksConnection.workspaceUrl;
        const accessToken = overrideConfig?.accessToken ?? databricksConnection.accessToken;

        const formData = new FormData();
        formData.append("server_hostname", serverHostname);
        formData.append("http_path", httpPath);
        formData.append("access_token", accessToken || "USE_OAUTH");
        formData.append("workspace_url", workspaceUrl);

        const response = await apiFetch("/api/databricks/test-connection", {
          method: "POST",
          body: formData,
        });
        const result = await response.json();
        if (result.success) {
          setDatabricksConnection((prev) => ({
            ...prev,
            connectionStatus: "connected",
            catalogs: result.catalogs || [],
            catalog: result.current_catalog || "",
            errorMessage: "",
          }));

          if (result.current_catalog) {
            await loadSchemas(serverHostname, httpPath, accessToken || "USE_OAUTH", result.current_catalog);
          }
          return;
        }
        setDatabricksConnection((prev) => ({
          ...prev,
          connectionStatus: "error",
          errorMessage: result.detail || "Connection failed",
        }));
      } catch (e: any) {
        setDatabricksConnection((prev) => ({
          ...prev,
          connectionStatus: "error",
          errorMessage: e?.message || "Connection failed",
        }));
      }
    },
    [databricksConnection.accessToken, databricksConnection.httpPath, databricksConnection.serverHostname, databricksConnection.workspaceUrl, loadSchemas]
  );

  useEffect(() => {
    if (!compareSheetOpen) {
      setAutoTestAttempted(false);
      return;
    }
    // Best-effort: load config on open (prefill values).
    loadDatabricksConfig();
  }, [compareSheetOpen, loadDatabricksConfig]);

  useEffect(() => {
    if (!compareSheetOpen) return;
    if (autoTestAttempted) return;
    if (!databricksConnection.serverHostname || !databricksConnection.httpPath) return;
    // Auto-test once when prefilled values are available (matches Upload "auto-connect" feel).
    setAutoTestAttempted(true);
    testDatabricksConnection();
  }, [
    compareSheetOpen,
    autoTestAttempted,
    databricksConnection.serverHostname,
    databricksConnection.httpPath,
    testDatabricksConnection,
  ]);

  const getNodeColor = (type: string) => {
    const colors: Record<string, string> = {
      // SQL object types
      table: "#3b82f6",
      view: "#10b981",
      cte: "#8b5cf6",
      function: "#f59e0b",
      procedure: "#ec4899",
      trigger: "#ef4444",
      materialized_view: "#14b8a6",
      // Power BI object types
      report: "#f97316",
      dashboard: "#6366f1",
      dataset: "#8b5cf6",
      dataflow: "#06b6d4",
      measure: "#ec4899",
      column: "#22c55e",
      visual: "#f59e0b",
      page: "#a855f7",
    };
    return colors[type] || "#9ca3af";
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

  // Get all connected node IDs (both incoming and outgoing)
  const getConnectedNodeIds = useCallback((nodeId: string): Set<string> => {
    const connected = new Set<string>();
    connected.add(nodeId); // Include the hovered node itself
    
    // Use graphData.edges instead of the ReactFlow edges state to avoid infinite loops
    graphData.edges.forEach((edge) => {
      // If this node is the source, add the target (dependencies)
      if (edge.from === nodeId) {
        connected.add(edge.to);
      }
      // If this node is the target, add the source (dependents)
      if (edge.to === nodeId) {
        connected.add(edge.from);
      }
    });
    
    return connected;
  }, [graphData.edges]);

  // Handle node hover
  const handleNodeMouseEnter = useCallback((_event: React.MouseEvent, node: Node) => {
    setHoveredNode(node.id);
  }, []);

  const handleNodeMouseLeave = useCallback(() => {
    setHoveredNode(null);
  }, []);

  // Handle node click
  const handleNodeClick = useCallback((_event: React.MouseEvent, node: Node) => {
    const nodeData = graphData.nodes.find(n => n.id === node.id);
    console.log("Clicked node data:", nodeData);
    console.log("Node columns:", nodeData?.columns);
    console.log("Node parameters:", nodeData?.parameters);
    setSelectedNode(nodeData || null);
  }, [graphData.nodes]);

  // Update node and edge styles based on hover state
  useEffect(() => {
    if (!hoveredNode) {
      // Reset all nodes and edges to normal
      setNodes((nds) =>
        nds.map((node) => ({
          ...node,
          style: {
            ...node.style,
            opacity: 1,
            filter: 'none',
          },
        }))
      );
      setEdges((eds) =>
        eds.map((edge) => ({
          ...edge,
          style: {
            ...edge.style,
            opacity: 1,
          },
          animated: Boolean(edge.data?.isLowConfidence),
        }))
      );
      return;
    }

    const connectedIds = getConnectedNodeIds(hoveredNode);

    // Highlight connected nodes, dim others
    setNodes((nds) =>
      nds.map((node) => ({
        ...node,
        style: {
          ...node.style,
          opacity: connectedIds.has(node.id) ? 1 : 0.2,
          filter: connectedIds.has(node.id) ? 'none' : 'grayscale(80%)',
        },
      }))
    );

    // Highlight connected edges, dim others
    setEdges((eds) =>
      eds.map((edge) => {
        const isConnected = 
          edge.source === hoveredNode || 
          edge.target === hoveredNode ||
          (connectedIds.has(edge.source) && connectedIds.has(edge.target));
        
        return {
          ...edge,
          style: {
            ...edge.style,
            opacity: isConnected ? 1 : 0.1,
          },
          animated: isConnected && Boolean(edge.data?.isLowConfidence),
        };
      })
    );
  }, [hoveredNode, getConnectedNodeIds, setNodes, setEdges]);

  const createGraphLayout = useCallback(
    (nodeData: DependencyNode[], edgeData: DependencyEdge[]) => {
      // Group nodes by type
      const nodesByType: Record<string, DependencyNode[]> = {};
      nodeData.forEach((node) => {
        if (!nodesByType[node.type]) {
          nodesByType[node.type] = [];
        }
        nodesByType[node.type].push(node);
      });

      const flowNodes: Node[] = [];
      const nodeSpacing = 350;
      const typeSpacing = 200;

      // Helper function to create node component
      const createNodeComponent = (node: DependencyNode, position: { x: number; y: number }, sourcePos: Position, targetPos: Position) => {
        const confidence = node.confidence || 1.0;
        const confidencePercent = Math.round(confidence * 100);
        const isLowConfidence = confidencePercent < 95;

        return {
          id: node.id,
          type: "default",
          position,
          data: {
            label: (
              <div className="text-center" style={{ whiteSpace: 'nowrap' }}>
                <div className="font-bold text-lg leading-tight">{node.id}</div>
                <div className="text-xs text-gray-200 mt-1 uppercase tracking-wide">{node.type}</div>
                <div className={`text-sm font-bold mt-2 ${isLowConfidence ? 'text-yellow-300' : 'text-white'}`}>
                  {confidencePercent}%
                </div>
              </div>
            ),
          },
          style: {
            background: getNodeColor(node.type),
            color: "white",
            border: isLowConfidence ? "3px solid #fbbf24" : "2px solid #fff",
            borderRadius: "10px",
            padding: "18px 24px",
            minWidth: "260px",
            width: "auto",
            boxShadow: isLowConfidence 
              ? "0 0 15px rgba(251, 191, 36, 0.7)" 
              : "0 6px 12px rgba(0, 0, 0, 0.15)",
          },
          sourcePosition: sourcePos,
          targetPosition: targetPos,
        };
      };

      if (layout === "vertical") {
        // Vertical layout (top-to-bottom) - grouped by type
        let yOffset = 0;
        Object.entries(nodesByType).forEach(([type, nodesOfType]) => {
          const xStart = -(nodesOfType.length * nodeSpacing) / 2;
          nodesOfType.forEach((node, index) => {
            flowNodes.push(createNodeComponent(
              node,
              { x: xStart + index * nodeSpacing, y: yOffset },
              Position.Bottom,
              Position.Top
            ));
          });
          yOffset += typeSpacing;
        });
      } else if (layout === "horizontal") {
        // Horizontal layout (left-to-right) - grouped by type
        let xOffset = 0;
        Object.entries(nodesByType).forEach(([type, nodesOfType]) => {
          const yStart = -(nodesOfType.length * typeSpacing) / 2;
          nodesOfType.forEach((node, index) => {
            flowNodes.push(createNodeComponent(
              node,
              { x: xOffset, y: yStart + index * typeSpacing },
              Position.Right,
              Position.Left
            ));
          });
          xOffset += nodeSpacing;
        });
      } else if (layout === "grid") {
        // Grid layout - arrange all nodes in a grid
        const allNodes = nodeData;
        const columns = Math.ceil(Math.sqrt(allNodes.length));
        allNodes.forEach((node, index) => {
          const row = Math.floor(index / columns);
          const col = index % columns;
          flowNodes.push(createNodeComponent(
            node,
            { x: col * nodeSpacing, y: row * typeSpacing },
            Position.Right,
            Position.Left
          ));
        });
      } else if (layout === "circular") {
        // Circular layout - arrange nodes in a circle
        const allNodes = nodeData;
        const radius = Math.max(400, allNodes.length * 40);
        const angleStep = (2 * Math.PI) / allNodes.length;
        allNodes.forEach((node, index) => {
          const angle = index * angleStep - Math.PI / 2; // Start from top
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          flowNodes.push(createNodeComponent(
            node,
            { x, y },
            Position.Right,
            Position.Left
          ));
        });
      }

      // Create flow edges
      const flowEdges: Edge[] = edgeData.map((edge, index) => {
        const confidence = edge.confidence || 1.0;
        const confidencePercent = Math.round(confidence * 100);
        const isLowConfidence = confidencePercent < 95;
        
        return {
          id: `edge-${index}`,
          source: edge.from,
          target: edge.to,
          type: "smoothstep",
          animated: isLowConfidence, // Animate low confidence edges
          data: { isLowConfidence }, // Store for hover effect
          label: `${edge.type} (${confidencePercent}%)`,
          labelStyle: { 
            fontSize: 12, 
            fill: isLowConfidence ? "#dc2626" : "#374151", 
            fontWeight: 700 
          },
          labelBgStyle: { 
            fill: isLowConfidence ? "#fef2f2" : "#f9fafb", 
            fillOpacity: 0.98,
            rx: 4,
            ry: 4
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 24,
            height: 24,
            color: isLowConfidence ? "#fbbf24" : (confidencePercent >= 90 ? "#10b981" : "#94a3b8"),
          },
          style: {
            strokeWidth: isLowConfidence ? 3 : 2.5,
            stroke: isLowConfidence ? "#fbbf24" : (confidencePercent >= 90 ? "#10b981" : "#94a3b8"),
            strokeDasharray: isLowConfidence ? "5,5" : undefined,
          },
        };
      });

      setNodes(flowNodes);
      setEdges(flowEdges);
    },
    [setNodes, setEdges, layout]
  );

  // Re-layout when layout type changes
  useEffect(() => {
    if (graphData.nodes.length > 0) {
      createGraphLayout(graphData.nodes, graphData.edges);
    }
  }, [layout, createGraphLayout, graphData.nodes.length, graphData.edges.length]);

  const loadGraph = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      // Note: Authentication handled automatically by Databricks Apps OAuth
      // Fetch extraction session data
      const response = await fetch(getApiUrl(`api/extraction-session/${sessionId}`));

      if (!response.ok) {
        throw new Error("Failed to load extraction results");
      }

      const session = await response.json();
      console.log("Full session data:", session);

      // Extract nodes and edges from the result
      const result = session.result || {};
      const details = result.details || {};
      
      const extractedNodes: DependencyNode[] = details.nodes || [];
      const extractedEdges: DependencyEdge[] = details.edges || [];
      
      console.log("Extracted nodes sample:", extractedNodes.slice(0, 3));
      console.log("First node full data:", extractedNodes[0]);

      // Calculate summary
      const nodeTypes: Record<string, number> = {};
      extractedNodes.forEach((node) => {
        nodeTypes[node.type] = (nodeTypes[node.type] || 0) + 1;
      });

      // Calculate edge types (dependency types)
      const edgeTypes: Record<string, number> = {};
      extractedEdges.forEach((edge) => {
        edgeTypes[edge.type] = (edgeTypes[edge.type] || 0) + 1;
      });

      // Get source product from result or session
      const sourceProduct = result.source_product || session.source_product || "Unknown";
      
      // Get models used for extraction
      const modelsUsed = session.models || [];
      
      // Check if this is a merged result
      const isMerged = result.source_type === "merged";
      const mergedMetadata = isMerged ? result.details?.metadata : null;

      setSummary({
        total_nodes: extractedNodes.length,
        total_edges: extractedEdges.length,
        confidence: result.confidence || 0,
        node_types: nodeTypes,
        edge_types: edgeTypes,
        source_product: sourceProduct,
        models: modelsUsed,
        is_merged: isMerged,
        merged_metadata: mergedMetadata,
      });

      // Store data for re-layout
      setGraphData({
        nodes: extractedNodes,
        edges: extractedEdges,
      });

      // Create React Flow nodes and edges
      createGraphLayout(extractedNodes, extractedEdges);
    } catch (err) {
      console.error("Failed to load graph:", err);
      setError(err instanceof Error ? err.message : "Failed to load graph");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]); // Intentionally omit createGraphLayout to prevent re-fetching on layout change

  // Load graph on mount
  useEffect(() => {
    if (sessionId) {
      loadGraph();
    }
  }, [sessionId, loadGraph]);

  const handleBackToVisualize = () => {
    router.push(`/visualize-dependencies?session=${sessionId}`);
  };

  const handleExport = () => {
    router.push(`/export?session=${sessionId}`);
  };

  const handleCompareToDatabricks = () => setCompareSheetOpen(true);
  const handleGoToComparePage = () => {
    if (!sessionId) return;
    router.push(
      `/compare-databricks?session=${encodeURIComponent(sessionId)}&server_hostname=${encodeURIComponent(
        databricksConnection.serverHostname
      )}&http_path=${encodeURIComponent(databricksConnection.httpPath)}&workspace_url=${encodeURIComponent(
        databricksConnection.workspaceUrl || ""
      )}&catalog=${encodeURIComponent(databricksConnection.catalog)}&schema=${encodeURIComponent(databricksConnection.schema)}`
    );
    setCompareSheetOpen(false);
  };

  const handleDownloadJSON = () => {
    const data = {
      session_id: sessionId,
      nodes: nodes.map((n) => ({ id: n.id, type: n.data.label })),
      edges: edges.map((e) => ({ from: e.source, to: e.target, type: e.label })),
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

  const handleViewTimeline = () => {
    router.push(`/migration-timeline?session=${sessionId}`);
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Card className="w-96">
          <CardContent className="p-6 text-center">
            <div className="mb-4 text-4xl">🔄</div>
            <h2 className="text-lg font-semibold mb-2">Loading Dependency Graph</h2>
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
            <h2 className="text-lg font-semibold mb-2 text-red-900">Failed to Load Graph</h2>
            <p className="text-sm text-red-700 mb-4">{error}</p>
            <Button onClick={loadGraph} variant="outline">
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
      {/* Header */}
      <div className="border-b p-6">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <Button variant="outline" size="sm" onClick={() => router.push("/")}>
                <Home className="h-4 w-4 mr-2" />
                Home
              </Button>
              <Button variant="ghost" size="sm" onClick={handleBackToVisualize}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Table View
              </Button>
            </div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight">Review Dependency Graph</h1>
              {summary.source_product && summary.source_product !== "Unknown" && (
                <Badge 
                  variant="outline" 
                  className={`text-sm px-3 py-1 font-semibold ${getSourceProductBadge(summary.source_product).bgColor} ${getSourceProductBadge(summary.source_product).color}`}
                >
                  {getSourceProductBadge(summary.source_product).icon} {summary.source_product}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Session: {sessionId} • {summary.total_nodes} objects • {summary.total_edges} connections • {summary.confidence}% confidence
            </p>
          </div>
          <div className="flex gap-2">
            <Button 
              onClick={handleViewTimeline}
              size="sm" 
              className="bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white"
            >
              <Calendar className="h-4 w-4 mr-2" />
              Migration Timeline
            </Button>
            <Button variant="outline" size="sm" onClick={handleCompareToDatabricks}>
              <Database className="h-4 w-4 mr-2" />
              Compare to Databricks
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadJSON}>
              <Download className="h-4 w-4 mr-2" />
              Download JSON
            </Button>
            <Button size="sm" onClick={handleExport}>
              Export to Unity Catalog →
            </Button>
          </div>
        </div>

        {/* Layout Selection */}
        <div className="mt-4 flex items-center gap-2">
          <span className="text-sm font-semibold text-muted-foreground mr-2">Layout:</span>
          <Button
            variant={layout === "vertical" ? "default" : "outline"}
            size="sm"
            onClick={() => setLayout("vertical")}
          >
            <List className="h-4 w-4 mr-2" />
            Vertical
          </Button>
          <Button
            variant={layout === "horizontal" ? "default" : "outline"}
            size="sm"
            onClick={() => setLayout("horizontal")}
          >
            <ArrowRight className="h-4 w-4 mr-2" />
            Horizontal
          </Button>
          <Button
            variant={layout === "grid" ? "default" : "outline"}
            size="sm"
            onClick={() => setLayout("grid")}
          >
            <Grid3x3 className="h-4 w-4 mr-2" />
            Grid
          </Button>
          <Button
            variant={layout === "circular" ? "default" : "outline"}
            size="sm"
            onClick={() => setLayout("circular")}
          >
            <CircleDot className="h-4 w-4 mr-2" />
            Circular
          </Button>
        </div>

        {/* AI Model Info */}
        {summary.models && summary.models.length > 0 && (
          <div className="mt-3 flex items-center gap-2">
            <span className="text-sm font-semibold text-muted-foreground">Model Used:</span>
            {summary.models.map((model, idx) => (
              <Badge key={idx} variant="outline" className="text-purple-700 bg-purple-50 border-purple-300 font-mono text-xs">
                🤖 {model}
              </Badge>
            ))}
          </div>
        )}

        {/* Merged Source Information */}
        {summary.is_merged && summary.merged_metadata && (
          <div className="mt-3 p-3 bg-purple-50 border border-purple-200 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <Badge className="bg-purple-600 text-white">Merged Result</Badge>
              <span className="text-xs text-purple-900">Combined from SQL and Image extractions</span>
            </div>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="font-semibold text-purple-900">SQL Source: </span>
                <span className="text-purple-700">{summary.merged_metadata.sql_source}</span>
                <span className="text-purple-600 ml-2">({summary.merged_metadata.sql_confidence}% conf.)</span>
              </div>
              <div>
                <span className="font-semibold text-purple-900">Image Source: </span>
                <span className="text-purple-700">{summary.merged_metadata.image_source}</span>
                <span className="text-purple-600 ml-2">({summary.merged_metadata.image_confidence}% conf.)</span>
              </div>
            </div>
          </div>
        )}

        {/* Compact Summary & Legend */}
        <div className="mt-3 space-y-2">
          {/* Object Type Counts */}
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="font-semibold text-muted-foreground">Objects:</span>
            {Object.entries(summary.node_types).map(([type, count]) => (
              <Badge
                key={type}
                variant="outline"
                className="text-xs px-2 py-0.5"
                style={{ borderColor: getNodeColor(type), color: getNodeColor(type) }}
              >
                <div
                  className="w-2 h-2 rounded-full mr-1"
                  style={{ backgroundColor: getNodeColor(type) }}
                />
                {count} {type}
              </Badge>
            ))}
          </div>

          {/* Dependency Type Counts */}
          {Object.keys(summary.edge_types).length > 0 && (
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-semibold text-muted-foreground">Types:</span>
              {Object.entries(summary.edge_types)
                .sort((a, b) => b[1] - a[1]) // Sort by count descending
                .map(([type, count]) => {
                  // Highlight special patterns with different styling
                  const specialPatterns = [
                    'cte_dependency', 'view_uses_cte', 'function_uses_cte', 'recursive_cte',
                    'trigger_on_table', 'trigger_executes_function', 'trigger_modifies_table',
                    'subquery_dependency', 'correlated_subquery',
                    'foreign_key', 'cross_schema_dependency', 'cross_database_dependency',
                    'temp_table_dependency', 'index_on_table',
                    'sequence_used_by_table', 'type_used_by_table',
                    'mview_dependency',
                    'function_calls_function', 'procedure_calls_procedure',
                    // Power BI specific patterns
                    'measure_uses_column', 'measure_uses_measure',
                    'visual_uses_measure', 'visual_uses_column',
                    'table_uses_source', 'dataflow_uses_source',
                    'relationship',
                  ];
                  const isSpecial = specialPatterns.includes(type);
                  
                  return (
                    <Badge
                      key={type}
                      variant="outline"
                      className={`text-xs px-2 py-0.5 ${
                        isSpecial 
                          ? 'border-purple-300 text-purple-700 bg-purple-50 font-semibold' 
                          : 'border-blue-300 text-blue-600 bg-blue-50'
                      }`}
                    >
                      {count} {type.replace(/_/g, ' ')}
                    </Badge>
                  );
                })}
            </div>
          )}
          
          {/* Confidence Legend and Hover Tip */}
          <div className="flex items-center gap-6 flex-wrap text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-muted-foreground">Confidence:</span>
              <Badge variant="outline" className="text-xs px-2 py-0.5 border-yellow-400 text-yellow-600">
                <div className="w-2 h-2 rounded-full mr-1 bg-yellow-400" />
                &lt;95% Low
              </Badge>
              <Badge variant="outline" className="text-xs px-2 py-0.5 border-green-500 text-green-600">
                <div className="w-2 h-2 rounded-full mr-1 bg-green-500" />
                ≥95% High
              </Badge>
            </div>

            {/* Hover Tip */}
            <div className="flex items-center gap-2 ml-auto">
              <Badge variant="secondary" className="text-xs px-2 py-0.5">
                💡 Hover over any object to highlight its dependencies
              </Badge>
            </div>
          </div>
        </div>
      </div>

      {/* Graph View */}
      <div className="flex-1 bg-gray-50 relative">
        <Sheet open={compareSheetOpen} onOpenChange={setCompareSheetOpen}>
          <SheetContent side="right" className="p-0">
            <SheetHeader className="border-b">
              <SheetTitle>Compare to Databricks</SheetTitle>
              <SheetDescription>Select a Unity Catalog catalog and schema to compare against this extraction.</SheetDescription>
            </SheetHeader>

            <div className="p-4 space-y-4 overflow-auto">
              {/* Connection status */}
              {databricksConnection.connectionStatus === "testing" && (
                <div className="flex items-center gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  <span className="text-sm text-blue-900">Testing connection...</span>
                </div>
              )}

              {databricksConnection.connectionStatus === "connected" && (
                <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-lg">
                  <span className="text-sm text-green-900 font-medium">Connected</span>
                </div>
              )}

              {databricksConnection.connectionStatus === "error" && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                  <div className="text-sm font-medium text-red-900">Connection Failed</div>
                  <div className="text-xs text-red-700 mt-1">{databricksConnection.errorMessage}</div>
                </div>
              )}

              {/* Connection fields */}
              <div className="space-y-3">
                <div className="text-sm text-muted-foreground">
                  This app uses the pre-configured Databricks SQL Warehouse connection for comparison.
                </div>

                {(!databricksConnection.serverHostname || !databricksConnection.httpPath) && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    Databricks connection is not configured. Set <span className="font-mono">DATABRICKS_HOST</span> and{" "}
                    <span className="font-mono">DATABRICKS_SQL_HTTP_PATH</span> (or configure via your deployment/app settings),
                    then reload this page.
                  </div>
                )}

                {databricksConnection.connectionStatus !== "connected" && (
                  <Button
                    onClick={() => testDatabricksConnection()}
                    disabled={
                      databricksConnection.connectionStatus === "testing" ||
                      !databricksConnection.serverHostname ||
                      !databricksConnection.httpPath
                    }
                    className="w-full"
                  >
                    {databricksConnection.connectionStatus === "testing" ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Testing Connection...
                      </>
                    ) : (
                      "Test Connection"
                    )}
                  </Button>
                )}
              </div>

              {/* Catalog + schema */}
              <div className="space-y-3 pt-2 border-t">
                <div>
                  <label className="block text-sm font-medium mb-1">Catalog</label>
                  <select
                    value={databricksConnection.catalog}
                    onChange={(e) => {
                      const newCatalog = e.target.value;
                      setDatabricksConnection((prev) => ({ ...prev, catalog: newCatalog, schema: "", schemas: [] }));
                      if (databricksConnection.connectionStatus === "connected" && newCatalog) {
                        loadSchemas(
                          databricksConnection.serverHostname,
                          databricksConnection.httpPath,
                          databricksConnection.accessToken || "USE_OAUTH",
                          newCatalog
                        );
                      }
                    }}
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                    disabled={databricksConnection.connectionStatus !== "connected" || databricksConnection.catalogs.length === 0}
                  >
                    {databricksConnection.catalogs.length === 0 ? (
                      <option value="">Run “Test Connection” to load catalogs</option>
                    ) : (
                      databricksConnection.catalogs.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Schema</label>
                  <select
                    value={databricksConnection.schema}
                    onChange={(e) => setDatabricksConnection((prev) => ({ ...prev, schema: e.target.value }))}
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                    disabled={
                      databricksConnection.connectionStatus !== "connected" || databricksConnection.schemas.length === 0
                    }
                  >
                    {databricksConnection.schemas.length === 0 ? (
                      <option value="">
                        {databricksConnection.connectionStatus === "connected"
                          ? "Select a catalog to load schemas"
                          : "Run “Test Connection” first"}
                      </option>
                    ) : (
                      databricksConnection.schemas.map((sch) => (
                        <option key={sch} value={sch}>
                          {sch}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            </div>

            <SheetFooter className="border-t">
              <Button
                className="w-full"
                onClick={handleGoToComparePage}
                disabled={databricksConnection.connectionStatus !== "connected" || !databricksConnection.catalog || !databricksConnection.schema}
              >
                Open Comparison View →
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>

        {/* Confidence Issues */}
        {edges.some((e) => {
          const confidence = parseInt(e.label?.toString().match(/\((\d+)%\)/)?.[1] || "100");
          return confidence < 85;
        }) && (
          <div className="absolute top-4 right-4 z-10">
            <Card className="border-yellow-200 bg-yellow-50 w-64">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm text-yellow-900">⚠️ Low Confidence Items</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1">
                {edges
                  .filter((e) => {
                    const confidence = parseInt(e.label?.toString().match(/\((\d+)%\)/)?.[1] || "100");
                    return confidence < 85;
                  })
                  .slice(0, 3)
                  .map((edge) => (
                    <div key={edge.id} className="text-xs text-yellow-800">
                      {edge.source} → {edge.target}
                    </div>
                  ))}
                <Button size="sm" variant="outline" className="w-full mt-2 text-xs">
                  Review All
                </Button>
              </CardContent>
            </Card>
          </div>
        )}

        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeMouseEnter={handleNodeMouseEnter}
          onNodeMouseLeave={handleNodeMouseLeave}
          onNodeClick={handleNodeClick}
          fitView
          attributionPosition="bottom-right"
        >
          <Controls />
          <Background />
        </ReactFlow>

        {/* Side Panel for Node Details */}
        {selectedNode && (
          <div className="absolute top-0 right-0 h-full w-96 bg-white border-l shadow-xl overflow-y-auto z-20">
            <div className="sticky top-0 bg-white border-b p-4 flex items-center justify-between">
              <h3 className="font-bold text-lg">Object Details</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedNode(null)}
              >
                ✕
              </Button>
            </div>
            
            <div className="p-4 space-y-4">
              {/* Object Name and Type */}
              <div>
                <div className="text-xs text-muted-foreground mb-1">Name</div>
                <div className="font-mono font-semibold text-lg break-all">{selectedNode.id}</div>
              </div>

              <div>
                <div className="text-xs text-muted-foreground mb-1">Type</div>
                <Badge
                  style={{
                    backgroundColor: getNodeColor(selectedNode.type),
                    color: 'white',
                  }}
                  className="uppercase"
                >
                  {selectedNode.type}
                </Badge>
              </div>

              {/* Confidence */}
              {selectedNode.confidence !== undefined && (
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Confidence</div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${
                          Math.round(selectedNode.confidence * 100) >= 95
                            ? 'bg-green-500'
                            : 'bg-yellow-500'
                        }`}
                        style={{ width: `${Math.round(selectedNode.confidence * 100)}%` }}
                      />
                    </div>
                    <span className="font-semibold text-sm">
                      {Math.round(selectedNode.confidence * 100)}%
                    </span>
                  </div>
                </div>
              )}

              {/* Source File */}
              {selectedNode.source_file && (
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Source File</div>
                  <div className="text-sm font-mono bg-gray-100 p-2 rounded break-all">
                    {selectedNode.source_file}
                  </div>
                </div>
              )}

              {/* Schema (for tables with schema info) */}
              {(selectedNode as any).schema && (
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Schema</div>
                  <div className="text-sm font-mono bg-blue-50 p-2 rounded">
                    {(selectedNode as any).schema}
                  </div>
                </div>
              )}

              {/* Columns (for tables, views, materialized views, temp_tables) */}
              {selectedNode.columns && selectedNode.columns.length > 0 && (
                <div>
                  <div className="text-xs text-muted-foreground mb-2">
                    Columns ({selectedNode.columns.length})
                  </div>
                  <div className="space-y-1 max-h-64 overflow-y-auto bg-gray-50 p-3 rounded">
                    {selectedNode.columns.map((col, idx) => (
                      <div
                        key={idx}
                        className="text-sm font-mono flex items-center gap-2 py-1"
                      >
                        <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                        {typeof col === 'string' ? col : (col as any)?.name || JSON.stringify(col)}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              {/* Debug: Show raw data structure */}
              {process.env.NODE_ENV === 'development' && (
                <details className="mt-4">
                  <summary className="text-xs text-muted-foreground cursor-pointer">
                    🔍 Debug: Raw Node Data
                  </summary>
                  <pre className="text-xs bg-gray-900 text-green-400 p-2 rounded mt-2 overflow-auto max-h-64">
                    {JSON.stringify(selectedNode, null, 2)}
                  </pre>
                </details>
              )}

              {/* Parameters (for functions and procedures) */}
              {selectedNode.parameters && selectedNode.parameters.length > 0 && (
                <div>
                  <div className="text-xs text-muted-foreground mb-2">
                    Parameters ({selectedNode.parameters.length})
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto bg-gray-50 p-3 rounded">
                    {selectedNode.parameters.map((param: any, idx: number) => (
                      <div key={idx} className="text-sm border-l-2 border-blue-400 pl-2 py-1">
                        <div className="flex items-center gap-2 mb-1">
                          {param.direction && (
                            <Badge
                              variant="outline"
                              className="text-xs px-1.5 py-0"
                            >
                              {param.direction}
                            </Badge>
                          )}
                          <span className="font-mono font-semibold">{param.name}</span>
                        </div>
                        <div className="text-xs text-muted-foreground font-mono pl-2">
                          {param.type}
                        </div>
                        {param.default && (
                          <div className="text-xs text-blue-600 font-mono pl-2 mt-1">
                            Default: <span className="font-semibold">{param.default}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Return Type (for functions) */}
              {selectedNode.return_type && (
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Return Type</div>
                  <div className="text-sm font-mono bg-gray-100 p-2 rounded">
                    {selectedNode.return_type}
                  </div>
                </div>
              )}

              {/* Expression (for Power BI measures) */}
              {selectedNode.expression && (
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Expression</div>
                  <div className="text-xs font-mono bg-gray-100 p-2 rounded whitespace-pre-wrap break-all">
                    {selectedNode.expression}
                  </div>
                </div>
              )}

              {/* Dependencies Info */}
              <div>
                <div className="text-xs text-muted-foreground mb-2">Dependencies</div>
                <div className="space-y-2">
                  <div className="text-sm">
                    <span className="font-semibold">Depends on:</span>{' '}
                    <span className="text-muted-foreground">
                      {graphData.edges.filter(e => e.from === selectedNode.id).length} objects
                    </span>
                  </div>
                  <div className="text-sm">
                    <span className="font-semibold">Used by:</span>{' '}
                    <span className="text-muted-foreground">
                      {graphData.edges.filter(e => e.to === selectedNode.id).length} objects
                    </span>
                  </div>
                </div>
              </div>

              {/* Show all available properties */}
              <div>
                <div className="text-xs text-muted-foreground mb-2">All Properties</div>
                <div className="text-xs bg-gray-50 p-3 rounded space-y-1">
                  {Object.entries(selectedNode).map(([key, value]) => {
                    // Skip already displayed properties
                    if (['id', 'type', 'confidence', 'source_file', 'schema', 'columns', 'parameters', 'return_type', 'expression'].includes(key)) {
                      return null;
                    }
                    
                    return (
                      <div key={key} className="flex gap-2">
                        <span className="font-semibold text-gray-700">{key}:</span>
                        <span className="text-gray-600 font-mono break-all">
                          {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                        </span>
                      </div>
                    );
                  })}
                  {Object.keys(selectedNode).filter(k => 
                    !['id', 'type', 'confidence', 'source_file', 'schema', 'columns', 'parameters', 'return_type', 'expression'].includes(k)
                  ).length === 0 && (
                    <div className="text-sm text-muted-foreground italic">
                      No additional metadata available for this object.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ReviewGraphPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    }>
      <ReviewGraphPageContent />
    </Suspense>
  );
}
