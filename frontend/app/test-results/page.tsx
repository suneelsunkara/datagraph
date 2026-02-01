"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RefreshCw, Calendar, AlertTriangle, CheckCircle, XCircle, TrendingUp, Download, Info } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ScatterChart, Scatter, Cell, PieChart, Pie } from 'recharts';

interface TestResult {
  schema: string;
  model: string;
  database: string;
  node_f1: number;
  edge_f1: number;
  overall_f1: number;
  time_seconds: number;
  status: string;
  timestamp: string;
  complexity: number;
  matching_mode: string;
  per_type_metrics?: Record<string, any>;
  edge_type_metrics?: Record<string, any>;
  cross_file_metrics?: any;
  error_details?: any;
}

interface TestRun {
  run_id: string;
  timestamp: string;
  summary: {
    total_tests: number;
    successful: number;
    failed: number;
    models: string[];
    schemas: string[];
    databases: string[];
    avg_overall_f1: number;
    avg_node_f1: number;
    avg_edge_f1: number;
    avg_time_seconds: number;
  };
  results: TestResult[];
}

interface DatasetComposition {
  objects: Array<{ type: string; count: number; percentage: number }>;
  dependencies: Array<{ type: string; count: number; percentage: number }>;
  total_schemas: number;
  total_objects: number;
  total_dependencies: number;
}

export default function TestResultsPage() {
  const [runs, setRuns] = useState<TestRun[]>([]);
  const [selectedRun, setSelectedRun] = useState<TestRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [datasetComposition, setDatasetComposition] = useState<DatasetComposition | null>(null);

  useEffect(() => {
    fetchTestRuns();
    fetchDatasetComposition();
  }, []);

  const fetchTestRuns = async () => {
    setLoading(true);
    try {
      const response = await fetch(getApiUrl("api/test-results-history"));
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const data = await response.json();
      setRuns(data.runs || []);
      
      if (data.runs && data.runs.length > 0 && !selectedRun) {
        setSelectedRun(data.runs[0]);
      }
    } catch (error) {
      console.error("Failed to fetch test runs:", error);
      setRuns([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchDatasetComposition = async () => {
    try {
      const response = await fetch(getApiUrl("api/dataset-composition"));
      const data = await response.json();
      setDatasetComposition(data);
    } catch (error) {
      console.error("Error fetching dataset composition:", error);
    }
  };

  const formatDate = (timestamp: string) => {
    return new Date(timestamp).toLocaleString();
  };

  const formatTimeAgo = (timestamp: string) => {
    const seconds = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
    
    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  };

  const extractDomain = (schema: string) => {
    const parts = schema.split('_');
    return parts.length > 1 ? parts[1] : 'unknown';
  };

  const downloadCSV = () => {
    if (!selectedRun) return;
    
    const csvContent = [
      ['Schema', 'Model', 'Database', 'Domain', 'Overall F1', 'Node F1', 'Edge F1', 'Time (s)', 'Status', 'Complexity'].join(','),
      ...selectedRun.results.map(r => [
        r.schema,
        r.model,
        r.database,
        extractDomain(r.schema),
        r.overall_f1?.toFixed(4) || '',
        r.node_f1?.toFixed(4) || '',
        r.edge_f1?.toFixed(4) || '',
        r.time_seconds?.toFixed(2) || '',
        r.status,
        r.complexity || ''
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `test_results_${selectedRun.run_id}.csv`;
    a.click();
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <div className="mb-4 h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-muted-foreground">Loading test results...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      {/* Run List Panel */}
      <div className="w-80 border-r bg-muted/30 p-6 overflow-auto">
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold mb-2">Test Runs</h2>
            <p className="text-sm text-muted-foreground">
              Historical test execution results
            </p>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">All Runs ({runs.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {runs.length === 0 ? (
                <div className="text-center py-8 text-sm text-muted-foreground">
                  No test runs yet
                </div>
              ) : (
                runs.map((run) => (
                  <button
                    key={run.run_id}
                    onClick={() => setSelectedRun(run)}
                    className={`w-full text-left rounded-lg border p-3 transition-colors ${
                      selectedRun?.run_id === run.run_id
                        ? "bg-primary/10 border-primary"
                        : "bg-card hover:bg-accent"
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <p className="text-xs font-semibold truncate">{run.run_id}</p>
                      <Badge
                        variant={(run.summary?.avg_overall_f1 || 0) > 0.8 ? "default" : "secondary"}
                        className="text-xs"
                      >
                        {((run.summary?.avg_overall_f1 || 0) * 100).toFixed(0)}%
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mb-1">
                      {formatTimeAgo(run.timestamp)}
                    </p>
                    <div className="flex gap-2 text-xs text-muted-foreground">
                      <span>{run.summary?.total_tests || 0} tests</span>
                      <span>•</span>
                      <span>{run.summary?.models?.length || 0} models</span>
                    </div>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          <Button onClick={fetchTestRuns} variant="default" className="w-full" disabled={loading}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8">
        {!selectedRun ? (
          <div className="flex h-full items-center justify-center">
            <div className="text-center max-w-md">
              <h2 className="text-2xl font-bold mb-2">Select a Test Run</h2>
              <p className="text-muted-foreground">
                Choose a test run from the list to view detailed results
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-3xl font-bold tracking-tight">{selectedRun.run_id}</h1>
                <div className="flex items-center gap-4 mt-2">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="h-4 w-4" />
                    <span className="text-sm">{formatDate(selectedRun.timestamp)}</span>
                  </div>
                  <Badge variant="outline">{formatTimeAgo(selectedRun.timestamp)}</Badge>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={downloadCSV}>
                <Download className="mr-2 h-4 w-4" />
                Export CSV
              </Button>
            </div>

            {/* Summary Cards */}
            <div className="grid gap-4 md:grid-cols-5">
              <Card>
                <CardContent className="p-6 text-center">
                  <div className="text-2xl font-bold text-blue-600">
                    {selectedRun.summary?.total_tests || 0}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">Total Tests</div>
                </CardContent>
              </Card>

              <Card className="bg-green-50 border-green-200">
                <CardContent className="p-6 text-center">
                  <div className="text-2xl font-bold text-green-600">
                    {selectedRun.summary?.successful || 0}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">Successful</div>
                </CardContent>
              </Card>

              <Card className={(selectedRun.summary?.failed || 0) > 0 ? "bg-red-50 border-red-200" : ""}>
                <CardContent className="p-6 text-center">
                  <div className={`text-2xl font-bold ${(selectedRun.summary?.failed || 0) > 0 ? "text-red-600" : "text-gray-600"}`}>
                    {selectedRun.summary?.failed || 0}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">Failed</div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 text-center">
                  <div className="text-2xl font-bold text-purple-600">
                    {((selectedRun.summary?.avg_overall_f1 || 0) * 100).toFixed(1)}%
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">Avg Accuracy</div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 text-center">
                  <div className="text-2xl font-bold text-orange-600">
                    {(selectedRun.summary?.avg_time_seconds || 0).toFixed(1)}s
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">Avg Time</div>
                </CardContent>
              </Card>
            </div>

            <Tabs defaultValue="overview" className="w-full">
              <TabsList className="grid w-full grid-cols-6">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="database">By Database</TabsTrigger>
                <TabsTrigger value="domain">By Domain</TabsTrigger>
                <TabsTrigger value="objects">Object Types</TabsTrigger>
                <TabsTrigger value="dependencies">Dependencies</TabsTrigger>
                <TabsTrigger value="errors">Errors</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-6 mt-6">
                <OverviewTab results={selectedRun.results} summary={selectedRun.summary} />
              </TabsContent>

              <TabsContent value="database" className="space-y-6 mt-6">
                <DatabaseTab results={selectedRun.results.filter(r => r.status === 'success')} />
              </TabsContent>

              <TabsContent value="domain" className="space-y-6 mt-6">
                <DomainTab results={selectedRun.results.filter(r => r.status === 'success')} />
              </TabsContent>

              <TabsContent value="objects" className="space-y-6 mt-6">
                <ObjectTypesTab results={selectedRun.results.filter(r => r.status === 'success')} composition={datasetComposition} />
              </TabsContent>

              <TabsContent value="dependencies" className="space-y-6 mt-6">
                <DependenciesTab results={selectedRun.results.filter(r => r.status === 'success')} composition={datasetComposition} />
              </TabsContent>

              <TabsContent value="errors" className="space-y-6 mt-6">
                <ErrorsTab results={selectedRun.results} />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </div>
    </div>
  );
}

// Overview Tab Component
function OverviewTab({ results, summary }: { results: TestResult[], summary: any }) {
  const successfulResults = results.filter(r => r.status === 'success');
  
  const dbData = Object.entries(
    successfulResults.reduce((acc: any, r) => {
      if (!acc[r.database]) acc[r.database] = { count: 0, f1: 0 };
      acc[r.database].count++;
      acc[r.database].f1 += r.overall_f1;
      return acc;
    }, {})
  ).map(([name, data]: [string, any]) => ({
    name,
    accuracy: (data.f1 / data.count) * 100,
    tests: data.count
  }));

  // Complexity analysis
  const complexityBins = [
    { name: 'Simple (≤12)', min: 0, max: 12, count: 0, f1Sum: 0 },
    { name: 'Medium (13-16)', min: 13, max: 16, count: 0, f1Sum: 0 },
    { name: 'Complex (17-20)', min: 17, max: 20, count: 0, f1Sum: 0 },
    { name: 'Very Complex (>20)', min: 21, max: 100, count: 0, f1Sum: 0 },
  ];

  successfulResults.forEach(r => {
    // Only process results with valid complexity values
    if (r.complexity !== undefined && r.complexity !== null && !isNaN(r.complexity)) {
    const bin = complexityBins.find(b => r.complexity >= b.min && r.complexity <= b.max);
    if (bin) {
      bin.count++;
      bin.f1Sum += r.overall_f1;
      }
    }
  });

  const complexityData = complexityBins
    .filter(b => b.count > 0)
    .map(b => ({
      name: b.name,
      accuracy: (b.f1Sum / b.count) * 100,
      tests: b.count
    }));

  return (
    <>
            <Card>
              <CardHeader>
          <CardTitle>Performance Metrics</CardTitle>
          <CardDescription>Average metrics across all successful tests</CardDescription>
              </CardHeader>
              <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Overall F1</span>
                <Badge variant="secondary">
                  {((summary?.avg_overall_f1 || 0) * 100).toFixed(1)}%
                    </Badge>
              </div>
              <div className="h-6 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-blue-600"
                  style={{ width: `${(summary?.avg_overall_f1 || 0) * 100}%` }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Object Detection (Node F1)</span>
                <Badge variant="secondary">
                  {((summary?.avg_node_f1 || 0) * 100).toFixed(1)}%
                </Badge>
              </div>
              <div className="h-6 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-green-500 to-green-600"
                  style={{ width: `${(summary?.avg_node_f1 || 0) * 100}%` }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Dependency Detection (Edge F1)</span>
                <Badge variant="secondary">
                  {((summary?.avg_edge_f1 || 0) * 100).toFixed(1)}%
                </Badge>
              </div>
              <div className="h-6 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-purple-500 to-purple-600"
                  style={{ width: `${(summary?.avg_edge_f1 || 0) * 100}%` }}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Performance by Database</CardTitle>
            <CardDescription>Which SQL dialect is easier to analyze?</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={dbData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis domain={[0, 100]} />
                <Tooltip formatter={(value: any) => `${value.toFixed(1)}%`} />
                <Bar dataKey="accuracy" fill="#3b82f6" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Complexity vs Accuracy</CardTitle>
            <CardDescription>Does schema complexity affect performance?</CardDescription>
          </CardHeader>
          <CardContent>
            {complexityData.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={complexityData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" angle={-15} textAnchor="end" height={70} />
                <YAxis domain={[0, 100]} />
                <Tooltip formatter={(value: any) => `${value.toFixed(1)}%`} />
                <Bar dataKey="accuracy" fill="#8b5cf6" />
              </BarChart>
            </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-[250px] text-muted-foreground">
                <div className="text-center">
                  <Info className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No complexity data available</p>
                  <p className="text-xs mt-1">Complexity metrics not recorded for these test runs</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Readiness Check */}
      <Card className={(summary?.avg_overall_f1 || 0) >= 0.93 ? "border-green-200 bg-green-50" : "border-yellow-200 bg-yellow-50"}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {(summary?.avg_overall_f1 || 0) >= 0.93 ? <CheckCircle className="h-5 w-5 text-green-600" /> : <AlertTriangle className="h-5 w-5 text-yellow-600" />}
            Readiness Assessment
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span>Accuracy Target (≥93%)</span>
              {(summary?.avg_overall_f1 || 0) >= 0.93 ? (
                <Badge className="bg-green-600">✓ Met: {((summary?.avg_overall_f1 || 0) * 100).toFixed(1)}%</Badge>
              ) : (
                <Badge variant="secondary">Need: 93%, Current: {((summary?.avg_overall_f1 || 0) * 100).toFixed(1)}%</Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span>Speed Target (&lt;10s)</span>
              {(summary?.avg_time_seconds || 0) < 10 ? (
                <Badge className="bg-green-600">✓ Met: {(summary?.avg_time_seconds || 0).toFixed(1)}s</Badge>
              ) : (
                <Badge variant="secondary">Need: &lt;10s, Current: {(summary?.avg_time_seconds || 0).toFixed(1)}s</Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span>Success Rate (≥95%)</span>
              {((summary?.successful || 0) / (summary?.total_tests || 1)) >= 0.95 ? (
                <Badge className="bg-green-600">✓ Met: {(((summary?.successful || 0) / (summary?.total_tests || 1)) * 100).toFixed(1)}%</Badge>
              ) : (
                <Badge variant="secondary">Need: 95%, Current: {(((summary?.successful || 0) / (summary?.total_tests || 1)) * 100).toFixed(1)}%</Badge>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

// Database Tab Component
function DatabaseTab({ results }: { results: TestResult[] }) {
  const dbStats = Object.entries(
    results.reduce((acc: any, r) => {
      if (!acc[r.database]) {
        acc[r.database] = {
          tests: 0,
          overall_f1: [],
          node_f1: [],
          edge_f1: [],
          time: []
        };
      }
      acc[r.database].tests++;
      acc[r.database].overall_f1.push(r.overall_f1);
      acc[r.database].node_f1.push(r.node_f1);
      acc[r.database].edge_f1.push(r.edge_f1);
      acc[r.database].time.push(r.time_seconds);
      return acc;
    }, {})
  ).map(([db, data]: [string, any]) => ({
    database: db,
    tests: data.tests,
    avg_overall_f1: (data.overall_f1.reduce((a: number, b: number) => a + b, 0) / data.tests) * 100,
    avg_node_f1: (data.node_f1.reduce((a: number, b: number) => a + b, 0) / data.tests) * 100,
    avg_edge_f1: (data.edge_f1.reduce((a: number, b: number) => a + b, 0) / data.tests) * 100,
    avg_time: data.time.reduce((a: number, b: number) => a + b, 0) / data.tests
  })).sort((a, b) => b.avg_overall_f1 - a.avg_overall_f1);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Performance by Database Type</CardTitle>
          <CardDescription>How well does the model handle different SQL dialects?</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-2 font-medium">Database</th>
                  <th className="text-right p-2 font-medium">Tests</th>
                  <th className="text-right p-2 font-medium">Accuracy</th>
                  <th className="text-right p-2 font-medium">Objects</th>
                  <th className="text-right p-2 font-medium">Dependencies</th>
                  <th className="text-right p-2 font-medium">Avg Time</th>
                </tr>
              </thead>
              <tbody>
                {dbStats.map((stat) => (
                  <tr key={stat.database} className="border-b hover:bg-muted/50">
                    <td className="p-2 font-medium">{stat.database}</td>
                    <td className="p-2 text-right">{stat.tests}</td>
                    <td className="p-2 text-right">
                      <Badge variant={stat.avg_overall_f1 > 90 ? "default" : "secondary"}>
                        {stat.avg_overall_f1.toFixed(1)}%
                      </Badge>
                    </td>
                    <td className="p-2 text-right">{stat.avg_node_f1.toFixed(1)}%</td>
                    <td className="p-2 text-right">{stat.avg_edge_f1.toFixed(1)}%</td>
                    <td className="p-2 text-right">{stat.avg_time.toFixed(1)}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
          <CardTitle>Comparison Chart</CardTitle>
              </CardHeader>
              <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={dbStats}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="database" />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Legend />
              <Bar dataKey="avg_overall_f1" name="Accuracy" fill="#3b82f6" />
              <Bar dataKey="avg_node_f1" name="Objects" fill="#10b981" />
              <Bar dataKey="avg_edge_f1" name="Dependencies" fill="#8b5cf6" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {dbStats.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Insights</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm">
              <p className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <span><strong>{dbStats[0].database}</strong> performs best with {dbStats[0].avg_overall_f1.toFixed(1)}% accuracy</span>
              </p>
              {dbStats[0].avg_overall_f1 - dbStats[dbStats.length - 1].avg_overall_f1 > 10 && (
                <p className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-yellow-600" />
                  <span><strong>{dbStats[dbStats.length - 1].database}</strong> needs improvement ({dbStats[dbStats.length - 1].avg_overall_f1.toFixed(1)}%) - consider more training data</span>
                </p>
              )}
                      </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}

// Domain Tab Component
function DomainTab({ results }: { results: TestResult[] }) {
  const domainStats = Object.entries(
    results.reduce((acc: any, r) => {
      const domain = r.schema.split('_')[1] || 'unknown';
      if (!acc[domain]) {
        acc[domain] = { tests: 0, f1Sum: 0, nodeSum: 0, edgeSum: 0 };
      }
      acc[domain].tests++;
      acc[domain].f1Sum += r.overall_f1;
      acc[domain].nodeSum += r.node_f1;
      acc[domain].edgeSum += r.edge_f1;
      return acc;
    }, {})
  ).map(([domain, data]: [string, any]) => ({
    domain: domain.charAt(0).toUpperCase() + domain.slice(1),
    tests: data.tests,
    accuracy: (data.f1Sum / data.tests) * 100,
    objects: (data.nodeSum / data.tests) * 100,
    dependencies: (data.edgeSum / data.tests) * 100
  })).filter(d => d.tests >= 2)  // Only show domains with 2+ tests
    .sort((a, b) => b.accuracy - a.accuracy);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Performance by Business Domain</CardTitle>
          <CardDescription>Do certain domains (Healthcare, Finance, etc.) have more complex dependencies?</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={domainStats} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" domain={[0, 100]} />
              <YAxis dataKey="domain" type="category" width={100} />
              <Tooltip />
              <Legend />
              <Bar dataKey="accuracy" name="Accuracy" fill="#3b82f6" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Top Performing Domains</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {domainStats.slice(0, 5).map((stat) => (
                <div key={stat.domain} className="flex items-center justify-between">
                  <span className="text-sm font-medium">{stat.domain}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{stat.tests} tests</span>
                    <Badge variant="default">{stat.accuracy.toFixed(1)}%</Badge>
                        </div>
                      </div>
              ))}
                    </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Needs Improvement</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {domainStats.slice(-5).reverse().map((stat) => (
                <div key={stat.domain} className="flex items-center justify-between">
                  <span className="text-sm font-medium">{stat.domain}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{stat.tests} tests</span>
                    <Badge variant="secondary">{stat.accuracy.toFixed(1)}%</Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

// Object Types Tab Component
function ObjectTypesTab({ results, composition }: { results: TestResult[], composition: DatasetComposition | null }) {
  const [runComposition, setRunComposition] = useState<{objects: any[], dependencies: any[]} | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch composition for this specific test run's schemas
    const fetchRunComposition = async () => {
      setLoading(true);
      try {
        // Get list of schemas tested in this run
        const schemas = results.map(r => r.schema).filter(Boolean);
        
        const response = await fetch(getApiUrl("api/dataset-composition"), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ schemas })
        });
        const data = await response.json();
        setRunComposition(data);
      } catch (error) {
        console.error("Error fetching run composition:", error);
      } finally {
        setLoading(false);
      }
    };

    if (results.length > 0) {
      fetchRunComposition();
    }
  }, [results]);

  const formatTypeName = (type: string) => {
    return type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  if (loading) {
    return <Card><CardContent className="py-8 text-center">Loading composition data...</CardContent></Card>;
  }

  if (runComposition && runComposition.objects.length > 0) {
    return (
      <>
        <Card>
          <CardHeader>
            <CardTitle>Objects: SQL Building Blocks</CardTitle>
            <CardDescription>
              The different types of SQL components in the {results.length} schemas tested in this run
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {runComposition.objects.map((obj: any) => (
                <div key={obj.type} className="space-y-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="font-medium">{formatTypeName(obj.type)}</span>
                    <span className="text-muted-foreground">
                      {obj.count.toLocaleString()} ({obj.percentage.toFixed(1)}%)
                        </span>
                      </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                      className="bg-blue-500 h-2 rounded-full transition-all duration-500"
                      style={{ width: `${obj.percentage}%` }}
                    />
                        </div>
                      </div>
              ))}
                    </div>
            <div className="mt-6 pt-4 border-t">
              <div className="text-sm text-muted-foreground">
                <strong>Total:</strong> {runComposition.objects.reduce((sum: number, o: any) => sum + o.count, 0).toLocaleString()} objects across {results.length} tested schemas
                  </div>
                </div>
              </CardContent>
            </Card>
      </>
    );
  }

  // Fallback to old view if no composition data
  const objectTypeStats: Record<string, { f1: number[], precision: number[], recall: number[], count: number }> = {};
  
  results.forEach(r => {
    if (r.per_type_metrics) {
      Object.entries(r.per_type_metrics).forEach(([type, metrics]: [string, any]) => {
        if (!objectTypeStats[type]) {
          objectTypeStats[type] = { f1: [], precision: [], recall: [], count: 0 };
        }
        objectTypeStats[type].f1.push(metrics.f1 || 0);
        objectTypeStats[type].precision.push(metrics.precision || 0);
        objectTypeStats[type].recall.push(metrics.recall || 0);
        objectTypeStats[type].count += metrics.count_ground_truth || 0;
      });
    }
  });

  const objectData = Object.entries(objectTypeStats)
    .map(([type, data]) => ({
      type: type.charAt(0).toUpperCase() + type.slice(1),
      avgF1: (data.f1.reduce((a, b) => a + b, 0) / data.f1.length) * 100,
      avgPrecision: (data.precision.reduce((a, b) => a + b, 0) / data.precision.length) * 100,
      avgRecall: (data.recall.reduce((a, b) => a + b, 0) / data.recall.length) * 100,
      totalCount: data.count
    }))
    .sort((a, b) => b.avgF1 - a.avgF1);

  // Check if we have any data - if not, show aggregate metrics instead
  if (objectData.length === 0) {
    // Show aggregate object detection metrics by database and domain
    const dbStats: Record<string, { f1: number[], count: number }> = {};
    const domainStats: Record<string, { f1: number[], count: number }> = {};
    
    results.forEach(r => {
      if (r.status === 'success') {
        // By Database
        if (!dbStats[r.database]) {
          dbStats[r.database] = { f1: [], count: 0 };
        }
        dbStats[r.database].f1.push((r.node_f1 || 0) * 100);
        dbStats[r.database].count++;
        
        // By Domain
        const domain = r.schema?.split('_')[1] || 'unknown';
        if (!domainStats[domain]) {
          domainStats[domain] = { f1: [], count: 0 };
        }
        domainStats[domain].f1.push((r.node_f1 || 0) * 100);
        domainStats[domain].count++;
      }
    });
    
    const dbData = Object.entries(dbStats).map(([db, data]) => ({
      name: db,
      f1: data.f1.reduce((a, b) => a + b, 0) / data.f1.length,
      tests: data.count
    })).sort((a, b) => b.f1 - a.f1);
    
    const domainData = Object.entries(domainStats).map(([domain, data]) => ({
      name: domain.charAt(0).toUpperCase() + domain.slice(1),
      f1: data.f1.reduce((a, b) => a + b, 0) / data.f1.length,
      tests: data.count
    })).sort((a, b) => b.f1 - a.f1);
    
    return (
      <>
            <Card>
              <CardHeader>
            <CardTitle>Object Detection Performance</CardTitle>
            <CardDescription>How well does the model identify SQL objects (tables, views, procedures, etc.)?</CardDescription>
              </CardHeader>
              <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* By Database */}
              <div>
                <h3 className="font-semibold mb-4">By Database Type</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={dbData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Bar dataKey="f1" name="Object Detection F1" fill="#3b82f6" />
                  </BarChart>
                </ResponsiveContainer>
                    </div>
              
              {/* By Domain */}
              <div>
                <h3 className="font-semibold mb-4">By Business Domain</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={domainData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Bar dataKey="f1" name="Object Detection F1" fill="#10b981" />
                  </BarChart>
                </ResponsiveContainer>
                    </div>
                  </div>
          </CardContent>
        </Card>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Database Table */}
          <Card>
            <CardHeader>
              <CardTitle>Database Performance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 font-medium">Database</th>
                      <th className="text-right p-2 font-medium">F1 Score</th>
                      <th className="text-right p-2 font-medium">Tests</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dbData.map((db) => (
                      <tr key={db.name} className="border-b hover:bg-muted/50">
                        <td className="p-2 font-medium">{db.name}</td>
                        <td className="p-2 text-right">
                          <Badge variant={db.f1 > 90 ? "default" : db.f1 > 70 ? "secondary" : "destructive"}>
                            {db.f1.toFixed(1)}%
                      </Badge>
                        </td>
                        <td className="p-2 text-right text-muted-foreground">{db.tests}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                    </div>
            </CardContent>
          </Card>
          
          {/* Domain Table */}
          <Card>
            <CardHeader>
              <CardTitle>Domain Performance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 font-medium">Domain</th>
                      <th className="text-right p-2 font-medium">F1 Score</th>
                      <th className="text-right p-2 font-medium">Tests</th>
                    </tr>
                  </thead>
                  <tbody>
                    {domainData.map((domain) => (
                      <tr key={domain.name} className="border-b hover:bg-muted/50">
                        <td className="p-2 font-medium">{domain.name}</td>
                        <td className="p-2 text-right">
                          <Badge variant={domain.f1 > 90 ? "default" : domain.f1 > 70 ? "secondary" : "destructive"}>
                            {domain.f1.toFixed(1)}%
                          </Badge>
                        </td>
                        <td className="p-2 text-right text-muted-foreground">{domain.tests}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                    </div>
            </CardContent>
          </Card>
                  </div>
      </>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Object Type Detection Accuracy</CardTitle>
          <CardDescription>How well does the model identify different SQL objects (tables, views, procedures, etc.)?</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={objectData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="type" />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Legend />
              <Bar dataKey="avgF1" name="F1 Score" fill="#3b82f6" />
              <Bar dataKey="avgPrecision" name="Precision" fill="#10b981" />
              <Bar dataKey="avgRecall" name="Recall" fill="#8b5cf6" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Detailed Metrics</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-2 font-medium">Object Type</th>
                  <th className="text-right p-2 font-medium">F1 Score</th>
                  <th className="text-right p-2 font-medium">Precision</th>
                  <th className="text-right p-2 font-medium">Recall</th>
                  <th className="text-right p-2 font-medium">Total Found</th>
                </tr>
              </thead>
              <tbody>
                {objectData.map((obj) => (
                  <tr key={obj.type} className="border-b hover:bg-muted/50">
                    <td className="p-2 font-medium">{obj.type}</td>
                    <td className="p-2 text-right">
                      <Badge variant={obj.avgF1 > 90 ? "default" : obj.avgF1 > 70 ? "secondary" : "destructive"}>
                        {obj.avgF1.toFixed(1)}%
                      </Badge>
                    </td>
                    <td className="p-2 text-right">{obj.avgPrecision.toFixed(1)}%</td>
                    <td className="p-2 text-right">{obj.avgRecall.toFixed(1)}%</td>
                    <td className="p-2 text-right">{obj.totalCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
                    </div>
        </CardContent>
      </Card>

      {objectData.some(o => o.avgF1 < 70) && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-yellow-900">
              <AlertTriangle className="h-5 w-5" />
              Problem Areas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm text-yellow-900">
              {objectData.filter(o => o.avgF1 < 70).map(obj => (
                <p key={obj.type}>
                  <strong>{obj.type}</strong> detection is problematic ({obj.avgF1.toFixed(1)}%). 
                  Model needs more training on identifying {obj.type}s.
                </p>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}

// Dependencies Tab Component
function DependenciesTab({ results, composition }: { results: TestResult[], composition: DatasetComposition | null }) {
  const [runComposition, setRunComposition] = useState<{objects: any[], dependencies: any[]} | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch composition for this specific test run's schemas
    const fetchRunComposition = async () => {
      setLoading(true);
      try {
        // Get list of schemas tested in this run
        const schemas = results.map(r => r.schema).filter(Boolean);
        
        const response = await fetch(getApiUrl("api/dataset-composition"), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ schemas })
        });
        const data = await response.json();
        setRunComposition(data);
      } catch (error) {
        console.error("Error fetching run composition:", error);
      } finally {
        setLoading(false);
      }
    };

    if (results.length > 0) {
      fetchRunComposition();
    }
  }, [results]);

  const formatTypeName = (type: string) => {
    return type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  if (loading) {
    return <Card><CardContent className="py-8 text-center">Loading composition data...</CardContent></Card>;
  }

  if (runComposition && runComposition.dependencies.length > 0) {
    return (
      <>
        <Card>
          <CardHeader>
            <CardTitle>Dependencies: How Things Connect</CardTitle>
            <CardDescription>
              The different ways SQL objects use each other in the {results.length} schemas tested in this run
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {runComposition.dependencies.map((dep: any) => (
                <div key={dep.type} className="space-y-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="font-medium">{formatTypeName(dep.type)}</span>
                    <span className="text-muted-foreground">
                      {dep.count.toLocaleString()} ({dep.percentage.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div 
                      className="bg-green-500 h-2 rounded-full transition-all duration-500"
                      style={{ width: `${dep.percentage}%` }}
                      />
                    </div>
                </div>
              ))}
            </div>
            <div className="mt-6 pt-4 border-t">
              <div className="text-sm text-muted-foreground">
                <strong>Total:</strong> {runComposition.dependencies.reduce((sum: number, d: any) => sum + d.count, 0).toLocaleString()} dependencies across {results.length} tested schemas
                  </div>
                </div>
              </CardContent>
            </Card>
      </>
    );
  }

  // Fallback to old view if no composition data
  const edgeTypeStats: Record<string, { f1: number[], tp: number, fp: number, fn: number }> = {};
  
  results.forEach(r => {
    if (r.edge_type_metrics) {
      Object.entries(r.edge_type_metrics).forEach(([type, metrics]: [string, any]) => {
        if (!edgeTypeStats[type]) {
          edgeTypeStats[type] = { f1: [], tp: 0, fp: 0, fn: 0 };
        }
        edgeTypeStats[type].f1.push(metrics.f1 || 0);
        edgeTypeStats[type].tp += metrics.tp || 0;
        edgeTypeStats[type].fp += metrics.fp || 0;
        edgeTypeStats[type].fn += metrics.fn || 0;
      });
    }
  });

  const formatEdgeType = (type: string) => {
    return type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  const edgeData = Object.entries(edgeTypeStats)
    .map(([type, data]) => ({
      type: formatEdgeType(type),
      rawType: type,
      avgF1: (data.f1.reduce((a, b) => a + b, 0) / data.f1.length) * 100,
      correct: data.tp,
      incorrect: data.fp,
      missed: data.fn
    }))
    .sort((a, b) => b.avgF1 - a.avgF1);

  // Check if we have any data - if not, show aggregate metrics instead
  if (edgeData.length === 0) {
    // Show aggregate dependency detection metrics by database and domain
    const dbStats: Record<string, { f1: number[], count: number }> = {};
    const domainStats: Record<string, { f1: number[], count: number }> = {};
    
    results.forEach(r => {
      if (r.status === 'success') {
        // By Database
        if (!dbStats[r.database]) {
          dbStats[r.database] = { f1: [], count: 0 };
        }
        dbStats[r.database].f1.push((r.edge_f1 || 0) * 100);
        dbStats[r.database].count++;
        
        // By Domain
        const domain = r.schema?.split('_')[1] || 'unknown';
        if (!domainStats[domain]) {
          domainStats[domain] = { f1: [], count: 0 };
        }
        domainStats[domain].f1.push((r.edge_f1 || 0) * 100);
        domainStats[domain].count++;
      }
    });
    
    const dbData = Object.entries(dbStats).map(([db, data]) => ({
      name: db,
      f1: data.f1.reduce((a, b) => a + b, 0) / data.f1.length,
      tests: data.count
    })).sort((a, b) => b.f1 - a.f1);
    
    const domainData = Object.entries(domainStats).map(([domain, data]) => ({
      name: domain.charAt(0).toUpperCase() + domain.slice(1),
      f1: data.f1.reduce((a, b) => a + b, 0) / data.f1.length,
      tests: data.count
    })).sort((a, b) => b.f1 - a.f1);
    
    return (
      <>
            <Card>
          <CardHeader>
            <CardTitle>Dependency Detection Performance</CardTitle>
            <CardDescription>How well does the model identify relationships between SQL objects?</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* By Database */}
              <div>
                <h3 className="font-semibold mb-4">By Database Type</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={dbData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Bar dataKey="f1" name="Dependency Detection F1" fill="#8b5cf6" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              
              {/* By Domain */}
              <div>
                <h3 className="font-semibold mb-4">By Business Domain</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={domainData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Bar dataKey="f1" name="Dependency Detection F1" fill="#ec4899" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Database Table */}
          <Card>
            <CardHeader>
              <CardTitle>Database Performance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 font-medium">Database</th>
                      <th className="text-right p-2 font-medium">F1 Score</th>
                      <th className="text-right p-2 font-medium">Tests</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dbData.map((db) => (
                      <tr key={db.name} className="border-b hover:bg-muted/50">
                        <td className="p-2 font-medium">{db.name}</td>
                        <td className="p-2 text-right">
                          <Badge variant={db.f1 > 80 ? "default" : db.f1 > 50 ? "secondary" : "destructive"}>
                            {db.f1.toFixed(1)}%
                          </Badge>
                        </td>
                        <td className="p-2 text-right text-muted-foreground">{db.tests}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
          
          {/* Domain Table */}
          <Card>
            <CardHeader>
              <CardTitle>Domain Performance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 font-medium">Domain</th>
                      <th className="text-right p-2 font-medium">F1 Score</th>
                      <th className="text-right p-2 font-medium">Tests</th>
                    </tr>
                  </thead>
                  <tbody>
                    {domainData.map((domain) => (
                      <tr key={domain.name} className="border-b hover:bg-muted/50">
                        <td className="p-2 font-medium">{domain.name}</td>
                        <td className="p-2 text-right">
                          <Badge variant={domain.f1 > 80 ? "default" : domain.f1 > 50 ? "secondary" : "destructive"}>
                            {domain.f1.toFixed(1)}%
                          </Badge>
                        </td>
                        <td className="p-2 text-right text-muted-foreground">{domain.tests}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
        
        <Card className="border-blue-200 bg-blue-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-blue-900">
              <Info className="h-5 w-5" />
              About These Metrics
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-blue-900">
            <p>
              These are aggregate dependency detection scores (Edge F1). For detailed breakdowns by dependency type 
              (foreign keys, joins, subqueries, CTEs, etc.), run new tests through the Run Tests page.
            </p>
              </CardContent>
            </Card>
      </>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Dependency Type Detection Accuracy</CardTitle>
          <CardDescription>Which relationship types does the model detect well?</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={edgeData.slice(0, 15)}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="type" angle={-45} textAnchor="end" height={120} />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Bar dataKey="avgF1" name="F1 Score" fill="#8b5cf6" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Correct vs Incorrect vs Missed</CardTitle>
          <CardDescription>Error breakdown by dependency type</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={edgeData.slice(0, 10)}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="type" angle={-45} textAnchor="end" height={120} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="correct" name="Correct" stackId="a" fill="#10b981" />
              <Bar dataKey="incorrect" name="Incorrect" stackId="a" fill="#f59e0b" />
              <Bar dataKey="missed" name="Missed" stackId="a" fill="#ef4444" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Detailed Metrics</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background">
                <tr className="border-b">
                  <th className="text-left p-2 font-medium">Dependency Type</th>
                  <th className="text-right p-2 font-medium">F1 Score</th>
                  <th className="text-right p-2 font-medium">Correct</th>
                  <th className="text-right p-2 font-medium">Incorrect</th>
                  <th className="text-right p-2 font-medium">Missed</th>
                </tr>
              </thead>
              <tbody>
                {edgeData.map((edge) => (
                  <tr key={edge.rawType} className="border-b hover:bg-muted/50">
                    <td className="p-2 font-medium">{edge.type}</td>
                    <td className="p-2 text-right">
                      <Badge variant={edge.avgF1 > 80 ? "default" : edge.avgF1 > 50 ? "secondary" : "destructive"}>
                        {edge.avgF1.toFixed(1)}%
                      </Badge>
                    </td>
                    <td className="p-2 text-right text-green-600">{edge.correct}</td>
                    <td className="p-2 text-right text-yellow-600">{edge.incorrect}</td>
                    <td className="p-2 text-right text-red-600">{edge.missed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {edgeData.some(e => e.avgF1 < 50) && (
        <Card className="border-red-200 bg-red-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-900">
              <XCircle className="h-5 w-5" />
              Critical Issues
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm text-red-900">
              {edgeData.filter(e => e.avgF1 < 50).map(edge => (
                <p key={edge.rawType}>
                  <strong>{edge.type}</strong> is frequently missed or incorrectly identified ({edge.avgF1.toFixed(1)}% accuracy).
                  {edge.missed > edge.correct && ' Model misses more than it finds.'}
                </p>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}

// Errors Tab Component
function ErrorsTab({ results }: { results: TestResult[] }) {
  const failedResults = results.filter(r => r.status !== 'success');
  const successfulResults = results.filter(r => r.status === 'success');

  const errorTypes = failedResults.reduce((acc: any, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});

  const errorData = Object.entries(errorTypes).map(([type, count]) => ({
    name: type,
    value: count as number
  }));

  if (failedResults.length === 0) {
    return (
      <Card>
        <CardContent className="p-12 text-center">
          <CheckCircle className="h-16 w-16 text-green-600 mx-auto mb-4" />
          <h3 className="text-xl font-bold mb-2">No Errors!</h3>
          <p className="text-muted-foreground">All tests passed successfully</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="bg-red-50 border-red-200">
          <CardContent className="p-6 text-center">
            <div className="text-2xl font-bold text-red-600">
              {failedResults.length}
      </div>
            <div className="text-sm text-muted-foreground mt-1">Failed Tests</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 text-center">
            <div className="text-2xl font-bold text-orange-600">
              {Object.keys(errorTypes).length}
    </div>
            <div className="text-sm text-muted-foreground mt-1">Error Types</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 text-center">
            <div className="text-2xl font-bold text-blue-600">
              {((failedResults.length / results.length) * 100).toFixed(1)}%
            </div>
            <div className="text-sm text-muted-foreground mt-1">Failure Rate</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Error Type Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={errorData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={100}
                  label
                >
                  {errorData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={['#ef4444', '#f59e0b', '#8b5cf6'][index % 3]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Error Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(errorTypes).map(([type, count]) => (
                <div key={type} className="flex items-center justify-between">
                  <span className="text-sm font-medium">{type}</span>
                  <Badge variant="destructive">{String(count)} occurrences</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Failed Tests Details</CardTitle>
          <CardDescription>Individual test failures</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background">
                <tr className="border-b">
                  <th className="text-left p-2 font-medium">Schema</th>
                  <th className="text-left p-2 font-medium">Model</th>
                  <th className="text-left p-2 font-medium">Database</th>
                  <th className="text-left p-2 font-medium">Status</th>
                  <th className="text-left p-2 font-medium">Error</th>
                </tr>
              </thead>
              <tbody>
                {failedResults.map((result, idx) => (
                  <tr key={idx} className="border-b hover:bg-muted/50">
                    <td className="p-2">{result.schema}</td>
                    <td className="p-2">{result.model}</td>
                    <td className="p-2">{result.database}</td>
                    <td className="p-2">
                      <Badge variant="destructive">{result.status}</Badge>
                    </td>
                    <td className="p-2 text-xs text-muted-foreground max-w-md truncate">
                      {(result as any).error || 'No error message'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
