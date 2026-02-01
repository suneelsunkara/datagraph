"""
Databricks Jobs API Integration

Provides resilient job execution for long-running processes that can survive
browser disconnects, screen locks, and network interruptions.
"""

import os
import json
import logging
from typing import Dict, Any, Optional, List
from datetime import datetime
import requests
from pathlib import Path

logger = logging.getLogger(__name__)


class DatabricksJobsAPI:
    """
    Manages Databricks Jobs for resilient long-running processes.
    """
    
    def __init__(self, workspace_url: str, token: str):
        """
        Initialize the Jobs API client.
        
        Args:
            workspace_url: Databricks workspace URL (e.g., https://xxx.cloud.databricks.com)
            token: Databricks Personal Access Token
        """
        self.workspace_url = workspace_url.rstrip('/')
        self.token = token
        self.api_base = f"{self.workspace_url}/api/2.1"
        self.headers = {
            "Authorization": f"Bearer {self.token}",
            "Content-Type": "application/json"
        }
    
    def submit_python_job(
        self,
        job_name: str,
        script_path: str,
        arguments: List[str],
        volume_results_path: str,
        timeout_seconds: int = 7200  # 2 hours default
    ) -> Dict[str, Any]:
        """
        Submit a Python script as a Databricks Job using serverless compute.
        
        Args:
            job_name: Name for the job run
            script_path: Path to Python script in workspace or volume
            arguments: List of command-line arguments for the script
            volume_results_path: Volume path where results will be saved
            timeout_seconds: Maximum time for job to run (default 2 hours)
        
        Returns:
            Dict with job_run_id and submission details
        """
        
        # Job configuration using serverless compute
        job_config = {
            "run_name": f"{job_name}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}",
            "tasks": [
                {
                    "task_key": "main_task",
                    "description": f"Execute {job_name}",
                    "python_wheel_task": None,  # We'll use notebook or python file task
                    "libraries": [],
                    "timeout_seconds": timeout_seconds,
                    "environment_key": "serverless"
                }
            ],
            "job_clusters": [],  # Serverless doesn't need cluster config
            "parameters": {
                "volume_results_path": volume_results_path,
                "job_name": job_name
            }
        }
        
        # If script is a Python file, use python_file task
        if script_path.endswith('.py'):
            job_config["tasks"][0]["spark_python_task"] = {
                "python_file": script_path,
                "parameters": arguments
            }
        
        # Submit the job
        try:
            response = requests.post(
                f"{self.api_base}/jobs/runs/submit",
                headers=self.headers,
                json=job_config,
                timeout=30
            )
            response.raise_for_status()
            
            result = response.json()
            job_run_id = result.get("run_id")
            
            logger.info(f"Successfully submitted job: {job_name}, run_id: {job_run_id}")
            
            return {
                "job_run_id": job_run_id,
                "job_name": job_name,
                "status": "submitted",
                "submitted_at": datetime.utcnow().isoformat(),
                "workspace_url": self.workspace_url,
                "run_page_url": result.get("run_page_url")
            }
            
        except requests.exceptions.RequestException as e:
            logger.error(f"Failed to submit job: {str(e)}")
            if hasattr(e, 'response') and e.response is not None:
                logger.error(f"Response: {e.response.text}")
            raise Exception(f"Failed to submit Databricks job: {str(e)}")
    
    def get_job_status(self, job_run_id: int) -> Dict[str, Any]:
        """
        Get the current status of a job run.
        
        Args:
            job_run_id: The run ID returned from submit_python_job
        
        Returns:
            Dict with status, state, progress, and metadata
        """
        try:
            response = requests.get(
                f"{self.api_base}/jobs/runs/get",
                headers=self.headers,
                params={"run_id": job_run_id},
                timeout=30
            )
            response.raise_for_status()
            
            run_data = response.json()
            state = run_data.get("state", {})
            
            # Parse state information
            life_cycle_state = state.get("life_cycle_state")
            result_state = state.get("result_state")
            state_message = state.get("state_message", "")
            
            # Determine overall status
            if life_cycle_state in ["PENDING", "RUNNING"]:
                status = "running"
            elif life_cycle_state == "TERMINATED":
                if result_state == "SUCCESS":
                    status = "success"
                elif result_state == "FAILED":
                    status = "failed"
                elif result_state == "CANCELED":
                    status = "canceled"
                else:
                    status = "unknown"
            else:
                status = life_cycle_state.lower()
            
            # Extract timing information
            start_time = run_data.get("start_time")
            end_time = run_data.get("end_time")
            
            return {
                "job_run_id": job_run_id,
                "status": status,
                "life_cycle_state": life_cycle_state,
                "result_state": result_state,
                "state_message": state_message,
                "start_time": start_time,
                "end_time": end_time,
                "run_page_url": run_data.get("run_page_url"),
                "setup_duration": run_data.get("setup_duration"),
                "execution_duration": run_data.get("execution_duration"),
                "cleanup_duration": run_data.get("cleanup_duration")
            }
            
        except requests.exceptions.RequestException as e:
            logger.error(f"Failed to get job status: {str(e)}")
            raise Exception(f"Failed to get job status: {str(e)}")
    
    def get_job_output(self, job_run_id: int) -> Dict[str, Any]:
        """
        Get the output/logs from a completed job run.
        
        Args:
            job_run_id: The run ID returned from submit_python_job
        
        Returns:
            Dict with logs, error messages, and output
        """
        try:
            response = requests.get(
                f"{self.api_base}/jobs/runs/get-output",
                headers=self.headers,
                params={"run_id": job_run_id},
                timeout=30
            )
            response.raise_for_status()
            
            output_data = response.json()
            
            return {
                "job_run_id": job_run_id,
                "logs": output_data.get("logs"),
                "error": output_data.get("error"),
                "error_trace": output_data.get("error_trace"),
                "metadata": output_data.get("metadata", {})
            }
            
        except requests.exceptions.RequestException as e:
            logger.error(f"Failed to get job output: {str(e)}")
            raise Exception(f"Failed to get job output: {str(e)}")
    
    def cancel_job(self, job_run_id: int) -> Dict[str, Any]:
        """
        Cancel a running job.
        
        Args:
            job_run_id: The run ID to cancel
        
        Returns:
            Dict with cancellation status
        """
        try:
            response = requests.post(
                f"{self.api_base}/jobs/runs/cancel",
                headers=self.headers,
                json={"run_id": job_run_id},
                timeout=30
            )
            response.raise_for_status()
            
            return {
                "job_run_id": job_run_id,
                "status": "canceled",
                "message": "Job cancellation requested"
            }
            
        except requests.exceptions.RequestException as e:
            logger.error(f"Failed to cancel job: {str(e)}")
            raise Exception(f"Failed to cancel job: {str(e)}")
    
    def read_results_from_volume(self, volume_path: str) -> Dict[str, Any]:
        """
        Read job results from a Unity Catalog Volume.
        
        Args:
            volume_path: Full path to results file in volume
        
        Returns:
            Dict with results data
        """
        try:
            # Use Databricks Files API to read from volume
            # Volume paths are accessible via /api/2.0/fs/files
            file_path = volume_path.replace("/Volumes/", "/Volumes/")
            
            response = requests.get(
                f"{self.workspace_url}/api/2.0/fs/files{file_path}",
                headers=self.headers,
                timeout=30
            )
            response.raise_for_status()
            
            # Try to parse as JSON
            try:
                return response.json()
            except json.JSONDecodeError:
                # Return raw text if not JSON
                return {"content": response.text}
                
        except requests.exceptions.RequestException as e:
            logger.error(f"Failed to read results from volume: {str(e)}")
            raise Exception(f"Failed to read results from volume: {str(e)}")


def create_jobs_client() -> Optional[DatabricksJobsAPI]:
    """
    Create a DatabricksJobsAPI client using environment variables.
    
    Returns:
        DatabricksJobsAPI instance or None if credentials not available
    """
    workspace_url = os.getenv("DATABRICKS_WORKSPACE_URL") or os.getenv("PRODUCTION_DATABRICKS_WORKSPACE")
    token = os.getenv("DATABRICKS_TOKEN")
    
    if not workspace_url or not token:
        logger.warning("Databricks credentials not found. Jobs API unavailable.")
        return None
    
    return DatabricksJobsAPI(workspace_url, token)

