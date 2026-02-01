"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RefreshCw, Award, Zap, Target, AlertTriangle, TrendingUp, Info } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ScatterChart, Scatter, Cell, LineChart, Line, Area, AreaChart } from 'recharts';

interface TestResult {
  schema: string;
  model: string;
  database: string;
  node_f1: number;
  edge_f1: number;
  overall_f1: number;
  time_seconds: number;
  status: string;
  complexity: number;
  per_type_metrics?: Record<string, any>;
  edge_type_metrics?: Record<string, any>;
}

interface TestRun {
  run_id: string;
  timestamp: string;
  summary: any;
  results: TestResult[];
}

export default function ModelComparisonPage() {
  const [allResults, setAllResults] = useState<TestResult[]>([]);
  const [allRuns, setAllRuns] = useState<TestRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalRuns, setTotalRuns] = useState(0);

  useEffect(() => {
    fetchAllTestResults();
  }, []);

  const fetchAllTestResults = async () => {
    setLoading(true);
    try {
      const response = await fetch(getApiUrl("api/test-results-history"));
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const data = await response.json();
      
      // Aggregate ALL results from ALL runs
      const allTestResults: TestResult[] = [];
      if (data.runs && data.runs.length > 0) {
        setAllRuns(data.runs);
        data.runs.forEach((run: TestRun) => {
          if (run.results) {
            allTestResults.push(...run.results);
          }
        });
        setTotalRuns(data.runs.length);
      }
      setAllResults(allTestResults);
    } catch (error) {
      console.error("Failed to fetch test results:", error);
      setAllResults([]);
    } finally {
      setLoading(false);
    }
  };

  const formatTimeAgo = (timestamp: string) => {
    const seconds = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
    
    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <div className="mb-4 h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-muted-foreground">Loading model comparison...</p>
        </div>
      </div>
    );
  }

  const successfulResults = allResults.filter(r => r.status === 'success');
  const models = Array.from(new Set(successfulResults.map(r => r.model)));

  if (models.length === 0) {
    return (
      <div className="p-8">
        <div className="text-center">
          <AlertTriangle className="h-12 w-12 text-yellow-500 mx-auto mb-4" />
          <h2 className="text-2xl font-semibold mb-2">No Model Data Available</h2>
          <p className="text-muted-foreground">Run some tests to see model comparisons</p>
        </div>
      </div>
    );
  }

  // Calculate model metrics across ALL runs
  const modelMetrics = models.map(model => {
    const modelResults = successfulResults.filter(r => r.model === model);
    return {
      model,
      tests: modelResults.length,
      avgOverallF1: modelResults.reduce((sum, r) => sum + r.overall_f1, 0) / modelResults.length,
      avgNodeF1: modelResults.reduce((sum, r) => sum + r.node_f1, 0) / modelResults.length,
      avgEdgeF1: modelResults.reduce((sum, r) => sum + r.edge_f1, 0) / modelResults.length,
      avgTime: modelResults.reduce((sum, r) => sum + r.time_seconds, 0) / modelResults.length
    };
  }).sort((a, b) => b.avgOverallF1 - a.avgOverallF1);

  const bestModel = modelMetrics[0];
  const fastestModel = [...modelMetrics].sort((a, b) => a.avgTime - b.avgTime)[0];

  return (
    <div className="flex h-full">
      {/* Summary Panel */}
      <div className="w-80 border-r bg-muted/30 p-6 overflow-auto">
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold mb-2">Model Comparison</h2>
            <p className="text-sm text-muted-foreground">
              Analyzing {totalRuns} test run{totalRuns !== 1 ? 's' : ''} across all models
            </p>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Dataset Overview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total Tests:</span>
                <span className="font-semibold">{successfulResults.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Models Tested:</span>
                <span className="font-semibold">{models.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Test Runs:</span>
                <span className="font-semibold">{totalRuns}</span>
              </div>
            </CardContent>
          </Card>

          {bestModel && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Best Performers</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex items-start gap-2">
                  <Award className="h-4 w-4 text-yellow-500 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold">Most Accurate</p>
                    <p className="text-muted-foreground truncate">{bestModel.model}</p>
                    <p className="font-semibold">{(bestModel.avgOverallF1 * 100).toFixed(1)}%</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Zap className="h-4 w-4 text-blue-500 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold">Fastest</p>
                    <p className="text-muted-foreground truncate">{fastestModel.model}</p>
                    <p className="font-semibold">{fastestModel.avgTime.toFixed(1)}s</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <Button onClick={fetchAllTestResults} variant="default" className="w-full" disabled={loading}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh Data
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8">
        <div className="space-y-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Model Comparison</h1>
          <p className="text-muted-foreground mt-2">
              Compare how well different AI models understand SQL dependencies across all test runs
          </p>
        </div>

        {/* What To Look For */}
            <Card className="border-purple-200 bg-purple-50">
          <CardContent className="p-6">
            <h3 className="font-semibold text-purple-900 mb-2">🎯 How to Choose the Right Model</h3>
            <div className="grid gap-3 md:grid-cols-3 text-sm text-purple-800">
              <div>
                <strong>Accuracy (F1 Score):</strong> How often the model gets it right (higher is better)
              </div>
              <div>
                <strong>Speed:</strong> How fast the model processes SQL (lower seconds is better)
              </div>
              <div>
                <strong>Your Choice:</strong> Pick accurate models for important work, fast models for quick analysis
              </div>
            </div>
          </CardContent>
        </Card>

          {/* Overview Cards */}
          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardContent className="p-6 text-center">
                <div className="text-2xl font-bold text-blue-600">{models.length}</div>
                <div className="text-sm text-muted-foreground mt-1">Models Tested</div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6 text-center">
                <div className="text-2xl font-bold text-green-600">
                    {(bestModel?.avgOverallF1 * 100).toFixed(1)}%
                </div>
                  <div className="text-sm text-muted-foreground mt-1">Best Accuracy</div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6 text-center">
                <div className="text-2xl font-bold text-purple-600">
                    {fastestModel?.avgTime.toFixed(1)}s
                </div>
                <div className="text-sm text-muted-foreground mt-1">Fastest Time</div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6 text-center">
                <div className="text-2xl font-bold text-orange-600">
                    {successfulResults.length}
                </div>
                <div className="text-sm text-muted-foreground mt-1">Total Tests</div>
              </CardContent>
            </Card>
          </div>

            <Tabs defaultValue="overview" className="w-full">
              <TabsList className="grid w-full grid-cols-6">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="timeseries">Time Series</TabsTrigger>
                <TabsTrigger value="database">By Database</TabsTrigger>
                <TabsTrigger value="domain">By Domain</TabsTrigger>
                <TabsTrigger value="objects">Object Types</TabsTrigger>
                <TabsTrigger value="dependencies">Dependencies</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-6 mt-6">
                <OverviewTab modelMetrics={modelMetrics} bestModel={bestModel} fastestModel={fastestModel} />
              </TabsContent>

              <TabsContent value="timeseries" className="space-y-6 mt-6">
                <TimeSeriesTab runs={allRuns} models={models} />
              </TabsContent>

              <TabsContent value="database" className="space-y-6 mt-6">
                <DatabaseTab results={successfulResults} models={models} />
              </TabsContent>

              <TabsContent value="domain" className="space-y-6 mt-6">
                <DomainTab results={successfulResults} models={models} />
              </TabsContent>

              <TabsContent value="objects" className="space-y-6 mt-6">
                <ObjectTypesTab results={successfulResults} models={models} />
              </TabsContent>

              <TabsContent value="dependencies" className="space-y-6 mt-6">
                <DependenciesTab results={successfulResults} models={models} />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
  );
}

// Overview Tab Component
function OverviewTab({ modelMetrics, bestModel, fastestModel }: any) {
  const accuracyData = modelMetrics.map((m: any) => ({
    model: m.model.substring(0, 20),
    accuracy: m.avgOverallF1 * 100,
    tests: m.tests
  }));

  const speedData = [...modelMetrics].sort((a, b) => a.avgTime - b.avgTime).map((m: any) => ({
    model: m.model.substring(0, 20),
    time: m.avgTime
  }));

  const nodeEdgeData = modelMetrics.map((m: any) => ({
    model: m.model.substring(0, 20),
    objects: m.avgNodeF1 * 100,
    dependencies: m.avgEdgeF1 * 100
  }));

  return (
    <>
          <Card>
            <CardHeader>
              <CardTitle>Accuracy: Which Model Gets It Right Most Often?</CardTitle>
          <CardDescription>F1 Score measures how accurate each model is - 90%+ is excellent, 80%+ is good</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
            {modelMetrics.map((model: any, index: number) => (
              <div key={model.model} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {index === 0 && <Award className="h-5 w-5 text-yellow-500" />}
                    <span className="text-sm font-medium">{model.model}</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-sm text-muted-foreground">
                      {model.tests} tests
                        </span>
                        <Badge variant="secondary">
                      {(model.avgOverallF1 * 100).toFixed(1)}%
                        </Badge>
                      </div>
                    </div>
                    <div className="h-10 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full bg-gradient-to-r ${
                          index === 0
                            ? "from-green-500 to-green-600"
                            : index === 1
                            ? "from-blue-500 to-blue-600"
                            : "from-gray-500 to-gray-600"
                        } flex items-center justify-end pr-4`}
                    style={{ width: `${model.avgOverallF1 * 100}%` }}
                      >
                        <span className="text-sm text-white font-semibold">
                      {(model.avgOverallF1 * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Finding Objects</CardTitle>
            <CardDescription>How good each model is at identifying SQL objects (tables, views, functions)</CardDescription>
              </CardHeader>
              <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={nodeEdgeData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="model" angle={-15} textAnchor="end" height={80} />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="objects" name="Object Detection" fill="#3b82f6" />
              </BarChart>
            </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Finding Connections</CardTitle>
            <CardDescription>How good each model is at spotting relationships between objects</CardDescription>
              </CardHeader>
              <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={nodeEdgeData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="model" angle={-15} textAnchor="end" height={80} />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="dependencies" name="Dependency Detection" fill="#10b981" />
              </BarChart>
            </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Speed: Which Model is Fastest?</CardTitle>
          <CardDescription>How many seconds each model needs per SQL schema</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
            {speedData.map((model: any, index: number) => (
              <div key={model.model} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {index === 0 && <Zap className="h-5 w-5 text-blue-500" />}
                    <span className="text-sm font-medium">{model.model}</span>
                      </div>
                  <Badge variant="secondary">{model.time.toFixed(1)}s</Badge>
                    </div>
                    <div className="h-8 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full bg-gradient-to-r ${
                          index === 0
                            ? "from-blue-500 to-blue-600"
                            : "from-purple-500 to-purple-600"
                        } flex items-center justify-end pr-3`}
                        style={{
                      width: `${(model.time / Math.max(...speedData.map((m: any) => m.time))) * 100}%`,
                        }}
                      >
                        <span className="text-xs text-white font-semibold">
                      {model.time.toFixed(1)}s
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

      {/* Speed vs Accuracy Scatter */}
          <Card>
            <CardHeader>
          <CardTitle>Speed vs Accuracy Tradeoff</CardTitle>
          <CardDescription>Best models are in top-left (fast and accurate)</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={400}>
            <ScatterChart margin={{ top: 20, right: 20, bottom: 60, left: 60 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis 
                type="number" 
                dataKey="time" 
                name="Time (seconds)" 
                label={{ value: 'Time (seconds)', position: 'insideBottom', offset: -10 }}
              />
              <YAxis 
                type="number" 
                dataKey="accuracy" 
                name="Accuracy (%)" 
                label={{ value: 'Accuracy (%)', angle: -90, position: 'insideLeft' }}
                domain={[0, 100]}
              />
              <Tooltip cursor={{ strokeDasharray: '3 3' }} />
              <Scatter 
                name="Models" 
                data={modelMetrics.map((m: any) => ({
                  model: m.model,
                  time: m.avgTime,
                  accuracy: m.avgOverallF1 * 100
                }))}
                fill="#8b5cf6"
              >
                {modelMetrics.map((entry: any, index: number) => (
                  <Cell key={`cell-${index}`} fill={index === 0 ? '#10b981' : '#8b5cf6'} />
                ))}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Recommendation */}
      <Card className="border-blue-200 bg-blue-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-blue-900">
            <Target className="h-5 w-5" />
            Our Recommendation
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-blue-900">
          <p className="mb-3">
            <strong>🏆 Most Accurate:</strong> {bestModel?.model} gets it right{" "}
            {(bestModel?.avgOverallF1 * 100).toFixed(1)}% of the time
          </p>
          <p className="mb-3">
            <strong>⚡ Fastest:</strong> {fastestModel?.model} only takes{" "}
            {fastestModel?.avgTime.toFixed(1)} seconds per schema
          </p>
          <p className="mt-4 p-3 bg-white rounded border border-blue-300">
            <strong>💡 Best Choice:</strong>{" "}
            {fastestModel?.model === bestModel?.model
              ? `${bestModel?.model} - it's both accurate and fast, perfect for any use!`
              : `Use ${bestModel?.model} when accuracy matters most (like production deployments), or ${fastestModel?.model} when you need quick results (like testing)`}
          </p>
        </CardContent>
      </Card>
    </>
  );
}

// Time Series Tab Component
function TimeSeriesTab({ runs, models }: { runs: TestRun[], models: string[] }) {
  // Sort runs by timestamp
  const sortedRuns = [...runs].sort((a, b) => 
    new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  // Format timestamp for display
  const formatTimestamp = (timestamp: string, includeTime: boolean = true) => {
    const date = new Date(timestamp);
    if (sortedRuns.length <= 2) {
      // Show full date and time for few runs
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } else if (sortedRuns.length <= 7) {
      // Show date and hour for moderate runs
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric' });
    } else {
      // Show just date for many runs
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
  };

  const formatFullTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', { 
      month: 'short', 
      day: 'numeric', 
      year: 'numeric',
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  // Aggregate metrics by run and model
  const timeSeriesData = sortedRuns.map(run => {
    const dataPoint: any = {
      timestamp: formatTimestamp(run.timestamp),
      fullDate: new Date(run.timestamp).toISOString(),
      runId: run.run_id
    };

    models.forEach(model => {
      const modelResults = run.results.filter(r => r.model === model && r.status === 'success');
      if (modelResults.length > 0) {
        const avgOverallF1 = modelResults.reduce((sum, r) => sum + r.overall_f1, 0) / modelResults.length;
        const avgNodeF1 = modelResults.reduce((sum, r) => sum + r.node_f1, 0) / modelResults.length;
        const avgEdgeF1 = modelResults.reduce((sum, r) => sum + r.edge_f1, 0) / modelResults.length;
        
        dataPoint[`${model}_overall`] = avgOverallF1 * 100;
        dataPoint[`${model}_node`] = avgNodeF1 * 100;
        dataPoint[`${model}_edge`] = avgEdgeF1 * 100;
      }
    });

    return dataPoint;
  });

  // Calculate trends (first vs last run)
  const modelTrends = models.map(model => {
    const runsWithModel = timeSeriesData.filter(d => d[`${model}_overall`] !== undefined);
    
    if (runsWithModel.length === 0) {
      return { 
        model, 
        firstRun: 'N/A',
        lastRun: 'N/A',
        change: 'N/A',
        trend: 'no-data',
        runs: 0
      };
    }

    if (runsWithModel.length === 1) {
      const singleRun = runsWithModel[0][`${model}_overall`];
      return { 
        model, 
        firstRun: singleRun.toFixed(1),
        lastRun: singleRun.toFixed(1),
        change: '0.0',
        trend: 'single-run',
        runs: 1
      };
    }

    const firstRun = runsWithModel[0][`${model}_overall`];
    const lastRun = runsWithModel[runsWithModel.length - 1][`${model}_overall`];
    const change = lastRun - firstRun;

    return {
      model,
      firstRun: firstRun.toFixed(1),
      lastRun: lastRun.toFixed(1),
      change: change.toFixed(1),
      trend: Math.abs(change) < 0.5 ? 'stable' : (change > 0 ? 'improving' : 'declining'),
      runs: runsWithModel.length
    };
  });

  // Define colors for each model
  const modelColors = [
    '#3b82f6', // blue
    '#10b981', // green
    '#f59e0b', // yellow
    '#ef4444', // red
    '#8b5cf6', // purple
    '#ec4899', // pink
  ];

  return (
    <>
      {/* How to Read This Guide */}
      <Card className="border-blue-200 bg-blue-50">
        <CardHeader>
          <CardTitle className="text-blue-900 flex items-center gap-2">
            <Info className="h-5 w-5" />
            How to Read Time Series Analysis
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-blue-900 space-y-3">
          <div>
            <strong>📈 Line Charts:</strong> Show how model accuracy changes over time. Each colored line represents a different model.
            <ul className="mt-1 ml-4 space-y-1">
              <li>• <strong>Higher line = Better performance</strong> (closer to 100% is ideal)</li>
              <li>• <strong>Upward slope = Improving</strong> over time</li>
              <li>• <strong>Downward slope = Declining</strong> performance</li>
              <li>• <strong>Flat line = Consistent</strong> performance</li>
            </ul>
          </div>
          <div>
            <strong>🎯 What the Metrics Mean:</strong>
            <ul className="mt-1 ml-4 space-y-1">
              <li>• <strong>Overall F1:</strong> Combined accuracy for objects + dependencies (most important)</li>
              <li>• <strong>Node F1:</strong> How well the model finds SQL tables, views, procedures, etc.</li>
              <li>• <strong>Edge F1:</strong> How well the model finds connections between objects</li>
            </ul>
          </div>
          {sortedRuns.length < 3 && (
            <div className="mt-3 pt-3 border-t border-blue-300">
              <strong>💡 Note:</strong> You have {sortedRuns.length} test run(s). Run more tests over time to see clearer trends and patterns!
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Performance Over Time</CardTitle>
          <CardDescription>
            Track how model accuracy has evolved across {sortedRuns.length} test runs
          </CardDescription>
        </CardHeader>
        <CardContent>
          {timeSeriesData.length > 0 ? (
            <>
              <div className="mb-6">
                <h3 className="text-sm font-semibold mb-3">Overall F1 Score Trend</h3>
                <ResponsiveContainer width="100%" height={350}>
                  <LineChart data={timeSeriesData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis 
                      dataKey="timestamp" 
                      angle={-45}
                      textAnchor="end"
                      height={80}
                      style={{ fontSize: '12px' }}
                    />
                    <YAxis 
                      label={{ value: 'F1 Score (%)', angle: -90, position: 'insideLeft' }}
                      domain={[0, 100]}
                    />
                    <Tooltip 
                      formatter={(value: any) => `${value ? value.toFixed(1) : 0}%`}
                      labelFormatter={(label, payload) => {
                        if (payload && payload.length > 0 && payload[0].payload.fullDate) {
                          return formatFullTimestamp(payload[0].payload.fullDate);
                        }
                        return label;
                      }}
                    />
                    <Legend />
                    {models.map((model, idx) => (
                      <Line
                        key={model}
                        type="monotone"
                        dataKey={`${model}_overall`}
                        stroke={modelColors[idx % modelColors.length]}
                        strokeWidth={2}
                        dot={{ r: 4 }}
                        name={model}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="grid md:grid-cols-2 gap-6 mb-6">
                <div>
                  <h3 className="text-sm font-semibold mb-3">Node F1 (Object Detection)</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={timeSeriesData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis 
                        dataKey="timestamp" 
                        angle={-45}
                        textAnchor="end"
                        height={80}
                        style={{ fontSize: '12px' }}
                      />
                      <YAxis domain={[0, 100]} />
                      <Tooltip 
                        formatter={(value: any) => `${value ? value.toFixed(1) : 0}%`}
                        labelFormatter={(label, payload) => {
                          if (payload && payload.length > 0 && payload[0].payload.fullDate) {
                            return formatFullTimestamp(payload[0].payload.fullDate);
                          }
                          return label;
                        }}
                      />
                      <Legend />
                      {models.map((model, idx) => (
                        <Area
                          key={model}
                          type="monotone"
                          dataKey={`${model}_node`}
                          stroke={modelColors[idx % modelColors.length]}
                          fill={modelColors[idx % modelColors.length]}
                          fillOpacity={0.3}
                          name={model}
                          connectNulls
                        />
                      ))}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <div>
                  <h3 className="text-sm font-semibold mb-3">Edge F1 (Dependency Detection)</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={timeSeriesData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis 
                        dataKey="timestamp" 
                        angle={-45}
                        textAnchor="end"
                        height={80}
                        style={{ fontSize: '12px' }}
                      />
                      <YAxis domain={[0, 100]} />
                      <Tooltip 
                        formatter={(value: any) => `${value ? value.toFixed(1) : 0}%`}
                        labelFormatter={(label, payload) => {
                          if (payload && payload.length > 0 && payload[0].payload.fullDate) {
                            return formatFullTimestamp(payload[0].payload.fullDate);
                          }
                          return label;
                        }}
                      />
                      <Legend />
                      {models.map((model, idx) => (
                        <Area
                          key={model}
                          type="monotone"
                          dataKey={`${model}_edge`}
                          stroke={modelColors[idx % modelColors.length]}
                          fill={modelColors[idx % modelColors.length]}
                          fillOpacity={0.3}
                          name={model}
                          connectNulls
                        />
                      ))}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              No time series data available
            </div>
          )}
        </CardContent>
      </Card>

      {/* Trend Analysis */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Trend Analysis
          </CardTitle>
          <CardDescription>
            How each model's performance has changed from first to last run
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 px-4 font-semibold">Model</th>
                  <th className="text-right py-3 px-4 font-semibold">First Run</th>
                  <th className="text-right py-3 px-4 font-semibold">Latest Run</th>
                  <th className="text-right py-3 px-4 font-semibold">Change</th>
                  <th className="text-center py-3 px-4 font-semibold">Trend</th>
                  <th className="text-center py-3 px-4 font-semibold">Test Runs</th>
                </tr>
              </thead>
              <tbody>
                {modelTrends.map((trend) => (
                  <tr key={trend.model} className="border-b hover:bg-gray-50">
                    <td className="py-3 px-4 font-medium">{trend.model}</td>
                    <td className="text-right py-3 px-4">{trend.firstRun}%</td>
                    <td className="text-right py-3 px-4">{trend.lastRun}%</td>
                    <td className={`text-right py-3 px-4 font-semibold ${
                      trend.change === 'N/A' ? 'text-gray-400' :
                      parseFloat(trend.change) > 0.5 ? 'text-green-600' : 
                      parseFloat(trend.change) < -0.5 ? 'text-red-600' : 
                      'text-gray-600'
                    }`}>
                      {trend.change === 'N/A' ? 'N/A' : 
                       parseFloat(trend.change) === 0 ? '0%' :
                       `${parseFloat(trend.change) > 0 ? '+' : ''}${trend.change}%`}
                    </td>
                    <td className="text-center py-3 px-4">
                      {trend.trend === 'improving' && (
                        <Badge className="bg-green-100 text-green-800 border-green-300">📈 Improving</Badge>
                      )}
                      {trend.trend === 'declining' && (
                        <Badge className="bg-red-100 text-red-800 border-red-300">📉 Declining</Badge>
                      )}
                      {trend.trend === 'stable' && (
                        <Badge className="bg-blue-100 text-blue-800 border-blue-300">➡️ Stable</Badge>
                      )}
                      {trend.trend === 'single-run' && (
                        <Badge className="bg-yellow-100 text-yellow-800 border-yellow-300">⏱️ Only 1 Run</Badge>
                      )}
                      {trend.trend === 'no-data' && (
                        <Badge variant="outline" className="text-gray-500">❌ No Data</Badge>
                      )}
                    </td>
                    <td className="text-center py-3 px-4">{trend.runs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Key Insights */}
      <Card className="border-purple-200 bg-purple-50">
        <CardHeader>
          <CardTitle className="text-purple-900">📊 Key Insights</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-purple-900">
          <ul className="space-y-2">
            {modelTrends.filter(t => parseFloat(t.change) > 5).length > 0 && (
              <li>
                <strong>🚀 Significant Improvements:</strong>{' '}
                {modelTrends.filter(t => parseFloat(t.change) > 5).map(t => t.model).join(', ')}{' '}
                showing strong upward trend
              </li>
            )}
            {modelTrends.filter(t => parseFloat(t.change) < -5).length > 0 && (
              <li>
                <strong>⚠️ Performance Drops:</strong>{' '}
                {modelTrends.filter(t => parseFloat(t.change) < -5).map(t => t.model).join(', ')}{' '}
                showing declining performance - may need investigation
              </li>
            )}
            {modelTrends.filter(t => Math.abs(parseFloat(t.change)) <= 5).length > 0 && (
              <li>
                <strong>✅ Consistent Performance:</strong>{' '}
                {modelTrends.filter(t => Math.abs(parseFloat(t.change)) <= 5).map(t => t.model).join(', ')}{' '}
                maintaining stable accuracy
              </li>
            )}
            <li className="mt-3 pt-3 border-t border-purple-200">
              <strong>📈 Total Test Runs:</strong> {sortedRuns.length} runs tracked over time
            </li>
          </ul>
        </CardContent>
      </Card>
    </>
  );
}

// Database Tab Component
function DatabaseTab({ results, models }: { results: TestResult[], models: string[] }) {
  const databases = Array.from(new Set(results.map(r => r.database)));
  
  const dbModelPerf = databases.map(db => {
    const row: any = { database: db };
    models.forEach(model => {
      const modelDbResults = results.filter(r => r.database === db && r.model === model);
      if (modelDbResults.length > 0) {
        row[model] = (modelDbResults.reduce((sum, r) => sum + r.overall_f1, 0) / modelDbResults.length) * 100;
      } else {
        row[model] = 0;
      }
    });
    return row;
  });

  // Find best model for each database
  const bestForDb: any = {};
  databases.forEach(db => {
    let bestModel = '';
    let bestF1 = 0;
    models.forEach(model => {
      const row = dbModelPerf.find(r => r.database === db);
      if (row && row[model] > bestF1) {
        bestF1 = row[model];
        bestModel = model;
      }
    });
    bestForDb[db] = { model: bestModel, f1: bestF1 };
  });

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Which Model is Best for Each Database?</CardTitle>
          <CardDescription>Some models may excel at Oracle but struggle with PostgreSQL</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={dbModelPerf}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="database" />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Legend />
              {models.map((model, idx) => (
                <Bar 
                  key={model} 
                  dataKey={model} 
                  fill={['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444'][idx % 5]} 
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Performance Table</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                  <th className="text-left p-2 font-medium">Database</th>
                  {models.map(model => (
                    <th key={model} className="text-right p-2 font-medium">{model.substring(0, 15)}</th>
                  ))}
                    </tr>
                  </thead>
                  <tbody>
                {dbModelPerf.map((row) => (
                  <tr key={row.database} className="border-b hover:bg-muted/50">
                    <td className="p-2 font-medium">{row.database}</td>
                    {models.map(model => (
                      <td key={model} className="p-2 text-right">
                        {row[model] > 0 ? (
                          <Badge variant={row[model] === Math.max(...models.map(m => row[m] || 0)) ? "default" : "secondary"}>
                            {row[model].toFixed(1)}%
                          </Badge>
                        ) : '-'}
                        </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Best Model for Each Database</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {databases.map(db => (
              <div key={db} className="flex items-center justify-between p-3 bg-muted/50 rounded">
                <div>
                  <p className="font-medium">{db}</p>
                  <p className="text-sm text-muted-foreground">{bestForDb[db].model}</p>
                </div>
                <Badge className="bg-green-600">{bestForDb[db].f1.toFixed(1)}%</Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </>
  );
}

// Domain Tab Component
function DomainTab({ results, models }: { results: TestResult[], models: string[] }) {
  const extractDomain = (schema: string) => {
    const parts = schema.split('_');
    return parts.length > 1 ? parts[1].charAt(0).toUpperCase() + parts[1].slice(1) : 'Unknown';
  };

  const domains = Array.from(new Set(results.map(r => extractDomain(r.schema))));
  
  const domainModelPerf = domains.map(domain => {
    const row: any = { domain };
    models.forEach(model => {
      const modelDomainResults = results.filter(r => extractDomain(r.schema) === domain && r.model === model);
      if (modelDomainResults.length >= 2) {  // Only if sufficient data
        row[model] = (modelDomainResults.reduce((sum, r) => sum + r.overall_f1, 0) / modelDomainResults.length) * 100;
      }
    });
    return row;
  }).filter(row => Object.keys(row).length > 2)  // Only domains with model data
    .slice(0, 10);  // Top 10 domains

  // Model championship count
  const championshipCount: any = {};
  models.forEach(model => {
    championshipCount[model] = 0;
  });

  domainModelPerf.forEach(row => {
    const modelScores = models.map(model => row[model] || 0);
    const maxScore = Math.max(...modelScores);
    const winningModel = models[modelScores.indexOf(maxScore)];
    if (maxScore > 0) {
      championshipCount[winningModel]++;
    }
  });

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Which Model is Best for Each Domain?</CardTitle>
          <CardDescription>Healthcare vs Finance vs Ecommerce - different models may excel in different domains</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={domainModelPerf} layout="horizontal">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="domain" />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Legend />
              {models.map((model, idx) => (
                <Bar 
                  key={model} 
                  dataKey={model} 
                  fill={['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b'][idx % 4]} 
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Domain Championships</CardTitle>
            <CardDescription>How many domains each model wins</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(championshipCount)
                .sort(([, a]: any, [, b]: any) => b - a)
                .map(([model, wins]: any) => (
                  <div key={model} className="flex items-center justify-between">
                    <span className="text-sm font-medium">{model}</span>
                    <Badge variant={wins > 0 ? "default" : "secondary"}>{wins} domains</Badge>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Performance Table</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-background">
                  <tr className="border-b">
                    <th className="text-left p-2 font-medium">Domain</th>
                    {models.map(model => (
                      <th key={model} className="text-right p-2 font-medium">{model.substring(0, 10)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {domainModelPerf.map((row) => (
                    <tr key={row.domain} className="border-b hover:bg-muted/50">
                      <td className="p-2 font-medium">{row.domain}</td>
                      {models.map(model => (
                        <td key={model} className="p-2 text-right">
                          {row[model] ? `${row[model].toFixed(1)}%` : '-'}
                        </td>
                      ))}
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

// Object Types Tab Component  
function ObjectTypesTab({ results, models }: { results: TestResult[], models: string[] }) {
  const [composition, setComposition] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchComposition = async () => {
      try {
        const response = await fetch(getApiUrl("api/dataset-composition"));
        const data = await response.json();
        setComposition(data);
      } catch (error) {
        console.error("Error fetching composition:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchComposition();
  }, []);

  if (loading) {
    return <Card><CardContent className="py-8 text-center">Loading object types...</CardContent></Card>;
  }

  if (!composition || composition.objects.length === 0) {
    return <Card><CardContent className="py-8 text-center">No object type data available</CardContent></Card>;
  }

  const formatTypeName = (type: string) => {
    return type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  // Calculate model performance on node detection (objects) for comparison
  const modelNodePerformance = models.map(model => {
    const modelResults = results.filter(r => r.model === model && r.status === 'success');
    const avgNodeF1 = modelResults.length > 0 
      ? (modelResults.reduce((sum, r) => sum + (r.node_f1 || 0), 0) / modelResults.length) * 100
      : 0;
    return { model, avgNodeF1, tests: modelResults.length };
  });

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Objects: SQL Building Blocks</CardTitle>
          <CardDescription>
            The different types of SQL components in your test dataset - see how models compare on detecting them
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            {/* Show object type composition */}
            <div>
              <h3 className="font-semibold mb-3">Dataset Composition</h3>
              <div className="space-y-3">
                {composition.objects.map((obj: any) => (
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
              <div className="mt-4 pt-4 border-t text-sm text-muted-foreground">
                <strong>Total:</strong> {composition.total_objects.toLocaleString()} objects across {composition.total_schemas.toLocaleString()} schemas
              </div>
            </div>

            {/* Show model performance comparison */}
            <div>
              <h3 className="font-semibold mb-3">Model Performance on Object Detection</h3>
              <div className="space-y-4">
                {modelNodePerformance.map((perf) => (
                  <div key={perf.model} className="space-y-1">
                    <div className="flex justify-between items-center text-sm">
                      <span className="font-medium">{perf.model}</span>
                      <span className="text-muted-foreground">
                        {perf.avgNodeF1.toFixed(1)}% F1 ({perf.tests} tests)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-3">
                      <div 
                        className="bg-green-500 h-3 rounded-full transition-all duration-500"
                        style={{ width: `${perf.avgNodeF1}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Show which model is better */}
      <Card className="border-blue-200 bg-blue-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-blue-900">
            <Award className="h-5 w-5" />
            Best for Object Detection
          </CardTitle>
        </CardHeader>
        <CardContent className="text-blue-900">
          <p className="text-sm">
            <strong>{modelNodePerformance.reduce((best, curr) => curr.avgNodeF1 > best.avgNodeF1 ? curr : best).model}</strong>
            {' '}performs best at identifying SQL objects with{' '}
            <strong>{modelNodePerformance.reduce((best, curr) => curr.avgNodeF1 > best.avgNodeF1 ? curr : best).avgNodeF1.toFixed(1)}% F1 score</strong>.
          </p>
        </CardContent>
      </Card>
    </>
  );
}

// Legacy fallback code - if we had per_type_metrics
function ObjectTypesTabLegacy({ results, models }: { results: TestResult[], models: string[] }) {
  const objectTypeStats: Record<string, Record<string, number[]>> = {};

  results.forEach(r => {
    if (r.per_type_metrics) {
      Object.entries(r.per_type_metrics).forEach(([type, metrics]: [string, any]) => {
        if (!objectTypeStats[type]) {
          objectTypeStats[type] = {};
          models.forEach(model => {
            objectTypeStats[type][model] = [];
          });
        }
        if (objectTypeStats[type][r.model]) {
          objectTypeStats[type][r.model].push(metrics.f1 || 0);
        }
      });
    }
  });

  const objectData = Object.entries(objectTypeStats).map(([type, modelData]) => {
    const row: any = {
      type: type.charAt(0).toUpperCase() + type.slice(1)
    };
    models.forEach(model => {
      const scores = modelData[model] || [];
      if (scores.length > 0) {
        row[model] = (scores.reduce((a, b) => a + b, 0) / scores.length) * 100;
      } else {
        row[model] = 0;
      }
    });
    return row;
  }).sort((a, b) => {
    const aMax = Math.max(...models.map(m => a[m] || 0));
    const bMax = Math.max(...models.map(m => b[m] || 0));
    return bMax - aMax;
  });

  // Find champions for each object type
  const objectChampions: any = {};
  objectData.forEach(obj => {
    const modelScores = models.map(model => ({ model, score: obj[model] || 0 }));
    const best = modelScores.reduce((a, b) => a.score > b.score ? a : b);
    if (best.score > 0) {
      objectChampions[obj.type] = best;
    }
  });

  // Check if we have any data - if not, show main version
  if (objectData.length === 0) {
    // Show model comparison using node_f1 by database and domain
    const byDatabase: Record<string, Record<string, number[]>> = {};
    const byDomain: Record<string, Record<string, number[]>> = {};
    
    results.forEach(r => {
      if (r.status === 'success') {
        // By Database
        if (!byDatabase[r.database]) {
          byDatabase[r.database] = {};
          models.forEach(m => byDatabase[r.database][m] = []);
        }
        if (byDatabase[r.database][r.model]) {
          byDatabase[r.database][r.model].push((r.node_f1 || 0) * 100);
        }
        
        // By Domain
        const domain = r.schema?.split('_')[1] || 'unknown';
        if (!byDomain[domain]) {
          byDomain[domain] = {};
          models.forEach(m => byDomain[domain][m] = []);
        }
        if (byDomain[domain][r.model]) {
          byDomain[domain][r.model].push((r.node_f1 || 0) * 100);
        }
      }
    });
    
    const dbData = Object.entries(byDatabase).map(([db, modelScores]) => {
      const row: any = { name: db };
      models.forEach(model => {
        const scores = modelScores[model] || [];
        row[model] = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
      });
      return row;
    });
    
    const domainData = Object.entries(byDomain).map(([domain, modelScores]) => {
      const row: any = { name: domain.charAt(0).toUpperCase() + domain.slice(1) };
      models.forEach(model => {
        const scores = modelScores[model] || [];
        row[model] = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
      });
      return row;
    });
    
    return (
      <>
        <Card>
          <CardHeader>
            <CardTitle>Object Detection: Model Comparison</CardTitle>
            <CardDescription>Compare model performance on object detection by database and domain</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h3 className="font-semibold mb-4">By Database Type</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={dbData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Legend />
                    {models.map((model, idx) => (
                      <Bar key={model} dataKey={model} fill={['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'][idx % 5]} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
              
              <div>
                <h3 className="font-semibold mb-4">By Business Domain</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={domainData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Legend />
                    {models.map((model, idx) => (
                      <Bar key={model} dataKey={model} fill={['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'][idx % 5]} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </CardContent>
        </Card>
        
          <Card className="border-blue-200 bg-blue-50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-blue-900">
              <Info className="h-5 w-5" />
              About These Metrics
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-blue-900">
            <p>
              These show overall object detection performance (Node F1) by database and domain. 
              For detailed breakdowns by specific object types (tables, views, procedures), run new tests through the Run Tests page.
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
          <CardTitle>Object Detection Accuracy by Model</CardTitle>
          <CardDescription>Which model best detects each object type?</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={objectData.slice(0, 10)}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="type" />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Legend />
              {models.map((model, idx) => (
                <Bar 
                  key={model} 
                  dataKey={model} 
                  fill={['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b'][idx % 4]} 
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Object Type Champions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {Object.entries(objectChampions).map(([type, data]: any) => (
                <div key={type} className="flex items-center justify-between p-2 bg-muted/50 rounded">
                  <span className="text-sm font-medium">{type}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{data.model.substring(0, 15)}</span>
                    <Badge>{data.score.toFixed(1)}%</Badge>
        </div>
      </div>
              ))}
    </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Performance Table</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-background">
                  <tr className="border-b">
                    <th className="text-left p-2 font-medium">Type</th>
                    {models.map(model => (
                      <th key={model} className="text-right p-2 font-medium">{model.substring(0, 10)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {objectData.map((row) => (
                    <tr key={row.type} className="border-b hover:bg-muted/50">
                      <td className="p-2 font-medium">{row.type}</td>
                      {models.map(model => (
                        <td key={model} className="p-2 text-right">
                          {row[model] > 0 ? `${row[model].toFixed(1)}%` : '-'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Insights */}
      {objectData.some(obj => {
        const scores = models.map(m => obj[m] || 0);
        return Math.max(...scores) - Math.min(...scores.filter(s => s > 0)) > 25;
      }) && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-yellow-900">
              <AlertTriangle className="h-5 w-5" />
              Significant Performance Gaps
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-yellow-900">
            <p>Some object types show large performance differences between models. Consider using the best model for each specific object type if precision is critical.</p>
          </CardContent>
        </Card>
      )}
    </>
  );
}

// Dependencies Tab Component
function DependenciesTab({ results, models }: { results: TestResult[], models: string[] }) {
  const [composition, setComposition] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchComposition = async () => {
      try {
        const response = await fetch(getApiUrl("api/dataset-composition"));
        const data = await response.json();
        setComposition(data);
      } catch (error) {
        console.error("Error fetching composition:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchComposition();
  }, []);

  if (loading) {
    return <Card><CardContent className="py-8 text-center">Loading dependency types...</CardContent></Card>;
  }

  if (!composition || composition.dependencies.length === 0) {
    return <Card><CardContent className="py-8 text-center">No dependency type data available</CardContent></Card>;
  }

  const formatTypeName = (type: string) => {
    return type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  // Calculate model performance on edge detection (dependencies) for comparison
  const modelEdgePerformance = models.map(model => {
    const modelResults = results.filter(r => r.model === model && r.status === 'success');
    const avgEdgeF1 = modelResults.length > 0 
      ? (modelResults.reduce((sum, r) => sum + (r.edge_f1 || 0), 0) / modelResults.length) * 100
      : 0;
    return { model, avgEdgeF1, tests: modelResults.length };
  });

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Dependencies: How Things Connect</CardTitle>
          <CardDescription>
            The different ways SQL objects use each other - see how models compare on detecting them
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            {/* Show dependency type composition */}
            <div>
              <h3 className="font-semibold mb-3">Dataset Composition</h3>
              <div className="space-y-3">
                {composition.dependencies.map((dep: any) => (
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
              <div className="mt-4 pt-4 border-t text-sm text-muted-foreground">
                <strong>Total:</strong> {composition.total_dependencies.toLocaleString()} dependencies across {composition.total_schemas.toLocaleString()} schemas
              </div>
            </div>

            {/* Show model performance comparison */}
            <div>
              <h3 className="font-semibold mb-3">Model Performance on Dependency Detection</h3>
              <div className="space-y-4">
                {modelEdgePerformance.map((perf) => (
                  <div key={perf.model} className="space-y-1">
                    <div className="flex justify-between items-center text-sm">
                      <span className="font-medium">{perf.model}</span>
                      <span className="text-muted-foreground">
                        {perf.avgEdgeF1.toFixed(1)}% F1 ({perf.tests} tests)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-3">
                      <div 
                        className="bg-purple-500 h-3 rounded-full transition-all duration-500"
                        style={{ width: `${perf.avgEdgeF1}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Show which model is better */}
      <Card className="border-purple-200 bg-purple-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-purple-900">
            <Award className="h-5 w-5" />
            Best for Dependency Detection
          </CardTitle>
        </CardHeader>
        <CardContent className="text-purple-900">
          <p className="text-sm">
            <strong>{modelEdgePerformance.reduce((best, curr) => curr.avgEdgeF1 > best.avgEdgeF1 ? curr : best).model}</strong>
            {' '}performs best at detecting dependencies with{' '}
            <strong>{modelEdgePerformance.reduce((best, curr) => curr.avgEdgeF1 > best.avgEdgeF1 ? curr : best).avgEdgeF1.toFixed(1)}% F1 score</strong>.
          </p>
        </CardContent>
      </Card>
    </>
  );
}

// Legacy fallback - keeping old code just in case
function DependenciesTabLegacy({ results, models }: { results: TestResult[], models: string[] }) {
  const edgeTypeStats: Record<string, Record<string, number[]>> = {};

  results.forEach(r => {
    if (r.edge_type_metrics) {
      Object.entries(r.edge_type_metrics).forEach(([type, metrics]: [string, any]) => {
        if (!edgeTypeStats[type]) {
          edgeTypeStats[type] = {};
          models.forEach(model => {
            edgeTypeStats[type][model] = [];
          });
        }
        if (edgeTypeStats[type][r.model]) {
          edgeTypeStats[type][r.model].push(metrics.f1 || 0);
        }
      });
    }
  });

  const formatEdgeType = (type: string) => {
    return type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  const edgeData = Object.entries(edgeTypeStats).map(([type, modelData]) => {
    const row: any = {
      type: formatEdgeType(type),
      rawType: type
    };
    models.forEach(model => {
      const scores = modelData[model] || [];
      if (scores.length > 0) {
        row[model] = (scores.reduce((a, b) => a + b, 0) / scores.length) * 100;
      } else {
        row[model] = 0;
      }
    });
    return row;
  }).sort((a, b) => {
    const aMax = Math.max(...models.map(m => a[m] || 0));
    const bMax = Math.max(...models.map(m => b[m] || 0));
    return bMax - aMax;
  }).slice(0, 15);  // Top 15 dependency types

  // Find champions
  const depChampions: any = {};
  edgeData.forEach(dep => {
    const modelScores = models.map(model => ({ model, score: dep[model] || 0 }));
    const best = modelScores.reduce((a, b) => a.score > b.score ? a : b);
    if (best.score > 0) {
      depChampions[dep.type] = best;
    }
  });

  // Check if we have any data - if not, show main version
  if (edgeData.length === 0) {
    // Show model comparison using edge_f1 by database and domain
    const byDatabase: Record<string, Record<string, number[]>> = {};
    const byDomain: Record<string, Record<string, number[]>> = {};
    
    results.forEach(r => {
      if (r.status === 'success') {
        // By Database
        if (!byDatabase[r.database]) {
          byDatabase[r.database] = {};
          models.forEach(m => byDatabase[r.database][m] = []);
        }
        if (byDatabase[r.database][r.model]) {
          byDatabase[r.database][r.model].push((r.edge_f1 || 0) * 100);
        }
        
        // By Domain
        const domain = r.schema?.split('_')[1] || 'unknown';
        if (!byDomain[domain]) {
          byDomain[domain] = {};
          models.forEach(m => byDomain[domain][m] = []);
        }
        if (byDomain[domain][r.model]) {
          byDomain[domain][r.model].push((r.edge_f1 || 0) * 100);
        }
      }
    });
    
    const dbData = Object.entries(byDatabase).map(([db, modelScores]) => {
      const row: any = { name: db };
      models.forEach(model => {
        const scores = modelScores[model] || [];
        row[model] = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
      });
      return row;
    });
    
    const domainData = Object.entries(byDomain).map(([domain, modelScores]) => {
      const row: any = { name: domain.charAt(0).toUpperCase() + domain.slice(1) };
      models.forEach(model => {
        const scores = modelScores[model] || [];
        row[model] = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
      });
      return row;
    });
    
    return (
      <>
        <Card>
          <CardHeader>
            <CardTitle>Dependency Detection: Model Comparison</CardTitle>
            <CardDescription>Compare model performance on dependency detection by database and domain</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h3 className="font-semibold mb-4">By Database Type</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={dbData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Legend />
                    {models.map((model, idx) => (
                      <Bar key={model} dataKey={model} fill={['#8b5cf6', '#ec4899', '#f59e0b', '#ef4444', '#3b82f6'][idx % 5]} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
              
              <div>
                <h3 className="font-semibold mb-4">By Business Domain</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={domainData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Legend />
                    {models.map((model, idx) => (
                      <Bar key={model} dataKey={model} fill={['#8b5cf6', '#ec4899', '#f59e0b', '#ef4444', '#3b82f6'][idx % 5]} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="border-blue-200 bg-blue-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-blue-900">
              <Info className="h-5 w-5" />
              About These Metrics
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-blue-900">
            <p>
              These show overall dependency detection performance (Edge F1) by database and domain. 
              For detailed breakdowns by specific dependency types (foreign keys, joins, subqueries), run new tests through the Run Tests page.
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
          <CardTitle>Dependency Detection Accuracy by Model</CardTitle>
          <CardDescription>Which model best detects each dependency type?</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={500}>
            <BarChart data={edgeData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" domain={[0, 100]} />
              <YAxis dataKey="type" type="category" width={150} />
              <Tooltip />
              <Legend />
              {models.map((model, idx) => (
                <Bar 
                  key={model} 
                  dataKey={model} 
                  fill={['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b'][idx % 4]} 
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Dependency Type Champions</CardTitle>
            <CardDescription>Best model for each dependency type</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {Object.entries(depChampions)
                .sort(([, a]: any, [, b]: any) => b.score - a.score)
                .slice(0, 10)
                .map(([type, data]: any) => (
                  <div key={type} className="flex items-center justify-between p-2 bg-muted/50 rounded">
                    <span className="text-sm font-medium">{type}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground truncate max-w-[100px]">
                        {data.model.substring(0, 15)}
                      </span>
                      <Badge>{data.score.toFixed(1)}%</Badge>
                    </div>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Complex Dependencies</CardTitle>
            <CardDescription>Performance on challenging relationship types</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {edgeData
                .filter(dep => ['cte', 'trigger', 'subquery', 'recursive'].some(keyword => 
                  dep.rawType.toLowerCase().includes(keyword)
                ))
                .slice(0, 5)
                .map(dep => {
                  const bestModel = models.reduce((best, model) => 
                    (dep[model] || 0) > (dep[best] || 0) ? model : best
                  , models[0]);
                  return (
                    <div key={dep.type} className="p-3 bg-muted/50 rounded">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium">{dep.type}</span>
                        <Badge variant={dep[bestModel] > 80 ? "default" : "secondary"}>
                          {dep[bestModel]?.toFixed(1)}%
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Best: {bestModel.substring(0, 20)}
                      </p>
                    </div>
                  );
                })}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Performance Table</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background">
                <tr className="border-b">
                  <th className="text-left p-2 font-medium">Dependency Type</th>
                  {models.map(model => (
                    <th key={model} className="text-right p-2 font-medium">{model.substring(0, 10)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {edgeData.map((row) => (
                  <tr key={row.type} className="border-b hover:bg-muted/50">
                    <td className="p-2 font-medium">{row.type}</td>
                    {models.map(model => {
                      const value = row[model];
                      const isMax = value > 0 && value === Math.max(...models.map(m => row[m] || 0));
                      return (
                        <td key={model} className="p-2 text-right">
                          {value > 0 ? (
                            <Badge variant={isMax ? "default" : "secondary"}>
                              {value.toFixed(1)}%
                            </Badge>
                          ) : '-'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {edgeData.some(dep => {
        const scores = models.map(m => dep[m] || 0).filter(s => s > 0);
        return scores.length > 1 && Math.max(...scores) - Math.min(...scores) > 30;
      }) && (
        <Card className="border-red-200 bg-red-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-900">
              <AlertTriangle className="h-5 w-5" />
              Large Performance Gaps
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-red-900">
            <p>
              Some dependency types show very large performance differences (&gt;30%) between models. 
              For critical applications, consider using different models for different dependency types,
              or focus training efforts on the weakest areas.
            </p>
          </CardContent>
        </Card>
      )}
    </>
  );
}
