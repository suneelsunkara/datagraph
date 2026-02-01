"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AlertCircle, Wifi, WifiOff, Loader2, Activity, Cpu, MemoryStick, Users, Clock } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getApiUrl } from "@/lib/api-config";

type BackendStatus = "healthy" | "slow" | "busy" | "error" | "checking";

interface RunningRequest {
  method: string;
  path: string;
  duration: number;
}

interface ActiveUser {
  user_id: string;
  username: string;
  active_for_seconds: number;
}

interface ExtractionProgress {
  percent: number;
  message: string;
  updated_at: string;
}

interface HealthData {
  status: string;
  message: string;
  workers: {
    total: number;
    active: number;
    available: number;
    utilization_percent: number;
  };
  system: {
    memory_mb: number;
    cpu_percent: number;
  };
  metrics: {
    running_requests: RunningRequest[];
    peak_concurrent: number;
    recent_slow_requests: number;
  };
  active_users?: {
    count: number;
    users: ActiveUser[];
  };
  extraction_progress?: ExtractionProgress;
}

interface SessionData {
  extraction_progress?: ExtractionProgress;
}

export function BackendStatusIndicator() {
  const pathname = usePathname();
  const [status, setStatus] = useState<BackendStatus>("checking");
  const [message, setMessage] = useState("");
  const [lastCheck, setLastCheck] = useState<Date>(new Date());
  const [consecutiveErrors, setConsecutiveErrors] = useState(0);
  const [consecutiveSuccess, setConsecutiveSuccess] = useState(0);
  const [isInitialized, setIsInitialized] = useState(false);
  const [healthData, setHealthData] = useState<HealthData | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [showErrorDetails, setShowErrorDetails] = useState(true);  // Auto-show errors
  const [extractionProgress, setExtractionProgress] = useState<ExtractionProgress | null>(null);

  // Pages where extraction progress should be shown
  const isExtractionRelevantPage = pathname === "/extract" || 
                                   pathname === "/visualize-dependencies" || 
                                   pathname === "/review-graph" ||
                                   pathname === "/migration-timeline";

  // Try to fetch extraction progress from active sessions
  const fetchExtractionProgress = async () => {
    // Only fetch extraction progress on relevant pages
    if (!isExtractionRelevantPage) {
      return null;
    }
    
    try {
      // Try to get session info from localStorage or URL
      const urlParams = new URLSearchParams(window.location.search);
      const sessionId = urlParams.get('session') || localStorage.getItem('lastSessionId');
      
      if (!sessionId) {
        console.log('[Progress Fetch] No session ID found');
        return null;
      }
      
      console.log('[Progress Fetch] Fetching progress for session:', sessionId);
      
      // Use a longer timeout for progress fetch (60s) since backend might be busy
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);
      
      const response = await fetch(getApiUrl(`api/extraction-session/${sessionId}`), {
        cache: 'no-store',
        credentials: 'include',
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      
      if (response.ok) {
        const sessionData: any = await response.json();
        console.log('[Progress Fetch] Session data:', sessionData);
        
        if (sessionData.extraction_progress) {
          console.log('[Progress Fetch] Progress:', sessionData.extraction_progress);
          setExtractionProgress(sessionData.extraction_progress);
          return sessionData.extraction_progress;
        } else {
          console.log('[Progress Fetch] No extraction_progress in session data');
        }
      } else {
        console.log('[Progress Fetch] Failed to fetch session:', response.status);
      }
    } catch (error: any) {
      // Don't spam console if it's just a timeout during busy extraction
      if (error.name !== 'AbortError') {
        console.error('[Progress Fetch] ❌ Error:', error);
      } else {
        console.log('[Progress Fetch] ⏳ Timeout (backend busy with extraction)');
      }
    }
    return null;
  };

  const checkBackendHealth = async () => {
    const startTime = Date.now();
    
    // Log health check attempt in console during error states
    if (consecutiveErrors > 0) {
      console.log(`[Health Check] Attempt ${consecutiveErrors + 1} - checking backend...`);
    }
    
    try {
      const controller = new AbortController();
      // Use longer timeout (30s) if we're in busy state, normal (10s) otherwise
      const timeoutDuration = status === "busy" ? 30000 : 10000;
      const timeoutId = setTimeout(() => controller.abort(), timeoutDuration);
      
      const response = await fetch(getApiUrl("api/health"), {
        signal: controller.signal,
        cache: 'no-store',
        credentials: 'include'
      });
      
      clearTimeout(timeoutId);
      const elapsed = Date.now() - startTime;
      
      if (response.ok) {
        const data: HealthData = await response.json();
        setHealthData(data);
        setConsecutiveErrors(0);
        setConsecutiveSuccess(prev => prev + 1);
        setIsInitialized(true);
        
        // Log successful recovery if we had errors
        if (consecutiveErrors > 0) {
          console.log(`[Health Check] ✅ Backend recovered! Response time: ${elapsed}ms`);
        }
        
        // Check for extraction in progress
        if (data.status === "busy_extracting") {
          // Only show extraction progress on relevant pages
          if (isExtractionRelevantPage) {
            setStatus("busy");
            
            // Use progress directly from health endpoint (no need to fetch session separately)
            if (data.extraction_progress) {
              console.log('[Health Check] Got extraction progress:', data.extraction_progress);
              
              // If extraction is at 100%, consider it complete and transition to healthy
              if (data.extraction_progress.percent >= 100) {
                console.log('[Health Check] Extraction complete (100%) - transitioning to healthy state');
                setStatus("healthy");
                setMessage("");
                setExtractionProgress(null);
              } else {
                setExtractionProgress(data.extraction_progress);
                setMessage(`${data.extraction_progress.message} (${data.extraction_progress.percent}%)`);
              }
            } else {
              // Health check succeeded but no progress - show generic message
              setMessage("Extraction in progress - see progress indicators below");
            }
          } else {
            // On non-extraction pages, just show as healthy even if backend is extracting
            console.log('[Health Check] Backend extracting but not on extraction page - showing as healthy');
            setStatus("healthy");
            setMessage("");
            setExtractionProgress(null);
          }
        }
        // Check response time
        else if (elapsed > 5000 || data.status === "at_capacity" || data.status === "high_load") {
          setStatus("slow");
          setMessage(data.message || `Backend responding slowly (${(elapsed / 1000).toFixed(1)}s)`);
        } else {
          setStatus("healthy");
          setMessage("");
          setExtractionProgress(null); // Clear progress when healthy
        }
        
        // Auto-dismiss error banner after 2 consecutive successful checks
        if (consecutiveSuccess >= 2 && showErrorDetails) {
          setShowErrorDetails(false);
        }
      } else {
        const errorText = await response.text().catch(() => "");
        console.error(`[Health Check] ❌ Backend error ${response.status}:`, errorText.substring(0, 200));
        
        setConsecutiveErrors(prev => prev + 1);
        setConsecutiveSuccess(0);
        setStatus("error");
        setMessage(`Backend returned error ${response.status}. Some features may be unavailable.`);
        setIsInitialized(true);
        setHealthData(null);
        setShowErrorDetails(true);  // Show error banner
      }
      
      setLastCheck(new Date());
    } catch (error) {
      // If we're already in "busy" state and get a timeout, don't treat it as an error
      if (status === "busy" && error instanceof Error && error.name === 'AbortError') {
        console.log(`[Health Check] ⏳ Timeout during extraction (expected) - keeping busy state`);
        
        // Only try to fetch progress on extraction-relevant pages
        if (isExtractionRelevantPage) {
          // Try to fetch progress even though health timed out
          const progress = await fetchExtractionProgress();
          if (progress) {
            // If progress is at 100%, transition to healthy state
            if (progress.percent >= 100) {
              console.log('[Health Check] Progress at 100% during timeout - transitioning to healthy');
              setStatus("healthy");
              setMessage("");
              setExtractionProgress(null);
            } else {
              setMessage(`${progress.message} (${progress.percent}%)`);
            }
          }
        } else {
          // Not on extraction page, clear busy state
          setStatus("healthy");
          setMessage("");
          setExtractionProgress(null);
        }
        
        // Don't increment error count, don't change status
        setLastCheck(new Date());
        return;
      }
      
      // Check if this is a timeout (likely extraction in progress)
      if (error instanceof Error && error.name === 'AbortError') {
        console.log(`[Health Check] ⏳ Backend timeout - assuming extraction in progress`);
        
        setConsecutiveErrors(0);  // Don't count as error
        setConsecutiveSuccess(0);
        setIsInitialized(true);
        setHealthData(null);
        setShowErrorDetails(false);  // Don't show error banner for busy state
        
        // Only show busy state on extraction-relevant pages
        if (isExtractionRelevantPage) {
          setStatus("busy");
          
          // Check if we have a session ID (extraction in progress)
          const sessionId = localStorage.getItem('lastSessionId');
          if (sessionId) {
            setMessage("Extraction in Progress - Backend fully utilized. See progress details on the extraction page below.");
          } else {
            setMessage("Backend processing - health checks timing out. System may be busy.");
          }
        } else {
          // On non-extraction pages, show as healthy during timeout
          setStatus("healthy");
          setMessage("");
        }
      } else {
        // Real error (not a timeout)
        console.error(`[Health Check] ❌ Connection failed:`, error);
        
        setConsecutiveErrors(prev => prev + 1);
        setConsecutiveSuccess(0);
        setIsInitialized(true);
        setHealthData(null);
        setShowErrorDetails(true);
        setStatus("error");
        setMessage("Cannot connect to backend. Please check your connection or try refreshing the page.");
      }
      
      setLastCheck(new Date());
    }
  };

  useEffect(() => {
    // Initial check
    checkBackendHealth();
    
    // Check every 30 seconds
    const interval = setInterval(checkBackendHealth, 30000);
    
    return () => clearInterval(interval);
  }, [consecutiveErrors]); // Re-setup when error count changes for logging

  // Auto-clear extraction progress when it reaches 100%
  useEffect(() => {
    if (extractionProgress && extractionProgress.percent >= 100 && status === "busy") {
      console.log('[Progress Monitor] Detected 100% completion - transitioning to healthy');
      setStatus("healthy");
      setMessage("");
      setExtractionProgress(null);
    }
  }, [extractionProgress, status]);

  // Clear extraction progress when navigating away from extraction-relevant pages
  useEffect(() => {
    if (!isExtractionRelevantPage && extractionProgress) {
      console.log('[Page Navigation] Left extraction workflow - clearing progress indicator');
      setExtractionProgress(null);
      // If we're in "busy" state due to extraction, transition to healthy
      if (status === "busy") {
        setStatus("healthy");
        setMessage("");
      }
    }
  }, [pathname, isExtractionRelevantPage, extractionProgress, status]);

  // Don't show checking state until initialized
  if (status === "checking" && !isInitialized) {
    return null;
  }

  // Format duration
  const formatDuration = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}m ${secs}s`;
  };

  // Healthy indicator with expandable details
  if (status === "healthy") {
    const activeUsers = healthData?.active_users?.users || [];
    const runningRequests = healthData?.metrics?.running_requests || [];
    const hasActivity = activeUsers.length > 0 || runningRequests.length > 0;
    
    return (
      <div className="fixed top-4 right-4 z-50">
        <div 
          className="bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 rounded-lg shadow-sm cursor-pointer hover:shadow-md transition-shadow"
          onClick={() => setShowDetails(!showDetails)}
        >
          <div className="flex items-center gap-2 px-3 py-1.5">
            <Wifi className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
            <span className="text-xs font-medium text-green-700 dark:text-green-300">API Connected</span>
            
            {/* Show active indicators */}
            {healthData && (
              <div className="flex items-center gap-2">
                {runningRequests.length > 0 && (
                  <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400 bg-green-100 dark:bg-green-900 px-1.5 py-0.5 rounded">
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    {runningRequests.length}
                  </span>
                )}
                {activeUsers.length > 0 && (
                  <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400 bg-green-100 dark:bg-green-900 px-1.5 py-0.5 rounded">
                    <Users className="h-2.5 w-2.5" />
                    {activeUsers.length}
                  </span>
                )}
              </div>
            )}
          </div>
          
          {showDetails && healthData && (
            <div className="border-t border-green-200 dark:border-green-800 p-3 space-y-2 min-w-[280px]">
              {/* System Stats */}
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <Activity className="h-3 w-3 text-green-600" />
                  <span className="text-green-700 dark:text-green-300">Workers</span>
                </div>
                <span className="font-medium text-green-900 dark:text-green-100">
                  {healthData.workers.active}/{healthData.workers.total} ({healthData.workers.utilization_percent}%)
                </span>
              </div>
              
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <Cpu className="h-3 w-3 text-green-600" />
                  <span className="text-green-700 dark:text-green-300">CPU</span>
                </div>
                <span className="font-medium text-green-900 dark:text-green-100">
                  {healthData.system.cpu_percent}%
                </span>
              </div>
              
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <MemoryStick className="h-3 w-3 text-green-600" />
                  <span className="text-green-700 dark:text-green-300">Memory</span>
                </div>
                <span className="font-medium text-green-900 dark:text-green-100">
                  {healthData.system.memory_mb} MB
                </span>
              </div>
              
              {/* Active Users */}
              {activeUsers.length > 0 && (
                <div className="pt-2 border-t border-green-200 dark:border-green-800">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-green-700 dark:text-green-300 mb-1.5">
                    <Users className="h-3 w-3" />
                    Active Users ({activeUsers.length}):
                  </div>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {activeUsers.map((user, idx) => (
                      <div key={idx} className="text-xs text-green-600 dark:text-green-400 pl-1 flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{user.username}</span>
                        <span className="text-[10px] whitespace-nowrap flex items-center gap-0.5 text-green-500">
                          <Clock className="h-2.5 w-2.5" />
                          {formatDuration(user.active_for_seconds)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              {/* Running Requests */}
              {runningRequests.length > 0 && (
                <div className="pt-2 border-t border-green-200 dark:border-green-800">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-green-700 dark:text-green-300 mb-1.5">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Running Requests ({runningRequests.length}):
                  </div>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {runningRequests.map((req, idx) => (
                      <div key={idx} className="text-xs text-green-600 dark:text-green-400 pl-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] truncate">
                            {req.method} {req.path}
                          </span>
                          <span className="text-[10px] whitespace-nowrap font-medium">
                            {req.duration}s
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              <div className="pt-2 border-t border-green-200 dark:border-green-800 text-[10px] text-green-600 dark:text-green-400">
                Last checked: {lastCheck.toLocaleTimeString()}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Full alert for problems (slow or error) - only show if showErrorDetails is true
  if (!showErrorDetails && status === "error") {
    // Errors cleared after successful checks - don't show
    return null;
  }

  return (
    <div className="fixed top-4 right-4 z-50 max-w-md">
      <Alert 
        variant={status === "error" ? "destructive" : "default"}
        className={`shadow-lg ${
          status === "slow" ? "border-yellow-500 bg-yellow-50" : ""
        } ${
          status === "busy" ? "border-blue-500 bg-blue-50" : ""
        }`}
      >
        <div className="flex items-start gap-3">
          {status === "error" && <WifiOff className="h-5 w-5 mt-0.5 flex-shrink-0" />}
          {status === "slow" && <Loader2 className="h-5 w-5 mt-0.5 flex-shrink-0 animate-spin text-yellow-600" />}
          {status === "busy" && <Loader2 className="h-5 w-5 mt-0.5 flex-shrink-0 animate-spin text-blue-600" />}
          
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold">
                {status === "error" && "Backend Connection Issue"}
                {status === "slow" && "Backend Running Slowly"}
                {status === "busy" && "Extraction in Progress"}
              </span>
              {consecutiveErrors > 2 && status === "error" && (
                <span className="text-xs bg-red-100 text-red-800 px-2 py-0.5 rounded">
                  {consecutiveErrors} consecutive errors
                </span>
              )}
              {extractionProgress && status === "busy" && (
                <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-medium">
                  {extractionProgress.percent}%
                </span>
              )}
            </div>
            <AlertDescription className="mt-1">
              {message}
            </AlertDescription>
            
            {/* Progress bar for extraction */}
            {extractionProgress && status === "busy" && (
              <div className="mt-2">
                <div className="w-full bg-gray-200 rounded-full h-1.5">
                  <div 
                    className="bg-blue-600 h-1.5 rounded-full transition-all duration-300"
                    style={{ width: `${extractionProgress.percent}%` }}
                  ></div>
                </div>
              </div>
            )}
            
            {consecutiveErrors > 0 && status === "error" && (
              <p className="text-xs text-muted-foreground mt-2">
                Check browser console (F12) for detailed error logs.
              </p>
            )}
            
            <p className="text-xs text-muted-foreground mt-2">
              {status === "error" ? "Last failed: " : "Checking... "}
              {lastCheck.toLocaleTimeString()}
            </p>
          </div>
          
          <button
            onClick={checkBackendHealth}
            className="text-xs px-3 py-1.5 rounded-md bg-white/50 hover:bg-white border transition-colors"
          >
            Retry Now
          </button>
        </div>
      </Alert>
    </div>
  );
}
