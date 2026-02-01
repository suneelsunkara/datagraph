/**
 * Databricks Jobs API Polling Utility
 * 
 * Provides a resilient way to run long-running jobs that survive
 * browser disconnects, screen locks, and network interruptions.
 */

import { API_CONFIG } from './api-config';

export interface JobStatus {
  job_run_id: number;
  status: 'running' | 'success' | 'failed' | 'canceled';
  life_cycle_state?: string;
  result_state?: string;
  state_message?: string;
  start_time?: number;
  end_time?: number;
  run_page_url?: string;
}

export interface JobSubmitResponse {
  job_run_id: number;
  job_name: string;
  status: string;
  submitted_at: string;
  workspace_url: string;
  run_page_url?: string;
}

export interface JobResultsResponse {
  job_run_id: number;
  results: Record<string, any>;
  results_file?: string;
}

export interface PollingOptions {
  onProgress?: (status: JobStatus) => void;
  onComplete?: (results: JobResultsResponse) => void;
  onError?: (error: string) => void;
  pollingInterval?: number; // milliseconds
  maxAttempts?: number;
}

/**
 * Submit a job to Databricks Jobs API
 */
export async function submitJob(
  jobType: 'generate_data' | 'validate_data' | 'run_tests',
  sourceType: 'sql_sources' | 'non_sql_sources',
  modelEndpoint?: string
): Promise<JobSubmitResponse> {
  const apiUrl = `${API_CONFIG.apiUrl}/api/jobs/submit`;
  
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      job_type: jobType,
      source_type: sourceType,
      model_endpoint: modelEndpoint,
    }),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Failed to submit job');
  }
  
  return response.json();
}

/**
 * Get the status of a running job
 */
export async function getJobStatus(jobRunId: number): Promise<JobStatus> {
  const apiUrl = `${API_CONFIG.apiUrl}/api/jobs/status/${jobRunId}`;
  
  const response = await fetch(apiUrl);
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Failed to get job status');
  }
  
  const data = await response.json();
  return {
    job_run_id: data.job_run_id,
    status: data.status,
    ...data.details,
  };
}

/**
 * Get the results from a completed job
 */
export async function getJobResults(jobRunId: number): Promise<JobResultsResponse> {
  const apiUrl = `${API_CONFIG.apiUrl}/api/jobs/results/${jobRunId}`;
  
  const response = await fetch(apiUrl);
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Failed to get job results');
  }
  
  return response.json();
}

/**
 * Cancel a running job
 */
export async function cancelJob(jobRunId: number): Promise<void> {
  const apiUrl = `${API_CONFIG.apiUrl}/api/jobs/cancel/${jobRunId}`;
  
  const response = await fetch(apiUrl, {
    method: 'POST',
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Failed to cancel job');
  }
}

/**
 * Poll a job until completion
 * 
 * This function submits a job and polls for status until it completes.
 * It returns a cleanup function that can be called to stop polling.
 */
export function pollJobUntilComplete(
  jobType: 'generate_data' | 'validate_data' | 'run_tests',
  sourceType: 'sql_sources' | 'non_sql_sources',
  options: PollingOptions,
  modelEndpoint?: string
): () => void {
  const {
    onProgress,
    onComplete,
    onError,
    pollingInterval = 3000, // 3 seconds default
    maxAttempts = 600, // 30 minutes at 3 second intervals
  } = options;
  
  let isActive = true;
  let attemptCount = 0;
  let jobRunId: number | null = null;
  
  // Start the job submission and polling
  (async () => {
    try {
      // Submit the job
      const submitResponse = await submitJob(jobType, sourceType, modelEndpoint);
      jobRunId = submitResponse.job_run_id;
      
      // Start polling for status
      while (isActive && attemptCount < maxAttempts) {
        attemptCount++;
        
        try {
          const status = await getJobStatus(jobRunId);
          
          // Notify progress
          if (onProgress) {
            onProgress(status);
          }
          
          // Check if job is complete
          if (status.status === 'success') {
            // Get final results
            const results = await getJobResults(jobRunId);
            if (onComplete) {
              onComplete(results);
            }
            break;
          } else if (status.status === 'failed' || status.status === 'canceled') {
            if (onError) {
              onError(status.state_message || `Job ${status.status}`);
            }
            break;
          }
          
          // Wait before next poll
          await new Promise(resolve => setTimeout(resolve, pollingInterval));
        } catch (error) {
          console.error('Error polling job status:', error);
          // Continue polling on transient errors
          await new Promise(resolve => setTimeout(resolve, pollingInterval));
        }
      }
      
      if (attemptCount >= maxAttempts) {
        if (onError) {
          onError('Job polling timed out');
        }
      }
    } catch (error) {
      if (onError) {
        onError(error instanceof Error ? error.message : 'Unknown error');
      }
    }
  })();
  
  // Return cleanup function
  return () => {
    isActive = false;
    if (jobRunId) {
      // Optionally cancel the job when stopping
      // cancelJob(jobRunId).catch(console.error);
    }
  };
}

/**
 * Check if Jobs API is available
 * Returns true if the Jobs API endpoints are accessible
 */
export async function isJobsAPIAvailable(): Promise<boolean> {
  try {
    const apiUrl = `${API_CONFIG.apiUrl}/api/health`;
    const response = await fetch(apiUrl, { method: 'HEAD' });
    return response.ok;
  } catch {
    return false;
  }
}

