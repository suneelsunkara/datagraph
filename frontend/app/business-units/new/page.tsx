"use client";

export const dynamic = 'force-dynamic';

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Building, Loader2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { apiFetch } from "@/lib/api-config";

interface Customer {
  customer_id: string;
  customer_name: string;
}

function NewBusinessUnitPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customer");
  const isFirstBU = searchParams.get("first") === "true";

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  
  const [formData, setFormData] = useState({
    bu_name: "",
    bu_description: "",
  });

  useEffect(() => {
    if (customerId) {
      loadCustomer();
    } else {
      setError("No customer ID provided");
      setLoading(false);
    }
  }, [customerId]);

  const loadCustomer = async () => {
    try {
      setLoading(true);
      const response = await apiFetch(`/api/hierarchy/customers/${customerId}`);
      const data = await response.json();
      setCustomer({
        customer_id: data.customer_id,
        customer_name: data.customer_name,
      });
    } catch (err) {
      console.error("Failed to load customer:", err);
      setError("Failed to load customer details");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.bu_name.trim()) {
      setError("Business Unit name is required");
      return;
    }

    try {
      setCreating(true);
      setError(null);

      const response = await apiFetch(`/api/hierarchy/customers/${customerId}/business-units`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bu_name: formData.bu_name,
          bu_description: formData.bu_description || undefined,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Failed to create business unit");
      }

      const data = await response.json();
      
      // Trigger sidebar refresh
      window.dispatchEvent(new Event('hierarchyUpdated'));
      
      // Success! Redirect to create usecase for this BU (using query params)
      router.push(`/usecases/new?bu=${data.bu_id}&first=true`);
    } catch (err) {
      console.error("Failed to create business unit:", err);
      setError(err instanceof Error ? err.message : "Failed to create business unit");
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

      {isFirstBU && customer && (
        <div className="mb-4 p-4 rounded-lg bg-green-50 border border-green-200 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
          <div>
            <div className="font-semibold text-green-900">Customer Created Successfully!</div>
            <div className="text-sm text-green-700 mt-1">
              <strong>{customer.customer_name}</strong> has been created. Now add a Business Unit to organize your use cases.
            </div>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
              <Building className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <CardTitle>Create Business Unit</CardTitle>
              <CardDescription>
                Step 2 of 3: Add a Business Unit under {customer?.customer_name}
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
                <Label htmlFor="bu_name">
                  Business Unit Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="bu_name"
                  placeholder="e.g., Sales Operations, Marketing, Engineering"
                  value={formData.bu_name}
                  onChange={(e) => setFormData({ ...formData, bu_name: e.target.value })}
                  disabled={creating}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Business Units help organize use cases by department or team
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="bu_description">Description (Optional)</Label>
                <Textarea
                  id="bu_description"
                  placeholder="Brief description of this business unit..."
                  value={formData.bu_description}
                  onChange={(e) => setFormData({ ...formData, bu_description: e.target.value })}
                  disabled={creating}
                  rows={3}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push(`/customers/${customerId}`)}
                disabled={creating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating || !formData.bu_name.trim()} className="gap-2">
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                Create BU & Add Use Case →
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="mt-6 p-4 border rounded-lg bg-muted/30">
        <h3 className="font-semibold text-sm mb-2">What's next?</h3>
        <ol className="text-sm text-muted-foreground space-y-1">
          <li>✓ Customer created: <strong>{customer?.customer_name}</strong></li>
          <li>2. Create a Business Unit (you are here)</li>
          <li>3. Create a Use Case to start uploading files</li>
        </ol>
      </div>
    </div>
  );
}

export default function NewBusinessUnitPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <NewBusinessUnitPageContent />
    </Suspense>
  );
}
