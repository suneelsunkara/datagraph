"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, Database, GitBranch, Network, TrendingUp } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";

interface GroundTruthMetrics {
  total_schemas: number;
  splits: {
    [key: string]: {
      schema_count: number;
      databases: { [key: string]: number };
      domains: { [key: string]: number };
    };
  };
  databases: { [key: string]: number };
  domains: { [key: string]: number };
  node_types: { [key: string]: number };
  edge_types: { [key: string]: number };
  avg_nodes_per_schema: number;
  avg_edges_per_schema: number;
}

export default function GroundTruthPage() {
  const [metrics, setMetrics] = useState<GroundTruthMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [logs, setLogs] = useState<string[]>([]);
  const [selectedSplit, setSelectedSplit] = useState<string>("all");
  const [error, setError] = useState<string | null>(null);

  const fetchMetrics = async (forceRefresh = false) => {
    setLoading(true);
    setProgress(0);
    setLogs([]);
    setError(null);
    setStatusMessage("Initializing...");
    
    try {
      const url = forceRefresh 
        ? getApiUrl("api/ground-truth-metrics?force_refresh=true")
        : getApiUrl("api/ground-truth-metrics");
      const eventSource = new EventSource(url);
      
      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          if (data.type === "log") {
            setLogs(prev => [...prev, data.message]);
            setStatusMessage(data.message);
          } else if (data.type === "progress") {
            setProgress(data.progress);
            setStatusMessage(data.message);
          } else if (data.type === "complete") {
            setMetrics(data.data);
            setLoading(false);
            setProgress(100);
            setStatusMessage("✓ Metrics loaded successfully");
            setError(null);
            eventSource.close();
          } else if (data.type === "error") {
            console.error("Error from server:", data.message);
            setError(`Server error: ${data.message}`);
            setStatusMessage(`Error: ${data.message}`);
            setLoading(false);
            eventSource.close();
          }
        } catch (err) {
          console.error("Failed to parse event data:", err);
          setError("Failed to parse server response");
        }
      };
      
      eventSource.onerror = (err) => {
        console.error("EventSource failed:", err);
        setError("Connection lost to backend. The server may be restarting or processing another large request. Please try again in a moment.");
        setStatusMessage("Connection error");
        eventSource.close();
        setLoading(false);
      };
    } catch (err) {
      console.error("Failed to create EventSource:", err);
      setError("Cannot connect to backend. Please check if the server is running.");
      setLoading(false);
    }
  };

  // Auto-load from cache on mount
  useEffect(() => {
    fetchMetrics(false); // Will use cache if available
  }, []);

  // Use empty metrics while loading
  const displayMetrics = metrics || {
        total_schemas: 0,
        splits: {},
        databases: {},
        domains: {},
        node_types: {},
        edge_types: {},
        avg_nodes_per_schema: 0,
        avg_edges_per_schema: 0,
  };

  const splitData = selectedSplit === "all" 
    ? { schema_count: displayMetrics.total_schemas, databases: displayMetrics.databases, domains: displayMetrics.domains }
    : displayMetrics.splits[selectedSplit] || { schema_count: 0, databases: {}, domains: {} };

  const totalNodeTypes = Object.values(displayMetrics.node_types).reduce((a, b) => a + b, 0);
  const totalEdgeTypes = Object.values(displayMetrics.edge_types).reduce((a, b) => a + b, 0);

  return (
    <div className="flex h-full">
      {/* Summary Panel */}
      <div className="w-80 border-r bg-muted/30 p-6">
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-bold">Ground Truth</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Total Schemas
                </p>
                <p className="text-2xl font-bold">{displayMetrics.total_schemas}</p>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Total Objects
                </p>
                <p className="text-2xl font-bold">{totalNodeTypes.toLocaleString()}</p>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Total Dependencies
                </p>
                <p className="text-2xl font-bold">{totalEdgeTypes.toLocaleString()}</p>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Avg Objects/Schema
                </p>
                <p className="text-2xl font-bold">{displayMetrics.avg_nodes_per_schema.toFixed(1)}</p>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Avg Deps/Schema
                </p>
                <p className="text-2xl font-bold">{displayMetrics.avg_edges_per_schema.toFixed(1)}</p>
              </div>
            </CardContent>
          </Card>

          <Button onClick={() => fetchMetrics(true)} variant="default" className="w-full" disabled={loading}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh Data
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Ground Truth Analysis</h1>
          <p className="text-muted-foreground mt-2">
            Understand what's in your training data - the SQL patterns, business domains, and relationship types your AI will learn from
          </p>
        </div>

        {/* What This Page Shows */}
        <Card className="mb-6 border-blue-200 bg-blue-50">
          <CardContent className="p-6">
            <h3 className="font-semibold text-blue-900 mb-2">📊 What You're Looking At</h3>
            <p className="text-sm text-blue-800 mb-3">
              This page shows you exactly what training data was generated for teaching AI models to understand SQL dependencies.
            </p>
            <div className="grid gap-3 md:grid-cols-2 text-sm text-blue-800">
              <div>
                <strong>Objects:</strong> SQL things like tables, views, and functions that store or process data
              </div>
              <div>
                <strong>Products:</strong> Different database systems (PostgreSQL, Oracle, MySQL, SQL Server)
              </div>
              <div>
                <strong>Domains:</strong> Business areas like healthcare, finance, or retail
              </div>
              <div>
                <strong>Dependencies:</strong> How different SQL objects connect and use each other
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-blue-300">
              <p className="text-xs text-blue-700">
                <strong>Note:</strong> Currently only SQL sources are supported. Non-SQL sources (Power BI, JSON) do not have ground truth training data yet.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Error Banner - Show when there's an error */}
        {error && !loading && (
          <Card className="mb-6 border-red-200 bg-red-50">
            <CardContent className="p-6">
              <div className="flex items-start gap-3">
                <RefreshCw className="h-5 w-5 text-red-600 mt-0.5 flex-shrink-0" />
                <div className="flex-1">
                  <h3 className="font-semibold text-red-900 mb-2">Failed to Load Metrics</h3>
                  <p className="text-sm text-red-700 mb-4">{error}</p>
                  <Button onClick={() => fetchMetrics(true)} variant="outline" className="border-red-300 text-red-700 hover:bg-red-100">
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Try Again
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Load Metrics Button - Show when not loaded and not loading and no error */}
        {!metrics && !loading && !error && (
          <Card className="mb-6 border-primary/20">
            <CardContent className="p-8">
              <div className="text-center space-y-4">
                <div className="flex justify-center">
                  <Database className="h-16 w-16 text-primary/60" />
                </div>
                <h3 className="text-xl font-semibold">Ready to Load Training Data Metrics</h3>
                <p className="text-muted-foreground max-w-md mx-auto">
                  Click the button below to analyze your training data from Databricks Volumes. 
                  This will process all schemas and show detailed statistics.
                </p>
                <Button onClick={() => fetchMetrics(true)} size="lg" className="mt-4">
                  <RefreshCw className="mr-2 h-5 w-5" />
                  Load Ground Truth Metrics
                </Button>
                <p className="text-xs text-muted-foreground">
                  Note: This may take 30-60 seconds for large datasets
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Progress Bar - Show while loading */}
        {loading && (
          <Card className="mb-6 border-primary/50">
            <CardContent className="p-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">Loading Metrics...</h3>
                  <span className="text-sm font-medium">{progress}%</span>
                </div>
                
                {/* Progress Bar */}
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full bg-primary transition-all duration-300 ease-out"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                
                {/* Status Message */}
                <p className="text-sm text-muted-foreground">{statusMessage}</p>
                
                {/* Recent Logs */}
                {logs.length > 0 && (
                  <div className="rounded-md border bg-muted/30 p-3 max-h-32 overflow-y-auto">
                    <div className="space-y-1">
                      {logs.slice(-5).map((log, i) => (
                        <p key={i} className="text-xs font-mono text-muted-foreground">
                          {log}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Split Selector */}
        <div className="mb-6">
          <label className="text-sm font-medium mb-2 block">Data Split</label>
          <div className="flex gap-2">
            {["all", "train", "val", "test"].map((split) => (
              <button
                key={split}
                onClick={() => setSelectedSplit(split)}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  selectedSplit === split
                    ? "bg-primary text-primary-foreground"
                    : "border border-input bg-background hover:bg-accent"
                }`}
              >
                {split.charAt(0).toUpperCase() + split.slice(1)}
                {split !== "all" && ` (${displayMetrics.splits[split]?.schema_count || 0})`}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid gap-4 md:grid-cols-4">
            <Card className="bg-blue-50 border-blue-200">
              <CardContent className="p-6 text-center">
                <Database className="h-8 w-8 text-blue-600 mx-auto mb-2" />
                <div className="text-3xl font-bold text-blue-600">
                  {splitData.schema_count}
                </div>
                <div className="text-sm text-muted-foreground mt-1">Schemas</div>
              </CardContent>
            </Card>

            <Card className="bg-green-50 border-green-200">
              <CardContent className="p-6 text-center">
                <Network className="h-8 w-8 text-green-600 mx-auto mb-2" />
                <div className="text-3xl font-bold text-green-600">
                  {Object.keys(splitData.databases).length}
                </div>
                <div className="text-sm text-muted-foreground mt-1">Databases</div>
              </CardContent>
            </Card>

            <Card className="bg-purple-50 border-purple-200">
              <CardContent className="p-6 text-center">
                <GitBranch className="h-8 w-8 text-purple-600 mx-auto mb-2" />
                <div className="text-3xl font-bold text-purple-600">
                  {Object.keys(splitData.domains).length}
                </div>
                <div className="text-sm text-muted-foreground mt-1">Domains</div>
              </CardContent>
            </Card>

            <Card className="bg-orange-50 border-orange-200">
              <CardContent className="p-6 text-center">
                <TrendingUp className="h-8 w-8 text-orange-600 mx-auto mb-2" />
                <div className="text-3xl font-bold text-orange-600">
                  {Object.keys(displayMetrics.node_types).length}
                </div>
                <div className="text-sm text-muted-foreground mt-1">Object Types</div>
              </CardContent>
            </Card>
          </div>

          {/* Database Distribution Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Products: Database Types</CardTitle>
              <CardDescription>
                How many schemas were created for each database system - ensures your AI works across all platforms
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {Object.entries(splitData.databases)
                  .sort(([, a], [, b]) => b - a)
                  .map(([db, count]) => {
                    const percentage = (count / splitData.schema_count) * 100;
                    return (
                      <div key={db} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Database className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm font-medium uppercase">{db}</span>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="text-sm text-muted-foreground">
                              {count} schemas
                            </span>
                            <Badge variant="secondary">{percentage.toFixed(1)}%</Badge>
                          </div>
                        </div>
                        <div className="h-8 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-blue-500 to-blue-600 flex items-center justify-end pr-3"
                            style={{ width: `${percentage}%` }}
                          >
                            <span className="text-xs text-white font-semibold">
                              {count}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </CardContent>
          </Card>

          {/* Domain Distribution Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Domains: Business Areas</CardTitle>
              <CardDescription>
                Real-world business scenarios covered - from healthcare to finance to retail - so AI understands different industries
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {Object.entries(splitData.domains)
                  .sort(([, a], [, b]) => b - a)
                  .map(([domain, count]) => {
                    const percentage = (count / splitData.schema_count) * 100;
                    const colors = [
                      "from-green-500 to-green-600",
                      "from-blue-500 to-blue-600",
                      "from-purple-500 to-purple-600",
                      "from-orange-500 to-orange-600",
                      "from-pink-500 to-pink-600",
                      "from-yellow-500 to-yellow-600",
                      "from-teal-500 to-teal-600",
                      "from-red-500 to-red-600",
                      "from-indigo-500 to-indigo-600",
                      "from-cyan-500 to-cyan-600",
                    ];
                    const colorIndex = Object.keys(splitData.domains).indexOf(domain) % colors.length;
                    
                    return (
                      <div key={domain} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <GitBranch className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm font-medium capitalize">
                              {domain.replace(/_/g, " ")}
                            </span>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="text-sm text-muted-foreground">
                              {count} schemas
                            </span>
                            <Badge variant="secondary">{percentage.toFixed(1)}%</Badge>
                          </div>
                        </div>
                        <div className="h-8 bg-muted rounded-full overflow-hidden">
                          <div
                            className={`h-full bg-gradient-to-r ${colors[colorIndex]} flex items-center justify-end pr-3`}
                            style={{ width: `${percentage}%` }}
                          >
                            <span className="text-xs text-white font-semibold">
                              {count}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </CardContent>
          </Card>

          {/* Node Types Distribution */}
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Objects: SQL Building Blocks</CardTitle>
                <CardDescription>
                  The different types of SQL components your AI will learn to identify - like tables that store data, views that query it, and functions that process it
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {Object.entries(displayMetrics.node_types)
                    .sort(([, a], [, b]) => b - a)
                    .map(([type, count]) => {
                      const percentage = (count / totalNodeTypes) * 100;
                      return (
                        <div key={type} className="flex items-center justify-between">
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-sm font-medium">{type}</span>
                              <span className="text-xs text-muted-foreground">
                                {count.toLocaleString()} ({percentage.toFixed(1)}%)
                              </span>
                            </div>
                            <div className="h-2 bg-muted rounded-full overflow-hidden">
                              <div
                                className="h-full bg-blue-500"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Dependencies: How Things Connect</CardTitle>
                <CardDescription>
                  The different ways SQL objects use each other - like when a view reads from a table, or a function calls another function
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {Object.entries(displayMetrics.edge_types)
                    .sort(([, a], [, b]) => b - a)
                    .map(([type, count]) => {
                      const percentage = (count / totalEdgeTypes) * 100;
                      return (
                        <div key={type} className="flex items-center justify-between">
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-sm font-medium">{type}</span>
                              <span className="text-xs text-muted-foreground">
                                {count.toLocaleString()} ({percentage.toFixed(1)}%)
                              </span>
                            </div>
                            <div className="h-2 bg-muted rounded-full overflow-hidden">
                              <div
                                className="h-full bg-green-500"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Coverage Matrix */}
          <Card>
            <CardHeader>
              <CardTitle>Data Split: Training, Validation & Testing</CardTitle>
              <CardDescription>
                How your data is divided: 70% for teaching the AI, 15% for tuning it, and 15% for testing how well it learned
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 font-medium">Split</th>
                      <th className="text-right p-2 font-medium">Schemas</th>
                      <th className="text-right p-2 font-medium">Databases</th>
                      <th className="text-right p-2 font-medium">Domains</th>
                      <th className="text-right p-2 font-medium">Percentage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(displayMetrics.splits).map(([split, data]) => (
                      <tr key={split} className="border-b hover:bg-muted/50">
                        <td className="p-2 font-medium capitalize">{split}</td>
                        <td className="p-2 text-right">{data.schema_count}</td>
                        <td className="p-2 text-right">
                          {Object.keys(data.databases).length}
                        </td>
                        <td className="p-2 text-right">
                          {Object.keys(data.domains).length}
                        </td>
                        <td className="p-2 text-right">
                          <Badge variant="secondary">
                            {displayMetrics.total_schemas > 0 ? ((data.schema_count / displayMetrics.total_schemas) * 100).toFixed(1) : '0'}%
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

