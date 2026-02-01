"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  TrendingUp, 
  Users, 
  Activity, 
  Clock, 
  Database, 
  Zap,
  AlertCircle,
  CheckCircle,
  BarChart3,
  RefreshCw
} from "lucide-react";
import { fetchCurrentUser } from "@/lib/auth";
import { getApiUrl } from "@/lib/api-config";

interface AnalyticsData {
  user_stats: {
    total_users: number;
    active_users_today: number;
    active_users_week: number;
    new_users_week: number;
  };
  usage_stats: {
    total_uploads: number;
    total_extractions: number;
    total_sessions: number;
    avg_files_per_session: number;
    successful_extractions?: number;
    failed_extractions?: number;
    source_type_breakdown?: Record<string, number>;
    database_types?: Record<string, number>;
  };
  extraction_stats?: {
    total_nodes: number;
    total_edges: number;
    avg_nodes_per_extraction: number;
    avg_edges_per_extraction: number;
    avg_confidence: number;
    models_used: Record<string, number>;
  };
  performance_stats: {
    avg_training_gen_time: number;
    avg_extraction_time: number;
    success_rate: number;
    error_rate: number;
  };
  recent_activity: Array<{
    user: string;
    action: string;
    timestamp: string;
    status: string;
    duration?: number;
  }>;
  top_users: Array<{
    email: string;
    sessions: number;
    extractions: number;
    last_active: string;
  }>;
  user_journey?: {
    feature_adoption: Record<string, {
      total_uses: number;
      unique_users: number;
      adoption_rate: number;
    }>;
    most_used_features: Array<[string, number]>;
    most_visited_pages: Array<[string, number]>;
    hourly_activity_distribution: number[];
    last_7_days_activity: Array<{
      date: string;
      count: number;
    }>;
    total_tracked_events: number;
  };
  user_details?: Array<{
    user_id: string;
    total_actions: number;
    extractions: number;
    first_seen: string;
    last_seen: string;
    top_actions: Array<{
      action: string;
      count: number;
    }>;
  }>;
  extraction_details?: Array<{
    session_id: string;
    user_id: string;
    timestamp: string;
    source_product: string;
    source_type: string;
    files_processed: number;
    total_nodes: number;
    total_edges: number;
    confidence: number;
    duration: number;
    nodes_by_type: Record<string, number>;
    relationships_by_type: Record<string, number>;
    tables_with_columns: Array<{
      name: string;
      type: string;
      column_count: number;
      has_metadata: boolean;
    }>;
    metadata_richness: number;
    avg_confidence: number;
  }>;
  extraction_quality?: {
    avg_metadata_richness: number;
    avg_confidence_per_node: number;
    total_object_types: number;
    total_relationship_types: number;
  };
}

export default function AdminAnalyticsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        // Check if user is admin (via workspace group membership)
        const user = await fetchCurrentUser();
        if (!user || user.role !== "admin") {
          router.push("/");
          return;
        }
        
        setAuthorized(true);
      } catch (err) {
        setError("Authentication failed");
      } finally {
        setCheckingAuth(false);
      }
    };

    checkAuth();
  }, [router]);

  const loadAnalytics = async () => {
    setLoading(true);
    setError(null);
    
    try {
        const response = await fetch(getApiUrl("api/admin/analytics"));
        if (!response.ok) {
          throw new Error("Failed to load analytics");
        }
        
        const data = await response.json();
        setAnalytics(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load analytics");
      } finally {
        setLoading(false);
      }
    };

  // Redirect if not authorized
  if (!authorized && !checkingAuth) {
    return null;
  }

  // Show loading while checking auth
  if (checkingAuth) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center">
          <div className="mb-4 h-12 w-12 mx-auto animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-muted-foreground">Checking access...</p>
        </div>
      </div>
    );
  }

  // Use empty data while loading
  const displayAnalytics = analytics || {
    user_stats: {
      total_users: 0,
      active_users_today: 0,
      active_users_week: 0,
      new_users_week: 0
    },
    usage_stats: {
      total_uploads: 0,
      total_extractions: 0,
      total_sessions: 0,
      avg_files_per_session: 0
    },
    performance_stats: {
      avg_training_gen_time: 0,
      avg_extraction_time: 0,
      success_rate: 0,
      error_rate: 0
    },
    recent_activity: [],
    top_users: []
  };

    return (
    <div className="p-8 space-y-6">
      {/* Loading Banner */}
      {loading && (
        <Card className="border-primary/50 bg-primary/5">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="text-sm font-medium">Loading analytics data from Databricks Volumes...</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Error Banner */}
      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600" />
              <div>
                <h3 className="font-semibold text-red-900">Error Loading Analytics</h3>
                <p className="text-sm text-red-700">{error}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <BarChart3 className="h-8 w-8 text-primary" />
            User Analytics Dashboard
          </h1>
          <p className="text-muted-foreground mt-1">
            Monitor app usage, performance metrics, and user activity
          </p>
        </div>
        <Badge variant="destructive" className="px-3 py-1">
          <span className="font-semibold">Admin Only</span>
        </Badge>
      </div>

      {/* Load Analytics Button - Show when not loaded and not loading */}
      {!analytics && !loading && (
        <Card className="border-primary/20">
          <CardContent className="p-8">
            <div className="text-center space-y-4">
              <div className="flex justify-center">
                <BarChart3 className="h-16 w-16 text-primary/60" />
              </div>
              <h3 className="text-xl font-semibold">Ready to Load Analytics Data</h3>
              <p className="text-muted-foreground max-w-md mx-auto">
                Click the button below to load user analytics from Databricks Volumes. 
                This will process all extraction logs and calculate usage metrics.
              </p>
              <Button onClick={loadAnalytics} size="lg" className="mt-4">
                <RefreshCw className="mr-2 h-5 w-5" />
                Load User Analytics
              </Button>
              <p className="text-xs text-muted-foreground">
                Note: This may take 10-30 seconds depending on data volume
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Users className="h-4 w-4" />
              Total Users
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{displayAnalytics.user_stats.total_users}</div>
            <p className="text-xs text-muted-foreground mt-1">
              +{displayAnalytics.user_stats.new_users_week} this week
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Activity className="h-4 w-4" />
              Active Today
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{displayAnalytics.user_stats.active_users_today}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {displayAnalytics.user_stats.active_users_week} this week
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Database className="h-4 w-4" />
              Total Extractions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{displayAnalytics.usage_stats.total_extractions}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {displayAnalytics.usage_stats.total_sessions} sessions
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <CheckCircle className="h-4 w-4" />
              Success Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {(displayAnalytics.performance_stats.success_rate * 100).toFixed(1)}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {(displayAnalytics.performance_stats.error_rate * 100).toFixed(1)}% errors
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Analytics Tabs */}
      <Tabs defaultValue="performance" className="space-y-4">
        <TabsList>
          <TabsTrigger value="performance">Performance</TabsTrigger>
          <TabsTrigger value="activity">Recent Activity</TabsTrigger>
          <TabsTrigger value="users">Top Users</TabsTrigger>
          <TabsTrigger value="extractions">Extraction Details</TabsTrigger>
          <TabsTrigger value="journey">User Journey</TabsTrigger>
          <TabsTrigger value="features">Feature Adoption</TabsTrigger>
          <TabsTrigger value="patterns">Usage Patterns</TabsTrigger>
        </TabsList>

        <TabsContent value="performance" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Zap className="h-4 w-4 text-blue-500" />
                  Avg Training Gen Time
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {displayAnalytics.performance_stats.avg_training_gen_time.toFixed(2)}s
                </div>
                <p className="text-xs text-muted-foreground mt-1">Per schema</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Clock className="h-4 w-4 text-purple-500" />
                  Avg Extraction Time
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {displayAnalytics.performance_stats.avg_extraction_time.toFixed(2)}s
                </div>
                <p className="text-xs text-muted-foreground mt-1">Per file</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-green-500" />
                  Avg Files Per Session
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {displayAnalytics.usage_stats.avg_files_per_session.toFixed(1)}
                </div>
                <p className="text-xs text-muted-foreground mt-1">Files uploaded</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="activity" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest user actions across the platform</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {displayAnalytics.recent_activity.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    No recent activity
                  </p>
                ) : (
                  displayAnalytics.recent_activity.map((activity, i) => (
                    <div key={i} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className={`h-2 w-2 rounded-full ${
                          activity.status === 'success' ? 'bg-green-500' :
                          activity.status === 'error' ? 'bg-red-500' : 'bg-yellow-500'
                        }`} />
                        <div>
                          <p className="text-sm font-medium">{activity.user}</p>
                          <p className="text-xs text-muted-foreground">{activity.action}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-muted-foreground">{activity.timestamp}</p>
                        {activity.duration && (
                          <p className="text-xs font-medium">{activity.duration.toFixed(1)}s</p>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Top Users</CardTitle>
              <CardDescription>Most active users by extractions</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {displayAnalytics.top_users.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    No user data available
                  </p>
                ) : (
                  displayAnalytics.top_users.map((user, i) => (
                    <div key={i} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-semibold text-sm">
                          {i + 1}
                        </div>
                        <div>
                          <p className="text-sm font-medium">{user.email}</p>
                          <p className="text-xs text-muted-foreground">
                            Last active: {user.last_active}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold">{user.extractions} extractions</p>
                        <p className="text-xs text-muted-foreground">{user.sessions} sessions</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="extractions" className="space-y-4">
          {/* Extraction Quality Metrics */}
          {analytics?.extraction_quality && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Metadata Richness
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{analytics.extraction_quality.avg_metadata_richness}%</div>
                  <p className="text-xs text-muted-foreground mt-1">Objects with metadata</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Avg Confidence
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{analytics.extraction_quality.avg_confidence_per_node}</div>
                  <p className="text-xs text-muted-foreground mt-1">Per node (0.0-1.0 scale)</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Object Types
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{analytics.extraction_quality.total_object_types}</div>
                  <p className="text-xs text-muted-foreground mt-1">Unique types found</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Relationship Types
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{analytics.extraction_quality.total_relationship_types}</div>
                  <p className="text-xs text-muted-foreground mt-1">Unique types found</p>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Data Source Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Data Source Types</CardTitle>
                <CardDescription>Distribution of extraction sources</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {!analytics?.usage_stats?.source_type_breakdown || 
                   Object.keys(analytics.usage_stats.source_type_breakdown).length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      No source type data available
                    </p>
                  ) : (
                    Object.entries(analytics.usage_stats.source_type_breakdown)
                      .sort((a, b) => b[1] - a[1])
                      .map(([source, count]) => {
                        const total = Object.values(analytics.usage_stats.source_type_breakdown!).reduce((a, b) => a + b, 0);
                        const percentage = Math.round((count / total) * 100);
                        return (
                          <div key={source} className="space-y-1">
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-medium">{source.replace(/_/g, ' ')}</span>
                              <span className="text-muted-foreground">{count} ({percentage}%)</span>
                            </div>
                            <div className="h-2 bg-muted rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-blue-500"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Database Types Identified</CardTitle>
                <CardDescription>SQL dialects and database systems</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {!analytics?.usage_stats?.database_types || 
                   Object.keys(analytics.usage_stats.database_types).length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      No database type data available
                    </p>
                  ) : (
                    Object.entries(analytics.usage_stats.database_types)
                      .sort((a, b) => b[1] - a[1])
                      .map(([database, count]) => {
                        const total = Object.values(analytics.usage_stats.database_types!).reduce((a, b) => a + b, 0);
                        const percentage = Math.round((count / total) * 100);
                        return (
                          <div key={database} className="space-y-1">
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-medium">{database}</span>
                              <span className="text-muted-foreground">{count} ({percentage}%)</span>
                            </div>
                            <div className="h-2 bg-muted rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-green-500"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Extraction Statistics */}
          {analytics?.extraction_stats && (
            <Card>
              <CardHeader>
                <CardTitle>Extraction Statistics</CardTitle>
                <CardDescription>Objects and relationships discovered</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                  <div className="text-center p-3 bg-muted/50 rounded-lg">
                    <p className="text-2xl font-bold text-primary">{analytics.extraction_stats.total_nodes}</p>
                    <p className="text-xs text-muted-foreground mt-1">Total Objects</p>
                  </div>
                  <div className="text-center p-3 bg-muted/50 rounded-lg">
                    <p className="text-2xl font-bold text-primary">{analytics.extraction_stats.total_edges}</p>
                    <p className="text-xs text-muted-foreground mt-1">Total Relationships</p>
                  </div>
                  <div className="text-center p-3 bg-muted/50 rounded-lg">
                    <p className="text-2xl font-bold text-blue-600">{analytics.extraction_stats.avg_nodes_per_extraction}</p>
                    <p className="text-xs text-muted-foreground mt-1">Avg Objects/Extract</p>
                  </div>
                  <div className="text-center p-3 bg-muted/50 rounded-lg">
                    <p className="text-2xl font-bold text-blue-600">{analytics.extraction_stats.avg_edges_per_extraction}</p>
                    <p className="text-xs text-muted-foreground mt-1">Avg Relationships/Extract</p>
                  </div>
                  <div className="text-center p-3 bg-muted/50 rounded-lg">
                    <p className="text-2xl font-bold text-green-600">{analytics.extraction_stats.avg_confidence}%</p>
                    <p className="text-xs text-muted-foreground mt-1">Avg Confidence</p>
                  </div>
                  <div className="text-center p-3 bg-muted/50 rounded-lg">
                    <p className="text-2xl font-bold text-purple-600">{Object.keys(analytics.extraction_stats.models_used).length}</p>
                    <p className="text-xs text-muted-foreground mt-1">Models Used</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Models Used */}
          {analytics?.extraction_stats?.models_used && Object.keys(analytics.extraction_stats.models_used).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>AI Models Used</CardTitle>
                <CardDescription>Distribution of models across extractions</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {Object.entries(analytics.extraction_stats.models_used)
                    .sort((a, b) => b[1] - a[1])
                    .map(([model, count]) => (
                      <div key={model} className="p-3 bg-muted/50 rounded-lg">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-medium truncate">{model}</p>
                          <Badge variant="secondary">{count}</Badge>
                        </div>
                      </div>
                    ))
                  }
                </div>
              </CardContent>
            </Card>
          )}

          {/* Individual Extraction Details */}
          {analytics?.extraction_details && analytics.extraction_details.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Recent Extractions (Detailed)</CardTitle>
                <CardDescription>Last {analytics.extraction_details.length} extractions with full details</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {analytics.extraction_details.map((extraction, i) => (
                    <div key={i} className="p-4 border rounded-lg space-y-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-semibold">{extraction.source_product}</p>
                          <p className="text-xs text-muted-foreground">
                            {extraction.user_id} • {extraction.timestamp}
                          </p>
                        </div>
                        <div className="text-right">
                          <Badge variant={extraction.confidence > 70 ? "default" : "secondary"}>
                            {extraction.confidence}% confidence
                          </Badge>
                          <p className="text-xs text-muted-foreground mt-1">
                            {extraction.duration.toFixed(2)}s • {extraction.files_processed} files
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="text-center p-2 bg-blue-50 rounded">
                          <p className="text-lg font-bold text-blue-600">{extraction.total_nodes}</p>
                          <p className="text-xs text-muted-foreground">Objects</p>
                        </div>
                        <div className="text-center p-2 bg-green-50 rounded">
                          <p className="text-lg font-bold text-green-600">{extraction.total_edges}</p>
                          <p className="text-xs text-muted-foreground">Relationships</p>
                        </div>
                        <div className="text-center p-2 bg-purple-50 rounded">
                          <p className="text-lg font-bold text-purple-600">{extraction.metadata_richness}%</p>
                          <p className="text-xs text-muted-foreground">Metadata</p>
                        </div>
                        <div className="text-center p-2 bg-orange-50 rounded">
                          <p className="text-lg font-bold text-orange-600">{extraction.avg_confidence}</p>
                          <p className="text-xs text-muted-foreground">Node Conf</p>
                        </div>
                      </div>

                      {/* Object Types Breakdown */}
                      {Object.keys(extraction.nodes_by_type).length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-muted-foreground mb-2">Object Types:</p>
                          <div className="flex flex-wrap gap-2">
                            {Object.entries(extraction.nodes_by_type).map(([type, count]) => (
                              <Badge key={type} variant="outline" className="text-xs">
                                {type}: {count}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Relationship Types */}
                      {Object.keys(extraction.relationships_by_type).length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-muted-foreground mb-2">Relationship Types:</p>
                          <div className="flex flex-wrap gap-2">
                            {Object.entries(extraction.relationships_by_type)
                              .sort((a, b) => b[1] - a[1])
                              .slice(0, 5)
                              .map(([type, count]) => (
                                <Badge key={type} variant="secondary" className="text-xs">
                                  {type.replace(/_/g, ' ')}: {count}
                                </Badge>
                              ))
                            }
                            {Object.keys(extraction.relationships_by_type).length > 5 && (
                              <Badge variant="outline" className="text-xs">
                                +{Object.keys(extraction.relationships_by_type).length - 5} more
                              </Badge>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Tables with Columns */}
                      {extraction.tables_with_columns.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-muted-foreground mb-2">
                            Tables/Views (showing first {extraction.tables_with_columns.length}):
                          </p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            {extraction.tables_with_columns.map((table, idx) => (
                              <div key={idx} className="p-2 bg-muted/30 rounded text-xs">
                                <div className="flex items-center justify-between">
                                  <span className="font-mono font-semibold truncate">{table.name}</span>
                                  <div className="flex items-center gap-2">
                                    <Badge variant="outline" className="text-xs">
                                      {table.column_count} cols
                                    </Badge>
                                    {table.has_metadata && (
                                      <CheckCircle className="h-3 w-3 text-green-600" />
                                    )}
                                  </div>
                                </div>
                                <p className="text-muted-foreground">{table.type}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="journey" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>User Journey Details</CardTitle>
              <CardDescription>Individual user activity patterns and behaviors</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {!analytics?.user_details || analytics.user_details.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    No journey data available. Users need to perform actions to populate this data.
                  </p>
                ) : (
                  analytics.user_details.map((user, i) => (
                    <div key={i} className="p-4 bg-muted/50 rounded-lg space-y-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-sm font-semibold">{user.user_id}</p>
                          <p className="text-xs text-muted-foreground">
                            First seen: {user.first_seen} • Last seen: {user.last_seen}
                          </p>
                        </div>
                        <Badge variant="secondary">
                          {user.total_actions} actions
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {user.top_actions.map((action, idx) => (
                          <Badge key={idx} variant="outline" className="text-xs">
                            {action.action.replace(/_/g, ' ')}: {action.count}
                          </Badge>
                        ))}
                      </div>
                      {user.extractions > 0 && (
                        <p className="text-xs text-muted-foreground">
                          Completed {user.extractions} extractions
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="features" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Feature Adoption Rates</CardTitle>
                <CardDescription>How many users are using each feature</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {!analytics?.user_journey?.feature_adoption || 
                   Object.keys(analytics.user_journey.feature_adoption).length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      No feature adoption data available yet
                    </p>
                  ) : (
                    Object.entries(analytics.user_journey.feature_adoption)
                      .sort((a, b) => b[1].adoption_rate - a[1].adoption_rate)
                      .map(([feature, stats]) => (
                        <div key={feature} className="space-y-1">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium">{feature.replace(/_/g, ' ')}</span>
                            <span className="text-muted-foreground">{stats.adoption_rate}%</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-primary transition-all"
                                style={{ width: `${stats.adoption_rate}%` }}
                              />
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {stats.unique_users} users • {stats.total_uses} total uses
                          </p>
                        </div>
                      ))
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Most Used Features</CardTitle>
                <CardDescription>Top features by total usage count</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {!analytics?.user_journey?.most_used_features || 
                   analytics.user_journey.most_used_features.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      No feature usage data available yet
                    </p>
                  ) : (
                    analytics.user_journey.most_used_features.map(([feature, count], i) => (
                      <div key={i} className="flex items-center justify-between p-2 bg-muted/50 rounded">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-muted-foreground w-6">
                            #{i + 1}
                          </span>
                          <span className="text-sm">{feature.replace(/_/g, ' ')}</span>
                        </div>
                        <Badge variant="secondary">{count}</Badge>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Most Visited Pages</CardTitle>
              <CardDescription>Popular pages and routes in the application</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {!analytics?.user_journey?.most_visited_pages || 
                 analytics.user_journey.most_visited_pages.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8 col-span-full">
                    No page visit data available yet
                  </p>
                ) : (
                  analytics.user_journey.most_visited_pages.map(([page, count], i) => (
                    <div key={i} className="p-3 bg-muted/50 rounded-lg">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-primary">#{i + 1}</span>
                        <Badge variant="outline">{count} visits</Badge>
                      </div>
                      <p className="text-sm font-medium truncate">{page || 'Home'}</p>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="patterns" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Last 7 Days Activity</CardTitle>
              <CardDescription>Daily user activity trend</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {!analytics?.user_journey?.last_7_days_activity || 
                 analytics.user_journey.last_7_days_activity.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    No activity pattern data available yet
                  </p>
                ) : (
                  <>
                    <div className="flex items-end justify-between h-48 gap-2">
                      {analytics.user_journey.last_7_days_activity.map((day, i) => {
                        const maxCount = Math.max(
                          ...analytics.user_journey!.last_7_days_activity.map(d => d.count),
                          1
                        );
                        const heightPercent = (day.count / maxCount) * 100;
                        
                        return (
                          <div key={i} className="flex-1 flex flex-col items-center gap-2">
                            <div className="w-full flex items-end justify-center h-40">
                              <div 
                                className="w-full bg-primary rounded-t hover:bg-primary/80 transition-all cursor-pointer relative group"
                                style={{ height: `${heightPercent}%`, minHeight: day.count > 0 ? '8px' : '0' }}
                              >
                                <div className="absolute -top-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <Badge variant="secondary" className="text-xs">
                                    {day.count}
                                  </Badge>
                                </div>
                              </div>
                            </div>
                            <p className="text-xs text-muted-foreground text-center">
                              {new Date(day.date).toLocaleDateString('en-US', { weekday: 'short' })}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                    <div className="text-center">
                      <p className="text-xs text-muted-foreground">
                        Total events tracked: {analytics.user_journey?.total_tracked_events || 0}
                      </p>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Hourly Activity Distribution</CardTitle>
              <CardDescription>When users are most active (24-hour view)</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {!analytics?.user_journey?.hourly_activity_distribution || 
                 analytics.user_journey.hourly_activity_distribution.every(count => count === 0) ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    No hourly pattern data available yet
                  </p>
                ) : (
                  <div className="flex items-end justify-between h-32 gap-1">
                    {analytics.user_journey.hourly_activity_distribution.map((count, hour) => {
                      const maxCount = Math.max(
                        ...analytics.user_journey!.hourly_activity_distribution,
                        1
                      );
                      const heightPercent = (count / maxCount) * 100;
                      
                      return (
                        <div key={hour} className="flex-1 flex flex-col items-center gap-1">
                          <div className="w-full flex items-end justify-center h-24">
                            <div 
                              className="w-full bg-blue-500 rounded-t hover:bg-blue-400 transition-all cursor-pointer relative group"
                              style={{ height: `${heightPercent}%`, minHeight: count > 0 ? '4px' : '0' }}
                            >
                              <div className="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                <Badge variant="secondary" className="text-xs">
                                  {hour}:00 - {count}
                                </Badge>
                              </div>
                            </div>
                          </div>
                          {hour % 3 === 0 && (
                            <p className="text-xs text-muted-foreground">{hour}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

