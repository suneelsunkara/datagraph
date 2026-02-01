"use client";

export const dynamic = "force-dynamic";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { apiFetch } from "@/lib/api-config";
import { ArrowLeft, Database, Loader2 } from "lucide-react";
import {
  ReactFlow,
  Node,
  Edge,
  Controls,
  Background,
  MarkerType,
  Position,
  useNodesState,
  useEdgesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

type ExtractionNode = {
  id: string;
  type: string;
  schema?: string;
  columns?: any[];
  parameters?: any[];
  return_type?: string;
};

type ExtractionEdge = {
  from: string;
  to: string;
  type?: string;
};

type DatabricksNode = {
  id: string;
  type: string;
  catalog?: string;
  schema?: string;
  columns?: any[];
  parameters?: any[];
  return_type?: string;
};

type DatabricksEdge = {
  from: string;
  to: string;
  type?: string;
};

type CompareResponse = {
  session_id: string;
  extraction: {
    nodes: ExtractionNode[];
    edges: ExtractionEdge[];
  };
  databricks: {
    catalog: string;
    schema: string;
    nodes: DatabricksNode[];
    edges: DatabricksEdge[];
    extracted_at?: string;
  };
};

type MatchMode = "auto" | "name_only" | "schema_name";

function CompareDatabricksPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const sessionId = searchParams.get("session") || "";
  const serverHostname = searchParams.get("server_hostname") || "";
  const httpPath = searchParams.get("http_path") || "";
  const workspaceUrl = searchParams.get("workspace_url") || "";
  const catalog = searchParams.get("catalog") || "";
  const schema = searchParams.get("schema") || "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<CompareResponse | null>(null);

  const [selectedObjectKey, setSelectedObjectKey] = useState<string | null>(null);
  const [selectedTopNodeId, setSelectedTopNodeId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selectedDatabricksNodeId, setSelectedDatabricksNodeId] = useState<string | null>(null);
  // Always auto per UX requirement (no dropdown).
  const [matchMode] = useState<MatchMode>("auto");

  const [topNodes, setTopNodes, onTopNodesChange] = useNodesState<Node>([]);
  const [topEdges, setTopEdges, onTopEdgesChange] = useEdgesState<Edge>([]);
  const [bottomNodes, setBottomNodes, onBottomNodesChange] = useNodesState<Node>([]);
  const [bottomEdges, setBottomEdges, onBottomEdgesChange] = useEdgesState<Edge>([]);

  const norm = useCallback((id: string, explicitSchema?: string) => {
    const parts = (id || "").split(".").filter(Boolean);
    const name = parts.length ? parts[parts.length - 1] : id || "";
    const sch = explicitSchema || (parts.length >= 2 ? parts[parts.length - 2] : "default");
    const key = `${sch}.${name}`.toLowerCase();
    return { schema: sch, name, key, raw: id };
  }, []);

  const normName = useCallback((id: string) => {
    const parts = (id || "").split(".").filter(Boolean);
    const name = parts.length ? parts[parts.length - 1] : id || "";
    return name.toLowerCase();
  }, []);

  const loadCompare = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("session_id", sessionId);
      formData.append("server_hostname", serverHostname);
      formData.append("http_path", httpPath);
      formData.append("workspace_url", workspaceUrl);
      formData.append("access_token", "USE_OAUTH");
      formData.append("catalog", catalog);
      formData.append("schema", schema);
      formData.append("include_lineage", "true");

      const response = await apiFetch("/api/databricks/compare-extraction", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err?.detail || `Compare failed (${response.status})`);
      }

      const payload = (await response.json()) as CompareResponse;
      setData(payload);
    } catch (e: any) {
      setError(e?.message || "Failed to compare");
    } finally {
      setLoading(false);
    }
  }, [catalog, httpPath, schema, serverHostname, sessionId, workspaceUrl]);

  useEffect(() => {
    if (!sessionId || !serverHostname || !httpPath || !catalog || !schema) {
      setLoading(false);
      setError("Missing session or Databricks selection. Go back and try again.");
      return;
    }
    loadCompare();
  }, [catalog, httpPath, schema, serverHostname, sessionId, loadCompare]);

  const derived = useMemo(() => {
    if (!data) return null;

    const extractionNodes = data.extraction.nodes || [];
    const extractionEdges = data.extraction.edges || [];
    const databricksNodes = data.databricks.nodes || [];
    const databricksEdges = data.databricks.edges || [];

    const extractionSchemaNameKeys = new Set<string>();
    const databricksSchemaNameKeys = new Set<string>();
    const extractionNameKeys = new Set<string>();
    const databricksNameKeys = new Set<string>();

    const extractionNameCounts = new Map<string, number>();
    const databricksNameCounts = new Map<string, number>();

    for (const node of extractionNodes) {
      const n = norm(node.id, node.schema);
      const name = normName(node.id);
      extractionSchemaNameKeys.add(n.key);
      extractionNameKeys.add(name);
      extractionNameCounts.set(name, (extractionNameCounts.get(name) || 0) + 1);
    }

    for (const node of databricksNodes) {
      const n = norm(node.id, node.schema);
      const name = normName(node.id);
      databricksSchemaNameKeys.add(n.key);
      databricksNameKeys.add(name);
      databricksNameCounts.set(name, (databricksNameCounts.get(name) || 0) + 1);
    }

    const extractionById = new Map<string, ExtractionNode>();
    const databricksById = new Map<string, DatabricksNode>();
    for (const n of extractionNodes) extractionById.set(n.id, n);
    for (const n of databricksNodes) databricksById.set(n.id, n);

    const exactMatchedObjects = [...extractionSchemaNameKeys].filter((k) => databricksSchemaNameKeys.has(k)).length;
    const nameMatchedObjects = [...extractionNameKeys].filter((k) => databricksNameKeys.has(k)).length;

    // Auto mode: if exact matching produces results use it; otherwise fall back to name-only
    const effectiveMatchMode: Exclude<MatchMode, "auto"> =
      matchMode === "auto" ? (exactMatchedObjects > 0 ? "schema_name" : "name_only") : matchMode;

    const nodeKey = (id: string, explicitSchema?: string) => {
      if (effectiveMatchMode === "name_only") return normName(id);
      return norm(id, explicitSchema).key;
    };

    const findDatabricksMatchesForExtraction = (exNode: ExtractionNode): DatabricksNode[] => {
      const k = nodeKey(exNode.id, exNode.schema);
      if (effectiveMatchMode === "name_only") {
        // Match by last identifier segment (name) across Databricks nodes
        return databricksNodes.filter((d) => normName(d.id) === k);
      }
      // Match by schema+name key across Databricks nodes
      return databricksNodes.filter((d) => norm(d.id, d.schema).key === k);
    };

    // In name-only mode, mark ambiguous names (duplicates) so UI can show a different border style.
    const isAmbiguousName = (nameKey: string) => {
      const a = extractionNameCounts.get(nameKey) || 0;
      const b = databricksNameCounts.get(nameKey) || 0;
      return a > 1 || b > 1;
    };

    const isNodeMatched = (id: string, explicitSchema?: string) => {
      const k = nodeKey(id, explicitSchema);
      if (effectiveMatchMode === "name_only") return databricksNameKeys.has(k) && extractionNameKeys.has(k);
      return databricksSchemaNameKeys.has(k) && extractionSchemaNameKeys.has(k);
    };

    const isNodeAmbiguous = (id: string) => {
      if (effectiveMatchMode !== "name_only") return false;
      const k = normName(id);
      return isNodeMatched(id) && isAmbiguousName(k);
    };

    const edgeSig = (fromId: string, toId: string) => {
      const f = nodeKey(fromId);
      const t = nodeKey(toId);
      return `${f}->${t}`;
    };

    const extractionEdgePairs = new Set<string>();
    const databricksEdgePairs = new Set<string>();

    for (const e of extractionEdges) {
      if (!e.from || !e.to) continue;
      extractionEdgePairs.add(edgeSig(e.from, e.to));
    }
    for (const e of databricksEdges) {
      if (!e.from || !e.to) continue;
      databricksEdgePairs.add(edgeSig(e.from, e.to));
    }

    // Object counts
    const matchedObjects =
      effectiveMatchMode === "name_only"
        ? [...extractionNameKeys].filter((k) => databricksNameKeys.has(k) && !isAmbiguousName(k)).length
        : [...extractionSchemaNameKeys].filter((k) => databricksSchemaNameKeys.has(k)).length;

    const remainingObjects =
      effectiveMatchMode === "name_only"
        ? extractionNodes.length - matchedObjects
        : extractionSchemaNameKeys.size - matchedObjects;

    const matchedEdges = [...extractionEdgePairs].filter((k) => databricksEdgePairs.has(k)).length;
    const remainingEdges = extractionEdgePairs.size - matchedEdges;

    return {
      extractionNodes,
      extractionEdges,
      databricksNodes,
      databricksEdges,
      extractionById,
      databricksById,
      effectiveMatchMode,
      isNodeMatched,
      isNodeAmbiguous,
      findDatabricksMatchesForExtraction,
      extractionEdgePairs,
      databricksEdgePairs,
      stats: {
        extractionObjects: extractionNodes.length,
        databricksObjects: databricksNodes.length,
        exactMatchedObjects,
        nameMatchedObjects,
        matchedObjects,
        remainingObjects,
        extractionEdges: extractionEdgePairs.size,
        databricksEdges: databricksEdgePairs.size,
        matchedEdges,
        remainingEdges,
      },
    };
  }, [data, matchMode, norm, normName]);

  const getNodeColor = (type: string) => {
    const colors: Record<string, string> = {
      table: "#3b82f6",
      view: "#10b981",
      cte: "#8b5cf6",
      function: "#f59e0b",
      procedure: "#ec4899",
      trigger: "#ef4444",
      materialized_view: "#14b8a6",
      volume: "#64748b",
      model: "#a855f7",
    };
    return colors[type] || "#9ca3af";
  };

  const buildFlow = useCallback(
    (opts: {
      nodes: Array<{ id: string; type: string; schema?: string }>;
      edges: Array<{ from: string; to: string; type?: string }>;
      side: "extraction" | "databricks";
      selectedKey: string | null;
      isNodeMatched: (id: string, explicitSchema?: string) => boolean;
      isNodeAmbiguous: (id: string) => boolean;
      extractionEdgePairs: Set<string>;
      databricksEdgePairs: Set<string>;
    }) => {
      const {
        nodes,
        edges,
        side,
        selectedKey,
        isNodeMatched,
        isNodeAmbiguous,
        extractionEdgePairs,
        databricksEdgePairs,
      } = opts;

      // Always show full graphs (no filtering on click).
      const filtered = nodes.map((n) => ({ ...n, nrm: norm(n.id, n.schema) }));

      const idSet = new Set(filtered.map((x) => x.id));

      const filteredEdges = edges.filter((e) => idSet.has(e.from) && idSet.has(e.to));

      // Layout by type group.
      const nodesByType: Record<string, typeof filtered> = {};
      for (const node of filtered) {
        if (!nodesByType[node.type]) nodesByType[node.type] = [];
        nodesByType[node.type].push(node);
      }
      const types = Object.keys(nodesByType).sort((a, b) => a.localeCompare(b));

      const nodeSpacing = 240;
      const typeSpacing = 150;

      const flowNodes: Node[] = [];
      let yOffset = 0;
      for (const t of types) {
        const items = nodesByType[t].slice().sort((a, b) => a.nrm.name.localeCompare(b.nrm.name));
        const xStart = -(items.length * nodeSpacing) / 2;
        items.forEach((item, idx) => {
          const key = item.nrm.key;
          const isSelected = selectedKey === key;
          const existsInOther = isNodeMatched(item.id, item.schema);
          const ambiguous = isNodeAmbiguous(item.id);

          // High-contrast status colors
          const status =
            ambiguous
              ? "AMBIG"
              : existsInOther
                ? "MATCH"
                : side === "extraction"
                  ? "MISSING"
                  : "EXTRA";

          const borderColor =
            isSelected
              ? "#111827"
              : status === "AMBIG"
                ? "#7c3aed" // purple-600
                : status === "MATCH"
                  ? "#15803d" // green-700
                  : status === "MISSING"
                    ? "#b91c1c" // red-700
                    : "#334155"; // slate-700 (extra)

          const glow =
            isSelected
              ? "0 0 0 3px rgba(17,24,39,0.25)"
              : status === "MATCH"
                ? "0 0 0 3px rgba(21,128,61,0.28)"
                : status === "MISSING"
                  ? "0 0 0 3px rgba(185,28,28,0.28)"
                  : status === "AMBIG"
                    ? "0 0 0 3px rgba(124,58,237,0.25)"
                    : "0 0 0 2px rgba(51,65,85,0.18)";

          const labelName = item.nrm.name;
          const statusPill = (() => {
            const pill = {
              label:
                status === "MATCH"
                  ? "MATCH"
                  : status === "MISSING"
                    ? "MISSING"
                    : status === "EXTRA"
                      ? "EXTRA"
                      : "AMBIG",
              bg:
                status === "MATCH"
                  ? "rgba(21,128,61,0.22)"
                  : status === "MISSING"
                    ? "rgba(185,28,28,0.22)"
                    : status === "EXTRA"
                      ? "rgba(51,65,85,0.22)"
                      : "rgba(124,58,237,0.22)",
              border:
                status === "MATCH"
                  ? "#15803d"
                  : status === "MISSING"
                    ? "#b91c1c"
                    : status === "EXTRA"
                      ? "#334155"
                      : "#7c3aed",
            };
            return (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "2px 6px",
                  borderRadius: 999,
                  border: `1px solid ${pill.border}`,
                  background: pill.bg,
                  fontSize: 10,
                  fontWeight: 800,
                  letterSpacing: 0.4,
                }}
              >
                {pill.label}
              </span>
            );
          })();

          flowNodes.push({
            id: item.id,
            type: "default",
            position: { x: xStart + idx * nodeSpacing, y: yOffset },
            data: {
              label: (
                <div className="text-center" style={{ width: "100%" }}>
                  <div className="flex items-center justify-center gap-2" style={{ width: "100%" }}>
                    <div
                      className="font-semibold text-sm"
                      style={{
                        maxWidth: 150,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                      title={labelName}
                    >
                      {labelName}
                    </div>
                    {statusPill}
                  </div>
                  <div
                    className="text-[11px] text-gray-200 mt-0.5 uppercase tracking-wide"
                    style={{
                      maxWidth: 210,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      marginInline: "auto",
                    }}
                    title={item.type}
                  >
                    {item.type}
                  </div>
                </div>
              ),
            },
            style: {
              background: getNodeColor(item.type),
              color: "white",
              border: `5px ${status === "AMBIG" ? "dashed" : "solid"} ${borderColor}`,
              borderRadius: "10px",
              padding: "10px 14px",
              minWidth: "180px",
              maxWidth: "240px",
              boxShadow: `${glow}, 0 10px 18px rgba(0,0,0,0.18)`,
              opacity: selectedKey && !isSelected && !existsInOther ? 0.75 : 1,
            },
            sourcePosition: Position.Right,
            targetPosition: Position.Left,
          });
        });
        yOffset += typeSpacing;
      }

      const flowEdges: Edge[] = filteredEdges.map((e, idx) => {
        // Match edges using the same signature as derived sets (based on current match mode).
        const sig = `${normName(e.from)}->${normName(e.to)}`;
        const sigSchema = `${norm(e.from).key}->${norm(e.to).key}`;
        const sigToUse = databricksEdgePairs.has(sigSchema) || extractionEdgePairs.has(sigSchema) ? sigSchema : sig;
        const isMatched = side === "extraction" ? databricksEdgePairs.has(sigToUse) : extractionEdgePairs.has(sigToUse);
        const stroke = isMatched ? "#16a34a" : "#94a3b8";
        const label = e.type ? e.type.replace(/_/g, " ") : "";
        return {
          id: `${side}-edge-${idx}`,
          source: e.from,
          target: e.to,
          type: "smoothstep",
          animated: isMatched,
          label,
          labelStyle: { fontSize: 10, fill: "#334155" },
          labelBgStyle: { fill: "#fff", fillOpacity: 0.9 },
          markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18, color: stroke },
          style: { strokeWidth: isMatched ? 3 : 2, stroke },
        };
      });

      return { flowNodes, flowEdges };
    },
    [norm]
  );

  useEffect(() => {
    if (!derived) return;
    const top = buildFlow({
      nodes: derived.extractionNodes,
      edges: derived.extractionEdges,
      side: "extraction",
      selectedKey: selectedObjectKey,
      isNodeMatched: derived.isNodeMatched,
      isNodeAmbiguous: derived.isNodeAmbiguous,
      extractionEdgePairs: derived.extractionEdgePairs,
      databricksEdgePairs: derived.databricksEdgePairs,
    });
    const bottom = buildFlow({
      nodes: derived.databricksNodes,
      edges: derived.databricksEdges,
      side: "databricks",
      selectedKey: selectedObjectKey,
      isNodeMatched: derived.isNodeMatched,
      isNodeAmbiguous: derived.isNodeAmbiguous,
      extractionEdgePairs: derived.extractionEdgePairs,
      databricksEdgePairs: derived.databricksEdgePairs,
    });
    setTopNodes(top.flowNodes);
    setTopEdges(top.flowEdges);
    setBottomNodes(bottom.flowNodes);
    setBottomEdges(bottom.flowEdges);
  }, [
    derived,
    selectedObjectKey,
    buildFlow,
    setTopNodes,
    setTopEdges,
    setBottomNodes,
    setBottomEdges,
  ]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Card className="w-96">
          <CardContent className="p-6 text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-3 text-muted-foreground" />
            <div className="font-semibold">Loading comparison…</div>
            <div className="text-sm text-muted-foreground mt-1">
              Fetching Unity Catalog metadata for <span className="font-mono">{catalog}.{schema}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error || !data || !derived) {
    return (
      <div className="flex h-full items-center justify-center">
        <Card className="w-[520px] border-red-200">
          <CardContent className="p-6">
            <div className="font-semibold text-red-900">Could not load comparison</div>
            <div className="text-sm text-red-700 mt-2">{error || "Unknown error"}</div>
            <div className="flex gap-2 mt-4">
              <Button variant="outline" onClick={() => router.back()}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
              <Button onClick={loadCompare}>Try Again</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-6 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push(`/review-graph?session=${encodeURIComponent(sessionId)}`)}
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="font-bold truncate">Compare to Databricks</div>
                <Badge className="bg-primary text-primary-foreground">
                  <Database className="h-4 w-4 mr-2" />
                  {data.databricks.catalog}.{data.databricks.schema}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground truncate">
                Click a node in the top graph to focus that schema in both graphs.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs">
              Matching: Auto
            </Badge>
          </div>
        </div>
      </div>

      <div className="flex-1 relative">
        <Sheet open={detailsOpen} onOpenChange={setDetailsOpen}>
          <SheetContent side="right" className="p-0 sm:max-w-xl w-full">
            <SheetHeader className="border-b p-4">
              <SheetTitle>Object comparison</SheetTitle>
              <SheetDescription>Compare selected extraction object with Databricks Unity Catalog object.</SheetDescription>
            </SheetHeader>

            <div className="p-4 space-y-4 overflow-auto">
              {selectedTopNodeId ? (
                (() => {
                  const ex = derived.extractionById.get(selectedTopNodeId);
                  if (!ex) {
                    return <div className="text-sm text-muted-foreground">Selected extraction object not found.</div>;
                  }

                  const candidates = derived.findDatabricksMatchesForExtraction(ex);
                  const selectedDb =
                    (selectedDatabricksNodeId && derived.databricksById.get(selectedDatabricksNodeId)) ||
                    (candidates.length === 1 ? candidates[0] : null);

                  const renderCols = (cols: any[] | undefined) => {
                    if (!cols || cols.length === 0) return <div className="text-xs text-muted-foreground">No columns available.</div>;
                    return (
                      <div className="space-y-1">
                        {cols.slice(0, 200).map((c, idx) => {
                          const name = typeof c === "string" ? c : c?.name || c?.column_name || JSON.stringify(c);
                          const dtype = typeof c === "object" ? (c?.data_type || c?.type || "") : "";
                          const pk = typeof c === "object" ? (c?.is_primary_key ? " PK" : "") : "";
                          return (
                            <div key={idx} className="flex items-center justify-between gap-3 rounded border bg-card px-2 py-1">
                              <div className="font-mono text-xs truncate">{name}</div>
                              <div className="text-[11px] text-muted-foreground shrink-0 font-mono">
                                {dtype}
                                {pk}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  };

                  return (
                    <>
                      <div className="grid gap-4 md:grid-cols-2">
                        <Card>
                          <CardHeader className="pb-2">
                            <CardTitle className="text-sm">Extraction (top)</CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-3">
                            <div>
                              <div className="text-xs text-muted-foreground">Object</div>
                              <div className="font-mono text-sm font-semibold break-all">{ex.id}</div>
                              <div className="text-xs text-muted-foreground mt-1">Type: {ex.type}</div>
                            </div>
                            <div>
                              <div className="text-xs font-semibold text-muted-foreground mb-2">
                                Columns {Array.isArray(ex.columns) ? `(${ex.columns.length})` : ""}
                              </div>
                              {renderCols(ex.columns)}
                            </div>
                          </CardContent>
                        </Card>

                        <Card>
                          <CardHeader className="pb-2">
                            <CardTitle className="text-sm">Databricks (bottom)</CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-3">
                            <div>
                              <div className="text-xs text-muted-foreground">Match candidates</div>
                              {candidates.length === 0 ? (
                                <div className="text-sm font-semibold text-red-700 mt-1">No matching Databricks object found.</div>
                              ) : candidates.length === 1 ? (
                                <div className="text-sm font-semibold text-green-700 mt-1">1 match found.</div>
                              ) : (
                                <div className="text-sm font-semibold text-purple-700 mt-1">
                                  {candidates.length} matches found (pick one)
                                </div>
                              )}
                              {candidates.length > 1 && (
                                <select
                                  value={selectedDatabricksNodeId || ""}
                                  onChange={(e) => setSelectedDatabricksNodeId(e.target.value || null)}
                                  className="w-full mt-2 px-2 py-1 border rounded-md text-sm bg-background"
                                >
                                  <option value="">Select a Databricks object…</option>
                                  {candidates.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.id}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>

                            {selectedDb && (
                              <>
                                <div>
                                  <div className="text-xs text-muted-foreground">Object</div>
                                  <div className="font-mono text-sm font-semibold break-all">{selectedDb.id}</div>
                                  <div className="text-xs text-muted-foreground mt-1">Type: {selectedDb.type}</div>
                                </div>
                                <div>
                                  <div className="text-xs font-semibold text-muted-foreground mb-2">
                                    Columns {Array.isArray(selectedDb.columns) ? `(${selectedDb.columns.length})` : ""}
                                  </div>
                                  {renderCols(selectedDb.columns)}
                                </div>
                              </>
                            )}
                          </CardContent>
                        </Card>
                      </div>

                      <Card className="bg-muted/20">
                        <CardContent className="p-3 text-xs text-muted-foreground">
                          Tip: This compare uses the current <span className="font-semibold">Matching</span> mode (
                          {derived.effectiveMatchMode === "name_only" ? "name-only" : "schema + name"}). If the match is wrong,
                          switch matching mode or pick a different candidate.
                        </CardContent>
                      </Card>
                    </>
                  );
                })()
              ) : (
                <div className="text-sm text-muted-foreground">Click an object in the top graph to compare its columns.</div>
              )}
            </div>
          </SheetContent>
        </Sheet>

        {/* Small overlay for migrated/left so graphs get space */}
        <div className="absolute right-4 top-4 z-20 pointer-events-none">
          <Card className="shadow-lg">
            <CardContent className="p-3 space-y-1">
              <div className="text-xs text-muted-foreground">Objects</div>
              <div className="text-sm font-semibold">
                <span className="text-green-700">{derived.stats.matchedObjects}</span> migrated •{" "}
                <span className="text-amber-700">{derived.stats.remainingObjects}</span> left
              </div>
              <div className="text-[11px] text-muted-foreground">
                Mode: <span className="font-semibold">{derived.effectiveMatchMode === "name_only" ? "name-only" : "schema+name"}</span>{" "}
                {derived.effectiveMatchMode === "schema_name" ? (
                  <>
                    • exact matches: <span className="font-semibold">{derived.stats.exactMatchedObjects}</span>
                  </>
                ) : (
                  <>
                    • name matches: <span className="font-semibold">{derived.stats.nameMatchedObjects}</span>
                  </>
                )}
              </div>
              <div className="text-xs text-muted-foreground mt-2">Relationships</div>
              <div className="text-sm font-semibold">
                <span className="text-green-700">{derived.stats.matchedEdges}</span> migrated •{" "}
                <span className="text-amber-700">{derived.stats.remainingEdges}</span> left
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex h-full flex-col">
          {/* Top graph */}
          <div className="flex-1 border-b">
            <div className="h-full">
              <div className="px-4 py-2 border-b bg-blue-50 flex items-center justify-between">
                <div className="font-semibold text-sm text-blue-900">Top: Objects in Current Extraction</div>
                <div className="flex items-center gap-2 text-xs">
                  <Badge variant="outline" className="border-green-700 text-green-800">
                    MATCH (green) = exists in Databricks
                  </Badge>
                  <Badge variant="outline" className="border-purple-700 text-purple-800">
                    AMBIG (purple dashed) = name match not unique
                  </Badge>
                  <Badge variant="outline" className="border-red-700 text-red-800">
                    MISSING (red) = not in Databricks
                  </Badge>
                </div>
              </div>
              <div className="h-[calc(100%-41px)] bg-slate-50">
                <ReactFlow
                  nodes={topNodes}
                  edges={topEdges}
                  onNodesChange={onTopNodesChange}
                  onEdgesChange={onTopEdgesChange}
                  onNodeClick={(_e, node) => {
                    const n = norm(node.id);
                    setSelectedObjectKey(n.key);
                    setSelectedTopNodeId(node.id);
                    setSelectedDatabricksNodeId(null);
                    setDetailsOpen(true);
                  }}
                  fitView
                  attributionPosition="bottom-right"
                >
                  <Controls />
                  <Background />
                </ReactFlow>
              </div>
            </div>
          </div>

          {/* Bottom graph */}
          <div className="flex-1">
            <div className="h-full">
              <div className="px-4 py-2 border-b bg-orange-50 flex items-center justify-between">
                <div className="font-semibold text-sm text-orange-900">Bottom: Objects Existing in Databricks</div>
                <div className="flex items-center gap-2 text-xs">
                  <Badge variant="outline" className="border-green-700 text-green-800">
                    MATCH (green) = exists in extraction
                  </Badge>
                  <Badge variant="outline" className="border-purple-700 text-purple-800">
                    AMBIG (purple dashed) = name match not unique
                  </Badge>
                  <Badge variant="outline" className="border-slate-700 text-slate-800">
                    EXTRA (dark gray) = only in Databricks
                  </Badge>
                </div>
              </div>
              <div className="h-[calc(100%-41px)] bg-slate-50">
                <ReactFlow
                  nodes={bottomNodes}
                  edges={bottomEdges}
                  onNodesChange={onBottomNodesChange}
                  onEdgesChange={onBottomEdgesChange}
                  fitView
                  attributionPosition="bottom-right"
                >
                  <Controls />
                  <Background />
                </ReactFlow>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CompareDatabricksPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <CompareDatabricksPageContent />
    </Suspense>
  );
}

