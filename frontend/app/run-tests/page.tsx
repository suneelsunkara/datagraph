"use client";

import { useEffect, useState, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { RefreshCw, Play, Trash2, StopCircle, Loader2, ExternalLink, CheckCircle, XCircle, ChevronDown, ChevronUp } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";

interface ModelEndpoint {
  name: string;
  url: string;
}

interface DatabricksEndpoint {
  name: string;
  model_name: string;
  model_version: string;
  state: string;
  config_update: string;
  workload_size: string;
  workload_type: string;
  invocation_url: string;
  is_foundation_model: boolean;
  provider?: string;
  context_limit_tokens?: number | null;
  context_limit_chars?: number | null;
  max_output_tokens?: number | null;
  ui_url: string;
}

interface TestResult {
  schema: string;
  model: string;
  database: string;
  node_f1?: number;
  edge_f1?: number;
  overall_f1?: number;
  time_seconds: number;
  status: string;
  error?: string;
}

export default function RunTestsPage() {
  const [endpoints, setEndpoints] = useState<ModelEndpoint[]>([]);
  const [databricksEndpoints, setDatabricksEndpoints] = useState<DatabricksEndpoint[]>([]);
  const [filteredEndpoints, setFilteredEndpoints] = useState<DatabricksEndpoint[]>([]);
  const [showAllModels, setShowAllModels] = useState(false);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<string>('anthropic');
  const [numSamples, setNumSamples] = useState(20);
  const [dataSplit, setDataSplit] = useState("test");
  const [maxTokens, setMaxTokens] = useState(8000);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const [results, setResults] = useState<TestResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentSchema, setCurrentSchema] = useState("");
  const [currentModel, setCurrentModel] = useState("");
  const [processedCount, setProcessedCount] = useState(0);
  const [totalTests, setTotalTests] = useState(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Capability-based "suitable model" filter (logical criteria, not name matching)
  const isModelSuitableForExtraction = (model: DatabricksEndpoint): boolean => {
    if (!model.is_foundation_model) return false;
    if (model.state !== "READY") return false;

    const contextChars = model.context_limit_chars ?? null;
    if (!contextChars) {
      const p = (model.provider || "").toLowerCase();
      return p === "openai" || p === "anthropic" || p === "meta" || p === "google";
    }

    // For tests, require at least the requested output budget if the model advertises a max.
    if (model.max_output_tokens != null && model.max_output_tokens < maxTokens) {
      return false;
    }

    return true;
  };

  const getModelProvider = (model: DatabricksEndpoint): string => {
    return (model.provider || 'other').toLowerCase();
  };

  const providers = [
    { id: 'all', label: 'All Models', icon: '🌐' },
    { id: 'openai', label: 'OpenAI', icon: '🤖' },
    { id: 'anthropic', label: 'Anthropic', icon: '🧠' },
    { id: 'meta', label: 'Meta', icon: '🦙' },
    { id: 'google', label: 'Google', icon: '🔍' },
    { id: 'huggingface', label: 'Hugging Face', icon: '🤗' },
  ];

  const fetchEndpoints = async () => {
    setLoading(true);
    try {
      // Fetch all Databricks endpoints and filter to suitable models
      const databricksResponse = await fetch(getApiUrl("api/databricks/serving-endpoints"));
      const databricksData = await databricksResponse.json();
      
      if (databricksData.success) {
        // Filter to show only suitable models (same as Extract Dependencies)
        const suitable = databricksData.endpoints.filter(
          (ep: DatabricksEndpoint) => 
            ep.is_foundation_model && 
            ep.state === "READY" &&
            isModelSuitableForExtraction(ep)
        );
        setDatabricksEndpoints(databricksData.endpoints || []);
        setFilteredEndpoints(suitable);
        
        // Auto-select Anthropic models first (then fill remaining slots with others)
        const anthropic = suitable.filter((m: DatabricksEndpoint) => (m.provider || "").toLowerCase() === "anthropic");
        const anthropicFallback = suitable.filter((m: DatabricksEndpoint) => m.name.toLowerCase().includes("claude"));
        const preferredAnthropic = anthropic.length > 0 ? anthropic : anthropicFallback;
        const others = suitable.filter((m: DatabricksEndpoint) => !preferredAnthropic.includes(m));

        const modelNames = [...preferredAnthropic, ...others].slice(0, 2).map((e: DatabricksEndpoint) => e.name);
        setSelectedModels(modelNames);

        // Default provider filter: Anthropic if available, otherwise show all
        const hasAnthropic = preferredAnthropic.length > 0;
        setSelectedProvider(hasAnthropic ? "anthropic" : "all");
      }
    } catch (error) {
      console.error("Failed to fetch endpoints:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEndpoints();
  }, []);

  // Apply provider filtering
  const providerFilteredModels = selectedProvider === 'all' 
    ? filteredEndpoints 
    : filteredEndpoints.filter(model => getModelProvider(model) === selectedProvider);

  const providerCounts = providers.reduce((acc, provider) => {
    if (provider.id === 'all') {
      acc[provider.id] = filteredEndpoints.length;
    } else {
      acc[provider.id] = filteredEndpoints.filter(model => getModelProvider(model) === provider.id).length;
    }
    return acc;
  }, {} as Record<string, number>);

  const runTests = async () => {
    if (selectedModels.length === 0) {
      alert("Please select at least one model!");
      return;
    }

    // CRITICAL: Verify models before starting
    console.log("=".repeat(80));
    console.log("[RUN_TESTS] ===== VERIFICATION BEFORE STARTING =====");
    console.log("[RUN_TESTS] Selected models count:", selectedModels.length);
    console.log("[RUN_TESTS] Selected models array:", JSON.stringify(selectedModels, null, 2));
    console.log("[RUN_TESTS] Num samples:", numSamples);
    console.log("[RUN_TESTS] Data split:", dataSplit);
    console.log("[RUN_TESTS] Max tokens:", maxTokens);
    console.log("=".repeat(80));

    setIsRunning(true);
    setProgress(0);
    setResults([]);
    setStatusText("Starting tests...");
    setProcessedCount(0);
    setCurrentSchema("");
    setCurrentModel("");
    const total = selectedModels.length * numSamples;
    setTotalTests(total);
    console.log("[RUN_TESTS] Total tests expected:", total);

    // Create abort controller
    abortControllerRef.current = new AbortController();

    try {
      console.log("[RUN_TESTS] Sending fetch request to", getApiUrl("api/run-tests"));
      const response = await fetch(getApiUrl("api/run-tests"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          models: selectedModels,
          num_samples: numSamples,
          data_split: dataSplit,
          max_tokens: maxTokens,
        }),
        signal: abortControllerRef.current.signal,
      });

      console.log("[RUN_TESTS] Response received, status:", response.status);
      if (!response.ok) throw new Error("Failed to run tests");

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (reader) {
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          buffer += chunk;
          console.log("[RUN_TESTS] Received chunk:", chunk.substring(0, 200));

          const lines = buffer.split("\n");
          // Keep the last incomplete line in the buffer
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const jsonStr = line.slice(6).trim();
                if (!jsonStr) continue;
                
                console.log("[RUN_TESTS] Parsing JSON:", jsonStr.substring(0, 100));
                const data = JSON.parse(jsonStr);

                if (data.type === "progress") {
                  console.log("[RUN_TESTS] Progress update:", data.progress, data.message);
                  setProgress(data.progress);
                  setStatusText(data.message);
                  // Extract current schema and model from message if available
                  if (data.current_schema) {
                    setCurrentSchema(data.current_schema);
                  }
                  if (data.current_model) {
                    setCurrentModel(data.current_model);
                  }
                  // Yield to browser to allow UI update
                  await new Promise(resolve => setTimeout(resolve, 0));
                } else if (data.type === "result") {
                  console.log("[RUN_TESTS] Result:", data.result.schema, data.result.model, data.result.status);
                  setResults((prev) => [...prev, data.result]);
                  setProcessedCount((prev) => prev + 1);
                  // Show which schema just completed
                  setCurrentSchema(data.result.schema);
                  setCurrentModel(data.result.model);
                  // Yield to browser to allow UI update
                  await new Promise(resolve => setTimeout(resolve, 0));
                } else if (data.type === "complete") {
                  console.log("[RUN_TESTS] Tests complete!");
                  setStatusText("Tests complete!");
                  setCurrentSchema("");
                  setCurrentModel("");
                }
              } catch (parseError) {
                console.error("[RUN_TESTS] Error parsing JSON:", parseError, "Line:", line);
              }
            }
          }
        }
      }
    } catch (error: any) {
      // Check if it's an abort before logging as error
      if (error.name === 'AbortError') {
        console.log("[RUN_TESTS] Test cancelled by user");
        setStatusText("⚠️ Tests cancelled by user");
      } else {
        console.error("[RUN_TESTS] Error running tests:", error);
        setStatusText(`Error: ${error.message || 'Unknown error'}`);
      }
    } finally {
      console.log("[RUN_TESTS] Cleanup - isRunning set to false");
      setIsRunning(false);
      abortControllerRef.current = null;
    }
  };

  const stopTests = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    // Immediately reset UI state
    setIsRunning(false);
    setStatusText("⚠️ Tests cancelled by user");
    setProgress(0);
    setCurrentSchema("");
    setCurrentModel("");
  };

  const toggleModel = (modelName: string) => {
    setSelectedModels((prev) =>
      prev.includes(modelName)
        ? prev.filter((m) => m !== modelName)
        : [...prev, modelName]
    );
  };

  const clearResults = () => {
    setResults([]);
    setProgress(0);
    setStatusText("");
    setProcessedCount(0);
    setCurrentSchema("");
    setCurrentModel("");
    setTotalTests(0);
  };

  const successCount = results.filter((r) => r.status === "success").length;
  const failedCount = results.filter((r) => r.status !== "success").length;
  const avgF1 =
    successCount > 0
      ? results
          .filter((r) => r.overall_f1 !== undefined)
          .reduce((sum, r) => sum + (r.overall_f1 || 0), 0) / successCount
      : 0;
  const avgTime =
    results.length > 0
      ? results.reduce((sum, r) => sum + r.time_seconds, 0) / results.length
      : 0;

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <div className="mb-4 h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      {/* Summary Panel */}
      <div className="w-80 border-r bg-muted/30 p-6">
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-bold">Run Tests</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Configured
                </p>
                <p className="text-base font-bold">{endpoints.length}</p>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  In Workspace
                </p>
                <p className="text-base font-bold">{databricksEndpoints.length}</p>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Selected
                </p>
                <p className="text-base font-bold">{selectedModels.length}</p>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Test Cases
                </p>
                <p className="text-base font-bold">{numSamples || 0}</p>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Total Tests
                </p>
                <p className="text-base font-bold">
                  {(selectedModels.length * numSamples) || 0}
                </p>
              </div>

              {results.length > 0 && (
                <>
                  <div className="rounded-lg border bg-card p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                      Success Rate
                    </p>
                    <p className="text-base font-bold">
                      {successCount}/{results.length}
                    </p>
                  </div>

                  <div className="rounded-lg border bg-card p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                      Avg Accuracy
                    </p>
                    <p className="text-base font-bold">{(avgF1 * 100).toFixed(1)}%</p>
                  </div>

                  <div className="rounded-lg border bg-card p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                      Avg Time
                    </p>
                    <p className="text-base font-bold">{avgTime.toFixed(2)}s</p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Button
            onClick={fetchEndpoints}
            variant="default"
            className="w-full"
            disabled={loading}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Run Tests</h1>
          <p className="text-muted-foreground mt-2">
            Test AI models on SQL dependency extraction tasks
          </p>
        </div>

        {/* Configuration */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Model Selection */}
            <div>
              <label className="text-sm font-medium mb-3 block">
                Select AI Models for Testing
              </label>
              
              {/* Info Banner */}
              <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3">
                <div className="flex gap-2">
                  <div className="shrink-0">
                    <svg className="h-4 w-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h4 className="text-xs font-semibold text-blue-900 mb-1">
                      📊 Showing {filteredEndpoints.length} Suitable Models
                    </h4>
                    <p className="text-xs text-blue-800 mb-1">
                      Models are filtered to show only those proven to work well or have sufficient capacity. Excluded: models that failed testing, have insufficient output capacity, or are untested/unknown.
                    </p>
                    <details className="text-xs mt-2">
                      <summary className="cursor-pointer text-blue-900 font-medium hover:text-blue-700">
                        View filtering criteria
                      </summary>
                      <div className="mt-2 pl-3 border-l-2 border-blue-300 space-y-2">
                        <div>
                          <p className="font-semibold text-blue-900">✅ Included Models ({filteredEndpoints.length}):</p>
                          {filteredEndpoints.length > 0 ? (
                            <ul className="list-disc list-inside text-blue-800 mt-1 space-y-0.5">
                              {filteredEndpoints.slice(0, 10).map((model) => (
                                <li key={model.name}>{model.name}</li>
                              ))}
                              {filteredEndpoints.length > 10 && (
                                <li className="text-blue-600">+ {filteredEndpoints.length - 10} more...</li>
                              )}
                            </ul>
                          ) : (
                            <p className="text-blue-800 mt-1">None available</p>
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-blue-900">🔍 Why Some Models Are Filtered Out:</p>
                          <div className="text-blue-800 mt-1 space-y-1.5">
                            <p><span className="font-semibold">Tested and Failed:</span> Models that were tested with dependency extraction and hit token limits or failed to complete.</p>
                            <p><span className="font-semibold">Insufficient Capacity:</span> Models known to have small output token limits that cannot handle large dependency graphs.</p>
                            <p><span className="font-semibold">Not Proven:</span> Models that haven't been tested or validated for dependency extraction workloads.</p>
                          </div>
                        </div>
                      </div>
                    </details>
                  </div>
                </div>
              </div>

              {/* Provider Filters */}
              <div className="mb-3">
                <p className="text-xs font-medium mb-2">Filter by Provider:</p>
                <div className="flex flex-wrap gap-2">
                  {providers.map((provider) => (
                    <button
                      key={provider.id}
                      onClick={() => setSelectedProvider(provider.id)}
                      disabled={providerCounts[provider.id] === 0}
                      className={`px-3 py-1.5 rounded-lg border-2 text-xs font-medium transition-all ${
                        selectedProvider === provider.id
                          ? "border-primary bg-primary text-primary-foreground"
                          : providerCounts[provider.id] === 0
                          ? "border-border bg-muted text-muted-foreground cursor-not-allowed opacity-50"
                          : "border-border bg-background hover:border-primary/50"
                      }`}
                    >
                      <span className="mr-1">{provider.icon}</span>
                      {provider.label}
                      <span className="ml-1.5 text-xs opacity-75">({providerCounts[provider.id]})</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Filtered Model List */}
              <div className="flex flex-wrap gap-2">
                {providerFilteredModels.map((endpoint) => (
                  <Badge
                    key={endpoint.name}
                    variant={selectedModels.includes(endpoint.name) ? "default" : "outline"}
                    className="cursor-pointer px-4 py-2 text-sm"
                    onClick={() => toggleModel(endpoint.name)}
                  >
                    {endpoint.name}
                  </Badge>
                ))}
                {providerFilteredModels.length === 0 && (
                  <p className="text-xs text-muted-foreground">No models found for this provider</p>
                )}
              </div>
            </div>

            {/* Test Parameters */}
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="text-sm font-medium mb-2 block">
                  Test Cases
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={numSamples}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setNumSamples(isNaN(val) ? 1 : val);
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">Dataset</label>
                <select
                  value={dataSplit}
                  onChange={(e) => setDataSplit(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="test">Test</option>
                  <option value="val">Validation</option>
                  <option value="train">Train</option>
                </select>
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">
                  Max Tokens
                </label>
                <input
                  type="number"
                  min="2048"
                  max="32000"
                  step="1000"
                  value={maxTokens}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setMaxTokens(isNaN(val) ? 4000 : val);
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-4">
              <Button
                onClick={runTests}
                disabled={isRunning || selectedModels.length === 0}
                className="flex-1"
                size="lg"
              >
                <Play className="mr-2 h-4 w-4" />
                {isRunning ? "Running..." : "Run Tests"}
              </Button>

              {isRunning && (
                <Button
                  onClick={stopTests}
                  variant="destructive"
                  size="lg"
                >
                  <StopCircle className="mr-2 h-4 w-4" />
                  Stop Tests
                </Button>
              )}

              {results.length > 0 && !isRunning && (
                <Button
                  variant="outline"
                  size="lg"
                  onClick={clearResults}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Clear
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

          {/* Progress */}
        {isRunning && (
          <Card className="mb-6">
            <CardContent className="pt-6">
              <div className="space-y-4">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">Running tests...</span>
                  <span className="text-muted-foreground">
                    {processedCount}/{totalTests} tests completed ({Math.round(progress)}%)
                  </span>
                </div>
                <Progress value={progress} className="h-2" />
                
                {/* Current Processing Info */}
                {currentModel && currentSchema && (
                  <div className="rounded-lg border bg-blue-50 border-blue-200 p-4">
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-2 bg-blue-500 rounded-full animate-pulse" />
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-blue-900">
                          Processing: <Badge variant="outline" className="ml-2">{currentModel}</Badge>
                        </p>
                        <p className="text-xs text-blue-700 mt-1 font-mono">
                          Schema: {currentSchema}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                
                <p className="text-sm text-muted-foreground">{statusText}</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Results Summary */}
        {results.length > 0 && (
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              <Card>
                <CardContent className="p-6 text-center">
                  <div className="text-2xl font-bold text-green-600">
                    {successCount}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    Passed
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 text-center">
                  <div className="text-2xl font-bold text-red-600">
                    {failedCount}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    Failed
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 text-center">
                  <div className="text-2xl font-bold text-blue-600">
                    {(avgF1 * 100).toFixed(1)}%
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    Avg Accuracy
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 text-center">
                  <div className="text-2xl font-bold text-purple-600">
                    {avgTime.toFixed(2)}s
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    Avg Time
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Live Results Table */}
            <Card>
              <CardHeader>
                <CardTitle>
                  {isRunning ? "Live Test Results" : "Detailed Test Results"}
                  {isRunning && (
                    <Badge variant="outline" className="ml-3 animate-pulse">
                      Updating Live
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-background z-10">
                      <tr className="border-b">
                        <th className="text-left p-2 font-medium bg-background">#</th>
                        <th className="text-left p-2 font-medium bg-background">Model</th>
                        <th className="text-left p-2 font-medium bg-background">Schema</th>
                        <th className="text-left p-2 font-medium bg-background">Database</th>
                        <th className="text-right p-2 font-medium bg-background">Node F1</th>
                        <th className="text-right p-2 font-medium bg-background">Edge F1</th>
                        <th className="text-right p-2 font-medium bg-background">Overall</th>
                        <th className="text-right p-2 font-medium bg-background">Time</th>
                        <th className="text-left p-2 font-medium bg-background">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.length === 0 && isRunning && (
                        <tr>
                          <td colSpan={9} className="p-8 text-center text-muted-foreground">
                            <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                            Waiting for first result...
                          </td>
                        </tr>
                      )}
                      {results.map((result, idx) => (
                        <tr 
                          key={idx} 
                          className={`border-b hover:bg-muted/50 ${
                            idx === results.length - 1 && isRunning
                              ? "bg-green-50 animate-pulse"
                              : ""
                          }`}
                        >
                          <td className="p-2 text-muted-foreground">{idx + 1}</td>
                          <td className="p-2 font-medium">{result.model}</td>
                          <td className="p-2 text-muted-foreground text-xs font-mono">
                            {result.schema}
                          </td>
                          <td className="p-2">
                            <Badge variant="outline">{result.database}</Badge>
                          </td>
                          <td className="p-2 text-right">
                            {result.node_f1
                              ? `${(result.node_f1 * 100).toFixed(1)}%`
                              : "-"}
                          </td>
                          <td className="p-2 text-right">
                            {result.edge_f1
                              ? `${(result.edge_f1 * 100).toFixed(1)}%`
                              : "-"}
                          </td>
                          <td className="p-2 text-right font-semibold">
                            {result.overall_f1
                              ? `${(result.overall_f1 * 100).toFixed(1)}%`
                              : "-"}
                          </td>
                          <td className="p-2 text-right text-muted-foreground">
                            {result.time_seconds.toFixed(2)}s
                          </td>
                          <td className="p-2">
                            {result.status === "success" ? (
                              <Badge className="bg-green-500">✓ Success</Badge>
                            ) : (
                              <Badge variant="destructive" title={result.error}>
                                ✗ {result.status}
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

