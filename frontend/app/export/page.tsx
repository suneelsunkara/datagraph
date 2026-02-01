"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, Database, FileJson, FileCode, Loader2 } from "lucide-react";

export default function ExportPage() {
  const [exporting, setExporting] = useState(false);
  const [exportType, setExportType] = useState<"unity" | "json" | "sql" | null>(null);

  const handleExport = async (type: "unity" | "json" | "sql") => {
    setExportType(type);
    setExporting(true);

    // Simulate export
    await new Promise((resolve) => setTimeout(resolve, 2000));

    if (type === "json") {
      // Download JSON
      const data = { message: "This would be your dependency graph" };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "dependencies.json";
      a.click();
      URL.revokeObjectURL(url);
    }

    setExporting(false);
    setExportType(null);
  };

  const exportOptions = [
    {
      id: "unity",
      name: "Databricks Unity Catalog",
      description: "Export objects directly to Unity Catalog",
      icon: Database,
      badge: "Coming Soon",
      disabled: true,
    },
    {
      id: "json",
      name: "JSON File",
      description: "Download dependency graph as JSON",
      icon: FileJson,
      badge: null,
      disabled: false,
    },
    {
      id: "sql",
      name: "Migration SQL",
      description: "Generate SQL migration scripts",
      icon: FileCode,
      badge: "Coming Soon",
      disabled: true,
    },
  ];

  return (
    <div className="flex h-full">
      <div className="w-80 border-r bg-muted/30 p-6">
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold mb-2">Export</h2>
            <p className="text-sm text-muted-foreground">
              Export your dependency graph
            </p>
          </div>

          <Card className="border-green-200 bg-green-50">
            <CardContent className="p-4">
              <h3 className="font-semibold text-green-900 mb-2 text-sm">📤 Export Options</h3>
              <ul className="text-xs text-green-800 space-y-1">
                <li>• JSON for documentation</li>
                <li>• Unity Catalog for migration</li>
                <li>• SQL scripts for manual review</li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Export Dependencies</h1>
            <p className="text-muted-foreground mt-2">
              Choose how you want to export your extracted dependencies
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {exportOptions.map((option) => {
              const Icon = option.icon;
              const isExporting = exporting && exportType === option.id;

              return (
                <Card key={option.id} className={option.disabled ? "opacity-60" : ""}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <Icon className="h-8 w-8 text-primary mb-2" />
                      {option.badge && (
                        <Badge variant="secondary" className="text-xs">
                          {option.badge}
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-lg">{option.name}</CardTitle>
                    <CardDescription>{option.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      className="w-full"
                      onClick={() => handleExport(option.id as any)}
                      disabled={option.disabled || exporting}
                    >
                      {isExporting ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Exporting...
                        </>
                      ) : (
                        <>
                          <Download className="h-4 w-4 mr-2" />
                          Export
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

