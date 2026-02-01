"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Plus, TrendingUp, FileText, Loader2, Database, Image, FileCode, ArrowRight, CheckCircle2, Upload, Cpu, Network, BarChart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiFetch } from "@/lib/api-config";

interface Customer {
  customer_id: string;
  customer_name: string;
  bu_count: number;
  usecase_count: number;
  total_extractions: number;
}

export default function HomePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadCustomers();
  }, []);

  const loadCustomers = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await apiFetch("/api/hierarchy/customers");
      const data = await response.json();
      // API returns array directly, not {customers: [...]}
      setCustomers(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load customers:", err);
      setError(err instanceof Error ? err.message : "Failed to load customers");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen p-6">
        <Card className="max-w-md border-destructive">
          <CardHeader>
            <CardTitle className="text-destructive">Connection Error</CardTitle>
            <CardDescription>Failed to connect to the backend API</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">{error}</p>
            <Button onClick={loadCustomers} variant="outline">
              Retry Connection
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Welcome page when no customers exist
  if (customers.length === 0) {
    return (
      <div className="h-screen flex flex-col p-8 bg-gradient-to-br from-background via-background to-muted/30">
        <div className="max-w-[1600px] mx-auto w-full">
          {/* Hero */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-primary/10 mb-4">
              <Building2 className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-3xl font-bold mb-2">DataGraph AI - Dependency Extraction</h1>
            <p className="text-muted-foreground mb-6">
              Extract and visualize data dependencies from your SQL, Power BI, and architecture diagrams
            </p>
            <Button size="lg" onClick={() => router.push("/customers/new")} className="gap-2 shadow-lg">
              <Plus className="h-5 w-5" />
              Start Here
            </Button>
          </div>

          {/* Workflows by Source Type */}
          <Tabs defaultValue="sql" className="w-full">
            <TabsList className="grid w-full grid-cols-3 mb-6">
              <TabsTrigger value="sql" className="gap-2">
                <Database className="h-4 w-4" />
                SQL Files
              </TabsTrigger>
              <TabsTrigger value="powerbi" className="gap-2">
                <FileText className="h-4 w-4" />
                Power BI
              </TabsTrigger>
              <TabsTrigger value="diagrams" className="gap-2">
                <Image className="h-4 w-4" />
                Diagrams
              </TabsTrigger>
            </TabsList>

            {/* SQL Workflow */}
            <TabsContent value="sql" className="space-y-0">
              <Card className="border-2">
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between gap-4">
                    {/* Step 1: Setup */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-blue-100 flex items-center justify-center flex-shrink-0">
                          <Building2 className="h-6 w-6 text-blue-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">1. Setup Structure</h3>
                          <p className="text-sm text-muted-foreground">Organize your project</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Create Customer</p>
                        <p>• Add Business Unit</p>
                        <p>• Create Use Case</p>
                      </div>
                    </div>

                    <ArrowRight className="h-6 w-6 text-muted-foreground mt-4 flex-shrink-0" />

                    {/* Step 2: Upload */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-green-100 flex items-center justify-center flex-shrink-0">
                          <Upload className="h-6 w-6 text-green-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">2. Upload Files</h3>
                          <p className="text-sm text-muted-foreground">.sql, .ddl files</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Go to "Upload Sources"</p>
                        <p>• Select your use case</p>
                        <p>• Choose "SQL Sources"</p>
                        <p>• Upload SQL files</p>
                      </div>
                    </div>

                    <ArrowRight className="h-6 w-6 text-muted-foreground mt-4 flex-shrink-0" />

                    {/* Step 3: Extract */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-purple-100 flex items-center justify-center flex-shrink-0">
                          <Cpu className="h-6 w-6 text-purple-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">3. Run Extraction</h3>
                          <p className="text-sm text-muted-foreground">AI parses your files</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Go to "Extract & Process"</p>
                        <p>• Select session</p>
                        <p>• Choose strategy</p>
                        <p>• Click "Start Extraction"</p>
                      </div>
                    </div>

                    <ArrowRight className="h-6 w-6 text-muted-foreground mt-4 flex-shrink-0" />

                    {/* Step 4: Visualize */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0">
                          <Network className="h-6 w-6 text-amber-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">4. View Graph</h3>
                          <p className="text-sm text-muted-foreground">Interactive visualization</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Click use case in sidebar</p>
                        <p>• Open "Extractions" tab</p>
                        <p>• Click session</p>
                        <p>• Explore dependency graph</p>
                      </div>
                    </div>
                  </div>

                  {/* What You Get */}
                  <div className="mt-8 pt-6 border-t">
                    <div className="flex items-start gap-6">
                      <div className="flex-1">
                        <h4 className="font-semibold mb-2 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600" />
                          What Gets Extracted
                        </h4>
                        <p className="text-sm text-muted-foreground">
                          Table references in SELECT/INSERT/UPDATE statements, JOIN relationships, CREATE TABLE and VIEW definitions, stored procedure dependencies
                        </p>
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold mb-2 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600" />
                          Final Output
                        </h4>
                        <p className="text-sm text-muted-foreground">
                          Interactive dependency graph showing how tables connect, JSON export with all relationships, downloadable results for documentation
                        </p>
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold mb-2">Supported Databases</h4>
                        <p className="text-sm text-muted-foreground">
                          Snowflake • SQL Server • PostgreSQL • MySQL • Oracle
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Power BI Workflow */}
            <TabsContent value="powerbi" className="space-y-0">
              <Card className="border-2">
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between gap-4">
                    {/* Step 1: Setup */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-blue-100 flex items-center justify-center flex-shrink-0">
                          <Building2 className="h-6 w-6 text-blue-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">1. Setup Structure</h3>
                          <p className="text-sm text-muted-foreground">Organize your project</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Create Customer</p>
                        <p>• Add Business Unit</p>
                        <p>• Create Use Case</p>
                      </div>
                    </div>

                    <ArrowRight className="h-6 w-6 text-muted-foreground mt-4 flex-shrink-0" />

                    {/* Step 2: Upload */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-green-100 flex items-center justify-center flex-shrink-0">
                          <Upload className="h-6 w-6 text-green-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">2. Upload Files</h3>
                          <p className="text-sm text-muted-foreground">.pbix files</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Go to "Upload Sources"</p>
                        <p>• Select your use case</p>
                        <p>• Choose "Power BI Reports"</p>
                        <p>• Upload .pbix files</p>
                      </div>
                    </div>

                    <ArrowRight className="h-6 w-6 text-muted-foreground mt-4 flex-shrink-0" />

                    {/* Step 3: Extract */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-purple-100 flex items-center justify-center flex-shrink-0">
                          <Cpu className="h-6 w-6 text-purple-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">3. Run Extraction</h3>
                          <p className="text-sm text-muted-foreground">AI parses your files</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Go to "Extract & Process"</p>
                        <p>• Select session</p>
                        <p>• Choose strategy</p>
                        <p>• Click "Start Extraction"</p>
                      </div>
                    </div>

                    <ArrowRight className="h-6 w-6 text-muted-foreground mt-4 flex-shrink-0" />

                    {/* Step 4: Visualize */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0">
                          <Network className="h-6 w-6 text-amber-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">4. View Graph</h3>
                          <p className="text-sm text-muted-foreground">Interactive visualization</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Click use case in sidebar</p>
                        <p>• Open "Extractions" tab</p>
                        <p>• Click session</p>
                        <p>• Explore dependency graph</p>
                      </div>
                    </div>
                  </div>

                  {/* What You Get */}
                  <div className="mt-8 pt-6 border-t">
                    <div className="flex items-start gap-6">
                      <div className="flex-1">
                        <h4 className="font-semibold mb-2 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600" />
                          What Gets Extracted
                        </h4>
                        <p className="text-sm text-muted-foreground">
                          Data model tables and columns, DAX measures and calculated columns, table relationships, connection strings and data sources
                        </p>
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold mb-2 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600" />
                          Final Output
                        </h4>
                        <p className="text-sm text-muted-foreground">
                          Visual map of report data model, measure dependencies, table relationships diagram, exportable documentation
                        </p>
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold mb-2">Supported Files</h4>
                        <p className="text-sm text-muted-foreground">
                          Power BI Desktop files (.pbix format)
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Diagrams Workflow */}
            <TabsContent value="diagrams" className="space-y-0">
              <Card className="border-2">
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between gap-4">
                    {/* Step 1: Setup */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-blue-100 flex items-center justify-center flex-shrink-0">
                          <Building2 className="h-6 w-6 text-blue-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">1. Setup Structure</h3>
                          <p className="text-sm text-muted-foreground">Organize your project</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Create Customer</p>
                        <p>• Add Business Unit</p>
                        <p>• Create Use Case</p>
                      </div>
                    </div>

                    <ArrowRight className="h-6 w-6 text-muted-foreground mt-4 flex-shrink-0" />

                    {/* Step 2: Upload */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-green-100 flex items-center justify-center flex-shrink-0">
                          <Upload className="h-6 w-6 text-green-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">2. Upload Files</h3>
                          <p className="text-sm text-muted-foreground">.png, .jpg, .pdf</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Go to "Upload Sources"</p>
                        <p>• Select your use case</p>
                        <p>• Choose "Data Model Diagrams"</p>
                        <p>• Upload image/PDF files</p>
                      </div>
                    </div>

                    <ArrowRight className="h-6 w-6 text-muted-foreground mt-4 flex-shrink-0" />

                    {/* Step 3: Extract */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-purple-100 flex items-center justify-center flex-shrink-0">
                          <Cpu className="h-6 w-6 text-purple-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">3. Run Extraction</h3>
                          <p className="text-sm text-muted-foreground">AI Vision analyzes images</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Go to "Extract & Process"</p>
                        <p>• Select session</p>
                        <p>• Choose "Vision-based"</p>
                        <p>• Click "Start Extraction"</p>
                      </div>
                    </div>

                    <ArrowRight className="h-6 w-6 text-muted-foreground mt-4 flex-shrink-0" />

                    {/* Step 4: Visualize */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0">
                          <Network className="h-6 w-6 text-amber-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-base">4. View Graph</h3>
                          <p className="text-sm text-muted-foreground">Interactive visualization</p>
                        </div>
                      </div>
                      <div className="pl-14 space-y-2 text-sm">
                        <p>• Click use case in sidebar</p>
                        <p>• Open "Extractions" tab</p>
                        <p>• Click session</p>
                        <p>• Explore dependency graph</p>
                      </div>
                    </div>
                  </div>

                  {/* What You Get */}
                  <div className="mt-8 pt-6 border-t">
                    <div className="flex items-start gap-6">
                      <div className="flex-1">
                        <h4 className="font-semibold mb-2 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600" />
                          What Gets Extracted
                        </h4>
                        <p className="text-sm text-muted-foreground">
                          Entity and table names from ERD diagrams, relationship arrows and connections, cardinality notations, foreign key relationships
                        </p>
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold mb-2 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600" />
                          Final Output
                        </h4>
                        <p className="text-sm text-muted-foreground">
                          Digital version of diagram relationships, searchable entity connections, structured JSON export, mergeable with SQL extractions
                        </p>
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold mb-2">Supported Files</h4>
                        <p className="text-sm text-muted-foreground">
                          PNG, JPG, JPEG, PDF files with ERD diagrams, architecture diagrams, Lucidchart exports
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* Why This Structure? */}
          <Card className="mt-6">
            <CardHeader className="py-4">
              <CardTitle className="text-lg">Why Customer → Business Unit → Use Case?</CardTitle>
            </CardHeader>
            <CardContent className="py-4">
              <div className="grid md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-blue-600" />
                    <h4 className="font-semibold">Customer</h4>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Top-level organization. System supports multiple customers for multi-tenant access control and reporting.
                  </p>
                  <div className="bg-blue-50 px-3 py-2 rounded-md">
                    <p className="text-xs text-blue-900"><strong>Example:</strong> "Acme Corp", "Internal IT"</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-green-600" />
                    <h4 className="font-semibold">Business Unit</h4>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Department or team within a customer. Each customer can have multiple business units for organizational structure.
                  </p>
                  <div className="bg-green-50 px-3 py-2 rounded-md">
                    <p className="text-xs text-green-900"><strong>Example:</strong> "Finance Team", "Sales Analytics"</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <BarChart className="h-5 w-5 text-purple-600" />
                    <h4 className="font-semibold">Use Case</h4>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Specific extraction project. Each BU can have multiple use cases. Merge extractions from different sources within a use case.
                  </p>
                  <div className="bg-purple-50 px-3 py-2 rounded-md">
                    <p className="text-xs text-purple-900"><strong>Example:</strong> "Q4 Migration", "Power BI Audit"</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Dashboard when customers exist
  const totalBUs = customers.reduce((sum, c) => sum + (c.bu_count || 0), 0);
  const totalUsecases = customers.reduce((sum, c) => sum + (c.usecase_count || 0), 0);
  const totalExtractions = customers.reduce((sum, c) => sum + (c.total_extractions || 0), 0);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground mt-1">Welcome back! Here's an overview of your organizations.</p>
        </div>
        <Button onClick={() => router.push("/customers/new")} className="gap-2">
          <Plus className="h-4 w-4" />
          New Customer
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Customers</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{customers.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Business Units</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{totalBUs}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Use Cases</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{totalUsecases}</div>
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

      {/* Customers List */}
      <Card>
        <CardHeader>
          <CardTitle>Your Customers</CardTitle>
          <CardDescription>Click on a customer to view details and manage use cases</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {customers.map((customer) => (
              <div
                key={customer.customer_id}
                className="flex items-center justify-between p-4 border rounded-lg hover:bg-accent/50 cursor-pointer transition-colors"
                onClick={() => router.push(`/customers/detail?id=${customer.customer_id}`)}
              >
                <div className="flex items-center gap-4">
                  <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                    <Building2 className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <div className="font-semibold">{customer.customer_name}</div>
                    <div className="text-sm text-muted-foreground">
                      {customer.bu_count || 0} BUs • {customer.usecase_count || 0} Use Cases
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <FileText className="h-4 w-4" />
                    {customer.total_extractions || 0} extractions
                  </div>
                  <Button variant="ghost" size="sm">View Details →</Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => router.push("/customers/new")} className="gap-2">
              <Plus className="h-4 w-4" />
              New Customer
            </Button>
            <Button variant="outline" onClick={() => router.push("/history")} className="gap-2">
              <FileText className="h-4 w-4" />
              View History
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
