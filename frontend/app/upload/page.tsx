"use client";

export const dynamic = 'force-dynamic';

import { useState, useEffect, Suspense } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Upload, FileCode, BarChart3, X, FileText, CheckCircle2, AlertCircle, Cpu, Image, Home, Building2, Building, Target, Loader2, Database } from "lucide-react";
import { apiFetch, getApiUrl } from "@/lib/api-config";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/page-header";

interface UploadedFile {
  name: string;
  size: number;
  type: string;
  status: "pending" | "uploading" | "success" | "error";
  rawFile: File; // Keep reference to actual File object
}

interface UsecaseContext {
  usecase_id: string;
  usecase_name: string;
  customer_id: string;
  customer_name: string;
  bu_id: string;
  bu_name: string;
}

function UploadPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const usecaseId = searchParams.get("usecase");
  const sourceParam = searchParams.get("source") as "sql_sources" | "non_sql_sources" | "image_sources" | "databricks_catalog" | null;
  
  const [usecaseContext, setUsecaseContext] = useState<UsecaseContext | null>(null);
  const [loadingContext, setLoadingContext] = useState(false);
  const [sourceType, setSourceType] = useState<"sql_sources" | "non_sql_sources" | "image_sources" | "databricks_catalog">(sourceParam || "sql_sources");
  const [sourcePreSelected, setSourcePreSelected] = useState<boolean>(!!sourceParam);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);

  // Databricks connection state
  const [databricksConnection, setDatabricksConnection] = useState({
    serverHostname: '',
    httpPath: '',
    accessToken: '',
    workspaceUrl: '',
    catalog: '',
    schema: '',
    connectionStatus: 'idle' as 'idle' | 'testing' | 'connected' | 'error',
    catalogs: [] as string[],
    schemas: [] as string[],
    includeLineage: true,
    includeAiParsing: true,
    errorMessage: ''
  });

  useEffect(() => {
    if (usecaseId) {
      loadUsecaseContext();
    }
    // Set source type from URL parameter
    if (sourceParam) {
      setSourceType(sourceParam);
      setSourcePreSelected(true);
    }
    // Load Databricks config if source is databricks_catalog
    if (sourceParam === "databricks_catalog") {
      setDatabricksConnection(prev => ({...prev, connectionStatus: 'testing'}));
      loadDatabricksConfig();
    }
  }, [usecaseId, sourceParam]);

  const loadUsecaseContext = async () => {
    if (!usecaseId) return;
    
    try {
      setLoadingContext(true);
      const response = await apiFetch(`/api/hierarchy/usecases/${usecaseId}`);
      const data = await response.json();
      setUsecaseContext({
        usecase_id: data.usecase_id,
        usecase_name: data.usecase_name,
        customer_id: data.customer_id,
        customer_name: data.customer_name,
        bu_id: data.bu_id,
        bu_name: data.bu_name,
      });
    } catch (err) {
      console.error("Failed to load usecase context:", err);
    } finally {
      setLoadingContext(false);
    }
  };

  const loadDatabricksConfig = async () => {
    try {
      const response = await apiFetch('/api/databricks/config');
      const config = await response.json();
      
      if (config.is_configured) {
        const serverHostname = config.server_hostname || '';
        const httpPath = config.http_path || '';
        const workspaceUrl = config.workspace_url || '';
        
        setDatabricksConnection(prev => ({
          ...prev,
          serverHostname,
          httpPath,
          workspaceUrl,
        }));
        
        // Auto-connect with pre-configured values
        await testDatabricksConnection({
          serverHostname,
          httpPath,
          workspaceUrl
        });
      }
    } catch (error) {
      console.error('[DATABRICKS] Failed to load config:', error);
    }
  };

  const testDatabricksConnection = async (overrideConfig?: {
    serverHostname?: string;
    httpPath?: string;
    workspaceUrl?: string;
    accessToken?: string;
  }) => {
    setDatabricksConnection(prev => ({...prev, connectionStatus: 'testing', errorMessage: ''}));
    
    try {
      const serverHostname = overrideConfig?.serverHostname || databricksConnection.serverHostname;
      const httpPath = overrideConfig?.httpPath || databricksConnection.httpPath;
      const workspaceUrl = overrideConfig?.workspaceUrl || databricksConnection.workspaceUrl;
      const accessToken = overrideConfig?.accessToken || databricksConnection.accessToken;
      
      const formData = new FormData();
      formData.append('server_hostname', serverHostname);
      formData.append('http_path', httpPath);
      formData.append('access_token', accessToken || 'USE_OAUTH');
      formData.append('workspace_url', workspaceUrl);
      
      const response = await apiFetch('/api/databricks/test-connection', {
        method: 'POST',
        body: formData
      });
      
      const result = await response.json();
      
      console.log(`[DATABRICKS] Test connection result:`, result);
      
      if (result.success) {
        console.log(`[DATABRICKS] Connection successful, setting state with catalog: ${result.current_catalog}`);
        setDatabricksConnection(prev => ({
          ...prev,
          connectionStatus: 'connected',
          catalogs: result.catalogs || [],
          catalog: result.current_catalog || '',
          errorMessage: ''
        }));
        
        // Auto-load schemas if catalog is set
        if (result.current_catalog) {
          console.log(`[DATABRICKS] Auto-loading schemas for catalog: ${result.current_catalog}`);
          await loadSchemas(serverHostname, httpPath, accessToken || 'USE_OAUTH', result.current_catalog);
        } else {
          console.warn(`[DATABRICKS] No current_catalog in response, cannot auto-load schemas`);
        }
      }
    } catch (error: any) {
      setDatabricksConnection(prev => ({
        ...prev,
        connectionStatus: 'error',
        errorMessage: error.message || 'Connection failed'
      }));
    }
  };

  const loadSchemas = async (
    server_hostname: string,
    http_path: string,
    access_token: string,
    catalog: string
  ) => {
    console.log(`[DATABRICKS] Loading schemas for catalog: ${catalog}`);
    console.log(`[DATABRICKS] Params:`, { server_hostname, http_path, access_token: access_token ? 'SET' : 'EMPTY', catalog });
    
    try {
      const params = new URLSearchParams({
        server_hostname,
        http_path,
        access_token,
        catalog
      });
      
      console.log(`[DATABRICKS] Fetching: /api/databricks/schemas?${params}`);
      const response = await apiFetch(`/api/databricks/schemas?${params}`);
      const result = await response.json();
      
      console.log(`[DATABRICKS] Schemas response:`, result);
      console.log(`[DATABRICKS] Found ${result.schemas?.length || 0} schemas`);
      
      setDatabricksConnection(prev => ({
        ...prev,
        schemas: result.schemas || [],
        schema: result.schemas?.[0] || ''
      }));
    } catch (error: any) {
      console.error(`[DATABRICKS] Failed to load schemas:`, error);
      setDatabricksConnection(prev => ({
        ...prev,
        errorMessage: `Failed to load schemas: ${error.message}`
      }));
    }
  };

  const handleDatabricksUpload = async () => {
    setUploading(true);
    
    try {
      const formData = new FormData();
      formData.append('server_hostname', databricksConnection.serverHostname);
      formData.append('http_path', databricksConnection.httpPath);
      formData.append('access_token', databricksConnection.accessToken || 'USE_OAUTH');
      formData.append('workspace_url', databricksConnection.workspaceUrl);
      formData.append('catalog', databricksConnection.catalog);
      formData.append('schema', databricksConnection.schema);
      formData.append('include_lineage', 'true');  // Always enabled
      formData.append('include_ai_parsing', 'true');  // Always enabled
      
      if (usecaseId) {
        formData.append('usecase_id', usecaseId);
      }
      
      const response = await apiFetch('/api/upload-databricks-connection', {
        method: 'POST',
        body: formData
      });
      
      const result = await response.json();
      setSessionId(result.session_id);
      
      // Navigate to extract page with databricks_catalog type
      const extractUrl = usecaseId 
        ? `/extract?session=${result.session_id}&usecase=${usecaseId}&type=databricks_catalog`
        : `/extract?session=${result.session_id}&type=databricks_catalog`;
      router.push(extractUrl);
      
    } catch (error: any) {
      console.error('[DATABRICKS] Upload failed:', error);
      alert(`Failed to save connection: ${error.message}`);
    } finally {
      setUploading(false);
    }
  };

  const sourceTypes = {
    sql_sources: {
      name: "SQL Files",
      description: "Snowflake, Oracle, PostgreSQL, MySQL, SQL Server - DDL, procedures, views, functions, triggers",
      extensions: ".sql, .ddl",
      icon: FileCode,
      color: "blue",
    },
    non_sql_sources: {
      name: "Non-SQL Sources (JSON, Power BI)",
      description: "Power BI (.pbix), JSON metadata - measures, visuals, tables, relationships",
      extensions: ".json, .pbix",
      icon: BarChart3,
      color: "yellow",
    },
    image_sources: {
      name: "Data Model Diagrams",
      description: "ERD diagrams, Power BI screenshots, database schema images - extracted using AI Vision",
      extensions: ".png, .jpg, .jpeg, .pdf",
      icon: Image,
      color: "purple",
    },
    databricks_catalog: {
      name: "Databricks Unity Catalog",
      description: "Extract metadata directly from Unity Catalog - tables, views, functions, procedures, volumes, models",
      extensions: "Direct connection",
      icon: Database,
      color: "green",
    },
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    addFiles(droppedFiles);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files);
      addFiles(selectedFiles);
    }
  };

  const addFiles = (newFiles: File[]) => {
    const uploadedFiles: UploadedFile[] = newFiles.map((file) => ({
      name: file.name,
      size: file.size,
      type: file.type,
      status: "pending",
      rawFile: file, // Store the actual File object
    }));
    setFiles((prev) => [...prev, ...uploadedFiles]);
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + " " + sizes[i];
  };

  const handleUpload = async () => {
    if (files.length === 0) return;

    setUploading(true);

    try {
      // Create FormData with actual file objects
      const formData = new FormData();
      
      // Append all files
      files.forEach((file) => {
        formData.append("files", file.rawFile);
      });
      
      // Append source type
      formData.append("source_type", sourceType);
      
      // Append usecase_id if available (hierarchical upload)
      if (usecaseId) {
        formData.append("usecase_id", usecaseId);
      }

      // Note: Authentication handled automatically by Databricks Apps OAuth
      const response = await fetch(getApiUrl("api/upload-sources"), {
        method: "POST",
        // Don't set headers - browser sets Content-Type with boundary for FormData
        // Auth is handled by Databricks Apps platform
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Upload failed");
      }

      const data = await response.json();
      
      // Update file statuses
      setFiles((prev) =>
        prev.map((file) => ({ ...file, status: "success" }))
      );

      setSessionId(data.session_id);

      // Navigate to extract page (with usecase context if available)
      setTimeout(() => {
        const extractUrl = usecaseId 
          ? `/extract?session=${data.session_id}&type=${sourceType}&usecase=${usecaseId}`
          : `/extract?session=${data.session_id}&type=${sourceType}`;
        router.push(extractUrl);
      }, 1000);
    } catch (error) {
      console.error("Upload failed:", error);
      setFiles((prev) =>
        prev.map((file) => ({ ...file, status: "error" }))
      );
      alert(`Upload failed: ${error instanceof Error ? error.message : "Please try again."}`);
    } finally {
      setUploading(false);
    }
  };

  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  const totalLines = files.length * 250; // Estimate

  return (
    <div className="flex flex-col h-full">
      {/* Breadcrumb Navigation (when usecase context is available) */}
      {usecaseContext && (
        <div className="border-b bg-muted/20 px-6 py-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Home className="h-4 w-4" />
            <span>/</span>
            <Building2 className="h-4 w-4" />
            <span className="font-medium text-foreground">{usecaseContext.customer_name}</span>
            <span>/</span>
            <Building className="h-4 w-4" />
            <span className="font-medium text-foreground">{usecaseContext.bu_name}</span>
            <span>/</span>
            <Target className="h-4 w-4" />
            <span className="font-medium text-foreground">{usecaseContext.usecase_name}</span>
            <span>/</span>
            <Upload className="h-4 w-4" />
            <span className="font-medium text-primary">Upload</span>
          </div>
        </div>
      )}

      {/* Warning when no usecase context */}
      {!usecaseId && (
        <div className="border-b bg-yellow-50 border-yellow-200 px-6 py-3">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-yellow-600" />
            <div className="flex-1">
              <div className="font-medium text-yellow-900">No Use Case Selected</div>
              <div className="text-sm text-yellow-700">
                Files will be saved without organizational context. We recommend{" "}
                <button
                  onClick={() => router.push("/")}
                  className="underline font-medium hover:text-yellow-900"
                >
                  creating a use case first
                </button>
                .
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
      {/* Info Panel */}
      <div className="w-80 border-r bg-muted/30 p-6 overflow-auto">
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold mb-2">Upload Sources</h2>
            <p className="text-sm text-muted-foreground">
              Upload your data source files to extract dependencies
            </p>
          </div>

          <Card className="border-blue-200 bg-blue-50">
            <CardContent className="p-4">
              <h3 className="font-semibold text-blue-900 mb-2 text-sm">💡 How It Works</h3>
              <ol className="text-xs text-blue-800 space-y-2">
                <li>1. Choose your source type</li>
                <li>2. Upload files (drag & drop or browse)</li>
                <li>3. Review the uploaded files</li>
                <li>4. Click "Extract Dependencies"</li>
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Supported Products & Features</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div>
                <p className="font-semibold mb-2">✅ SQL Databases</p>
                <div className="space-y-1 ml-2">
                  <p className="text-muted-foreground">❄️ Snowflake - DDL, procedures, streams, tasks</p>
                  <p className="text-muted-foreground">🔴 Oracle - DDL, PL/SQL, triggers</p>
                  <p className="text-muted-foreground">🐘 PostgreSQL - DDL, functions, triggers</p>
                  <p className="text-muted-foreground">🐬 MySQL - DDL, procedures, views</p>
                  <p className="text-muted-foreground">Ⓜ️ SQL Server - T-SQL, procedures</p>
                </div>
              </div>
              
              <div>
                <p className="font-semibold mb-2">✅ SQL Patterns Detected</p>
                <div className="space-y-1 ml-2">
                  <p className="text-muted-foreground">• CTEs (WITH ... AS)</p>
                  <p className="text-muted-foreground">• Recursive CTEs (UNION ALL)</p>
                  <p className="text-muted-foreground">• Subqueries (nested SELECT)</p>
                  <p className="text-muted-foreground">• Triggers (BEFORE/AFTER/INSTEAD OF)</p>
                  <p className="text-muted-foreground">• Foreign Keys & Constraints</p>
                  <p className="text-muted-foreground">• Materialized Views</p>
                  <p className="text-muted-foreground">• Function/Procedure Calls</p>
                  <p className="text-muted-foreground">• Cross-schema Dependencies</p>
                </div>
              </div>
              
              <div>
                <p className="font-semibold mb-1">✅ BI Tools</p>
                <p className="text-muted-foreground ml-2">📊 Power BI - Metadata as JSON</p>
              </div>

              <div>
                <p className="font-semibold mb-2">✅ Vision AI</p>
                <div className="space-y-1 ml-2">
                  <p className="text-muted-foreground">🖼️ ERD Diagrams (images)</p>
                  <p className="text-muted-foreground">📸 Power BI Screenshots</p>
                  <p className="text-muted-foreground">🗂️ Database Schema Images</p>
                  <p className="text-xs text-amber-600 mt-2">⚠️ Uses Claude Vision AI</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {files.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Upload Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Files:</span>
                  <span className="font-semibold">{files.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Size:</span>
                  <span className="font-semibold">{formatFileSize(totalSize)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Est. Lines:</span>
                  <span className="font-semibold">~{totalLines.toLocaleString()}</span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        <PageHeader 
          title="Upload Data Sources"
          description="Upload SQL files from Snowflake, Oracle, PostgreSQL, MySQL, SQL Server, or Power BI metadata to extract dependencies using AI"
        />
        <div className="p-8">
          <div className="max-w-4xl mx-auto space-y-6">

          {/* Source Type Selection */}
          <Card>
            <CardHeader>
              <CardTitle>1. Choose Source Type</CardTitle>
              <CardDescription>
                {sourcePreSelected ? "Source type selected from use case" : "Select the type of files you want to upload"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-3">
                {Object.entries(sourceTypes).map(([key, type]) => {
                  const Icon = type.icon;
                  const isSelected = sourceType === key;
                  const isDisabled = sourcePreSelected && !isSelected;
                  const colorClasses = {
                    blue: { bg: "bg-blue-100", text: "text-blue-600" },
                    yellow: { bg: "bg-yellow-100", text: "text-yellow-600" },
                    purple: { bg: "bg-purple-100", text: "text-purple-600" },
                    green: { bg: "bg-green-100", text: "text-green-600" },
                  };
                  const colors = colorClasses[type.color as keyof typeof colorClasses];
                  
                  return (
                    <button
                      key={key}
                      onClick={() => !isDisabled && setSourceType(key as "sql_sources" | "non_sql_sources" | "image_sources" | "databricks_catalog")}
                      disabled={isDisabled}
                      className={`relative rounded-lg border-2 p-6 text-left transition-all ${
                        isSelected
                          ? "border-primary bg-primary/5"
                          : isDisabled
                          ? "border-border bg-muted opacity-50 cursor-not-allowed"
                          : "border-border bg-card hover:border-primary/50"
                      }`}
                    >
                      <div className="flex items-start gap-4">
                        <div className={`rounded-lg p-3 ${colors.bg}`}>
                          <Icon className={`h-6 w-6 ${colors.text}`} />
                        </div>
                        <div className="flex-1">
                          <h3 className="font-semibold mb-1">{type.name}</h3>
                          <p className="text-sm text-muted-foreground mb-2">{type.description}</p>
                          <Badge variant="secondary" className="text-xs">
                            {type.extensions}
                          </Badge>
                        </div>
                      </div>
                      {isSelected && (
                        <CheckCircle2 className="absolute top-4 right-4 h-5 w-5 text-primary" />
                      )}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Databricks Connection UI (shown when databricks_catalog is selected) */}
          {sourceType === "databricks_catalog" ? (
            <Card>
              <CardHeader>
                <CardTitle>2. Connect to Databricks</CardTitle>
                <CardDescription>Configure Unity Catalog connection</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Connection Status */}
                {databricksConnection.connectionStatus === 'testing' && (
                  <div className="flex items-center gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                    <span className="text-sm text-blue-900">Testing connection...</span>
                  </div>
                )}
                
                {databricksConnection.connectionStatus === 'connected' && (
                  <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-lg">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span className="text-sm text-green-900">Connected successfully</span>
                  </div>
                )}
                
                {databricksConnection.connectionStatus === 'error' && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-red-600 mt-0.5" />
                      <div className="flex-1">
                        <span className="text-sm font-medium text-red-900">Connection Failed</span>
                        <p className="text-xs text-red-700 mt-1">{databricksConnection.errorMessage}</p>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Connection Details */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">Server Hostname</label>
                    <input
                      type="text"
                      value={databricksConnection.serverHostname}
                      onChange={(e) => setDatabricksConnection(prev => ({...prev, serverHostname: e.target.value}))}
                      placeholder="dbc-123456-abc.cloud.databricks.com"
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                      disabled={databricksConnection.connectionStatus === 'connected'}
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium mb-1">HTTP Path</label>
                    <input
                      type="text"
                      value={databricksConnection.httpPath}
                      onChange={(e) => setDatabricksConnection(prev => ({...prev, httpPath: e.target.value}))}
                      placeholder="/sql/1.0/warehouses/abc123xyz"
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                      disabled={databricksConnection.connectionStatus === 'connected'}
                    />
                  </div>
                  
                  {/* Test Connection Button */}
                  {databricksConnection.connectionStatus !== 'connected' && (
                    <Button
                      onClick={() => testDatabricksConnection()}
                      disabled={databricksConnection.connectionStatus === 'testing' || !databricksConnection.serverHostname || !databricksConnection.httpPath}
                      className="w-full"
                    >
                      {databricksConnection.connectionStatus === 'testing' ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Testing Connection...
                        </>
                      ) : (
                        'Test Connection'
                      )}
                    </Button>
                  )}
                </div>
                
                {/* Catalog & Schema Selection (shown after successful connection) */}
                {databricksConnection.connectionStatus === 'connected' && (
                  <div className="space-y-3 pt-4 border-t">
                    <div>
                      <label className="block text-sm font-medium mb-1">Catalog</label>
                      <select
                        value={databricksConnection.catalog}
                        onChange={(e) => {
                          const newCatalog = e.target.value;
                          console.log(`[DATABRICKS] Catalog changed to: ${newCatalog}`);
                          setDatabricksConnection(prev => ({...prev, catalog: newCatalog, schema: '', schemas: []}));
                          loadSchemas(
                            databricksConnection.serverHostname,
                            databricksConnection.httpPath,
                            databricksConnection.accessToken || 'USE_OAUTH',
                            newCatalog
                          );
                        }}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      >
                        {databricksConnection.catalogs.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium mb-1">Schema</label>
                      <select
                        value={databricksConnection.schema}
                        onChange={(e) => setDatabricksConnection(prev => ({...prev, schema: e.target.value}))}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                        disabled={databricksConnection.schemas.length === 0}
                      >
                        {databricksConnection.schemas.map(sch => (
                          <option key={sch} value={sch}>{sch}</option>
                        ))}
                      </select>
                    </div>
                    
                    {/* Extraction Options */}
                    <div className="space-y-2 pt-2 border-t pt-3">
                      <p className="text-xs text-gray-500 mb-2">Extraction Options (Auto-enabled)</p>
                      <label className="flex items-center gap-2 opacity-60 cursor-not-allowed">
                        <input
                          type="checkbox"
                          checked={true}
                          disabled={true}
                          className="rounded cursor-not-allowed"
                        />
                        <span className="text-sm text-gray-600">Include table lineage (system.access)</span>
                      </label>
                      
                      <label className="flex items-center gap-2 opacity-60 cursor-not-allowed">
                        <input
                          type="checkbox"
                          checked={true}
                          disabled={true}
                          className="rounded cursor-not-allowed"
                        />
                        <span className="text-sm text-gray-600">Parse view/function code with AI</span>
                      </label>
                    </div>
                    
                    {/* Connect Button */}
                    <Button
                      onClick={handleDatabricksUpload}
                      disabled={!databricksConnection.catalog || !databricksConnection.schema || uploading}
                      className="w-full mt-4"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Connecting...
                        </>
                      ) : (
                        'Connect & Extract'
                      )}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            /* File Upload (for SQL, non-SQL, and image sources) */
            <Card>
              <CardHeader>
                <CardTitle>2. Upload Files</CardTitle>
                <CardDescription>Drag and drop files or click to browse</CardDescription>
              </CardHeader>
              <CardContent>
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative rounded-lg border-2 border-dashed p-12 text-center transition-colors ${
                  isDragging
                    ? "border-primary bg-primary/5"
                    : "border-border bg-muted/30 hover:border-primary/50"
                }`}
              >
                <input
                  type="file"
                  multiple
                  accept={
                    sourceType === "sql_sources" 
                      ? ".sql,.ddl" 
                      : sourceType === "non_sql_sources"
                      ? ".json,.pbix"
                      : ".png,.jpg,.jpeg,.pdf"
                  }
                  onChange={handleFileSelect}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <Upload className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">
                  {isDragging ? "Drop files here" : "Drag & drop files here"}
                </h3>
                <p className="text-sm text-muted-foreground mb-4">
                  or click to browse your computer
                </p>
                <Badge variant="outline">{sourceTypes[sourceType].extensions}</Badge>
              </div>

              {/* Uploaded Files List */}
              {files.length > 0 && (
                <div className="mt-6 space-y-2">
                  <h4 className="font-semibold text-sm mb-3">Uploaded Files ({files.length})</h4>
                  {files.map((file, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-3 rounded-lg border bg-card"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{file.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatFileSize(file.size)}
                          </p>
                        </div>
                        {file.status === "success" && (
                          <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0" />
                        )}
                        {file.status === "error" && (
                          <AlertCircle className="h-5 w-5 text-red-500 shrink-0" />
                        )}
                      </div>
                      {file.status === "pending" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => removeFile(index)}
                          className="shrink-0"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          )}

          {/* Actions (for file uploads only) */}
          {files.length > 0 && sourceType !== "databricks_catalog" && (
            <div className="flex items-center justify-between">
              <Button
                variant="outline"
                onClick={() => setFiles([])}
                disabled={uploading}
              >
                Clear All
              </Button>
              <Button
                size="lg"
                onClick={handleUpload}
                disabled={uploading}
                className="gap-2"
              >
                {uploading ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Cpu className="h-4 w-4" />
                    Extract Dependencies →
                  </>
                )}
              </Button>
            </div>
          )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function UploadPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <UploadPageContent />
    </Suspense>
  );
}
