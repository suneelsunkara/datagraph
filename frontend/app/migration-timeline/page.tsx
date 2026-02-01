"use client";

export const dynamic = 'force-dynamic';

import { useState, useEffect, useMemo, useRef, Suspense, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Download, 
  ZoomIn, 
  ZoomOut, 
  Filter,
  Calendar,
  Maximize2,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  Loader2
} from "lucide-react";
import { getApiUrl } from "@/lib/api-config";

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
}

interface DependencyEdge {
  from: string;
  to: string;
  type: string;
  confidence?: number;
}

interface RiskProfile {
  score: number;
  level: "low" | "medium" | "high" | "critical";
  dependencyCount: number;
  dependentCount: number;
}

interface TimelineObject {
  id: string;
  type: string;
  phase: number;
  risk: RiskProfile;
  confidence: number;
  startDay: number;
  duration: number;
  dependencies: string[];
}

function MigrationTimelinePageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sessionId = searchParams.get("session");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const [loading, setLoading] = useState(true);
  const [nodes, setNodes] = useState<DependencyNode[]>([]);
  const [edges, setEdges] = useState<DependencyEdge[]>([]);
  const [zoom, setZoom] = useState(1);
  const [groupBy, setGroupBy] = useState<"phase" | "type" | "risk">("phase");
  const [filterRisk, setFilterRisk] = useState<string[]>(["low", "medium", "high", "critical"]);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(getApiUrl(`api/extraction-session/${sessionId}`));
      if (!response.ok) throw new Error("Failed to load data");
      
      const session = await response.json();
      const result = session.result || {};
      const details = result.details || {};
      
      setNodes(details.nodes || []);
      setEdges(details.edges || []);
    } catch (err) {
      console.error("Failed to load data:", err);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (sessionId) {
      loadData();
    }
  }, [sessionId, loadData]);

  const calculateRiskProfile = (node: DependencyNode): RiskProfile => {
    const confidence = node.confidence || 1.0;
    const dependencies = edges.filter(e => e.from === node.id);
    const dependents = edges.filter(e => e.to === node.id);
    
    let complexity = 0;
    if (node.columns) complexity += node.columns.length * 2;
    if (node.parameters) complexity += node.parameters.length * 3;
    
    let riskScore = 0;
    if (confidence < 0.70) riskScore += 30;
    else if (confidence < 0.85) riskScore += 20;
    else if (confidence < 0.95) riskScore += 10;
    
    if (dependencies.length > 10) riskScore += 25;
    else if (dependencies.length > 5) riskScore += 15;
    else if (dependencies.length > 2) riskScore += 8;
    
    if (dependents.length > 10) riskScore += 25;
    else if (dependents.length > 5) riskScore += 15;
    else if (dependents.length > 2) riskScore += 8;
    
    if (complexity > 50) riskScore += 20;
    else if (complexity > 20) riskScore += 10;
    
    let level: "low" | "medium" | "high" | "critical";
    if (riskScore >= 70) level = "critical";
    else if (riskScore >= 45) level = "high";
    else if (riskScore >= 25) level = "medium";
    else level = "low";
    
    return {
      score: Math.min(100, riskScore),
      level,
      dependencyCount: dependencies.length,
      dependentCount: dependents.length,
    };
  };

  const timelineObjects: TimelineObject[] = useMemo(() => {
    const nodesWithRisk = nodes.map(node => ({
      ...node,
      risk: calculateRiskProfile(node),
    }));

    // Sort by dependencies to determine phase
    const sortedNodes = [...nodesWithRisk].sort((a, b) => {
      if (a.risk.dependencyCount !== b.risk.dependencyCount) 
        return a.risk.dependencyCount - b.risk.dependencyCount;
      if (a.risk.dependentCount !== b.risk.dependentCount)
        return a.risk.dependentCount - b.risk.dependentCount;
      return a.risk.score - b.risk.score;
    });

    // Assign phases
    const objectsPerPhase = Math.ceil(sortedNodes.length / 4);
    let currentDay = 0;
    
    return sortedNodes.map((node, index) => {
      const phase = Math.min(4, Math.floor(index / objectsPerPhase) + 1);
      
      // Calculate duration based on risk and complexity
      let duration = 2; // base days
      if (node.risk.level === "critical") duration = 5;
      else if (node.risk.level === "high") duration = 4;
      else if (node.risk.level === "medium") duration = 3;
      
      // Get dependencies
      const deps = edges
        .filter(e => e.from === node.id)
        .map(e => e.to);
      
      // Calculate start day based on phase
      const startDay = (phase - 1) * 14; // Each phase starts 14 days apart
      
      return {
        id: node.id,
        type: node.type,
        phase,
        risk: node.risk,
        confidence: node.confidence || 1.0,
        startDay,
        duration,
        dependencies: deps,
      };
    });
  }, [nodes, edges]);

  const groupedObjects = useMemo(() => {
    const groups: Map<string, TimelineObject[]> = new Map();
    
    timelineObjects.forEach(obj => {
      let key: string;
      if (groupBy === "phase") {
        key = `Phase ${obj.phase}`;
      } else if (groupBy === "type") {
        key = obj.type.toUpperCase();
      } else {
        key = obj.risk.level.toUpperCase();
      }
      
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(obj);
    });
    
    return groups;
  }, [timelineObjects, groupBy]);

  const toggleGroup = (groupName: string) => {
    const newExpanded = new Set(expandedGroups);
    if (newExpanded.has(groupName)) {
      newExpanded.delete(groupName);
    } else {
      newExpanded.add(groupName);
    }
    setExpandedGroups(newExpanded);
  };

  const getRiskColor = (level: string): string => {
    const colors = {
      critical: "#ef4444",
      high: "#f97316",
      medium: "#eab308",
      low: "#22c55e",
    };
    return colors[level as keyof typeof colors] || "#94a3b8";
  };

  const getPhaseColor = (phase: number): string => {
    const colors = ["#3b82f6", "#8b5cf6", "#ec4899", "#f43f5e"];
    return colors[phase - 1] || "#94a3b8";
  };

  const getTypeColor = (type: string): string => {
    const colors: Record<string, string> = {
      table: "#3b82f6",
      view: "#10b981",
      cte: "#8b5cf6",
      function: "#f59e0b",
      procedure: "#ec4899",
      trigger: "#ef4444",
    };
    return colors[type] || "#94a3b8";
  };

  const maxDays = useMemo(() => {
    return Math.max(...timelineObjects.map(obj => obj.startDay + obj.duration), 60);
  }, [timelineObjects]);

  const handleExportImage = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `migration-timeline-${sessionId}.png`;
    link.href = canvasRef.current.toDataURL();
    link.click();
  };

  const filteredObjects = useMemo(() => {
    return timelineObjects.filter(obj => filterRisk.includes(obj.risk.level));
  }, [timelineObjects, filterRisk]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Card className="w-96">
          <CardContent className="p-6 text-center">
            <div className="mb-4 text-4xl">📊</div>
            <h2 className="text-lg font-semibold mb-2">Loading Timeline</h2>
            <p className="text-sm text-muted-foreground">
              Building migration timeline...
            </p>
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
            <Button onClick={() => router.push("/upload")}>Go to Upload</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-gray-50">
      <div className="border-b bg-white">
        <div className="px-6 py-4">
          <div className="flex items-center gap-3 mb-2">
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => router.push(`/review-graph?session=${sessionId}`)}
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Graph
            </Button>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Migration Timeline</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Visual Gantt chart for {timelineObjects.length} objects across 4 migration phases
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="border-b bg-white px-6 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Group By */}
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-gray-700">Group by:</span>
              <div className="flex rounded-lg border overflow-hidden">
                {["phase", "type", "risk"].map((option) => (
                  <button
                    key={option}
                    onClick={() => {
                      setGroupBy(option as any);
                      setExpandedGroups(new Set());
                    }}
                    className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                      groupBy === option
                        ? "bg-blue-600 text-white"
                        : "bg-white text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {option.charAt(0).toUpperCase() + option.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* Risk Filter */}
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-gray-700">Risk:</span>
              <div className="flex gap-1">
                {["low", "medium", "high", "critical"].map((risk) => (
                  <button
                    key={risk}
                    onClick={() => {
                      if (filterRisk.includes(risk)) {
                        setFilterRisk(filterRisk.filter(r => r !== risk));
                      } else {
                        setFilterRisk([...filterRisk, risk]);
                      }
                    }}
                    className={`px-2 py-1 rounded text-xs font-medium transition-all ${
                      filterRisk.includes(risk)
                        ? "opacity-100 scale-100"
                        : "opacity-30 scale-95"
                    }`}
                    style={{
                      backgroundColor: getRiskColor(risk),
                      color: "white",
                    }}
                  >
                    {risk}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setZoom(Math.max(0.5, zoom - 0.1))}
            >
              <ZoomOut className="h-4 w-4" />
            </Button>
            <span className="text-sm font-mono w-12 text-center">{Math.round(zoom * 100)}%</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setZoom(Math.min(2, zoom + 0.1))}
            >
              <ZoomIn className="h-4 w-4" />
            </Button>
            <div className="w-px h-6 bg-gray-300 mx-2" />
            <Button variant="outline" size="sm" onClick={handleExportImage}>
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>
          </div>
        </div>
      </div>

      {/* Timeline Content */}
      <div className="flex-1 overflow-auto">
        <div className="p-6">
          <Card>
            <CardContent className="p-0">
              {/* Timeline Header */}
              <div className="sticky top-0 z-10 bg-white border-b">
                <div className="flex">
                  {/* Left Column Header */}
                  <div className="w-64 border-r bg-gray-50 p-3">
                    <div className="font-semibold text-sm text-gray-700">Object</div>
                  </div>
                  
                  {/* Timeline Header */}
                  <div className="flex-1 overflow-x-auto">
                    <div
                      className="flex"
                      style={{
                        width: `${maxDays * 40 * zoom}px`,
                      }}
                    >
                      {/* Phase Headers */}
                      {[1, 2, 3, 4].map((phase) => (
                        <div
                          key={phase}
                          className="border-r"
                          style={{
                            width: `${14 * 40 * zoom}px`,
                            backgroundColor: `${getPhaseColor(phase)}10`,
                          }}
                        >
                          <div className="p-3 text-center">
                            <div className="font-bold text-sm" style={{ color: getPhaseColor(phase) }}>
                              Phase {phase}
                            </div>
                            <div className="text-xs text-gray-500 mt-0.5">
                              Days {(phase - 1) * 14 + 1}-{phase * 14}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Timeline Body */}
              <div className="relative">
                {Array.from(groupedObjects.entries()).map(([groupName, objects]) => {
                  const isExpanded = expandedGroups.has(groupName);
                  
                  return (
                    <div key={groupName} className="border-b">
                      {/* Group Header */}
                      <div
                        className="flex items-center bg-gray-50 border-b cursor-pointer hover:bg-gray-100 transition-colors"
                        onClick={() => toggleGroup(groupName)}
                      >
                        <div className="w-64 border-r p-3 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
                            <span className="font-bold text-sm">{groupName}</span>
                            <Badge variant="secondary" className="text-xs">
                              {objects.length}
                            </Badge>
                          </div>
                        </div>
                        <div className="flex-1 p-3">
                          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-500"
                              style={{
                                width: `${(objects.filter(o => filterRisk.includes(o.risk.level)).length / objects.length) * 100}%`
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Group Objects */}
                      {isExpanded && objects
                        .filter(obj => filterRisk.includes(obj.risk.level))
                        .map((obj, idx) => (
                        <div key={obj.id} className="flex hover:bg-blue-50/50 transition-colors">
                          {/* Object Info */}
                          <div className="w-64 border-r p-2 flex items-center gap-2">
                            <div className="flex-shrink-0">
                              {obj.risk.level === "critical" || obj.risk.level === "high" ? (
                                <AlertTriangle className="h-4 w-4" style={{ color: getRiskColor(obj.risk.level) }} />
                              ) : (
                                <CheckCircle2 className="h-4 w-4" style={{ color: getRiskColor(obj.risk.level) }} />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-mono font-semibold truncate">
                                {obj.id.split('.').pop()}
                              </div>
                              <div className="text-xs text-gray-500">
                                {obj.type} • {obj.risk.dependencyCount}→{obj.risk.dependentCount}
                              </div>
                            </div>
                          </div>

                          {/* Timeline Bar */}
                          <div className="flex-1 relative">
                            <div
                              className="absolute top-0 left-0 h-full"
                              style={{
                                width: `${maxDays * 40 * zoom}px`,
                              }}
                            >
                              {/* Phase Backgrounds */}
                              {[1, 2, 3, 4].map((phase) => (
                                <div
                                  key={phase}
                                  className="absolute top-0 h-full border-r border-gray-100"
                                  style={{
                                    left: `${(phase - 1) * 14 * 40 * zoom}px`,
                                    width: `${14 * 40 * zoom}px`,
                                    backgroundColor: phase === obj.phase ? `${getPhaseColor(phase)}05` : 'transparent',
                                  }}
                                />
                              ))}

                              {/* Object Timeline Bar */}
                              <div
                                className="absolute top-1/2 -translate-y-1/2 rounded shadow-sm hover:shadow-md transition-all cursor-pointer group"
                                style={{
                                  left: `${obj.startDay * 40 * zoom}px`,
                                  width: `${obj.duration * 40 * zoom}px`,
                                  height: '32px',
                                  backgroundColor: getRiskColor(obj.risk.level),
                                  border: `2px solid ${getRiskColor(obj.risk.level)}`,
                                }}
                              >
                                <div className="h-full flex items-center justify-between px-2 text-white">
                                  <span className="text-xs font-semibold truncate">
                                    {obj.duration}d
                                  </span>
                                  <span className="text-xs opacity-75">
                                    {Math.round(obj.confidence * 100)}%
                                  </span>
                                </div>
                                
                                {/* Tooltip */}
                                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 hidden group-hover:block z-50">
                                  <div className="bg-gray-900 text-white text-xs rounded py-2 px-3 shadow-lg whitespace-nowrap">
                                    <div className="font-semibold mb-1">{obj.id}</div>
                                    <div>Type: {obj.type}</div>
                                    <div>Duration: {obj.duration} days</div>
                                    <div>Confidence: {Math.round(obj.confidence * 100)}%</div>
                                    <div>Dependencies: {obj.risk.dependencyCount}</div>
                                    <div>Used by: {obj.risk.dependentCount}</div>
                                  </div>
                                </div>
                              </div>

                              {/* Dependency Lines */}
                              {obj.dependencies.map((depId) => {
                                const depObj = timelineObjects.find(o => o.id === depId);
                                if (!depObj || !filterRisk.includes(depObj.risk.level)) return null;
                                
                                const startX = (obj.startDay + obj.duration) * 40 * zoom;
                                const startY = 20;
                                const endX = depObj.startDay * 40 * zoom;
                                const endY = 20;
                                
                                // Only draw if dependency is visible
                                return (
                                  <svg
                                    key={depId}
                                    className="absolute top-0 left-0 pointer-events-none"
                                    style={{
                                      width: `${maxDays * 40 * zoom}px`,
                                      height: '100%',
                                    }}
                                  >
                                    <defs>
                                      <marker
                                        id={`arrow-${obj.id}-${depId}`}
                                        markerWidth="6"
                                        markerHeight="6"
                                        refX="5"
                                        refY="3"
                                        orient="auto"
                                      >
                                        <polygon
                                          points="0 0, 6 3, 0 6"
                                          fill="#94a3b8"
                                          opacity="0.5"
                                        />
                                      </marker>
                                    </defs>
                                    <path
                                      d={`M ${startX} ${startY} L ${endX} ${endY}`}
                                      stroke="#94a3b8"
                                      strokeWidth="1.5"
                                      strokeDasharray="4 4"
                                      opacity="0.3"
                                      markerEnd={`url(#arrow-${obj.id}-${depId})`}
                                    />
                                  </svg>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Legend */}
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="text-sm">Legend</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-6">
              <div>
                <div className="text-xs font-semibold text-gray-700 mb-2">Risk Levels</div>
                <div className="flex gap-2">
                  {["low", "medium", "high", "critical"].map((risk) => (
                    <div key={risk} className="flex items-center gap-1.5">
                      <div
                        className="w-6 h-6 rounded"
                        style={{ backgroundColor: getRiskColor(risk) }}
                      />
                      <span className="text-xs capitalize">{risk}</span>
                    </div>
                  ))}
                </div>
              </div>
              
              <div>
                <div className="text-xs font-semibold text-gray-700 mb-2">Timeline</div>
                <div className="text-xs text-gray-600 space-y-1">
                  <div>• Bar length = migration duration</div>
                  <div>• Dashed lines = dependencies</div>
                  <div>• Hover for details</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function MigrationTimelinePage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    }>
      <MigrationTimelinePageContent />
    </Suspense>
  );
}
