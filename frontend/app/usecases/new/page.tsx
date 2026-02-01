"use client";

export const dynamic = 'force-dynamic';

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Target, Loader2, CheckCircle2, Database, FileJson, Image, FileCode, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { apiFetch } from "@/lib/api-config";

interface BusinessUnit {
  bu_id: string;
  bu_name: string;
  customer_id: string;
  customer_name: string;
}

function NewUsecasePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const buId = searchParams.get("bu");
  const isFirstUsecase = searchParams.get("first") === "true";

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bu, setBU] = useState<BusinessUnit | null>(null);
  
  const [formData, setFormData] = useState({
    usecase_name: "",
    usecase_description: "",
    selected_source: "" as "sql_sources" | "non_sql_sources" | "image_sources" | "databricks_catalog" | "",
  });

  useEffect(() => {
    if (buId) {
      loadBusinessUnit();
    } else {
      setError("No business unit ID provided");
      setLoading(false);
    }
  }, [buId]);

  const loadBusinessUnit = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Get BU details directly with hierarchy context
      const response = await apiFetch(`/api/hierarchy/business-units/${buId}`);
      
      if (!response.ok) {
        throw new Error("Failed to load business unit");
      }
      
      const data = await response.json();
      
      setBU({
        bu_id: data.bu_id,
        bu_name: data.bu_name,
        customer_id: data.customer_id,
        customer_name: data.customer_name,
      });
    } catch (err) {
      console.error("Failed to load business unit:", err);
      setError("Failed to load business unit details");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.usecase_name.trim()) {
      setError("Use case name is required");
      return;
    }

    if (!formData.selected_source) {
      setError("Please select a source type");
      return;
    }

    try {
      setCreating(true);
      setError(null);

      const response = await apiFetch(`/api/hierarchy/business-units/${buId}/usecases`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usecase_name: formData.usecase_name,
          usecase_description: formData.usecase_description || undefined,
          expected_sources: [formData.selected_source],
        }),
      });

      if (!response.ok) {
        let errorMessage = "Failed to create use case";
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || JSON.stringify(errorData);
        } catch (e) {
          // If response is not JSON, use status text
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      
      // Trigger sidebar refresh
      window.dispatchEvent(new Event('hierarchyUpdated'));
      
      // Redirect directly to upload with the selected source type
      router.push(`/upload?usecase=${data.usecase_id}&source=${formData.selected_source}`);
    } catch (err) {
      console.error("Failed to create use case:", err);
      setError(err instanceof Error ? err.message : "Failed to create use case");
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <Button
        variant="ghost"
        onClick={() => router.back()}
        className="mb-4 gap-2"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </Button>

      {isFirstUsecase && bu && (
        <div className="mb-4 p-4 rounded-lg bg-green-50 border border-green-200 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
          <div>
            <div className="font-semibold text-green-900">Business Unit Created Successfully!</div>
            <div className="text-sm text-green-700 mt-1">
              <strong>{bu.bu_name}</strong> has been added to {bu.customer_name}. Now create your first Use Case.
            </div>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="h-10 w-10 rounded-full bg-purple-100 flex items-center justify-center">
              <Target className="h-5 w-5 text-purple-600" />
            </div>
            <div>
              <CardTitle>Create Use Case</CardTitle>
              <CardDescription>
                Step 3 of 3: Define your extraction project under {bu?.bu_name}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="p-3 rounded-lg bg-destructive/10 border border-destructive text-destructive text-sm">
                {error}
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="usecase_name">
                  Use Case Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="usecase_name"
                  placeholder="e.g., CRM Data Model, Sales Pipeline Analysis"
                  value={formData.usecase_name}
                  onChange={(e) => setFormData({ ...formData, usecase_name: e.target.value })}
                  disabled={creating}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  A descriptive name for this extraction project
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="usecase_description">Description (Optional)</Label>
                <Textarea
                  id="usecase_description"
                  placeholder="What data sources will you extract and why?"
                  value={formData.usecase_description}
                  onChange={(e) => setFormData({ ...formData, usecase_description: e.target.value })}
                  disabled={creating}
                  rows={3}
                />
              </div>

              <div className="space-y-3">
                <Label>
                  Select Source Type <span className="text-destructive">*</span>
                </Label>
                <p className="text-xs text-muted-foreground">
                  Choose one source type for this use case
                </p>
                <div className="space-y-3">
                  <label 
                    className={`flex items-start gap-3 p-4 border-2 rounded-lg cursor-pointer transition-colors ${
                      formData.selected_source === "sql_sources" 
                        ? "border-blue-500 bg-blue-50" 
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="source_type"
                      value="sql_sources"
                      checked={formData.selected_source === "sql_sources"}
                      onChange={(e) => setFormData({ ...formData, selected_source: e.target.value as any })}
                      disabled={creating}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 font-medium">
                        <FileCode className="h-5 w-5 text-blue-600" />
                        SQL Files
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        DDL scripts, stored procedures, database schemas
                      </p>
                    </div>
                  </label>

                  <label 
                    className={`flex items-start gap-3 p-4 border-2 rounded-lg cursor-pointer transition-colors ${
                      formData.selected_source === "non_sql_sources" 
                        ? "border-yellow-500 bg-yellow-50" 
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="source_type"
                      value="non_sql_sources"
                      checked={formData.selected_source === "non_sql_sources"}
                      onChange={(e) => setFormData({ ...formData, selected_source: e.target.value as any })}
                      disabled={creating}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 font-medium">
                        <BarChart3 className="h-5 w-5 text-yellow-600" />
                        Power BI Files
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        .pbix files, Power BI reports, BI metadata
                      </p>
                    </div>
                  </label>

                  <label 
                    className={`flex items-start gap-3 p-4 border-2 rounded-lg cursor-pointer transition-colors ${
                      formData.selected_source === "image_sources" 
                        ? "border-green-500 bg-green-50" 
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="source_type"
                      value="image_sources"
                      checked={formData.selected_source === "image_sources"}
                      onChange={(e) => setFormData({ ...formData, selected_source: e.target.value as any })}
                      disabled={creating}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 font-medium">
                        <Image className="h-5 w-5 text-green-600" />
                        Diagrams & Images
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        ER diagrams, architecture diagrams, screenshots
                      </p>
                    </div>
                  </label>

                  <label 
                    className={`flex items-start gap-3 p-4 border-2 rounded-lg cursor-pointer transition-colors ${
                      formData.selected_source === "databricks_catalog" 
                        ? "border-teal-500 bg-teal-50" 
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="source_type"
                      value="databricks_catalog"
                      checked={formData.selected_source === "databricks_catalog"}
                      onChange={(e) => setFormData({ ...formData, selected_source: e.target.value as any })}
                      disabled={creating}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 font-medium">
                        <Database className="h-5 w-5 text-teal-600" />
                        Databricks Unity Catalog
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Connect directly to Unity Catalog for metadata extraction
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.back()}
                disabled={creating}
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={
                  creating || 
                  !formData.usecase_name.trim() ||
                  !formData.selected_source
                } 
                className="gap-2"
              >
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Use Case & Upload Files →
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="mt-6 p-4 border rounded-lg bg-muted/30">
        <h3 className="font-semibold text-sm mb-2">Final step!</h3>
        <ol className="text-sm text-muted-foreground space-y-1">
          <li>✓ Customer created: <strong>{bu?.customer_name}</strong></li>
          <li>✓ Business Unit created: <strong>{bu?.bu_name}</strong></li>
          <li>3. Create Use Case & upload files (you are here)</li>
        </ol>
      </div>
    </div>
  );
}

export default function NewUsecasePage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <NewUsecasePageContent />
    </Suspense>
  );
}
