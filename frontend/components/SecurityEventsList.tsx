"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  File,
  Users,
  AlertTriangle,
  XCircle,
  AlertCircle,
  Info as InfoIcon
} from "lucide-react";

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

interface Props {
  events: SecurityEvent[];
}

function getRiskScore(event: SecurityEvent): { score: number; level: string } | null {
  if (event.event_type === "INJECTION_ATTEMPT") {
    const patternCount = event.details?.pattern_count || event.matched_patterns?.length || 0;
    if (patternCount >= 10) return { score: 9, level: "CRITICAL" };
    if (patternCount >= 5) return { score: 7, level: "HIGH" };
    if (patternCount >= 3) return { score: 5, level: "MEDIUM" };
    return { score: 3, level: "LOW" };
  }
  if (event.event_type === "LARGE_FILE_UPLOAD" || event.event_type === "RATE_LIMIT_EXCEEDED") {
    return { score: 6, level: "MEDIUM" };
  }
  if (event.event_type === "VALIDATION_FAILURE") {
    return { score: 8, level: "HIGH" };
  }
  return null;
}

function getEventTypeLabel(eventType: string): string {
  const labels: Record<string, string> = {
    "INJECTION_ATTEMPT": "Prompt Injection",
    "SUSPICIOUS_PATTERN": "Suspicious Pattern",
    "INPUT_VALIDATED": "Input Validated",
    "LARGE_FILE_UPLOAD": "File Too Large",
    "RATE_LIMIT_EXCEEDED": "Rate Limit Exceeded",
    "VALIDATION_FAILURE": "Validation Failed",
    "UNAUTHORIZED_ACCESS": "Unauthorized Access"
  };
  return labels[eventType] || eventType.replace(/_/g, ' ');
}

function getSeverityIcon(severity: string) {
  switch (severity) {
    case "CRITICAL":
      return <XCircle className="w-5 h-5 text-red-600" />;
    case "ERROR":
      return <AlertCircle className="w-5 h-5 text-red-500" />;
    case "WARNING":
      return <AlertTriangle className="w-5 h-5 text-orange-500" />;
    case "INFO":
      return <InfoIcon className="w-5 h-5 text-blue-500" />;
    default:
      return <InfoIcon className="w-5 h-5 text-gray-500" />;
  }
}

function getSeverityColor(severity: string): string {
  switch (severity) {
    case "CRITICAL":
    case "ERROR":
      return "destructive";
    case "WARNING":
      return "default";
    case "INFO":
      return "secondary";
    default:
      return "outline";
  }
}

export default function SecurityEventsList({ events }: Props) {
  const [expandedEvents, setExpandedEvents] = useState<Set<number>>(new Set());
  const [severityFilter, setSeverityFilter] = useState<string>("all");

  const toggleExpand = (eventId: number) => {
    const newExpanded = new Set(expandedEvents);
    if (expandedEvents.has(eventId)) {
      newExpanded.delete(eventId);
    } else {
      newExpanded.add(eventId);
    }
    setExpandedEvents(newExpanded);
  };

  const filteredEvents = events.filter(
    event => severityFilter === "all" || event.severity === severityFilter
  );

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        <Badge 
          variant={severityFilter === "all" ? "default" : "outline"}
          className="cursor-pointer"
          onClick={() => setSeverityFilter("all")}
        >
          All ({events.length})
        </Badge>
        <Badge 
          variant={severityFilter === "CRITICAL" ? "destructive" : "outline"}
          className="cursor-pointer"
          onClick={() => setSeverityFilter("CRITICAL")}
        >
          Critical ({events.filter(e => e.severity === "CRITICAL").length})
        </Badge>
        <Badge 
          variant={severityFilter === "ERROR" ? "destructive" : "outline"}
          className="cursor-pointer"
          onClick={() => setSeverityFilter("ERROR")}
        >
          Error ({events.filter(e => e.severity === "ERROR").length})
        </Badge>
        <Badge 
          variant={severityFilter === "WARNING" ? "default" : "outline"}
          className="cursor-pointer"
          onClick={() => setSeverityFilter("WARNING")}
        >
          Warning ({events.filter(e => e.severity === "WARNING").length})
        </Badge>
        <Badge 
          variant={severityFilter === "INFO" ? "outline" : "outline"}
          className="cursor-pointer"
          onClick={() => setSeverityFilter("INFO")}
        >
          Info ({events.filter(e => e.severity === "INFO").length})
        </Badge>
      </div>

      {/* Events List */}
      <div className="space-y-2">
        {filteredEvents.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No events match the selected filter
          </div>
        ) : (
          filteredEvents.map((event) => {
            const isExpanded = expandedEvents.has(event.event_id);
            const riskScore = getRiskScore(event);
            const hasPatterns = event.matched_patterns && event.matched_patterns.length > 0;
            const hasDetails = event.details && Object.keys(event.details).length > 0;
            const isExpandable = hasPatterns || hasDetails;
            
            return (
              <div
                key={event.event_id}
                className="border rounded-lg hover:shadow-sm transition-shadow bg-card"
              >
                {/* Main Event Row */}
                <div 
                  className={`flex items-start gap-3 p-4 ${isExpandable ? 'cursor-pointer' : ''}`}
                  onClick={() => isExpandable && toggleExpand(event.event_id)}
                >
                  {/* Expand Icon */}
                  <div className="mt-0.5 flex-shrink-0">
                    {isExpandable ? (
                      isExpanded ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <div className="w-4" />
                    )}
                  </div>
                  
                  {/* Severity Icon */}
                  <div className="mt-0.5 flex-shrink-0">{getSeverityIcon(event.severity)}</div>
                  
                  {/* Event Content */}
                  <div className="flex-1 min-w-0 space-y-2">
                    {/* Header with Badges */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={getSeverityColor(event.severity) as any} className="flex-shrink-0">
                        {event.severity}
                      </Badge>
                      <Badge variant="outline" className="flex-shrink-0">
                        {getEventTypeLabel(event.event_type)}
                      </Badge>
                      
                      {/* Risk Score */}
                      {riskScore && (
                        <Badge 
                          variant="outline"
                          className={`flex-shrink-0 ${
                            riskScore.level === "CRITICAL" ? "bg-red-50 text-red-700 border-red-300 dark:bg-red-950 dark:text-red-300" :
                            riskScore.level === "HIGH" ? "bg-orange-50 text-orange-700 border-orange-300 dark:bg-orange-950 dark:text-orange-300" :
                            riskScore.level === "MEDIUM" ? "bg-yellow-50 text-yellow-700 border-yellow-300 dark:bg-yellow-950 dark:text-yellow-300" :
                            "bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950 dark:text-blue-300"
                          }`}
                        >
                          {riskScore.level} Risk ({riskScore.score}/10)
                        </Badge>
                      )}
                      
                      <span className="text-xs text-muted-foreground">
                        {new Date(event.timestamp).toLocaleString()}
                      </span>
                    </div>
                    
                    {/* File Name (if present) */}
                    {event.details?.filename && (
                      <div className="flex items-center gap-2">
                        <File className="w-4 h-4 text-blue-600 flex-shrink-0" />
                        <span className="text-sm font-medium text-blue-600 truncate">
                          {event.details.filename}
                        </span>
                        {event.details.pattern_count && (
                          <span className="text-xs text-muted-foreground flex-shrink-0">
                            • {event.details.pattern_count} pattern{event.details.pattern_count > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    )}
                    
                    {/* Description */}
                    <p className="text-sm text-foreground">{event.description}</p>
                    
                    {/* Patterns Preview (collapsed view) */}
                    {hasPatterns && !isExpanded && (
                      <div className="flex flex-wrap gap-1">
                        {event.matched_patterns!.slice(0, 3).map((pattern, idx) => (
                          <Badge key={idx} variant="secondary" className="text-xs">
                            {pattern.replace(/_/g, ' ')}
                          </Badge>
                        ))}
                        {event.matched_patterns!.length > 3 && (
                          <Badge variant="secondary" className="text-xs font-semibold">
                            +{event.matched_patterns!.length - 3} more
                          </Badge>
                        )}
                      </div>
                    )}
                    
                    {/* Footer */}
                    <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                      <div className="flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        <span>{event.user_id}</span>
                      </div>
                      <span>•</span>
                      <span className="font-medium">{event.action_taken.replace(/_/g, ' ')}</span>
                      {event.session_id && (
                        <>
                          <span>•</span>
                          <button 
                            className="text-blue-600 hover:underline flex items-center gap-1"
                            onClick={(e) => {
                              e.stopPropagation();
                              // TODO: Navigate to extraction details
                              console.log("View session:", event.session_id);
                            }}
                          >
                            View Extraction <ExternalLink className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                
                {/* Expanded Details */}
                {isExpanded && (
                  <div className="px-4 pb-4 space-y-3 border-t pt-3 bg-muted/30">
                    {/* All Matched Patterns */}
                    {hasPatterns && (
                      <div>
                        <div className="text-xs font-semibold text-foreground mb-2">
                          All Matched Patterns ({event.matched_patterns!.length}):
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {event.matched_patterns!.map((pattern, idx) => (
                            <Badge key={idx} variant="secondary" className="text-xs">
                              {pattern.replace(/_/g, ' ')}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Additional Details */}
                    {hasDetails && (
                      <div>
                        <div className="text-xs font-semibold text-foreground mb-2">
                          Additional Information:
                        </div>
                        <div className="bg-background p-3 rounded-md border text-xs font-mono space-y-1">
                          {Object.entries(event.details!).map(([key, value]) => (
                            <div key={key} className="flex gap-2">
                              <span className="text-muted-foreground min-w-[100px]">{key}:</span>
                              <span className="break-all">
                                {typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Session ID */}
                    {event.session_id && (
                      <div className="text-xs">
                        <span className="text-muted-foreground font-semibold">Session ID:</span>{' '}
                        <code className="bg-background px-2 py-1 rounded border text-xs">
                          {event.session_id}
                        </code>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

