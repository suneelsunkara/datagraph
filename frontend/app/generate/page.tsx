"use client";

import { useState, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { FileCode, Database, CheckCircle, AlertCircle, Loader2, StopCircle } from "lucide-react";
import { getApiUrl } from "@/lib/api-config";

export default function GeneratePage() {
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [status, setStatus] = useState<"idle" | "running" | "success" | "error" | "cancelled">("idle");
  const [numSchemas, setNumSchemas] = useState(700);
  const abortControllerRef = useRef<AbortController | null>(null);

  const generateData = async () => {
    setIsGenerating(true);
    setProgress(0);
    setLogs([]);
    setStatus("running");

    // Create abort controller
    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch(getApiUrl(`api/generate-data?num_schemas=${numSchemas}`), {
        method: "POST",
        signal: abortControllerRef.current.signal,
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
              setStatus("success");
              setLogs((prev) => [...prev, data.message]);
            } else if (data.type === "error") {
              setStatus("error");
              setLogs((prev) => [...prev, `ERROR: ${data.message}`]);
            } else if (data.type === "log") {
              // Display log messages from generator (stdout)
              setLogs((prev) => [...prev, data.message]);
            } else if (data.type === "warning") {
              // Display warnings (stderr)
              setLogs((prev) => [...prev, `⚠️ ${data.message}`]);
            }
          }
        }
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        setStatus("cancelled");
        setLogs((prev) => [...prev, "⚠️ Generation cancelled by user"]);
      } else {
        setStatus("error");
        setLogs((prev) => [...prev, `ERROR: ${error}`]);
      }
    } finally {
      setIsGenerating(false);
      abortControllerRef.current = null;
    }
  };

  const stopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    // Immediately reset UI state
    setIsGenerating(false);
    setStatus("cancelled");
    setLogs((prev) => [...prev, "⚠️ Generation cancelled by user"]);
  };

  return (
    <div className="flex h-full">
      {/* Configuration Panel */}
      <div className="w-80 border-r bg-muted/30 p-6">
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold mb-2">Generate Training Data</h2>
            <p className="text-sm text-muted-foreground">
              Create SQL schemas with comprehensive dependency types
            </p>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2 block">
                  Number of Schemas
                </label>
                <input
                  type="number"
                  value={numSchemas}
                  onChange={(e) => setNumSchemas(Number(e.target.value))}
                  disabled={isGenerating}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  min={1}
                  max={10000}
                />
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Expected Output
                </p>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Training:</span>
                    <span className="font-semibold">{Math.floor(numSchemas * 0.7)} schemas</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Validation:</span>
                    <span className="font-semibold">{Math.floor(numSchemas * 0.15)} schemas</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Test:</span>
                    <span className="font-semibold">{Math.floor(numSchemas * 0.15)} schemas</span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Features
                </p>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3 text-green-500" />
                    <span>Tables with Foreign Keys</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3 text-green-500" />
                    <span>Views with CTEs</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3 text-green-500" />
                    <span>Subqueries</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3 text-green-500" />
                    <span>Triggers & Functions</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3 text-green-500" />
                    <span>Materialized Views</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3 text-green-500" />
                    <span>Recursive CTEs</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-2">
            <Button
              onClick={generateData}
              disabled={isGenerating}
              className="w-full"
              size="lg"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <FileCode className="mr-2 h-4 w-4" />
                  Generate Data
                </>
              )}
            </Button>
            
            {isGenerating && (
              <Button
                onClick={stopGeneration}
                variant="destructive"
                className="w-full"
                size="lg"
              >
                <StopCircle className="mr-2 h-4 w-4" />
                Stop Generation
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Data Generation</h1>
            <p className="text-muted-foreground mt-2">
              Generate comprehensive SQL training data with all dependency types
            </p>
          </div>

          {/* Status Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {status === "idle" && <Database className="h-5 w-5 text-muted-foreground" />}
                {status === "running" && <Loader2 className="h-5 w-5 animate-spin text-blue-500" />}
                {status === "success" && <CheckCircle className="h-5 w-5 text-green-500" />}
                {status === "error" && <AlertCircle className="h-5 w-5 text-red-500" />}
                {status === "cancelled" && <StopCircle className="h-5 w-5 text-yellow-500" />}
                {status === "idle" && "Ready to Generate"}
                {status === "running" && "Generating Data..."}
                {status === "success" && "Generation Complete!"}
                {status === "error" && "Generation Failed"}
                {status === "cancelled" && "Generation Cancelled"}
              </CardTitle>
              <CardDescription>
                {status === "idle" && "Click Generate Data to start"}
                {status === "running" && "Please wait while we generate your schemas"}
                {status === "success" && "Your training data is ready!"}
                {status === "error" && "An error occurred during generation"}
                {status === "cancelled" && "Generation was stopped by user"}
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

          {/* Logs */}
          {logs.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Generation Log</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="bg-black/90 rounded-lg p-4 max-h-96 overflow-auto font-mono text-xs">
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

          {/* Info Cards */}
          {status === "idle" && (
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">What Gets Generated?</CardTitle>
                </CardHeader>
                <CardContent className="text-sm space-y-2">
                  <p className="text-muted-foreground">
                    The generator creates realistic SQL schemas across multiple database systems:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                    <li>PostgreSQL, Oracle, MySQL, SQL Server</li>
                    <li>10 different domains (healthcare, finance, etc.)</li>
                    <li>17 node types (tables, views, CTEs, etc.)</li>
                    <li>22 edge types (dependencies)</li>
                  </ul>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Recommended Setup</CardTitle>
                </CardHeader>
                <CardContent className="text-sm space-y-2">
                  <p className="text-muted-foreground">For optimal model training:</p>
                  <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                    <li>Generate at least 700 schemas</li>
                    <li>70/15/15 train/val/test split</li>
                    <li>Validate data after generation</li>
                    <li>Verify 70%+ coverage</li>
                  </ul>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

