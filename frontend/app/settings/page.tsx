"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Settings, Database, Server, Key, CheckCircle, XCircle, Loader2, Shield, AlertCircle } from "lucide-react";
import { apiFetch, getApiUrl, API_URL } from "@/lib/api-config";
import { fetchCurrentUser } from "@/lib/auth";

interface Endpoint {
  name: string;
  url: string;
  status?: "checking" | "available" | "unavailable";
}

export default function SettingsPage() {
  const router = useRouter();
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    const checkAuthAndLoad = async () => {
      try {
        // Check if user is admin (via workspace group membership)
        const user = await fetchCurrentUser();
        if (!user || user.role !== "admin") {
          router.push("/");
          return;
        }
        
        setAuthorized(true);
        await fetchEndpoints();
      } catch (error) {
        console.error("Auth check failed:", error);
        router.push("/");
      }
    };
    
    checkAuthAndLoad();
  }, [router]);

  const fetchEndpoints = async () => {
    setLoading(true);
    try {
      const response = await fetch(getApiUrl("api/endpoints"));
      const data = await response.json();
      setEndpoints(data.endpoints || []);
    } catch (error) {
      console.error("Failed to fetch endpoints:", error);
    } finally {
      setLoading(false);
    }
  };

  const checkEndpoint = async (endpoint: Endpoint) => {
    setEndpoints((prev) =>
      prev.map((e) =>
        e.url === endpoint.url ? { ...e, status: "checking" as const } : e
      )
    );

    // In a real implementation, this would check the endpoint
    await new Promise((resolve) => setTimeout(resolve, 1000));

    setEndpoints((prev) =>
      prev.map((e) =>
        e.url === endpoint.url
          ? { ...e, status: "available" as const }
          : e
      )
    );
  };

  // Show loading state while checking authorization
  if (!authorized) {
    return (
      <div className="p-8 space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-8 w-24" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      {/* Info Panel */}
      <div className="w-80 border-r bg-muted/30 p-6">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold mb-2 flex items-center gap-2">
                <Shield className="h-5 w-5 text-red-500" />
                Settings
              </h2>
              <p className="text-sm text-muted-foreground">
                Configure API endpoints and system settings
              </p>
            </div>
            <Badge variant="destructive" className="text-xs">Admin</Badge>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-start gap-2">
                <Database className="h-4 w-4 text-blue-500 mt-0.5" />
                <div>
                  <p className="font-semibold">Data Source</p>
                  <p className="text-muted-foreground">Local filesystem</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Server className="h-4 w-4 text-green-500 mt-0.5" />
                <div>
                  <p className="font-semibold">API Server</p>
                  <p className="text-muted-foreground font-mono text-xs">{API_URL}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Key className="h-4 w-4 text-yellow-500 mt-0.5" />
                <div>
                  <p className="font-semibold">Authentication</p>
                  <p className="text-muted-foreground">API Token</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">System Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Frontend:</span>
                <span className="font-semibold">Next.js 16</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Backend:</span>
                <span className="font-semibold">FastAPI</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Python:</span>
                <span className="font-semibold">3.11+</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
            <p className="text-muted-foreground mt-2">
              Manage API endpoints and system configuration
            </p>
          </div>

          {/* Model Endpoints */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-5 w-5" />
                Model Endpoints
              </CardTitle>
              <CardDescription>
                Configure model serving endpoints for testing
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="text-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
                  <p className="text-sm text-muted-foreground mt-2">Loading endpoints...</p>
                </div>
              ) : endpoints.length === 0 ? (
                <div className="text-center py-8">
                  <Server className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No Endpoints Configured</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Configure model endpoints in the web_ui/app.yaml file
                  </p>
                  <Badge variant="outline">Check SETUP_INSTRUCTIONS.md</Badge>
                </div>
              ) : (
                <div className="space-y-4">
                  {endpoints.map((endpoint, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between p-4 rounded-lg border bg-card"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <p className="text-sm font-semibold">{endpoint.name}</p>
                          {endpoint.status === "available" && (
                            <CheckCircle className="h-4 w-4 text-green-500" />
                          )}
                          {endpoint.status === "unavailable" && (
                            <XCircle className="h-4 w-4 text-red-500" />
                          )}
                          {endpoint.status === "checking" && (
                            <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                          )}
                        </div>
                        <p className="text-xs font-mono text-muted-foreground truncate">
                          {endpoint.url}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => checkEndpoint(endpoint)}
                        disabled={endpoint.status === "checking"}
                      >
                        {endpoint.status === "checking" ? "Checking..." : "Test"}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Data Paths */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5" />
                Data Paths
              </CardTitle>
              <CardDescription>
                Configure local data storage locations
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">SQL Training Data</label>
                <input
                  type="text"
                  value="./data/training/sql_sources"
                  readOnly
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  SQL schemas for training (train/val/test splits)
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Non-SQL Training Data</label>
                <input
                  type="text"
                  value="./data/training/non_sql_sources"
                  readOnly
                  className="w-full rounded-md border border-input bg-muted px-3 py-2 text-sm font-mono text-muted-foreground"
                />
                <p className="text-xs text-muted-foreground">
                  ⚠️ Not yet implemented - Ground truth training data generation for JSON/Power BI sources is coming in a future release
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">SQL Test Results</label>
                <input
                  type="text"
                  value="./data/results/sql_sources"
                  readOnly
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  Test results for SQL sources
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Non-SQL Test Results</label>
                <input
                  type="text"
                  value="./data/results/non_sql_sources"
                  readOnly
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  Test results for non-SQL sources
                </p>
              </div>
            </CardContent>
          </Card>

          {/* API Configuration */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                API Configuration
              </CardTitle>
              <CardDescription>
                Configure API server settings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">API Server URL</label>
                <input
                  type="text"
                  value={API_URL}
                  readOnly
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  Backend API server address (configured via NEXT_PUBLIC_API_URL)
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">API Token</label>
                <input
                  type="password"
                  placeholder="Enter your API token..."
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  Required for accessing model endpoints (if authentication is enabled)
                </p>
              </div>

              <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
                <div className="flex gap-3">
                  <Key className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-semibold text-yellow-900 mb-1">Security Notice</p>
                    <p className="text-yellow-800 text-xs">
                      Your API token is stored in <code className="font-mono">web_ui/app.yaml</code>.
                      Never commit this file to version control.
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Training Configuration */}
          <Card>
            <CardHeader>
              <CardTitle>Training Configuration</CardTitle>
              <CardDescription>
                Default settings for model training
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Batch Size</label>
                  <input
                    type="number"
                    defaultValue={8}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Learning Rate</label>
                  <input
                    type="number"
                    step="0.0001"
                    defaultValue={0.0002}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Max Epochs</label>
                  <input
                    type="number"
                    defaultValue={3}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Max Sequence Length</label>
                  <input
                    type="number"
                    defaultValue={4096}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

