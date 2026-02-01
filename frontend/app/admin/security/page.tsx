"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  Activity,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Users,
  FileWarning,
  Clock,
  Database
} from "lucide-react";
import { apiFetch } from "@/lib/api-config";
import SecurityEventsList from "@/components/SecurityEventsList";

interface SecurityMetrics {
  total_events: number;
  warning_count: number;
  error_count: number;
  critical_count: number;
  injection_attempts: number;
  rate_limit_violations: number;
  validation_failures: number;
  affected_users: number;
}

interface ComplianceStatus {
  framework: string;
  overall_compliance: string;
  overall_score?: number;
  time_period?: string;
  categories: Record<string, any>;
}

interface SecurityEvent {
  event_id: number;
  timestamp: string;
  event_type: string;
  severity: string;
  user_id: string;
  session_id?: string;
  description: string;
  action_taken: string;
  matched_patterns?: string[];
  details?: {
    filename?: string;
    pattern_count?: number;
    usecase_id?: string;
    source_type?: string;
    size_mb?: number;
    [key: string]: any;
  };
}

export default function SecurityDashboardPage() {
  const [metrics, setMetrics] = useState<SecurityMetrics | null>(null);
  const [compliance, setCompliance] = useState<ComplianceStatus | null>(null);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadSecurityData();
    // Refresh every 30 seconds
    const interval = setInterval(loadSecurityData, 30000);
    return () => clearInterval(interval);
  }, []);

  const loadSecurityData = async () => {
    try {
      // Load metrics
      const metricsRes = await apiFetch("/api/admin/security/metrics");
      if (metricsRes.ok) {
        const data = await metricsRes.json();
        setMetrics(data.metrics);
        setCompliance(data.compliance);
      }

      // Load events
      const eventsRes = await apiFetch("/api/admin/security/events?limit=50");
      if (eventsRes.ok) {
        const data = await eventsRes.json();
        setEvents(data.events);
      }

      setError(null);
    } catch (err) {
      setError("Failed to load security data");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center justify-center h-64">
          <Activity className="w-8 h-8 animate-spin" />
          <span className="ml-2">Loading security dashboard...</span>
        </div>
      </div>
    );
  }

  if (error && !metrics) {
    return (
      <div className="container mx-auto p-6">
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "CRITICAL":
        return "destructive";
      case "ERROR":
        return "destructive";
      case "WARNING":
        return "warning";
      default:
        return "secondary";
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case "CRITICAL":
        return <XCircle className="h-4 w-4" />;
      case "ERROR":
        return <AlertTriangle className="h-4 w-4" />;
      case "WARNING":
        return <ShieldAlert className="h-4 w-4" />;
      default:
        return <Shield className="h-4 w-4" />;
    }
  };

  const categoryEntries = compliance?.categories ? Object.entries(compliance.categories) : [];
  const protectedCount = categoryEntries.filter(([, v]) => (v as any)?.status === "PROTECTED").length;
  const partialCount = categoryEntries.filter(([, v]) => (v as any)?.status === "PARTIAL").length;
  const totalCategories = categoryEntries.length || 0;

  const overallPct =
    typeof compliance?.overall_score === "number"
      ? `${Math.round(compliance.overall_score * 100)}%`
      : compliance?.overall_compliance || "0%";

  const overallStatus =
    typeof compliance?.overall_score === "number"
      ? compliance.overall_score >= 0.9
        ? "SECURE"
        : compliance.overall_score >= 0.5
          ? "PARTIAL"
          : "IN PROGRESS"
      : "IN PROGRESS";

  const statusTone =
    overallStatus === "SECURE" ? "green" : overallStatus === "PARTIAL" ? "orange" : "orange";

  const statusTitle =
    overallStatus === "SECURE"
      ? "✅ Security Status: SECURE"
      : overallStatus === "PARTIAL"
        ? "⚠️ Security Status: PARTIAL"
        : "⚠️ Security Status: IN PROGRESS";

  const statusDescription =
    overallStatus === "SECURE"
      ? "Core controls enforced across extraction and validation."
      : overallStatus === "PARTIAL"
        ? "Core controls enforced, with a few remaining roadmap items."
        : "Core controls active, integration in progress (see roadmap below)";

  const statusBadgeClass =
    statusTone === "green" ? "text-green-700 border-green-700" : "text-orange-700 border-orange-700";

  const statusCardClass =
    statusTone === "green" ? "border-green-200 bg-green-50/50" : "border-orange-200 bg-orange-50/50";

  const badgeForStatus = (status: string) => {
    switch (status) {
      case "PROTECTED":
        return <Badge className="bg-green-600">PROTECTED</Badge>;
      case "PARTIAL":
        return <Badge className="bg-orange-500">PARTIAL</Badge>;
      default:
        return <Badge className="bg-gray-500">ROADMAP</Badge>;
    }
  };

  const iconForStatus = (status: string) => {
    switch (status) {
      case "PROTECTED":
        return <CheckCircle2 className="w-5 h-5 text-green-600" />;
      case "PARTIAL":
        return <AlertTriangle className="w-5 h-5 text-orange-600" />;
      default:
        return <AlertTriangle className="w-5 h-5 text-gray-500" />;
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <ShieldCheck className="w-8 h-8 text-green-600" />
          <h1 className="text-3xl font-bold">Security Framework</h1>
        </div>
        <p className="text-muted-foreground">
          Industry-standard security monitoring based on Anthropic Prompt Injection Defense + OWASP LLM Top 10
        </p>
      </div>

      {/* Status Overview */}
      <Card className={statusCardClass}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className={statusTone === "green" ? "text-green-900" : "text-orange-900"}>{statusTitle}</CardTitle>
              <CardDescription>{statusDescription}</CardDescription>
            </div>
            <Badge variant="outline" className={statusBadgeClass}>
              Framework v1.0.0
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-orange-700">
                {overallPct}
              </div>
              <div className="text-sm text-muted-foreground">Compliance Rate</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-700">{metrics?.total_events || 0}</div>
              <div className="text-sm text-muted-foreground">Events (all time)</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-orange-700">
                {metrics?.injection_attempts || 0}
              </div>
              <div className="text-sm text-muted-foreground">Threats Detected</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-700">{metrics?.affected_users || 0}</div>
              <div className="text-sm text-muted-foreground">Users Monitored</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Content Tabs */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="events">Security Events</TabsTrigger>
          <TabsTrigger value="compliance">Compliance</TabsTrigger>
          <TabsTrigger value="framework">Framework</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* Injection Attempts Card */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Injection Attempts</CardTitle>
                <ShieldAlert className="h-4 w-4 text-orange-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{metrics?.injection_attempts || 0}</div>
                <p className="text-xs text-muted-foreground">Detected and logged (all time)</p>
                <Progress value={0} className="mt-2 h-2" />
                <p className="text-xs text-green-600 mt-1">All attempts blocked or flagged</p>
              </CardContent>
            </Card>

            {/* Rate Limit Violations */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Rate Limit Violations</CardTitle>
                <Clock className="h-4 w-4 text-orange-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{metrics?.rate_limit_violations || 0}</div>
                <p className="text-xs text-muted-foreground">Detected (all time)</p>
                <Progress value={0} className="mt-2 h-2" />
                <p className="text-xs text-orange-600 mt-1">⚠️ Logged but not blocked (roadmap)</p>
              </CardContent>
            </Card>

            {/* Validation Failures */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Output Validation</CardTitle>
                <FileWarning className="h-4 w-4 text-gray-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{metrics?.validation_failures || 0}</div>
                <p className="text-xs text-muted-foreground">Validation events (all time)</p>
                <Progress value={0} className="mt-2 h-2" />
                <p className="text-xs text-green-600 mt-1">✅ Output validation enforced in extraction pipeline</p>
              </CardContent>
            </Card>
          </div>

          {/* Severity Breakdown */}
          <Card>
            <CardHeader>
              <CardTitle>Events by Severity (All Time)</CardTitle>
              <CardDescription>Distribution of security events by severity level</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant="destructive">Critical</Badge>
                    <span className="text-sm text-muted-foreground">
                      {metrics?.critical_count || 0} events
                    </span>
                  </div>
                  <Progress value={(metrics?.critical_count || 0)} max={100} className="w-1/2 h-2" />
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant="destructive">Error</Badge>
                    <span className="text-sm text-muted-foreground">{metrics?.error_count || 0} events</span>
                  </div>
                  <Progress value={(metrics?.error_count || 0)} max={100} className="w-1/2 h-2" />
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-orange-500">Warning</Badge>
                    <span className="text-sm text-muted-foreground">{metrics?.warning_count || 0} events</span>
                  </div>
                  <Progress value={(metrics?.warning_count || 0) / 2} max={100} className="w-1/2 h-2" />
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Events Tab */}
        <TabsContent value="events" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Recent Security Events</CardTitle>
              <CardDescription>Last 50 security events from all users</CardDescription>
            </CardHeader>
            <CardContent>
              {events.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <CheckCircle2 className="w-12 h-12 mx-auto mb-2 text-green-600" />
                  <p>No security events recorded</p>
                  <p className="text-sm">System is secure and operating normally</p>
                </div>
              ) : (
                <SecurityEventsList events={events} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Compliance Tab */}
        <TabsContent value="compliance" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>OWASP LLM Top 10 Compliance</CardTitle>
              <CardDescription>
                Compliance status for applicable OWASP LLM security categories
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {categoryEntries.length === 0 ? (
                  <div className="text-sm text-muted-foreground">No compliance data available.</div>
                ) : (
                  categoryEntries.map(([key, value]) => {
                    const v = value as any;
                    const status = (v?.status as string) || "ROADMAP";
                    const title = key.replace(/^LLM(\d+)_/, "LLM$1: ").replaceAll("_", " ");
                    const controls = Array.isArray(v?.controls) ? (v.controls as string[]) : [];
                    return (
                      <div
                        key={key}
                        className={`flex items-center justify-between p-4 border rounded-lg ${
                          status === "PROTECTED"
                            ? "bg-green-50"
                            : status === "PARTIAL"
                              ? "bg-orange-50"
                              : "bg-gray-50"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {iconForStatus(status)}
                          <div>
                            <div className="font-medium">{title}</div>
                            <div className="text-sm text-muted-foreground">
                              {controls.length ? controls.join(" • ") : "No controls listed"}
                            </div>
                          </div>
                        </div>
                        {badgeForStatus(status)}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="mt-6 p-4 bg-orange-50 border border-orange-200 rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  <Database className="w-5 h-5 text-orange-600" />
                  <div className="font-medium text-orange-900">Implementation Roadmap</div>
                </div>
                <p className="text-sm text-orange-800 mb-3">
                  Security framework progress: {protectedCount} protected, {partialCount} partial, {Math.max(0, totalCategories - protectedCount - partialCount)} roadmap (out of {totalCategories || 0}).
                  See <a href="/SECURITY_AUDIT_FINDINGS.md" className="underline font-medium">audit findings</a> for details.
                </p>
                <div className="text-xs text-orange-700 space-y-1">
                  <div>• <strong>P0 Critical:</strong> Enable access control for session endpoints</div>
                  <div>• <strong>P1 High:</strong> Enforce rate limiting on upload endpoint (block instead of warnings)</div>
                  <div>• <strong>Next Feature:</strong> PII & Sensitive Data Detection (Est: 2-3 weeks)</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Framework Tab */}
        <TabsContent value="framework" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Security Framework Architecture</CardTitle>
              <CardDescription>6-layer defense-in-depth security architecture</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {/* Layer Diagram */}
                <div className="space-y-3">
                  {[
                    {
                      layer: "Layer 1: Input Validation",
                      status: "ACTIVE",
                      statusColor: "green",
                      description: "✅ File size limits, content validation, 25+ injection pattern detection",
                    },
                    {
                      layer: "Layer 2: Structured Prompting",
                      status: "ACTIVE",
                      statusColor: "green",
                      description: "✅ XML delimiters, system/user separation, Constitutional AI principles",
                    },
                    {
                      layer: "Layer 3: Output Validation",
                      status: "ACTIVE",
                      statusColor: "green",
                      description: "✅ Schema validation + suspicious field removal enforced in extraction pipeline",
                    },
                    {
                      layer: "Layer 4: Rate Limiting",
                      status: "PARTIAL",
                      statusColor: "orange",
                      description: "⚠️ Blocks extraction start; upload currently logs warnings (needs enforcement)",
                    },
                    {
                      layer: "Layer 5: Audit Logging",
                      status: "ACTIVE",
                      statusColor: "green",
                      description: "✅ Comprehensive event logging, 90-day retention, incident response",
                    },
                    {
                      layer: "Layer 6: Multi-Tenancy Isolation",
                      status: "ROADMAP",
                      statusColor: "orange",
                      description: "⚠️ Row-level security works, session access checks disabled",
                    },
                  ].map((layer, idx) => (
                    <div key={idx} className="flex items-center gap-4 p-4 border rounded-lg">
                      <div className="flex-shrink-0">
                        <div className={`w-10 h-10 rounded-full ${
                          layer.statusColor === 'green' ? 'bg-green-100' : 
                          layer.statusColor === 'orange' ? 'bg-orange-100' : 
                          'bg-gray-100'
                        } flex items-center justify-center`}>
                          <span className={`text-lg font-bold ${
                            layer.statusColor === 'green' ? 'text-green-700' : 
                            layer.statusColor === 'orange' ? 'text-orange-700' : 
                            'text-gray-700'
                          }`}>{idx + 1}</span>
                        </div>
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium">{layer.layer}</span>
                          <Badge className={
                            layer.statusColor === 'green' ? 'bg-green-600' : 
                            layer.statusColor === 'orange' ? 'bg-orange-500' : 
                            'bg-gray-500'
                          }>{layer.status}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{layer.description}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Framework Info */}
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="p-4 bg-purple-50 border border-purple-200 rounded-lg">
                    <div className="font-medium text-purple-900 mb-2">Framework Standard</div>
                    <p className="text-sm text-purple-800">
                      Anthropic Prompt Injection Defense + OWASP LLM Top 10
                    </p>
                  </div>
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="font-medium text-blue-900 mb-2">Framework Version</div>
                    <p className="text-sm text-blue-800">v1.0.0 (December 2024)</p>
                  </div>
                </div>

                {/* References */}
                <div className="p-4 bg-gray-50 border rounded-lg">
                  <div className="font-medium mb-3">Industry Standards & References</div>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-start gap-2">
                      <span>•</span>
                      <a
                        href="https://docs.anthropic.com/claude/docs/prompt-injection"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline"
                      >
                        Anthropic Prompt Injection Defense Guidelines
                      </a>
                    </div>
                    <div className="flex items-start gap-2">
                      <span>•</span>
                      <a
                        href="https://owasp.org/www-project-top-10-for-large-language-model-applications/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline"
                      >
                        OWASP Top 10 for LLM Applications
                      </a>
                    </div>
                    <div className="flex items-start gap-2">
                      <span>•</span>
                      <a
                        href="https://platform.openai.com/docs/guides/safety-best-practices"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline"
                      >
                        OpenAI Safety Best Practices
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

