"use client";

export const dynamic = 'force-dynamic';

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Building, Plus, Loader2, FolderTree } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api-config";

interface BusinessUnit {
  bu_id: string;
  bu_name: string;
  bu_description: string | null;
  usecase_count: number;
  total_extractions: number;
}

interface CustomerDetail {
  customer_id: string;
  customer_name: string;
  industry: string | null;
  region: string | null;
  description: string | null;
  business_units: BusinessUnit[];
}

function CustomerDetailPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const customerId = searchParams.get('id') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);

  const loadCustomer = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await apiFetch(`/api/hierarchy/customers/${customerId}`);
      const data = await response.json();
      setCustomer(data);
    } catch (err) {
      console.error("Failed to load customer:", err);
      setError(err instanceof Error ? err.message : "Failed to load customer");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (customerId) {
      loadCustomer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div className="p-6">
        <Button variant="ghost" onClick={() => router.back()} className="mb-4 gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-destructive">Error</CardTitle>
            <CardDescription>{error || "Customer not found"}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={loadCustomer} variant="outline">
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const totalUsecases = customer.business_units.reduce((sum, bu) => sum + (bu.usecase_count || 0), 0);
  const totalExtractions = customer.business_units.reduce((sum, bu) => sum + (bu.total_extractions || 0), 0);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" onClick={() => router.push("/")} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Button>
      </div>

      {/* Customer Header */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                <Building className="h-6 w-6 text-primary" />
              </div>
              <div>
                <CardTitle className="text-2xl">{customer.customer_name}</CardTitle>
                <CardDescription className="mt-2">
                  {customer.industry && <span>Industry: {customer.industry}</span>}
                  {customer.industry && customer.region && <span> • </span>}
                  {customer.region && <span>Region: {customer.region}</span>}
                </CardDescription>
                {customer.description && (
                  <p className="text-sm text-muted-foreground mt-2">{customer.description}</p>
                )}
              </div>
            </div>
            <Button onClick={() => router.push(`/business-units/new?customer=${customerId}`)} className="gap-2">
              <Plus className="h-4 w-4" />
              Add Business Unit
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Business Units</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{customer.business_units.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Use Cases</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{totalUsecases || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Extractions</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{totalExtractions || 0}</div>
          </CardContent>
        </Card>
      </div>

      {/* Business Units List */}
      <Card>
        <CardHeader>
          <CardTitle>Business Units</CardTitle>
          <CardDescription>
            {customer.business_units.length === 0
              ? "No business units yet. Create one to get started."
              : "Organize your use cases by business unit"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {customer.business_units.length === 0 ? (
            <div className="text-center py-12">
              <FolderTree className="h-12 w-12 mx-auto mb-4 opacity-50 text-muted-foreground" />
              <p className="text-muted-foreground mb-4">No business units created yet</p>
              <Button onClick={() => router.push(`/business-units/new?customer=${customerId}`)} className="gap-2">
                <Plus className="h-4 w-4" />
                Create First Business Unit
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {customer.business_units.map((bu) => (
                <div
                  key={bu.bu_id}
                  className="flex items-center justify-between p-4 border rounded-lg hover:bg-accent/50 cursor-pointer transition-colors"
                  onClick={() => router.push(`/business-units/detail?id=${bu.bu_id}`)}
                >
                  <div className="flex items-center gap-4 flex-1">
                    <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                      <Building className="h-5 w-5 text-blue-600" />
                    </div>
                    <div className="flex-1">
                      <div className="font-semibold">{bu.bu_name}</div>
                      {bu.bu_description && (
                        <div className="text-sm text-muted-foreground mt-1">{bu.bu_description}</div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-6 text-sm">
                    <div className="text-center">
                      <div className="font-semibold">{bu.usecase_count || 0}</div>
                      <div className="text-xs text-muted-foreground">Use Cases</div>
                    </div>
                    <div className="text-center">
                      <div className="font-semibold">{bu.total_extractions || 0}</div>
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

export default function CustomerDetailPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <CustomerDetailPageContent />
    </Suspense>
  );
}
