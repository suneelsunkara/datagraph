"use client";

export const dynamic = 'force-dynamic';

import { useState, useEffect, Suspense } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Cpu, CheckCircle2, AlertCircle, Loader2, ExternalLink, RefreshCw } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/page-header";

import { getToken } from "@/lib/auth";
import { apiFetch, getApiUrl } from "@/lib/api-config";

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
  supports_vision: boolean;
  provider?: string;
  released_at?: string | null;
  release_source?: string | null;
  context_limit_tokens?: number | null;
  context_limit_chars?: number | null;
  max_output_tokens?: number | null;
  ui_url: string;
}

interface ExtractionResult {
  nodes: number;
  edges: number;
  confidence: number;
  duration: number;
}

function ExtractPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");
  const sourceType = searchParams.get("type") || "sql";
  const usecaseId = searchParams.get("usecase");

  const [foundationModels, setFoundationModels] = useState<DatabricksEndpoint[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>("");
  const [selectedProvider, setSelectedProvider] = useState<string>("anthropic");
  const recencyMonths = 6;
  const [extracting, setExtracting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [sessionMetadata, setSessionMetadata] = useState<any>(null);
  const [fileSizeWarning, setFileSizeWarning] = useState<string | null>(null);
  const [loadingModels, setLoadingModels] = useState(true);

  useEffect(() => {
    fetchModels();
    fetchSessionMetadata();
  }, [sessionId]);

  const parseReleasedAt = (releasedAt: string | null | undefined): Date | null => {
    if (!releasedAt) return null;
    const d = new Date(releasedAt);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  const formatReleaseDate = (releasedAt: string | null | undefined): string => {
    const d = parseReleasedAt(releasedAt);
    if (!d) return "—";
    // Prefer an unambiguous format; locale-friendly but stable enough in the UI.
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
  };

  const monthsBetween = (a: Date, b: Date) => {
    const years = b.getFullYear() - a.getFullYear();
    const months = b.getMonth() - a.getMonth();
    return years * 12 + months + (b.getDate() >= a.getDate() ? 0 : -1);
  };

  const isModelTooOld = (model: DatabricksEndpoint, monthsCutoff: number): boolean => {
    const released = parseReleasedAt(model.released_at);
    if (!released) return false; // if missing, don't block selection
    const now = new Date();
    return monthsBetween(released, now) > monthsCutoff;
  };

  const sortByReleaseDateDesc = (models: DatabricksEndpoint[]) => {
    const withDates = [...models];
    withDates.sort((a, b) => {
      const da = parseReleasedAt(a.released_at);
      const db = parseReleasedAt(b.released_at);
      const ta = da ? da.getTime() : -Infinity;
      const tb = db ? db.getTime() : -Infinity;
      if (tb !== ta) return tb - ta;
      return a.name.localeCompare(b.name);
    });
    return withDates;
  };

  const fetchModels = async () => {
    setLoadingModels(true);
    try {
      // Fetch all Databricks endpoints and filter for foundation models only
      const databricksResponse = await apiFetch("api/databricks/serving-endpoints");
      const databricksData = await databricksResponse.json();
      
      if (databricksData.success) {
        // For image sources, filter to vision models only
        // For other sources, filter to text-only foundation models
        const isImageSource = sourceType === "image_sources";
        
        const foundationsUnsorted = databricksData.endpoints.filter(
          (ep: DatabricksEndpoint) => 
            ep.is_foundation_model && 
            ep.state === "READY" &&
            isModelSuitableForExtraction(ep) &&
            // For images: must support vision, otherwise: any text model
            (isImageSource ? ep.supports_vision : true)
        );
        const foundations = sortByReleaseDateDesc(foundationsUnsorted);
        setFoundationModels(foundations);
      
        // Default selection: prefer Anthropic/Claude if available, otherwise fall back to first.
        if (foundations.length > 0) {
          const selectable = foundations.filter((m: DatabricksEndpoint) => !isModelTooOld(m, recencyMonths));
          const preferredPool = selectable.length > 0 ? selectable : foundations;
          const preferred =
            preferredPool.find((m: DatabricksEndpoint) => (m.provider || "").toLowerCase() === "anthropic") ||
            // Fallback if backend isn't providing provider metadata yet
            preferredPool.find((m: DatabricksEndpoint) => m.name.toLowerCase().includes("claude")) ||
            preferredPool[0];
          setSelectedModel(selectable.length > 0 ? preferred.name : "");

          // Also default the provider filter to Anthropic if present; else show all.
          const hasAnthropic =
            foundations.some((m: DatabricksEndpoint) => (m.provider || "").toLowerCase() === "anthropic") ||
            foundations.some((m: DatabricksEndpoint) => m.name.toLowerCase().includes("claude"));
          setSelectedProvider(hasAnthropic ? "anthropic" : "all");
        }
      }
    } catch (error) {
      console.error("Failed to fetch foundation models:", error);
    } finally {
      setLoadingModels(false);
    }
  };

  const fetchSessionMetadata = async () => {
    if (!sessionId) return;
    
    try {
      const response = await apiFetch(`api/extraction-session/${sessionId}`, {
        headers: {
          "Authorization": `Bearer ${getToken()}`,
        },
      });
      
      if (response.ok) {
        const session = await response.json();
        setSessionMetadata(session);
        
        // Check for size warnings
        if (session.size_warnings && session.size_warnings.length > 0) {
          setFileSizeWarning(session.size_warnings.join("\n"));
        }
      }
    } catch (error) {
      console.error("Failed to fetch session metadata:", error);
    }
  };

  const selectModel = (modelName: string) => {
    setSelectedModel(modelName);
  };

  const getModelProvider = (model: DatabricksEndpoint): string => {
    return (model.provider || 'other').toLowerCase();
  };

  // Capability-based "suitable model" filter (logical criteria, not name matching)
  const isModelSuitableForExtraction = (model: DatabricksEndpoint): boolean => {
    // We only treat models as "suitable" if the backend can provide capability metadata.
    // Unknown/untested models will have null limits and are excluded by default.
    if (!model.is_foundation_model) return false;
    if (model.state !== 'READY') return false;

    const contextChars = model.context_limit_chars ?? null;

    // If backend hasn't been redeployed yet (no capability metadata),
    // fall back to allowing known providers so the UI doesn't show "no models".
    if (!contextChars) {
      const p = (model.provider || "").toLowerCase();
      return p === "openai" || p === "anthropic" || p === "meta" || p === "google";
    }

    // Minimum output capacity needed for JSON graphs (conservative).
    const minOutputTokens = 8000;
    if (model.max_output_tokens != null && model.max_output_tokens < minOutputTokens) {
      return false;
    }

    return true;
  };

  const providers = [
    { id: 'all', label: 'All Models', icon: '🌐' },
    { id: 'openai', label: 'OpenAI', icon: '🤖' },
    { id: 'anthropic', label: 'Anthropic', icon: '🧠' },
    { id: 'meta', label: 'Meta', icon: '🦙' },
    { id: 'google', label: 'Google', icon: '🔍' },
    { id: 'huggingface', label: 'Hugging Face', icon: '🤗' },
  ];

  const filteredModels = selectedProvider === 'all' 
    ? foundationModels 
    : foundationModels.filter(model => getModelProvider(model) === selectedProvider);

  const providerCounts = providers.reduce((acc, provider) => {
    if (provider.id === 'all') {
      acc[provider.id] = foundationModels.length;
    } else {
      acc[provider.id] = foundationModels.filter(model => getModelProvider(model) === provider.id).length;
    }
    return acc;
  }, {} as Record<string, number>);

  const selectableModelsCount = foundationModels.filter((m) => !isModelTooOld(m, recencyMonths)).length;

  const handleExtract = async () => {
    if (!selectedModel) return;

    setExtracting(true);
    setProgress(0);
    setStatus("Initializing extraction...");
    
    // Save session ID to localStorage so backend status indicator can fetch progress
    if (sessionId) {
      localStorage.setItem('lastSessionId', sessionId);
    }

    try {
      // Get the selected model details including invocation URL
      const modelDetails = foundationModels.find(m => m.name === selectedModel);
      if (!modelDetails) {
        throw new Error("Selected model not found");
      }

      // Determine which endpoint to use based on source type
      const isImageSource = sourceType === "image_sources";
      const apiEndpoint = isImageSource ? "api/extract-from-images" : "api/extract-dependencies";

      // Call actual extraction API
      setStatus(isImageSource ? "Processing images with Vision AI..." : "Calling AI model...");
      setProgress(20);

      const formData = new FormData();
      formData.append("session_id", sessionId || "");
      formData.append("model_name", selectedModel);
      formData.append("model_url", modelDetails.invocation_url);
      
      if (!isImageSource) {
        formData.append("strategy", "single");
      }

      const response = await apiFetch(apiEndpoint, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${getToken()}`,
        },
        body: formData,
      });

      // Handle response - treat 502/504 (proxy timeout) as successful start
      let initialData: any;
      
      if (response.ok) {
        // Success - parse the response
        initialData = await response.json();
        console.log("[EXTRACT] Initial response:", initialData);
      } else if (response.status === 502 || response.status === 504) {
        // Proxy timeout - extraction likely started successfully in background
        console.warn(`[EXTRACT] Got ${response.status} from proxy, assuming extraction started`);
        initialData = {
          session_id: sessionId,
          status: "processing",
          message: "Extraction started (backend processing)"
        };
      } else {
        // Real error (400, 401, 403, 500, etc.)
        const errorData = await response.json().catch(() => ({ detail: "Unknown error" }));
        let errorMessage = "Extraction failed";
        if (typeof errorData.detail === "string") {
          errorMessage = errorData.detail;
        } else if (Array.isArray(errorData.detail)) {
          errorMessage = errorData.detail.map((err: any) => 
            typeof err === "string" ? err : JSON.stringify(err)
          ).join(", ");
        } else if (errorData.detail) {
          errorMessage = JSON.stringify(errorData.detail);
        }
        
        setStatus(`❌ Extraction failed: ${errorMessage}`);
        setExtracting(false);
        return;
      }

      setProgress(30);
      setStatus("Extraction started, processing...");
      console.log("[EXTRACT] Proceeding with:", initialData);
      
      // If status is "processing", poll for completion
      if (initialData.status === "processing") {
        let pollAttempts = 0;
        const maxPollAttempts = 600; // 600 attempts * 2-5 seconds = 20-50 minutes max (for large files with hierarchical extraction)
        let consecutiveTimeouts = 0;
        
        while (pollAttempts < maxPollAttempts) {
          // Adaptive polling: slower when backend is busy (timing out)
          const pollInterval = consecutiveTimeouts > 2 ? 5000 : 2000;  // 5s if busy, 2s otherwise
          await new Promise(resolve => setTimeout(resolve, pollInterval));
          pollAttempts++;
          
          try {
            const statusResponse = await apiFetch(getApiUrl(`api/extraction-session/${sessionId}`), {
              method: "GET",
              headers: {
                "Authorization": `Bearer ${getToken()}`,
              },
            });
            
            // Handle gateway timeouts (504, 502, 503) gracefully - backend is just busy
            if (!statusResponse.ok) {
              if (statusResponse.status === 504 || statusResponse.status === 502 || statusResponse.status === 503) {
                // Gateway timeout - treat like a timeout error
                throw new Error("Gateway timeout - backend busy");
              }
              throw new Error(`Failed to fetch extraction status: ${statusResponse.status}`);
            }
            
            const statusData = await statusResponse.json();
            console.log("[EXTRACT] Poll attempt", pollAttempts, "status:", statusData.status);
            
            // Reset timeout counter on successful response
            consecutiveTimeouts = 0;
            
            // Update progress from backend if available, otherwise use time-based estimate
            if (statusData.extraction_progress) {
              const realProgress = statusData.extraction_progress.percent;
              const progressMessage = statusData.extraction_progress.message || "Processing...";
              setProgress(realProgress);
              setStatus(progressMessage);
              console.log("[EXTRACT] Real progress:", realProgress, "%", progressMessage);
            } else {
              // Fallback to time-based estimate if no real progress yet
              const estimatedProgress = Math.min(95, 30 + (pollAttempts * 65 / maxPollAttempts));
              setProgress(estimatedProgress);
              setStatus(`Extracting dependencies... (${Math.round(pollAttempts * 2)}s elapsed)`);
            }
            
            if (statusData.status === "completed") {
              // Only wait for `lakebase_saved` in hierarchical mode (usecase-backed sessions).
              // In legacy/non-hierarchical extractions, there is no Lakebase record to wait for.
              const isHierarchical = !!(statusData.usecase_id || usecaseId);
              const lakebaseReady = !isHierarchical || !!statusData.lakebase_saved;

              if (lakebaseReady) {
                // Extraction complete (and Lakebase saved if applicable)
                console.log(
                  "[EXTRACT] Extraction completed:",
                  { isHierarchical, lakebase_saved: statusData.lakebase_saved },
                  statusData.result
                );
              
              setProgress(100);
              setStatus("Extraction complete!");
              
              setResult({
                nodes: statusData.result?.nodes || 0,
                edges: statusData.result?.edges || 0,
                confidence: statusData.result?.confidence || 0,
                duration: statusData.result?.duration || 0,
              });

                // Dispatch event (hierarchy pages use this to refresh tree)
                console.log("[EXTRACT] Dispatching hierarchyUpdated event");
                window.dispatchEvent(new CustomEvent('hierarchyUpdated'));

              // Navigate to appropriate visualization page based on source type
              setTimeout(() => {
                const sourceType = statusData.source_type || searchParams.get("type") || "sql";
                if (sourceType === "databricks_catalog" || sourceType === "databricks") {
                  router.push(`/visualize-erd?session=${sessionId}${usecaseId ? `&usecase=${usecaseId}` : ''}`);
                } else {
                  router.push(`/visualize-dependencies?session=${sessionId}`);
                }
              }, 1000);
              return;
              } else {
                // Extraction complete but waiting for Lakebase save
                console.log("[EXTRACT] Extraction completed, waiting for Lakebase save...");
                setProgress(98);
                setStatus("Saving to database...");
                // Continue polling - don't return yet
              }
            } else if (statusData.status === "failed") {
              // Extraction failed
              throw new Error(statusData.error || "Extraction failed");
            }
            
          } catch (pollError) {
            // Don't throw error on timeout or gateway errors - backend is just busy with extraction
            const isTimeout = pollError instanceof Error && 
                             (pollError.message.includes("timeout") || pollError.message.includes("Gateway timeout"));
            
            if (isTimeout) {
              consecutiveTimeouts++;
              const timeoutType = pollError instanceof Error && pollError.message.includes("Gateway") ? "Gateway timeout (504)" : "Request timeout";
              console.log(`[EXTRACT] ⏳ ${timeoutType} #${consecutiveTimeouts} (backend busy) - continuing with time estimate...`);
              // Use time-based progress estimate since we can't reach backend
              const estimatedProgress = Math.min(95, 30 + (pollAttempts * 65 / maxPollAttempts));
              setProgress(estimatedProgress);
              setStatus(`Extracting... Backend processing (${timeoutType} - ${Math.round(pollAttempts * 2)}s elapsed)`);
            } else {
              // Real error (not a timeout/gateway error) - throw it
              console.error("[EXTRACT] ❌ Polling error:", pollError);
              throw pollError;
            }
          }
        }
        
        // If we reach here, polling timed out
        throw new Error("Extraction timed out after maximum wait time (20+ minutes). The file may be too large or complex for processing.");
      } else {
        // Legacy response format (direct result)
        setProgress(100);
        setStatus("Extraction complete!");
        
        setResult({
          nodes: initialData.nodes || 0,
          edges: initialData.edges || 0,
          confidence: initialData.confidence || 0,
          duration: initialData.duration || 0,
        });

        // Navigate to appropriate visualization page based on source type
        setTimeout(() => {
          const sourceType = initialData.source_type || searchParams.get("type") || "sql";
          if (sourceType === "databricks_catalog" || sourceType === "databricks") {
            router.push(`/visualize-erd?session=${sessionId}${usecaseId ? `&usecase=${usecaseId}` : ''}`);
          } else {
            router.push(`/visualize-dependencies?session=${sessionId}`);
          }
        }, 1000);
      }
    } catch (error) {
      // Only catch truly unexpected errors (network issues, etc.)
      console.error("[EXTRACT] Unexpected error during extraction:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      setStatus(`❌ ${errorMessage}`);
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="flex h-full">
      {/* Info Panel */}
      <div className="w-80 border-r bg-muted/30 p-6 overflow-auto">
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold mb-2">Extract & Process</h2>
            <p className="text-sm text-muted-foreground">
              Select AI models to extract dependencies
            </p>
          </div>

          <Card className="border-purple-200 bg-purple-50">
            <CardContent className="p-4">
              <h3 className="font-semibold text-purple-900 mb-2 text-sm">🎯 About</h3>
              <div className="text-xs text-purple-800 space-y-2">
                <div>
                  Select a foundation model from your Databricks workspace to extract SQL dependencies automatically.
                </div>
                <div className="pt-2 border-t border-purple-200">
                  <p className="font-semibold">📊 Smart Model Filtering</p>
                  <p className="mt-1">
                    Models are automatically filtered based on: proven success, sufficient output capacity, and known reliability. Excluded: models that failed, have insufficient capacity, or are unknown/untested. See "View filtering criteria" for details.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Session Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Session ID:</span>
                <span className="font-mono text-xs">{sessionId?.slice(0, 12)}...</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Source Type:</span>
                <span className="font-semibold capitalize">{sourceType}</span>
              </div>
              {sessionMetadata && sessionMetadata.total_chars !== undefined && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">File Size:</span>
                  <span className="font-semibold">{sessionMetadata.total_chars.toLocaleString()} chars</span>
                </div>
              )}
              {selectedModel && (
              <div className="flex justify-between">
                  <span className="text-muted-foreground">Model:</span>
                  <span className="font-semibold text-xs">{selectedModel}</span>
              </div>
              )}
            </CardContent>
          </Card>

          {/* File Size Notice */}
          {fileSizeWarning && (
            <Card className="border-blue-200 bg-blue-50">
              <CardContent className="p-4">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-blue-900 mb-1">Model Selection Tip</p>
                    <p className="text-xs text-blue-800 whitespace-pre-line">{fileSizeWarning}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {result && (
            <Card className="border-green-200 bg-green-50">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm text-green-900">✅ Results</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-green-800">
                <div className="flex justify-between">
                  <span>Objects Found:</span>
                  <span className="font-bold">{result.nodes}</span>
                </div>
                <div className="flex justify-between">
                  <span>Dependencies:</span>
                  <span className="font-bold">{result.edges}</span>
                </div>
                <div className="flex justify-between">
                  <span>Confidence:</span>
                  <span className="font-bold">{result.confidence}%</span>
                </div>
                <div className="flex justify-between">
                  <span>Duration:</span>
                  <span className="font-bold">{result.duration}s</span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        <PageHeader 
          title="Extract Dependencies"
          description={
            sourceType === "image_sources" 
              ? "Extract data models from diagrams using Vision AI"
              : "Select AI models and configure extraction settings"
          }
        />
        <div className="p-8">
          <div className="max-w-4xl mx-auto space-y-6">

          {/* Vision AI Banner for Image Sources */}
          {sourceType === "image_sources" && (
            <Card className="border-purple-200 bg-purple-50">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className="text-2xl">🎨</div>
                  <div>
                    <h3 className="font-semibold text-purple-900 mb-1">Vision AI Extraction</h3>
                    <p className="text-sm text-purple-800">
                      Your images will be processed using Claude Vision AI to extract tables, columns, and relationships.
                      The model will analyze diagram layouts, detect entities, and identify connections between them.
                    </p>
                    <p className="text-xs text-purple-700 mt-2">
                      ⚠️ Expected accuracy: 85-92% depending on image quality and diagram complexity
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Model Selection */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>1. Select Foundation Model</CardTitle>
              <CardDescription>
                    {sourceType === "image_sources" 
                      ? "Choose a vision-capable AI model to analyze diagram images"
                      : "Choose an AI model from your Databricks workspace"}
              </CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={fetchModels}
                  disabled={loadingModels}
                >
                  <RefreshCw className={`h-4 w-4 mr-2 ${loadingModels ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {loadingModels ? (
                <div className="text-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">Loading foundation models from workspace...</p>
                </div>
              ) : foundationModels.length === 0 ? (
                <div className="text-center py-8">
                  <AlertCircle className="h-12 w-12 mx-auto mb-4 text-yellow-500" />
                  <h3 className="text-lg font-semibold mb-2">
                    {sourceType === "image_sources" 
                      ? "No Vision Models Available" 
                      : "No Suitable Models Available"}
                  </h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    {sourceType === "image_sources"
                      ? "No vision-capable models found in your workspace. Deploy a Claude 3+, GPT-4V, or Gemini Vision model to use this feature."
                      : "No suitable models found. Models need to either: be proven to work, have sufficient output capacity, or be known large models."}
                  </p>
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 mb-4 text-left max-w-md mx-auto">
                    <p className="text-sm text-blue-900 font-semibold mb-2">ℹ️ Why are models filtered?</p>
                    <p className="text-xs text-blue-800">
                      Models are excluded if they: failed testing, have insufficient output capacity, or are unknown/untested. Expand "View filtering criteria" for the complete list.
                    </p>
                  </div>
                  <Button variant="outline" asChild>
                    <a href="/available-models">
                      <ExternalLink className="mr-2 h-4 w-4" />
                      View All Models in Workspace
                    </a>
                  </Button>
                </div>
              ) : (
                <>
                  {/* Info Banner - Why models are filtered */}
                  <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
                    <div className="flex gap-3">
                      <div className="shrink-0">
                        <svg className="h-5 w-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                      <div className="flex-1">
                        <h4 className="text-sm font-semibold text-blue-900 mb-1">
                          {sourceType === "image_sources" 
                            ? `👁️ Showing ${foundationModels.length} Vision-Capable Models`
                            : `📊 Showing ${foundationModels.length} Suitable Models`}
                        </h4>
                        <p className="text-xs text-blue-800 mb-2">
                          {sourceType === "image_sources"
                            ? "Only models with vision capabilities are shown. These models can analyze images and extract structured data from diagrams."
                            : "Models are filtered to show only those proven to work well or have sufficient capacity. Excluded: models that failed testing, have insufficient output capacity, or are untested/unknown."}
                        </p>
                        <details className="text-xs">
                          <summary className="cursor-pointer text-blue-900 font-medium hover:text-blue-700">
                            View filtering criteria
                          </summary>
                          <div className="mt-2 pl-4 border-l-2 border-blue-300 space-y-2">
                            <div>
                              <p className="font-semibold text-blue-900">✅ Included Models ({foundationModels.length}):</p>
                              {foundationModels.length > 0 ? (
                                <ul className="list-disc list-inside text-blue-800 mt-1 space-y-0.5">
                                  {foundationModels.slice(0, 10).map((model) => (
                                    <li key={model.name}>{model.name}</li>
                                  ))}
                                  {foundationModels.length > 10 && (
                                    <li className="text-blue-600">+ {foundationModels.length - 10} more...</li>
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
                  <div className="mb-4">
                    <p className="text-sm font-medium mb-3">Filter by Provider</p>
                    <div className="flex flex-wrap gap-2">
                      {providers.map((provider) => (
                        <button
                          key={provider.id}
                          onClick={() => setSelectedProvider(provider.id)}
                          disabled={providerCounts[provider.id] === 0}
                          className={`px-4 py-2 rounded-lg border-2 text-sm font-medium transition-all ${
                            selectedProvider === provider.id
                              ? "border-primary bg-primary text-primary-foreground"
                              : providerCounts[provider.id] === 0
                              ? "border-border bg-muted text-muted-foreground cursor-not-allowed opacity-50"
                              : "border-border bg-background hover:border-primary/50"
                          }`}
                        >
                          <span className="mr-2">{provider.icon}</span>
                          {provider.label}
                          <span className="ml-2 text-xs opacity-75">({providerCounts[provider.id]})</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Release recency cutoff (fixed) */}
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <p className="text-sm font-medium">Release window: last {recencyMonths} months</p>
                    <p className="text-xs text-muted-foreground">
                      {selectableModelsCount} selectable • sorted newest → oldest • older models disabled
                    </p>
                  </div>

                  {/* Models List */}
                  {filteredModels.length === 0 ? (
                    <div className="text-center py-8 border rounded-lg bg-muted/30">
                      <AlertCircle className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">
                        No models found for this provider
                      </p>
                </div>
              ) : (
                <div className="space-y-3">
                      {filteredModels.map((model) => {
                    const isSelected = selectedModel === model.name;
                    const tooOld = isModelTooOld(model, recencyMonths);
                    
                    // Capability-driven context display (provided by backend).
                    // If a limit is missing, fall back to a conservative default.
                    const contextChars = model.context_limit_chars ?? 96000;
                    const contextTokens = model.context_limit_tokens ?? 128000;
                    
                    const isTooLarge =
                      !!sessionMetadata &&
                      typeof sessionMetadata.total_chars === "number" &&
                      model.context_limit_chars != null &&
                      sessionMetadata.total_chars > model.context_limit_chars;
                    
                    return (
                      <button
                        key={model.name}
                        onClick={() => selectModel(model.name)}
                        disabled={extracting || tooOld}
                        className={`w-full rounded-lg border-2 p-4 text-left transition-all ${
                          isSelected
                            ? "border-primary bg-primary/5"
                            : "border-border bg-card hover:border-primary/50"
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        <div className="flex items-start gap-4">
                          <div className="mt-1">
                            {isSelected ? (
                              <CheckCircle2 className="h-5 w-5 text-primary" />
                            ) : (
                              <div className="h-5 w-5 rounded-full border-2 border-muted-foreground" />
                            )}
                          </div>
                          <div className="flex-1">
                            <div className="flex items-start justify-between mb-2">
                              <div>
                                <h3 className="font-semibold">{model.name}</h3>
                                  <p className="text-xs text-muted-foreground mt-1">
                                  Context: {(contextChars / 1000).toFixed(0)}K chars ({(contextTokens / 1000).toFixed(0)}K tokens)
                                  </p>
                                  <p className="text-xs text-muted-foreground mt-1">
                                    Released: {formatReleaseDate(model.released_at)}
                                  </p>
                              </div>
                              <div className="flex gap-2">
                                {tooOld && (
                                  <Badge
                                    variant="outline"
                                    className="text-xs bg-gray-50 border-gray-200 text-gray-700"
                                  >
                                    Old
                                  </Badge>
                                )}
                                {model.supports_vision && (
                                  <Badge 
                                    variant="outline" 
                                    className="text-xs bg-purple-50 border-purple-200 text-purple-700"
                                  >
                                    👁️ Vision
                                  </Badge>
                                )}
                                <Badge 
                                  variant={isTooLarge ? "outline" : "secondary"}
                                  className={`text-xs ${isTooLarge ? "bg-amber-50 border-amber-300 text-amber-700" : ""}`}
                                >
                                  {isTooLarge ? "Large File" : "Compatible"}
                                </Badge>
                              </div>
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {model.model_name} • v{model.model_version}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                  )}
                </>
              )}

              {!loadingModels && !selectedModel && filteredModels.length > 0 && (
                <div className="mt-4 rounded-lg border border-yellow-200 bg-yellow-50 p-4">
                  <div className="flex gap-3">
                    <AlertCircle className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
                    <div className="text-sm text-yellow-800">
                      <p className="font-semibold mb-1">No model selected</p>
                      <p>
                        {selectableModelsCount === 0
                          ? `No models are eligible within the last ${recencyMonths} months.`
                          : "Please select a model to proceed"}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Extraction Progress */}
          {extracting && (
            <Card>
              <CardHeader>
                <CardTitle>Extraction in Progress</CardTitle>
                <CardDescription>Analyzing your source files with AI models</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{status}</span>
                    <span className="font-semibold">{Math.round(progress)}%</span>
                  </div>
                  <Progress value={progress} className="h-2" />
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>This may take a few moments...</span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Extraction Error */}
          {!extracting && status.includes("failed") && (
            <Card className="border-red-200 bg-red-50">
              <CardHeader>
                <CardTitle className="text-red-900 flex items-center gap-2">
                  <AlertCircle className="h-5 w-5" />
                  Extraction Failed
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-sm text-red-800 space-y-3">
                  <div className="rounded bg-white p-3 border border-red-200">
                    <p className="font-mono text-xs whitespace-pre-wrap break-words">
                      {status.replace("❌ Extraction failed: ", "")}
                    </p>
                  </div>
                  
                  {status.includes("Token Limit Exceeded") && (
                    <div className="space-y-2">
                      <p className="font-semibold">💡 Recommendations:</p>
                      <ul className="list-disc list-inside space-y-1 text-xs">
                        <li>Choose a model with larger context window (Claude, GPT-4, Llama 70B)</li>
                        <li>Split your source files into smaller batches</li>
                        <li>Remove unnecessary comments or whitespace</li>
                      </ul>
                      
                      <p className="font-semibold mt-3">📊 Model Context Sizes:</p>
                      <div className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span>• GPT-5-mini:</span>
                          <span className="font-mono">~16K tokens</span>
                        </div>
                        <div className="flex justify-between">
                          <span>• Llama 3.1 8B:</span>
                          <span className="font-mono">~128K tokens</span>
                        </div>
                        <div className="flex justify-between">
                          <span>• Claude Sonnet:</span>
                          <span className="font-mono">~200K tokens</span>
                        </div>
                        <div className="flex justify-between">
                          <span>• GPT-4:</span>
                          <span className="font-mono">~128K tokens</span>
                        </div>
                      </div>
                    </div>
                  )}
                  
                  {!status.includes("Token Limit Exceeded") && (
                    <div className="space-y-2">
                      <p className="font-semibold">💡 Troubleshooting:</p>
                      <ul className="list-disc list-inside space-y-1 text-xs">
                        <li>Check that model endpoints are configured</li>
                        <li>Verify API token is valid</li>
                        <li>Ensure backend is running (localhost:8000)</li>
                        <li>Check browser console for details</li>
                      </ul>
                    </div>
                  )}
                </div>
                
                <button
                  onClick={() => setStatus("")}
                  className="w-full rounded-md bg-red-100 hover:bg-red-200 text-red-900 py-2 text-sm font-medium transition-colors"
                >
                  Dismiss
                </button>
              </CardContent>
            </Card>
          )}

          {/* Success Message */}
          {result && (
            <Card className="border-green-200 bg-green-50">
              <CardContent className="p-6">
                <div className="flex items-start gap-4">
                  <CheckCircle2 className="h-6 w-6 text-green-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <h3 className="font-semibold text-green-900 mb-2">
                      Extraction Complete!
                    </h3>
                    <p className="text-sm text-green-800 mb-4">
                      Successfully extracted {result.nodes} objects and {result.edges} dependencies
                      with {result.confidence}% confidence. Redirecting to review page...
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              onClick={() => {
                if (usecaseId && sourceType) {
                  // Map type parameter to source parameter format
                  const sourceMap: Record<string, string> = {
                    'sql': 'sql_sources',
                    'sql_sources': 'sql_sources',
                    'powerbi': 'non_sql_sources',
                    'non_sql_sources': 'non_sql_sources',
                    'vision': 'image_sources',
                    'image_sources': 'image_sources'
                  };
                  const source = sourceMap[sourceType] || 'sql_sources';
                  router.push(`/upload?usecase=${usecaseId}&source=${source}`);
                } else {
                  router.push("/upload");
                }
              }}
              disabled={extracting}
            >
              ← Back to Upload
            </Button>
            <Button
              size="lg"
              onClick={handleExtract}
              disabled={!selectedModel || extracting}
              className="gap-2"
            >
              {extracting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Extracting...
                </>
              ) : (
                <>
                  <Cpu className="h-4 w-4" />
                  Start Extraction →
                </>
              )}
            </Button>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ExtractPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    }>
      <ExtractPageContent />
    </Suspense>
  );
}
