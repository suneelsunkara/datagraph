"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { MessageSquare, ThumbsUp, ThumbsDown, Send, Smile, Frown, CheckCircle2, Loader2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getApiUrl } from "@/lib/api-config";

interface Feedback {
  id: string;
  name: string;
  email: string;
  region: string;
  feedback: string;
  sentiment: "positive" | "negative";
  createdAt: string;
  submittedBy?: string;
}

export default function FeedbackPage() {
  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [region, setRegion] = useState("");
  const [feedbackText, setFeedbackText] = useState("");
  const [sentiment, setSentiment] = useState<"positive" | "negative" | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load feedback from API on mount
  useEffect(() => {
    loadFeedback();
  }, []);

  const loadFeedback = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(getApiUrl("api/feedback"));
      if (!response.ok) {
        throw new Error("Failed to load feedback");
      }
      const data = await response.json();
      setFeedbacks(data.feedbacks || []);
    } catch (err) {
      console.error("Error loading feedback:", err);
      setError(err instanceof Error ? err.message : "Failed to load feedback");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!name.trim() || !email.trim() || !region.trim() || !feedbackText.trim() || !sentiment) {
      alert("Please fill in all fields and select thumbs up or down");
      return;
    }

    // Basic email validation
    if (!email.includes("@")) {
      alert("Please enter a valid email address");
      return;
    }

    setSubmitting(true);
    setError(null);
    
    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("email", email.trim());
      formData.append("region", region.trim());
      formData.append("feedback", feedbackText.trim());
      formData.append("sentiment", sentiment);

      const response = await fetch(getApiUrl("api/feedback"), {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Failed to submit feedback");
      }

      // Reload feedback list
      await loadFeedback();

    // Reset form
    setName("");
    setEmail("");
    setRegion("");
    setFeedbackText("");
    setSentiment(null);
    setSubmitted(true);

    // Hide success message after 3 seconds
    setTimeout(() => setSubmitted(false), 3000);
    } catch (err) {
      console.error("Error submitting feedback:", err);
      setError(err instanceof Error ? err.message : "Failed to submit feedback");
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 1) return "1 day ago";
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    return date.toLocaleDateString();
  };

  const FeedbackCard = ({ feedback }: { feedback: Feedback }) => {
    return (
      <Card className="hover:shadow-md transition-shadow">
        <CardContent className="p-6">
          <div className="flex gap-4">
            {/* Sentiment Icon */}
            <div className="flex-shrink-0">
              {feedback.sentiment === "positive" ? (
                <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center">
                  <ThumbsUp className="h-6 w-6 text-green-600 fill-current" />
                </div>
              ) : (
                <div className="h-12 w-12 rounded-full bg-red-100 flex items-center justify-center">
                  <ThumbsDown className="h-6 w-6 text-red-600 fill-current" />
                </div>
              )}
            </div>

            {/* Content */}
            <div className="flex-1 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-lg">{feedback.name}</h3>
                  <p className="text-sm text-muted-foreground">{feedback.region}</p>
                </div>
                <Badge variant="outline" className="text-xs">
                  {formatDate(feedback.createdAt)}
                </Badge>
              </div>
              <p className="text-sm text-gray-700 leading-relaxed">{feedback.feedback}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  const positiveFeedbacks = feedbacks.filter(f => f.sentiment === "positive");
  const negativeFeedbacks = feedbacks.filter(f => f.sentiment === "negative");

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-white to-blue-50">
      <div className="container mx-auto p-8 max-w-6xl">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 flex items-center gap-3 mb-2">
            <MessageSquare className="h-10 w-10 text-purple-600" />
            Share Your Feedback
          </h1>
          <p className="text-lg text-muted-foreground">
            We value your input! Tell us what you think about the platform
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Feedback Form */}
          <div>
            <Card className="border-purple-200 shadow-lg">
              <CardHeader>
                <CardTitle>Submit Feedback</CardTitle>
                <CardDescription>
                  Help us improve by sharing your experience
                </CardDescription>
              </CardHeader>
              <CardContent>
                {submitted && (
                  <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3 text-green-800">
                    <CheckCircle2 className="h-5 w-5" />
                    <span className="font-medium">Thank you! Your feedback has been submitted.</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="text-sm font-medium mb-2 block">Name *</label>
                    <Input
                      placeholder="Your full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium mb-2 block">Email *</label>
                    <Input
                      type="email"
                      placeholder="your.email@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium mb-2 block">Region *</label>
                    <Input
                      placeholder="e.g., North America, Europe, Asia Pacific"
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium mb-2 block">Your Feedback *</label>
                    <Textarea
                      placeholder="Share your thoughts, suggestions, or concerns..."
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      rows={5}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium mb-3 block">Overall Experience *</label>
                    <div className="flex gap-4">
                      <Button
                        type="button"
                        variant={sentiment === "positive" ? "default" : "outline"}
                        className={`flex-1 h-16 ${sentiment === "positive" ? "bg-green-600 hover:bg-green-700" : "hover:bg-green-50"}`}
                        onClick={() => setSentiment("positive")}
                      >
                        <div className="flex flex-col items-center gap-1">
                          <ThumbsUp className={`h-6 w-6 ${sentiment === "positive" ? "fill-current" : ""}`} />
                          <span className="text-sm">Positive</span>
                        </div>
                      </Button>

                      <Button
                        type="button"
                        variant={sentiment === "negative" ? "default" : "outline"}
                        className={`flex-1 h-16 ${sentiment === "negative" ? "bg-red-600 hover:bg-red-700" : "hover:bg-red-50"}`}
                        onClick={() => setSentiment("negative")}
                      >
                        <div className="flex flex-col items-center gap-1">
                          <ThumbsDown className={`h-6 w-6 ${sentiment === "negative" ? "fill-current" : ""}`} />
                          <span className="text-sm">Negative</span>
                        </div>
                      </Button>
                    </div>
                  </div>

                  <Button 
                    type="submit" 
                    className="w-full bg-purple-600 hover:bg-purple-700"
                    size="lg"
                    disabled={submitting}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      <>
                    <Send className="h-5 w-5 mr-2" />
                    Submit Feedback
                      </>
                    )}
                  </Button>
                </form>
                
                {error && (
                  <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                    <p className="text-sm text-red-800">{error}</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-4 mt-6">
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center">
                      <Smile className="h-6 w-6 text-green-600" />
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-green-600">{positiveFeedbacks.length}</div>
                      <div className="text-sm text-muted-foreground">Positive</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-full bg-red-100 flex items-center justify-center">
                      <Frown className="h-6 w-6 text-red-600" />
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-red-600">{negativeFeedbacks.length}</div>
                      <div className="text-sm text-muted-foreground">Needs Work</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Recent Feedback */}
          <div>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>Recent Feedback</CardTitle>
                <CardDescription>
                  What others are saying ({feedbacks.length} total)
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Tabs defaultValue="all" className="w-full">
                  <TabsList className="grid w-full grid-cols-3 mb-4">
                    <TabsTrigger value="all">
                      All ({feedbacks.length})
                    </TabsTrigger>
                    <TabsTrigger value="positive">
                      <ThumbsUp className="h-4 w-4 mr-1" />
                      {positiveFeedbacks.length}
                    </TabsTrigger>
                    <TabsTrigger value="negative">
                      <ThumbsDown className="h-4 w-4 mr-1" />
                      {negativeFeedbacks.length}
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="all" className="space-y-4 max-h-[600px] overflow-y-auto">
                    {loading ? (
                      <div className="text-center py-12 text-muted-foreground">
                        <Loader2 className="h-12 w-12 mx-auto mb-3 animate-spin" />
                        <p>Loading feedback...</p>
                      </div>
                    ) : (
                      <>
                    {feedbacks.map(feedback => (
                      <FeedbackCard key={feedback.id} feedback={feedback} />
                    ))}
                    {feedbacks.length === 0 && (
                      <div className="text-center py-12 text-muted-foreground">
                        <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-50" />
                        <p>No feedback yet. Be the first to share!</p>
                      </div>
                        )}
                      </>
                    )}
                  </TabsContent>

                  <TabsContent value="positive" className="space-y-4 max-h-[600px] overflow-y-auto">
                    {positiveFeedbacks.map(feedback => (
                      <FeedbackCard key={feedback.id} feedback={feedback} />
                    ))}
                    {positiveFeedbacks.length === 0 && (
                      <div className="text-center py-12 text-muted-foreground">
                        <Smile className="h-12 w-12 mx-auto mb-3 opacity-50" />
                        <p>No positive feedback yet</p>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="negative" className="space-y-4 max-h-[600px] overflow-y-auto">
                    {negativeFeedbacks.map(feedback => (
                      <FeedbackCard key={feedback.id} feedback={feedback} />
                    ))}
                    {negativeFeedbacks.length === 0 && (
                      <div className="text-center py-12 text-muted-foreground">
                        <Frown className="h-12 w-12 mx-auto mb-3 opacity-50" />
                        <p>No negative feedback yet</p>
                      </div>
                    )}
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

