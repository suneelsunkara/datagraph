"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, AlertCircle, Loader2, XCircle, Info } from "lucide-react";
import { getApiUrl } from "@/lib/api-config";

interface ValidationMetrics {
  node_coverage: number;
  edge_coverage: number;
  overall_coverage: number;
  node_types_found: Array<{ type: string; count: number; description: string }>;
  edge_types_found: Array<{ type: string; count: number; description: string }>;
  missing_node_types: string[];
  missing_edge_types: string[];
}

export default function ValidatePage() {
  const [isValidating, setIsValidating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [status, setStatus] = useState<"idle" | "running" | "success" | "error">("idle");
  const [metrics, setMetrics] = useState<ValidationMetrics | null>(null);

  const validateData = async () => {
    setIsValidating(true);
    setProgress(0);
    setLogs([]);
    setStatus("running");
    setMetrics(null);

    try {
      const response = await fetch(getApiUrl("api/validate-data"), {
        method: "POST",
      });

      if (!response.body) {
        throw new Error("No response body");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = JSON.parse(line.substring(6));

            if (data.type === "progress") {
              setProgress(data.progress);
              setLogs((prev) => [...prev, data.message]);
            } else if (data.type === "complete") {
              setProgress(100);
              setStatus(data.status || "success");
              setLogs((prev) => [...prev, data.message]);
              
              // Use structured metrics from API
              if (data.metrics) {
                parseStructuredMetrics(data.metrics);
              }
            } else if (data.type === "error") {
              setStatus("error");
              setLogs((prev) => [...prev, `ERROR: ${data.message}`]);
            }
          }
        }
      }
    } catch (error) {
      setStatus("error");
      setLogs((prev) => [...prev, `ERROR: ${error}`]);
    } finally {
      setIsValidating(false);
    }
  };

  const parseStructuredMetrics = (data: any) => {
    try {
      const stats = data.statistics || {};
      
      // Calculate node types
      const nodeTypes = [
        { type: "table", count: stats.node_type_table || 0, description: "Base tables" },
        { type: "view", count: stats.node_type_view || 0, description: "Virtual tables" },
        { type: "function", count: stats.node_type_function || 0, description: "User-defined functions" },
        { type: "procedure", count: stats.node_type_procedure || 0, description: "Stored procedures" },
        { type: "cte", count: stats.node_type_cte || 0, description: "Common Table Expressions" },
        { type: "materialized_view", count: stats.node_type_materialized_view || 0, description: "Materialized views" },
        { type: "trigger", count: stats.node_type_trigger || 0, description: "Database triggers" },
      ].filter(t => t.count > 0);
      
      // Calculate edge types
      const edgeTypes = [
        { type: "view_dependency", count: stats.edge_type_view_dependency || 0, description: "View dependencies" },
        { type: "function_dependency", count: stats.edge_type_function_dependency || 0, description: "Function dependencies" },
        { type: "procedure_dependency", count: stats.edge_type_procedure_dependency || 0, description: "Procedure dependencies" },
        { type: "foreign_key", count: stats.edge_type_foreign_key || 0, description: "Foreign keys" },
        { type: "cte_dependency", count: stats.edge_type_cte_dependency || 0, description: "CTE dependencies" },
        { type: "view_uses_cte", count: stats.edge_type_view_uses_cte || 0, description: "Views using CTEs" },
        { type: "recursive_cte", count: stats.edge_type_recursive_cte || 0, description: "Recursive CTEs" },
        { type: "trigger_on_table", count: stats.edge_type_trigger_on_table || 0, description: "Triggers" },
      ].filter(t => t.count > 0);
      
      // Calculate coverage (actual types found / total possible types)
      const nodeCoverage = (nodeTypes.length / 17) * 100;  // 17 total possible node types
      const edgeCoverage = (edgeTypes.length / 22) * 100;  // 22 total possible edge types
      const overallCoverage = ((nodeTypes.length + edgeTypes.length) / 39) * 100;
      
      setMetrics({
        node_coverage: Math.round(nodeCoverage),
        edge_coverage: Math.round(edgeCoverage),
        overall_coverage: Math.round(overallCoverage),
        node_types_found: nodeTypes,
        edge_types_found: edgeTypes,
        missing_node_types: [],
        missing_edge_types: [],
      });
    } catch (error) {
      console.error('Failed to parse structured metrics:', error);
      setMetrics({
        node_coverage: 0,
        edge_coverage: 0,
        overall_coverage: 0,
        node_types_found: [],
        edge_types_found: [],
        missing_node_types: [],
        missing_edge_types: [],
      });
    }
  };

  return (
    <div className="flex h-full">
      {/* Info Panel */}
      <div className="w-80 border-r bg-muted/30 p-6">
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold mb-2">Validate Training Data</h2>
            <p className="text-sm text-muted-foreground">
              Check data quality and dependency coverage
            </p>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">What Gets Validated?</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-start gap-2">
                <CheckCircle className="h-4 w-4 text-green-500 mt-0.5" />
                <div>
                  <p className="font-semibold">Schema Structure</p>
                  <p className="text-muted-foreground">SQL files and JSON format</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle className="h-4 w-4 text-green-500 mt-0.5" />
                <div>
                  <p className="font-semibold">Node Type Coverage</p>
                  <p className="text-muted-foreground">17 SQL object types</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle className="h-4 w-4 text-green-500 mt-0.5" />
                <div>
                  <p className="font-semibold">Edge Type Coverage</p>
                  <p className="text-muted-foreground">22 dependency types</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle className="h-4 w-4 text-green-500 mt-0.5" />
                <div>
                  <p className="font-semibold">Sequence Length</p>
                  <p className="text-muted-foreground">Max 4096 tokens</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Coverage Goals</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Minimum:</span>
                <span className="font-semibold text-yellow-600">50%</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Target:</span>
                <span className="font-semibold text-blue-600">70%</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Excellent:</span>
                <span className="font-semibold text-green-600">85%+</span>
              </div>
            </CardContent>
          </Card>

          <Button
            onClick={validateData}
            disabled={isValidating}
            className="w-full"
            size="lg"
          >
            {isValidating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Validating...
              </>
            ) : (
              <>
                <CheckCircle className="mr-2 h-4 w-4" />
                Validate Data
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8">
        <div className="max-w-5xl mx-auto space-y-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Data Validation</h1>
            <p className="text-muted-foreground mt-2">
              Check if your training data has enough variety and examples for the AI to learn from
            </p>
          </div>

          {/* What This Means */}
          <Card className="border-green-200 bg-green-50">
            <CardContent className="p-6">
              <h3 className="font-semibold text-green-900 mb-2">✅ What "Validation" Means</h3>
              <p className="text-sm text-green-800 mb-3">
                This checks if your generated data is good enough to train an AI model. Think of it like checking if a textbook has all the chapters before using it to study.
              </p>
              <div className="grid gap-3 md:grid-cols-3 text-sm text-green-800">
                <div>
                  <strong>Coverage:</strong> What percentage of SQL patterns are included in your data
                </div>
                <div>
                  <strong>Target: 70%+</strong> Enough variety for the AI to learn well
                </div>
                <div>
                  <strong>Excellent: 85%+</strong> Comprehensive coverage for production use
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Status Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {status === "idle" && <Info className="h-5 w-5 text-muted-foreground" />}
                {status === "running" && <Loader2 className="h-5 w-5 animate-spin text-blue-500" />}
                {status === "success" && <CheckCircle className="h-5 w-5 text-green-500" />}
                {status === "error" && <AlertCircle className="h-5 w-5 text-red-500" />}
                {status === "idle" && "Ready to Validate"}
                {status === "running" && "Validating Data..."}
                {status === "success" && "Validation Complete!"}
                {status === "error" && "Validation Failed"}
              </CardTitle>
              <CardDescription>
                {status === "idle" && "Click Validate Data to start"}
                {status === "running" && "Checking all schemas and dependencies"}
                {status === "success" && "Your data has been validated"}
                {status === "error" && "An error occurred during validation"}
              </CardDescription>
            </CardHeader>
            {status !== "idle" && (
              <CardContent className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">Progress</span>
                    <span className="text-sm font-semibold">{Math.round(progress)}%</span>
                  </div>
                  <Progress value={progress} className="h-2" />
                </div>
              </CardContent>
            )}
          </Card>

          {/* Metrics Dashboard */}
          {metrics && (
            <>
              <div className="grid gap-4 md:grid-cols-3">
                <Card className={
                  metrics.node_coverage >= 70 ? "bg-green-50 border-green-200" :
                  metrics.node_coverage >= 50 ? "bg-yellow-50 border-yellow-200" :
                  "bg-red-50 border-red-200"
                }>
                  <CardContent className="p-6 text-center">
                    <div className={`text-3xl font-bold ${
                      metrics.node_coverage >= 70 ? "text-green-600" :
                      metrics.node_coverage >= 50 ? "text-yellow-600" :
                      "text-red-600"
                    }`}>
                      {metrics.node_coverage}%
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">Object Variety</div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {metrics.node_coverage >= 70 ? "Great! Lots of SQL object types covered" :
                       metrics.node_coverage >= 50 ? "Good start, but could use more variety" :
                       "Need more object types for better learning"}
                    </p>
                  </CardContent>
                </Card>

                <Card className={
                  metrics.edge_coverage >= 70 ? "bg-green-50 border-green-200" :
                  metrics.edge_coverage >= 50 ? "bg-yellow-50 border-yellow-200" :
                  "bg-red-50 border-red-200"
                }>
                  <CardContent className="p-6 text-center">
                    <div className={`text-3xl font-bold ${
                      metrics.edge_coverage >= 70 ? "text-green-600" :
                      metrics.edge_coverage >= 50 ? "text-yellow-600" :
                      "text-red-600"
                    }`}>
                      {metrics.edge_coverage}%
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">Relationship Variety</div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {metrics.edge_coverage >= 70 ? "Excellent! Many connection types included" :
                       metrics.edge_coverage >= 50 ? "Decent, but add more relationship types" :
                       "Need more ways objects connect to each other"}
                    </p>
                  </CardContent>
                </Card>

                <Card className={
                  metrics.overall_coverage >= 70 ? "bg-green-50 border-green-200" :
                  metrics.overall_coverage >= 50 ? "bg-yellow-50 border-yellow-200" :
                  "bg-red-50 border-red-200"
                }>
                  <CardContent className="p-6 text-center">
                    <div className={`text-3xl font-bold ${
                      metrics.overall_coverage >= 70 ? "text-green-600" :
                      metrics.overall_coverage >= 50 ? "text-yellow-600" :
                      "text-red-600"
                    }`}>
                      {metrics.overall_coverage}%
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">Training Readiness</div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {metrics.overall_coverage >= 70 ? "Ready to train! Your data is comprehensive" :
                       metrics.overall_coverage >= 50 ? "Can train, but results may vary" :
                       "Generate more data before training"}
                    </p>
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>SQL Objects Found</CardTitle>
                  <CardDescription>
                    Found {metrics.node_types_found.length} out of 17 possible SQL object types - the more variety, the smarter your AI will be
                  </CardDescription>
                </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {metrics.node_types_found.map((node) => (
                        <div key={node.type} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <CheckCircle className="h-4 w-4 text-green-500" />
                            <div>
                              <p className="text-sm font-medium">{node.type}</p>
                              <p className="text-xs text-muted-foreground">{node.description}</p>
                            </div>
                          </div>
                          <Badge variant="secondary">{node.count.toLocaleString()}</Badge>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Relationships Found</CardTitle>
                    <CardDescription>
                      Found {metrics.edge_types_found.length} out of 22 possible connection types - more variety means AI learns more patterns
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {metrics.edge_types_found.map((edge) => (
                        <div key={edge.type} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <CheckCircle className="h-4 w-4 text-green-500" />
                            <div>
                              <p className="text-sm font-medium">{edge.type}</p>
                              <p className="text-xs text-muted-foreground">{edge.description}</p>
                            </div>
                          </div>
                          <Badge variant="secondary">{edge.count.toLocaleString()}</Badge>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {(metrics.missing_node_types.length > 0 || metrics.missing_edge_types.length > 0) && (
                <Card className="border-yellow-200 bg-yellow-50">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-yellow-700">
                      <AlertCircle className="h-5 w-5" />
                      What's Missing
                    </CardTitle>
                    <CardDescription>
                      These SQL patterns aren't in your data yet - AI won't learn to recognize them unless you add them
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {metrics.missing_node_types.length > 0 && (
                      <div>
                        <p className="text-sm font-semibold mb-2">Missing Node Types:</p>
                        <div className="flex flex-wrap gap-2">
                          {metrics.missing_node_types.map((type) => (
                            <Badge key={type} variant="outline" className="border-yellow-400">
                              {type}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    {metrics.missing_edge_types.length > 0 && (
                      <div>
                        <p className="text-sm font-semibold mb-2">Missing Edge Types:</p>
                        <div className="flex flex-wrap gap-2">
                          {metrics.missing_edge_types.map((type) => (
                            <Badge key={type} variant="outline" className="border-yellow-400">
                              {type}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Object Type Analysis */}
              <Card>
                <CardHeader>
                  <CardTitle>Object Type Analysis</CardTitle>
                  <CardDescription>
                    Distribution and coverage of SQL object types
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {metrics.node_types_found.map((node) => {
                      const percentage = (node.count / metrics.node_types_found.reduce((sum, n) => sum + n.count, 0)) * 100;
                      return (
                        <div key={node.type} className="space-y-2">
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="text-sm font-medium">{node.type}</span>
                              <p className="text-xs text-muted-foreground">{node.description}</p>
                            </div>
                            <div className="text-right">
                              <Badge variant="secondary">{node.count.toLocaleString()}</Badge>
                              <p className="text-xs text-muted-foreground mt-1">
                                {percentage.toFixed(1)}%
                              </p>
                            </div>
                          </div>
                          <div className="h-6 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-blue-500 to-blue-600"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Dependency Type Analysis */}
              <Card>
                <CardHeader>
                  <CardTitle>Dependency Type Analysis</CardTitle>
                  <CardDescription>
                    Distribution and coverage of dependency relationships
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {metrics.edge_types_found.map((edge) => {
                      const percentage = (edge.count / metrics.edge_types_found.reduce((sum, e) => sum + e.count, 0)) * 100;
                      return (
                        <div key={edge.type} className="space-y-2">
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="text-sm font-medium">{edge.type}</span>
                              <p className="text-xs text-muted-foreground">{edge.description}</p>
                            </div>
                            <div className="text-right">
                              <Badge variant="secondary">{edge.count.toLocaleString()}</Badge>
                              <p className="text-xs text-muted-foreground mt-1">
                                {percentage.toFixed(1)}%
                              </p>
                            </div>
                          </div>
                          <div className="h-6 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-green-500 to-green-600"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Coverage Breakdown by Category */}
              <div className="grid gap-6 md:grid-cols-3">
                <Card>
                  <CardHeader>
                    <CardTitle>Basic Objects</CardTitle>
                    <CardDescription>Tables, views, functions</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {["table", "view", "function", "procedure"].map((type) => {
                        const found = metrics.node_types_found.find((n) => n.type === type);
                        return (
                          <div key={type} className="flex items-center justify-between">
                            <span className="text-sm capitalize">{type}</span>
                            {found ? (
                              <Badge className="bg-green-500">{found.count}</Badge>
                            ) : (
                              <Badge variant="outline">0</Badge>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Advanced Objects</CardTitle>
                    <CardDescription>CTEs, triggers, materialized views</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {["cte", "trigger", "materialized_view", "foreign_key"].map((type) => {
                        const found = metrics.node_types_found.find((n) => n.type === type);
                        return (
                          <div key={type} className="flex items-center justify-between">
                            <span className="text-sm capitalize">{type.replace(/_/g, " ")}</span>
                            {found ? (
                              <Badge className="bg-green-500">{found.count}</Badge>
                            ) : (
                              <Badge variant="outline">0</Badge>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Complex Dependencies</CardTitle>
                    <CardDescription>Subqueries, recursive, cross-schema</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {["subquery_dependency", "cte_dependency", "trigger_on_table", "trigger_executes_function"].map((type) => {
                        const found = metrics.edge_types_found.find((e) => e.type === type);
                        return (
                          <div key={type} className="flex items-center justify-between">
                            <span className="text-xs capitalize">{type.replace(/_/g, " ")}</span>
                            {found ? (
                              <Badge className="bg-green-500 text-xs">{found.count}</Badge>
                            ) : (
                              <Badge variant="outline" className="text-xs">0</Badge>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </>
          )}

          {/* Logs */}
          {logs.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Validation Log</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="bg-black/90 rounded-lg p-4 max-h-64 overflow-auto font-mono text-xs">
                  {logs.map((log, index) => (
                    <div
                      key={index}
                      className={`mb-1 ${
                        log.startsWith("ERROR")
                          ? "text-red-400"
                          : log.includes("✅") || log.includes("Complete")
                          ? "text-green-400"
                          : "text-gray-300"
                      }`}
                    >
                      {log}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

