"use client";

export const dynamic = 'force-dynamic';

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Target, Plus, Loader2, FileText, Building2, Building } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api-config";

interface Usecase {
  usecase_id: string;
  usecase_name: string;
  usecase_description: string | null;
  expected_sources: string[];
  extraction_count: number;
  is_active: boolean;
}

interface BUDetail {
  bu_id: string;
  bu_name: string;
  bu_description: string | null;
  customer_id: string;
  customer_name: string;
  usecases: Usecase[];
}

function BusinessUnitDetailPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const buId = searchParams.get('id') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bu, setBU] = useState<BUDetail | null>(null);

  const loadBU = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Use the direct BU endpoint
      const response = await apiFetch(`/api/hierarchy/business-units/${buId}`);
      
      if (!response.ok) {
        throw new Error(`Failed to load business unit: ${response.statusText}`);
      }
      
      const data = await response.json();
      
      setBU({
        bu_id: data.bu_id,
        bu_name: data.bu_name,
        bu_description: data.bu_description,
        customer_id: data.customer_id,
        customer_name: data.customer_name,
        usecases: data.usecases || [],
      });
    } catch (err) {
      console.error("Failed to load business unit:", err);
      setError(err instanceof Error ? err.message : "Failed to load business unit");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (buId) {
      loadBU();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !bu) {
    return (
      <div className="p-6">
        <Button variant="ghost" onClick={() => router.back()} className="mb-4 gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-destructive">Error</CardTitle>
            <CardDescription>{error || "Business unit not found"}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={loadBU} variant="outline">
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const totalExtractions = bu.usecases.reduce((sum, uc) => sum + uc.extraction_count, 0);

  return (
    <div className="p-6 space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" onClick={() => router.push(`/customers/detail?id=${bu.customer_id}`)} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back to {bu.customer_name}
        </Button>
      </div>

      {/* BU Header */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center">
                <Building className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">{bu.customer_name}</span>
                </div>
                <CardTitle className="text-2xl">{bu.bu_name}</CardTitle>
                {bu.bu_description && (
                  <p className="text-sm text-muted-foreground mt-2">{bu.bu_description}</p>
                )}
              </div>
            </div>
            <Button onClick={() => router.push(`/usecases/new?bu=${buId}`)} className="gap-2">
              <Plus className="h-4 w-4" />
              Add Use Case
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Use Cases</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{bu.usecases.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Extractions</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{totalExtractions}</div>
          </CardContent>
        </Card>
      </div>

      {/* Use Cases List */}
      <Card>
        <CardHeader>
          <CardTitle>Use Cases</CardTitle>
          <CardDescription>
            {bu.usecases.length === 0
              ? "No use cases yet. Create one to start uploading files."
              : "Click on a use case to view details and upload files"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {bu.usecases.length === 0 ? (
            <div className="text-center py-12">
              <Target className="h-12 w-12 mx-auto mb-4 opacity-50 text-muted-foreground" />
              <p className="text-muted-foreground mb-4">No use cases created yet</p>
              <Button onClick={() => router.push(`/usecases/new?bu=${buId}`)} className="gap-2">
                <Plus className="h-4 w-4" />
                Create First Use Case
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {bu.usecases.map((usecase) => (
                <div
                  key={usecase.usecase_id}
                  className="flex items-center justify-between p-4 border rounded-lg hover:bg-accent/50 cursor-pointer transition-colors"
                  onClick={() => router.push(`/usecases/detail?id=${usecase.usecase_id}`)}
                >
                  <div className="flex items-center gap-4 flex-1">
                    <div className="h-10 w-10 rounded-full bg-purple-100 flex items-center justify-center">
                      <Target className="h-5 w-5 text-purple-600" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{usecase.usecase_name}</span>
                        {!usecase.is_active && (
                          <Badge variant="secondary">Inactive</Badge>
                        )}
                      </div>
                      {usecase.usecase_description && (
                        <div className="text-sm text-muted-foreground mt-1">{usecase.usecase_description}</div>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        {usecase.expected_sources.map((source) => (
                          <Badge key={source} variant="outline" className="text-xs">
                            {source.replace("_", " ")}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <div className="text-center">
                      <div className="font-semibold">{usecase.extraction_count}</div>
                      <div className="text-xs text-muted-foreground">Extractions</div>
                    </div>
                    <Button variant="ghost" size="sm">
                      View Details →
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function BusinessUnitDetailPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <BusinessUnitDetailPageContent />
    </Suspense>
  );
}
