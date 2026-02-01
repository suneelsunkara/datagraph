"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Lightbulb, ThumbsUp, Plus, TrendingUp, Clock, CheckCircle2, X, Loader2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getApiUrl } from "@/lib/api-config";

interface FeatureRequest {
  id: string;
  title: string;
  description: string;
  votes: number;
  voters?: string[];
  status: "open" | "in-progress" | "completed";
  createdAt: string;
  createdBy: string;
}

export default function ProductBacklogPage() {
  const [features, setFeatures] = useState<FeatureRequest[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [userVotes, setUserVotes] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [votingItem, setVotingItem] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load backlog from API on mount
  useEffect(() => {
    loadBacklog();
  }, []);

  const loadBacklog = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(getApiUrl("api/backlog"));
      if (!response.ok) {
        throw new Error("Failed to load backlog");
      }
      const data = await response.json();
      setFeatures(data.features || []);
      
      // Update userVotes from voters lists (requires getting current user somehow)
      // For now, we'll rely on the backend to track votes
    } catch (err) {
      console.error("Error loading backlog:", err);
      setError(err instanceof Error ? err.message : "Failed to load backlog");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!newTitle.trim() || !newDescription.trim()) {
      alert("Please fill in all fields");
      return;
    }

    setSubmitting(true);
    setError(null);
    
    try {
      const formData = new FormData();
      formData.append("title", newTitle.trim());
      formData.append("description", newDescription.trim());

      const response = await fetch(getApiUrl("api/backlog"), {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Failed to submit feature request");
      }

      // Reload backlog
      await loadBacklog();

      // Reset form
    setNewTitle("");
    setNewDescription("");
    setShowForm(false);
    } catch (err) {
      console.error("Error submitting feature request:", err);
      setError(err instanceof Error ? err.message : "Failed to submit feature request");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVote = async (featureId: string) => {
    setVotingItem(featureId);
    setError(null);
    
    try {
      const response = await fetch(getApiUrl(`api/backlog/${featureId}/vote`), {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error("Failed to vote");
      }

      const data = await response.json();
      
      // Update the feature's vote count in state
      setFeatures(prevFeatures =>
        prevFeatures.map(f =>
          f.id === featureId
            ? { ...f, votes: data.votes }
            : f
        )
      );
      
      // Update userVotes set
      if (data.hasVoted) {
        setUserVotes(prev => new Set([...prev, featureId]));
    } else {
        setUserVotes(prev => {
          const newSet = new Set(prev);
          newSet.delete(featureId);
          return newSet;
        });
      }
    } catch (err) {
      console.error("Error voting:", err);
      setError(err instanceof Error ? err.message : "Failed to vote");
    } finally {
      setVotingItem(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "open":
        return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">Open</Badge>;
      case "in-progress":
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">In Progress</Badge>;
      case "completed":
        return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">Completed</Badge>;
      default:
        return null;
    }
  };

  const filterByStatus = (status: string) => {
    if (status === "all") return features;
    return features.filter(f => f.status === status);
  };

  const sortedFeatures = (items: FeatureRequest[]) => {
    return [...items].sort((a, b) => b.votes - a.votes);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 1) return "1 day ago";
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    return `${Math.floor(diffDays / 30)} months ago`;
  };

  const FeatureCard = ({ feature }: { feature: FeatureRequest }) => {
    const hasVoted = userVotes.has(feature.id);
    
    return (
      <Card className="hover:shadow-lg transition-all hover:border-blue-300">
        <CardContent className="p-6">
          <div className="flex gap-4">
            {/* Vote Button */}
            <div className="flex flex-col items-center gap-1">
              <Button
                variant={hasVoted ? "default" : "outline"}
                size="lg"
                className={`h-16 w-16 rounded-xl transition-all ${
                  hasVoted 
                    ? "bg-blue-600 hover:bg-blue-700 shadow-md" 
                    : "border-2 border-blue-300 hover:border-blue-500 hover:bg-blue-50"
                }`}
                onClick={() => handleVote(feature.id)}
                disabled={votingItem === feature.id}
              >
                {votingItem === feature.id ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                <div className="flex flex-col items-center gap-1">
                  <ThumbsUp className={`h-5 w-5 ${hasVoted ? "fill-current" : ""}`} />
                  <span className="text-sm font-bold">{feature.votes}</span>
                </div>
                )}
              </Button>
              <span className="text-xs text-muted-foreground">
                {hasVoted ? "Voted" : "Vote"}
              </span>
            </div>

            {/* Content */}
            <div className="flex-1 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-lg">{feature.title}</h3>
                {getStatusBadge(feature.status)}
              </div>
              <p className="text-sm text-muted-foreground">{feature.description}</p>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {formatDate(feature.createdAt)}
                </span>
                <span>by {feature.createdBy}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <div className="container mx-auto p-8 max-w-6xl">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-4xl font-bold text-gray-900 flex items-center gap-3">
                <Lightbulb className="h-10 w-10 text-yellow-500" />
                Product Backlog
              </h1>
              <p className="text-lg text-muted-foreground mt-2">
                Share your ideas and vote on features you'd like to see
              </p>
            </div>
            <Button
              size="lg"
              onClick={() => setShowForm(!showForm)}
              className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
            >
              {showForm ? (
                <>
                  <X className="h-5 w-5 mr-2" />
                  Cancel
                </>
              ) : (
                <>
                  <Plus className="h-5 w-5 mr-2" />
                  Request Feature
                </>
              )}
            </Button>
          </div>

          {/* How to Vote Guide */}
          <Card className="border-blue-200 bg-blue-50 mt-6">
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0">
                  <div className="h-10 w-10 rounded-lg bg-blue-600 flex items-center justify-center">
                    <ThumbsUp className="h-5 w-5 text-white" />
                  </div>
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-blue-900 mb-1">👍 How to Vote</h3>
                  <p className="text-sm text-blue-800">
                    Click the thumbs-up button on any feature below to vote for it. Features with more votes get higher priority! 
                    Click again to remove your vote.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 mt-4">
            <Card>
              <CardContent className="p-4 text-center">
                <div className="text-3xl font-bold text-blue-600">{features.length}</div>
                <div className="text-sm text-muted-foreground">Total Requests</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <div className="text-3xl font-bold text-yellow-600">{features.filter(f => f.status === "in-progress").length}</div>
                <div className="text-sm text-muted-foreground">In Progress</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <div className="text-3xl font-bold text-green-600">{features.filter(f => f.status === "completed").length}</div>
                <div className="text-sm text-muted-foreground">Completed</div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* New Feature Form */}
        {showForm && (
          <Card className="mb-8 border-blue-200 shadow-lg">
            <CardHeader>
              <CardTitle>Request a New Feature</CardTitle>
              <CardDescription>
                Describe the feature you'd like to see added to the platform
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="text-sm font-medium mb-2 block">Feature Title</label>
                  <Input
                    placeholder="e.g., Add support for Oracle database"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium mb-2 block">Description</label>
                  <Textarea
                    placeholder="Describe the feature in detail. What problem does it solve? How would it work?"
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    rows={4}
                    className="w-full"
                  />
                </div>
                <div className="flex gap-3">
                  <Button type="submit" className="bg-blue-600 hover:bg-blue-700" disabled={submitting}>
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      <>
                    <Plus className="h-4 w-4 mr-2" />
                    Submit Request
                      </>
                    )}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)} disabled={submitting}>
                    Cancel
                  </Button>
                </div>
              </form>
              
              {error && (
                <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-800">{error}</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Features List */}
        <Tabs defaultValue="all" className="w-full">
          <TabsList className="grid w-full grid-cols-4 mb-6">
            <TabsTrigger value="all">
              All ({features.length})
            </TabsTrigger>
            <TabsTrigger value="open">
              <TrendingUp className="h-4 w-4 mr-2" />
              Open ({features.filter(f => f.status === "open").length})
            </TabsTrigger>
            <TabsTrigger value="in-progress">
              <Clock className="h-4 w-4 mr-2" />
              In Progress ({features.filter(f => f.status === "in-progress").length})
            </TabsTrigger>
            <TabsTrigger value="completed">
              <CheckCircle2 className="h-4 w-4 mr-2" />
              Completed ({features.filter(f => f.status === "completed").length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="space-y-4">
            {loading ? (
              <Card className="p-12 text-center">
                <Loader2 className="h-16 w-16 mx-auto text-muted-foreground mb-4 animate-spin" />
                <p className="text-lg text-muted-foreground">Loading feature requests...</p>
              </Card>
            ) : (
              <>
            {sortedFeatures(features).map(feature => (
              <FeatureCard key={feature.id} feature={feature} />
            ))}
            {features.length === 0 && (
              <Card className="p-12 text-center">
                <Lightbulb className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
                <p className="text-lg text-muted-foreground">No feature requests yet. Be the first to suggest one!</p>
              </Card>
                )}
              </>
            )}
          </TabsContent>

          <TabsContent value="open" className="space-y-4">
            {sortedFeatures(filterByStatus("open")).map(feature => (
              <FeatureCard key={feature.id} feature={feature} />
            ))}
            {filterByStatus("open").length === 0 && (
              <Card className="p-12 text-center">
                <p className="text-lg text-muted-foreground">No open requests</p>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="in-progress" className="space-y-4">
            {sortedFeatures(filterByStatus("in-progress")).map(feature => (
              <FeatureCard key={feature.id} feature={feature} />
            ))}
            {filterByStatus("in-progress").length === 0 && (
              <Card className="p-12 text-center">
                <p className="text-lg text-muted-foreground">No features in progress</p>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="completed" className="space-y-4">
            {sortedFeatures(filterByStatus("completed")).map(feature => (
              <FeatureCard key={feature.id} feature={feature} />
            ))}
            {filterByStatus("completed").length === 0 && (
              <Card className="p-12 text-center">
                <p className="text-lg text-muted-foreground">No completed features yet</p>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

