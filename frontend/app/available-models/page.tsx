"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, ExternalLink, Cpu, Server, CheckCircle, XCircle, Clock, AlertCircle, Copy, Check } from "lucide-react";
import { getApiUrl } from "@/lib/api-config";

interface ServingEndpoint {
  name: string;
  model_name: string;
  model_version: string;
  state: string;
  config_update: string;
  workload_size: string;
  workload_type: string;
  invocation_url: string;
  is_foundation_model: boolean;
  ui_url: string;
}

interface EndpointsResponse {
  success: boolean;
  workspace_url: string;
  total_endpoints: number;
  endpoints: ServingEndpoint[];
}

export default function AvailableModelsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<EndpointsResponse | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<string>("all");

  const fetchEndpoints = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(getApiUrl("api/databricks/serving-endpoints"));
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Failed to fetch endpoints");
      }
      
      const result = await response.json();
      setData(result);
    } catch (err: any) {
      console.error("Failed to fetch endpoints:", err);
      setError(err.message || "Failed to fetch endpoints");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEndpoints();
  }, []);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedUrl(id);
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  const getModelProvider = (modelName: string): string => {
    const name = modelName.toLowerCase();
    if (name.includes('gpt') || name.includes('openai')) return 'openai';
    if (name.includes('claude') || name.includes('anthropic')) return 'anthropic';
    if (name.includes('llama') || name.includes('meta')) return 'meta';
    if (name.includes('gemini') || name.includes('palm') || name.includes('google')) return 'google';
    if (name.includes('huggingface') || name.includes('hf-')) return 'huggingface';
    return 'other';
  };

  const providers = [
    { id: 'all', label: 'All Providers', icon: '🌐' },
    { id: 'openai', label: 'OpenAI', icon: '🤖' },
    { id: 'anthropic', label: 'Anthropic', icon: '🧠' },
    { id: 'meta', label: 'Meta', icon: '🦙' },
    { id: 'google', label: 'Google', icon: '🔍' },
    { id: 'huggingface', label: 'Hugging Face', icon: '🤗' },
  ];

  const allEndpoints = data?.endpoints || [];
  const filteredEndpoints = selectedProvider === 'all' 
    ? allEndpoints 
    : allEndpoints.filter(endpoint => getModelProvider(endpoint.name) === selectedProvider);

  const providerCounts = providers.reduce((acc, provider) => {
    if (provider.id === 'all') {
      acc[provider.id] = allEndpoints.length;
    } else {
      acc[provider.id] = allEndpoints.filter(endpoint => getModelProvider(endpoint.name) === provider.id).length;
    }
    return acc;
  }, {} as Record<string, number>);

  const getStateIcon = (state: string) => {
    switch (state) {
      case "READY":
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case "NOT_READY":
        return <XCircle className="h-4 w-4 text-red-600" />;
      case "UPDATING":
        return <Clock className="h-4 w-4 text-yellow-600 animate-spin" />;
      default:
        return <AlertCircle className="h-4 w-4 text-gray-600" />;
    }
  };

  const getStateBadgeVariant = (state: string): "default" | "secondary" | "destructive" | "outline" => {
    switch (state) {
      case "READY":
        return "default";
      case "NOT_READY":
        return "destructive";
      case "UPDATING":
        return "secondary";
      default:
        return "outline";
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <div className="mb-4 h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
          <p className="text-muted-foreground">Loading available models...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-destructive flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              Error Loading Models
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">{error}</p>
            <Button onClick={fetchEndpoints} variant="outline">
              <RefreshCw className="mr-2 h-4 w-4" />
              Try Again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const foundationModels = filteredEndpoints.filter(e => e.is_foundation_model);
  const customModels = filteredEndpoints.filter(e => !e.is_foundation_model);

  return (
    <div className="flex h-full">
      {/* Summary Panel */}
      <div className="w-80 border-r bg-muted/30 p-6">
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-bold">Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Total Endpoints
                </p>
                <p className="text-2xl font-bold">{data?.total_endpoints || 0}</p>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Foundation Models
                </p>
                <p className="text-2xl font-bold text-blue-600">{foundationModels.length}</p>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Custom Models
                </p>
                <p className="text-2xl font-bold text-purple-600">{customModels.length}</p>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Ready
                </p>
                <p className="text-2xl font-bold text-green-600">
                  {data?.endpoints.filter(e => e.state === "READY").length || 0}
                </p>
              </div>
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

          {data?.workspace_url && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Workspace</CardTitle>
              </CardHeader>
              <CardContent>
                <a 
                  href={`${data.workspace_url}/ml/endpoints`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                >
                  <ExternalLink className="h-3 w-3" />
                  View in Databricks
                </a>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Available Models</h1>
          <p className="text-muted-foreground mt-2">
            View all foundation models and custom endpoints in your Databricks workspace
          </p>
        </div>

        {/* Provider Filters */}
        {!loading && data && data.endpoints.length > 0 && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="text-base">Filter by Provider</CardTitle>
            </CardHeader>
            <CardContent>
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
            </CardContent>
          </Card>
        )}

        {/* Foundation Models Section */}
        {foundationModels.length > 0 && (
          <div className="mb-8">
            <div className="flex items-center gap-2 mb-4">
              <Cpu className="h-5 w-5 text-blue-600" />
              <h2 className="text-xl font-bold">Foundation Models</h2>
              <Badge variant="secondary">{foundationModels.length}</Badge>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {foundationModels.map((endpoint) => (
                <Card key={endpoint.name} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <CardTitle className="text-base flex items-center gap-2">
                          {getStateIcon(endpoint.state)}
                          {endpoint.name}
                        </CardTitle>
                        <CardDescription className="mt-2">
                          {endpoint.model_name}
                        </CardDescription>
                      </div>
                      <Badge variant={getStateBadgeVariant(endpoint.state)}>
                        {endpoint.state}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">Version</p>
                        <p className="font-medium">{endpoint.model_version}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Workload</p>
                        <p className="font-medium">{endpoint.workload_size}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Type</p>
                        <p className="font-medium">{endpoint.workload_type}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Update Status</p>
                        <p className="font-medium text-xs">{endpoint.config_update}</p>
                      </div>
                    </div>

                    <div className="pt-3 border-t">
                      <p className="text-xs text-muted-foreground mb-2">Invocation URL</p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 text-xs bg-muted p-2 rounded overflow-x-auto">
                          {endpoint.invocation_url}
                        </code>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => copyToClipboard(endpoint.invocation_url, endpoint.name)}
                        >
                          {copiedUrl === endpoint.name ? (
                            <Check className="h-4 w-4 text-green-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        asChild
                      >
                        <a href={endpoint.ui_url} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="mr-2 h-3 w-3" />
                          View Details
                        </a>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Custom Models Section */}
        {customModels.length > 0 && (
          <div className="mb-8">
            <div className="flex items-center gap-2 mb-4">
              <Server className="h-5 w-5 text-purple-600" />
              <h2 className="text-xl font-bold">Custom Models</h2>
              <Badge variant="secondary">{customModels.length}</Badge>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {customModels.map((endpoint) => (
                <Card key={endpoint.name} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <CardTitle className="text-base flex items-center gap-2">
                          {getStateIcon(endpoint.state)}
                          {endpoint.name}
                        </CardTitle>
                        <CardDescription className="mt-2">
                          {endpoint.model_name}
                        </CardDescription>
                      </div>
                      <Badge variant={getStateBadgeVariant(endpoint.state)}>
                        {endpoint.state}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">Version</p>
                        <p className="font-medium">{endpoint.model_version}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Workload</p>
                        <p className="font-medium">{endpoint.workload_size}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Type</p>
                        <p className="font-medium">{endpoint.workload_type}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Update Status</p>
                        <p className="font-medium text-xs">{endpoint.config_update}</p>
                      </div>
                    </div>

                    <div className="pt-3 border-t">
                      <p className="text-xs text-muted-foreground mb-2">Invocation URL</p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 text-xs bg-muted p-2 rounded overflow-x-auto">
                          {endpoint.invocation_url}
                        </code>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => copyToClipboard(endpoint.invocation_url, endpoint.name)}
                        >
                          {copiedUrl === endpoint.name ? (
                            <Check className="h-4 w-4 text-green-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        asChild
                      >
                        <a href={endpoint.ui_url} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="mr-2 h-3 w-3" />
                          View Details
                        </a>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* No Models Found */}
        {filteredEndpoints.length === 0 && data && data.endpoints.length > 0 && (
          <Card>
            <CardContent className="p-12 text-center">
              <AlertCircle className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No Models Found</h3>
              <p className="text-muted-foreground mb-4">
                No models found for the selected provider.
              </p>
              <Button variant="outline" onClick={() => setSelectedProvider('all')}>
                Show All Models
              </Button>
            </CardContent>
          </Card>
        )}

        {data?.endpoints.length === 0 && (
          <Card>
            <CardContent className="p-12 text-center">
              <Server className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No Models Found</h3>
              <p className="text-muted-foreground mb-4">
                No serving endpoints are configured in your Databricks workspace.
              </p>
              <Button variant="outline" asChild>
                <a 
                  href={`${data?.workspace_url}/ml/endpoints`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Create Endpoint in Databricks
                </a>
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

