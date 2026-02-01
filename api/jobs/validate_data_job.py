"""
Databricks Job: Validate Training Data

This script runs as a Databricks Job to validate training data.
Results are saved to Unity Catalog Volume for persistence.
"""

import sys
import json
import argparse
from datetime import datetime
from pathlib import Path
import subprocess
import logging

# Import centralized file operations
sys.path.insert(0, str(Path(__file__).parent.parent))
from file_operations import read_json_file, write_json_file

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


def validate_data(source_type: str, volume_results_path: str) -> dict:
    """
    Validate training data.
    
    Args:
        source_type: Type of source (sql_sources or non_sql_sources)
        volume_results_path: Volume path to save results
    
    Returns:
        Dict with validation results
    """
    logger.info(f"Starting data validation for {source_type}")
    
    job_id = datetime.utcnow().strftime('%Y%m%d_%H%M%S')
    results = {
        "job_id": job_id,
        "job_type": "validate_data",
        "source_type": source_type,
        "status": "running",
        "started_at": datetime.utcnow().isoformat(),
        "messages": [],
        "validation_report": {}
    }
    
    try:
        # Run validation script
        logger.info("Running validation script...")
        results["messages"].append("Starting validation...")
        
        # Determine data path based on source type
        data_path = f"/Volumes/partner_demo_catalog/ai_extraction_demo/sources/training/{source_type}"
        report_path = f"{volume_results_path}/validation_report_{source_type}_{job_id}.json"
        
        # Run the validation script
        cmd = [
            sys.executable,
            "scripts/validate_training_data.py",
            "--data-path", data_path,
            "--export-report", report_path
        ]
        
        logger.info(f"Running command: {' '.join(cmd)}")
        
        process = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            check=False
        )
        
        results["messages"].append(f"Validation process completed with exit code: {process.returncode}")
        
        # Read validation report
        try:
            validation_report = read_json_file(report_path)
            results["validation_report"] = validation_report
        except Exception as e:
            logger.warning(f"Could not read validation report: {str(e)}")
            results["validation_report"] = {"error": "Report not generated"}
        
        # Determine status based on exit code
        if process.returncode == 0:
            results["status"] = "success"
            results["messages"].append("✓ Validation passed with no issues")
        elif process.returncode == 1:
            results["status"] = "warning"
            results["messages"].append("⚠ Validation completed with warnings")
        else:
            results["status"] = "failed"
            results["messages"].append(f"✗ Validation failed: {process.stderr}")
        
        results["completed_at"] = datetime.utcnow().isoformat()
        
        # Save final results
        results_file = f"{volume_results_path}/validate_{source_type}_{job_id}.json"
        results["results_file"] = results_file
        
        write_json_file(results_file, results)
        
        logger.info(f"Results saved to {results_file}")
        return results
        
    except Exception as e:
        logger.error(f"Data validation failed: {str(e)}")
        results["status"] = "failed"
        results["error"] = str(e)
        results["completed_at"] = datetime.utcnow().isoformat()
        
        # Save error results
        results_file = f"{volume_results_path}/validate_{source_type}_{job_id}_error.json"
        results["results_file"] = results_file
        
        write_json_file(results_file, results)
        
        return results


def main():
    parser = argparse.ArgumentParser(description='Validate training data as Databricks Job')
    parser.add_argument('--source-type', required=True, choices=['sql_sources', 'non_sql_sources'],
                        help='Type of source files to validate')
    parser.add_argument('--volume-results-path', required=True,
                        help='Volume path to save results')
    
    args = parser.parse_args()
    
    logger.info(f"Job parameters: source_type={args.source_type}, volume_path={args.volume_results_path}")
    
    # Run validation
    results = validate_data(args.source_type, args.volume_results_path)
    
    # Print final results for job output
    print(json.dumps(results, indent=2))
    
    # Exit with appropriate code
    sys.exit(0 if results["status"] in ["success", "warning"] else 1)


if __name__ == "__main__":
    main()

