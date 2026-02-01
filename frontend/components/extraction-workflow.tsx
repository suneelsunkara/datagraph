"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  FileText, 
  Cpu, 
  Network, 
  CheckCircle2, 
  AlertTriangle,
  ArrowRight,
  FileCode,
  Database,
  GitBranch,
  Table2,
  Eye,
  FunctionSquare,
  Zap,
  Link,
  XCircle,
  RefreshCw,
  AlertCircle
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ExtractedNode {
  id: string;
  type: string;
  source_file?: string;
  confidence?: number;
  parent_object?: string;
}

interface ExtractedEdge {
  from: string;
  to: string;
  type: string;
  confidence?: number;
}

interface ExtractionData {
  nodes: ExtractedNode[];
  edges: ExtractedEdge[];
  confidence: number;
  metadata?: any;
}

interface ExpectedObjects {
  procedures: string[];
  functions: string[];
  tables: string[];
  views: string[];
  total: number;
}

interface WorkflowStep {
  id: string;
  label: string;
  status: "pending" | "processing" | "completed" | "error";
  icon: any;
  details?: string;
  timestamp?: string;
}

interface ExtractionWorkflowProps {
  sessionId: string;
  sourceType: string;
  uploadedFiles?: { name: string; size: number }[];
  extractionData?: ExtractionData;
  expectedObjects?: ExpectedObjects;
  modelName?: string;
  isExtracting?: boolean;
}

export function ExtractionWorkflow({
  sessionId,
  sourceType,
  uploadedFiles = [],
  extractionData,
  expectedObjects,
  modelName,
  isExtracting = false,
}: ExtractionWorkflowProps) {
  
  // Analyze for suspicious patterns - objects with missing dependencies
  const getSuspiciousPatterns = () => {
    if (!extractionData) return null;
    
    const { nodes, edges } = extractionData;
    
    // Count incoming and outgoing edges for each object
    const incomingCount = new Map<string, number>();
    const outgoingCount = new Map<string, number>();
    
    // Create node lookup map
    const nodeMap = new Map<string, ExtractedNode>();
    nodes.forEach(node => {
      nodeMap.set(node.id, node);
      incomingCount.set(node.id, 0);
      outgoingCount.set(node.id, 0);
    });
    
    // Count edges and build adjacency list for cycle detection
    const adjacencyList = new Map<string, string[]>();
    nodes.forEach(node => adjacencyList.set(node.id, []));
    
    edges.forEach(edge => {
      outgoingCount.set(edge.from, (outgoingCount.get(edge.from) || 0) + 1);
      incomingCount.set(edge.to, (incomingCount.get(edge.to) || 0) + 1);
      adjacencyList.get(edge.from)?.push(edge.to);
    });
    
    // Find suspicious patterns
    const isolatedProcedures: ExtractedNode[] = [];
    const isolatedFunctions: ExtractedNode[] = [];
    const unusedTables: ExtractedNode[] = [];
    const isolatedViews: ExtractedNode[] = [];
    const unusedTypes: ExtractedNode[] = [];
    const functionToProcedure: Array<{from: string, to: string}> = [];
    
    nodes.forEach(node => {
      const type = node.type.toLowerCase();
      const incoming = incomingCount.get(node.id) || 0;
      const outgoing = outgoingCount.get(node.id) || 0;
      
      // Procedures/Functions with no outgoing edges AND no incoming edges = truly isolated/unused
      // If they have incoming edges, they ARE being used (even if they don't reference tables)
      if ((type.includes('procedure') || type.includes('function')) && outgoing === 0 && incoming === 0) {
        if (type.includes('procedure')) {
          isolatedProcedures.push(node);
        } else {
          isolatedFunctions.push(node);
        }
      }
      
      // Tables with no incoming edges (nothing uses them) = suspicious
      if (type.includes('table') && !type.includes('materialized') && incoming === 0) {
        unusedTables.push(node);
      }
      
      // Views with no edges at all = suspicious
      if (type.includes('view') && incoming === 0 && outgoing === 0) {
        isolatedViews.push(node);
      }
      
      // User-defined types with no incoming edges (nothing uses them) = suspicious
      if ((type.includes('type') || type.includes('udt') || type.includes('enum')) && incoming === 0) {
        unusedTypes.push(node);
      }
    });
    
    // Check for function→procedure dependencies (unusual pattern)
    edges.forEach(edge => {
      const fromNode = nodeMap.get(edge.from);
      const toNode = nodeMap.get(edge.to);
      if (fromNode && toNode) {
        const fromType = fromNode.type.toLowerCase();
        const toType = toNode.type.toLowerCase();
        // Function calling a procedure is unusual
        if (fromType.includes('function') && toType.includes('procedure')) {
          functionToProcedure.push({ from: edge.from, to: edge.to });
        }
      }
    });
    
    // Detect circular dependencies using DFS
    const circularDependencies: Array<string[]> = [];
    const visited = new Set<string>();
    const recursionStack = new Set<string>();
    const currentPath: string[] = [];
    
    const detectCycle = (nodeId: string): boolean => {
      visited.add(nodeId);
      recursionStack.add(nodeId);
      currentPath.push(nodeId);
      
      const neighbors = adjacencyList.get(nodeId) || [];
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          if (detectCycle(neighbor)) {
            return true;
          }
        } else if (recursionStack.has(neighbor)) {
          // Found a cycle - extract the cycle from currentPath
          const cycleStart = currentPath.indexOf(neighbor);
          const cycle = currentPath.slice(cycleStart);
          cycle.push(neighbor); // Complete the cycle
          
          // Check if this cycle is already recorded (avoid duplicates)
          const cycleKey = cycle.slice(0, -1).sort().join('→');
          const isDuplicate = circularDependencies.some(existingCycle => {
            const existingKey = existingCycle.slice(0, -1).sort().join('→');
            return existingKey === cycleKey;
          });
          
          if (!isDuplicate && cycle.length > 1) {
            circularDependencies.push([...cycle]);
          }
          return true;
        }
      }
      
      currentPath.pop();
      recursionStack.delete(nodeId);
      return false;
    };
    
    // Run cycle detection for all nodes
    nodes.forEach(node => {
      if (!visited.has(node.id)) {
        detectCycle(node.id);
      }
    });
    
    const total = isolatedProcedures.length + isolatedFunctions.length + 
                  unusedTables.length + isolatedViews.length + unusedTypes.length +
                  functionToProcedure.length + circularDependencies.length;
    
    return {
      isolatedProcedures,
      isolatedFunctions,
      unusedTables,
      isolatedViews,
      unusedTypes,
      functionToProcedure,
      circularDependencies,
      total
    };
  };
  
  const suspiciousPatterns = getSuspiciousPatterns();
  
  // Calculate workflow steps
  const steps: WorkflowStep[] = [
    {
      id: "upload",
      label: "Files Uploaded",
      status: uploadedFiles.length > 0 ? "completed" : "pending",
      icon: FileText,
      details: uploadedFiles.length > 0 
        ? `${uploadedFiles.length} file(s) • ${uploadedFiles.reduce((sum, f) => sum + f.size, 0).toLocaleString()} chars`
        : "Waiting for file upload",
    },
    {
      id: "prepare",
      label: "Source Preparation",
      status: uploadedFiles.length > 0 ? "completed" : "pending",
      icon: FileCode,
      details: uploadedFiles.length > 0 
        ? `Parsed ${sourceType} source files`
        : "Preparing source content",
    },
    {
      id: "extract",
      label: "AI Model Extraction",
      status: isExtracting ? "processing" : (extractionData ? "completed" : "pending"),
      icon: Cpu,
      details: isExtracting 
        ? `Analyzing with ${modelName || "AI model"}...`
        : extractionData 
        ? `Completed using ${modelName}${extractionData.metadata?.strategy === 'hierarchical' ? ' (Hierarchical)' : ''}`
        : "Ready to extract dependencies",
    },
    {
      id: "parse",
      label: "Parse Results",
      status: extractionData ? "completed" : "pending",
      icon: Network,
      details: extractionData 
        ? `${extractionData.nodes.length} objects, ${extractionData.edges.length} dependencies`
        : "Awaiting extraction",
    },
    {
      id: "validate",
      label: "Validation & Analysis",
      status: extractionData && suspiciousPatterns ? "completed" : "pending",
      icon: CheckCircle2,
      details: extractionData && suspiciousPatterns
        ? `${suspiciousPatterns.total > 0 ? 'Found' : 'No'} suspicious patterns`
        : "Pending validation",
    },
  ];
  
  // Get icon for object type
  const getObjectIcon = (type: string) => {
    const lowerType = type.toLowerCase();
    if (lowerType.includes('table')) return <Database className="h-3 w-3" />;
    if (lowerType.includes('view')) return <Eye className="h-3 w-3" />;
    if (lowerType.includes('function')) return <FunctionSquare className="h-3 w-3" />;
    if (lowerType.includes('procedure')) return <Zap className="h-3 w-3" />;
    if (lowerType.includes('cte')) return <GitBranch className="h-3 w-3" />;
    return <Table2 className="h-3 w-3" />;
  };
  
  return (
    <div className="space-y-6">
      {/* Hierarchical Extraction Info */}
      {extractionData?.metadata?.strategy === 'hierarchical' && (
        <Card className="border-blue-200 bg-blue-50">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <Cpu className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-semibold text-blue-900 mb-1">
                  🔄 Hierarchical Extraction Used
                </h3>
                <p className="text-sm text-blue-800 mb-2">
                  The model hit token limits, so we automatically switched to hierarchical extraction 
                  (multi-pass analysis) for complete results.
                </p>
                {extractionData.metadata.chunks_processed && (
                  <div className="text-xs text-blue-700">
                    ✅ Processed {extractionData.metadata.chunks_processed} chunks in {extractionData.metadata.passes || 3} passes
                  </div>
                )}
                <div className="mt-2 text-xs text-blue-600 font-medium">
                  💡 This ensures all dependencies are extracted even for large/complex schemas
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
      
      {/* Horizontal Workflow Steps */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Extraction Workflow</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-4">
            {steps.map((step, index) => (
              <div key={step.id} className="flex items-center flex-1">
                {/* Step */}
                <div className="flex flex-col items-center flex-1">
                  <div
                    className={cn(
                      "flex h-12 w-12 items-center justify-center rounded-full border-2 mb-2",
                      step.status === "completed" && "border-green-500 bg-green-50",
                      step.status === "processing" && "border-blue-500 bg-blue-50 animate-pulse",
                      step.status === "error" && "border-red-500 bg-red-50",
                      step.status === "pending" && "border-gray-300 bg-gray-50"
                    )}
                  >
                    <step.icon
                      className={cn(
                        "h-6 w-6",
                        step.status === "completed" && "text-green-600",
                        step.status === "processing" && "text-blue-600",
                        step.status === "error" && "text-red-600",
                        step.status === "pending" && "text-gray-400"
                      )}
                    />
                  </div>
                  <h4 className="font-semibold text-sm text-center mb-1">{step.label}</h4>
                  <p className="text-xs text-muted-foreground text-center">{step.details}</p>
                </div>
                
                {/* Connector Arrow */}
                {index < steps.length - 1 && (
                  <ArrowRight
                    className={cn(
                      "h-5 w-5 flex-shrink-0 mx-2",
                      step.status === "completed" ? "text-green-400" : "text-gray-300"
                    )}
                  />
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      
      {/* Suspicious Patterns - Objects with Missing Dependencies */}
      {extractionData && suspiciousPatterns && (
        <>
          {suspiciousPatterns.total > 0 ? (
            <Card className="border-amber-200 bg-amber-50">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  Suspicious Patterns Detected ({suspiciousPatterns.total})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="rounded-lg bg-white border border-amber-200 p-4 mb-4">
                  <p className="text-sm text-amber-900 font-medium mb-2">
                    ⚠️ The following objects have suspicious dependency patterns suggesting the AI may have missed relationships:
                  </p>
                  <p className="text-xs text-amber-800">
                    These patterns indicate potentially missing dependencies. For example, procedures that reference no tables, 
                    or tables that nothing uses. Review these manually or try a different AI model.
                  </p>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {suspiciousPatterns.isolatedProcedures.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-amber-200">
                        <Zap className="h-4 w-4 text-amber-600" />
                        <span className="font-semibold text-amber-900">
                          Isolated Procedures ({suspiciousPatterns.isolatedProcedures.length})
                        </span>
                      </div>
                      <p className="text-xs text-amber-700 mb-2">Procedures with no dependencies at all (not called by anything, don't reference anything)</p>
                      <div className="space-y-1 max-h-48 overflow-auto">
                        {suspiciousPatterns.isolatedProcedures.map((proc, idx) => (
                          <div key={proc.id || `isolated-proc-${idx}`} className="text-sm font-mono text-amber-800 bg-white rounded px-2 py-1 border border-amber-100 flex items-center justify-between">
                            <span>{proc.id}</span>
                            <span className="text-xs text-amber-600">0 deps</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {suspiciousPatterns.isolatedFunctions.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-amber-200">
                        <FunctionSquare className="h-4 w-4 text-amber-600" />
                        <span className="font-semibold text-amber-900">
                          Isolated Functions ({suspiciousPatterns.isolatedFunctions.length})
                        </span>
                      </div>
                      <p className="text-xs text-amber-700 mb-2">Functions with no dependencies at all (not called by anything, don't reference anything)</p>
                      <div className="space-y-1 max-h-48 overflow-auto">
                        {suspiciousPatterns.isolatedFunctions.map((func, idx) => (
                          <div key={func.id || `isolated-func-${idx}`} className="text-sm font-mono text-amber-800 bg-white rounded px-2 py-1 border border-amber-100 flex items-center justify-between">
                            <span>{func.id}</span>
                            <span className="text-xs text-amber-600">0 deps</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {suspiciousPatterns.unusedTables.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-amber-200">
                        <Database className="h-4 w-4 text-amber-600" />
                        <span className="font-semibold text-amber-900">
                          Unused Tables ({suspiciousPatterns.unusedTables.length})
                        </span>
                      </div>
                      <p className="text-xs text-amber-700 mb-2">Tables with no incoming dependencies (nothing reads from them)</p>
                      <div className="space-y-1 max-h-48 overflow-auto">
                        {suspiciousPatterns.unusedTables.map((table, idx) => (
                          <div key={table.id || `unused-table-${idx}`} className="text-sm font-mono text-amber-800 bg-white rounded px-2 py-1 border border-amber-100 flex items-center justify-between">
                            <span>{table.id}</span>
                            <span className="text-xs text-amber-600">0 users</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {suspiciousPatterns.isolatedViews.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-amber-200">
                        <Eye className="h-4 w-4 text-amber-600" />
                        <span className="font-semibold text-amber-900">
                          Isolated Views ({suspiciousPatterns.isolatedViews.length})
                        </span>
                      </div>
                      <p className="text-xs text-amber-700 mb-2">Views with no dependencies (neither source nor used by anything)</p>
                      <div className="space-y-1 max-h-48 overflow-auto">
                        {suspiciousPatterns.isolatedViews.map((view, idx) => (
                          <div key={view.id || `isolated-view-${idx}`} className="text-sm font-mono text-amber-800 bg-white rounded px-2 py-1 border border-amber-100 flex items-center justify-between">
                            <span>{view.id}</span>
                            <span className="text-xs text-amber-600">0 deps</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {suspiciousPatterns.unusedTypes.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-amber-200">
                        <FileCode className="h-4 w-4 text-amber-600" />
                        <span className="font-semibold text-amber-900">
                          Unused Types ({suspiciousPatterns.unusedTypes.length})
                        </span>
                      </div>
                      <p className="text-xs text-amber-700 mb-2">User-defined types with no usage (no tables/columns use them)</p>
                      <div className="space-y-1 max-h-48 overflow-auto">
                        {suspiciousPatterns.unusedTypes.map((type, idx) => (
                          <div key={type.id || `unused-type-${idx}`} className="text-sm font-mono text-amber-800 bg-white rounded px-2 py-1 border border-amber-100 flex items-center justify-between">
                            <span>{type.id}</span>
                            <span className="text-xs text-amber-600">0 usage</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {suspiciousPatterns.functionToProcedure.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-amber-200">
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                        <span className="font-semibold text-amber-900">
                          Function→Procedure Dependencies ({suspiciousPatterns.functionToProcedure.length})
                        </span>
                      </div>
                      <p className="text-xs text-amber-700 mb-2">Functions calling procedures (unusual pattern - functions should be pure)</p>
                      <div className="space-y-1 max-h-48 overflow-auto">
                        {suspiciousPatterns.functionToProcedure.map((dep, idx) => (
                          <div key={idx} className="text-sm font-mono text-amber-800 bg-white rounded px-2 py-1 border border-amber-100">
                            <span className="text-amber-900">{dep.from}</span>
                            <ArrowRight className="inline h-3 w-3 mx-1 text-amber-600" />
                            <span className="text-amber-900">{dep.to}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {suspiciousPatterns.circularDependencies.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-red-300">
                        <RefreshCw className="h-4 w-4 text-red-600" />
                        <span className="font-semibold text-red-900">
                          Circular Dependencies ({suspiciousPatterns.circularDependencies.length})
                        </span>
                      </div>
                      <p className="text-xs text-red-700 mb-2">Circular dependency cycles detected (A→B→C→A pattern)</p>
                      <div className="space-y-2 max-h-48 overflow-auto">
                        {suspiciousPatterns.circularDependencies.map((cycle, idx) => (
                          <div key={idx} className="text-sm font-mono text-red-800 bg-red-50 rounded px-2 py-2 border border-red-200">
                            <div className="flex items-center flex-wrap gap-1">
                              {cycle.map((node, nodeIdx) => (
                                <span key={nodeIdx} className="flex items-center">
                                  <span className="text-red-900">{node}</span>
                                  {nodeIdx < cycle.length - 1 && (
                                    <ArrowRight className="inline h-3 w-3 mx-1 text-red-600" />
                                  )}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-green-200 bg-green-50">
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <CheckCircle2 className="h-12 w-12 text-green-600 flex-shrink-0" />
                  <div>
                    <h3 className="font-semibold text-green-900 text-lg mb-1">
                      ✅ No Suspicious Patterns Detected
                    </h3>
                    <p className="text-sm text-green-800">
                      All objects have expected dependency patterns. The extraction appears complete with no obvious missing relationships.
                    </p>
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

