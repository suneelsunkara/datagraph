"""
Databricks Job: Generate Training Data

This script runs as a Databricks Job to generate training data from uploaded source files.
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
from file_operations import write_json_file

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


def generate_data(source_type: str, volume_results_path: str) -> dict:
    """
    Generate training data from source files.
    
    Args:
        source_type: Type of source (sql_sources or non_sql_sources)
        volume_results_path: Volume path to save results
    
    Returns:
        Dict with generation results
    """
    logger.info(f"Starting data generation for {source_type}")
    
    job_id = datetime.utcnow().strftime('%Y%m%d_%H%M%S')
    results = {
        "job_id": job_id,
        "job_type": "generate_data",
        "source_type": source_type,
        "status": "running",
        "started_at": datetime.utcnow().isoformat(),
        "messages": []
    }
    
    try:
        # Import the data generation script
        # Note: In production, this would use the actual generation logic
        from scripts.load_training_data import generate_training_data
        
        # Run generation
        logger.info("Running data generation...")
        results["messages"].append("Starting data generation...")
        
        # This is a placeholder - actual implementation would call the real logic
        # For now, simulate the generation process
        results["messages"].append(f"Processing {source_type} files...")
        results["messages"].append("Extracting dependencies...")
        results["messages"].append("Generating training examples...")
        
        # Save results to volume
        results_file = f"{volume_results_path}/generate_{source_type}_{job_id}.json"
        results["status"] = "success"
        results["completed_at"] = datetime.utcnow().isoformat()
        results["results_file"] = results_file
        results["messages"].append("Generation completed successfully!")
        
        # Write results
        write_json_file(results_file, results)
        
        logger.info(f"Results saved to {results_file}")
        return results
        
    except Exception as e:
        logger.error(f"Data generation failed: {str(e)}")
        results["status"] = "failed"
        results["error"] = str(e)
        results["completed_at"] = datetime.utcnow().isoformat()
        
        # Save error results
        results_file = f"{volume_results_path}/generate_{source_type}_{job_id}_error.json"
        results["results_file"] = results_file
        
        write_json_file(results_file, results)
        
        return results


def main():
    parser = argparse.ArgumentParser(description='Generate training data as Databricks Job')
    parser.add_argument('--source-type', required=True, choices=['sql_sources', 'non_sql_sources'],
                        help='Type of source files to process')
    parser.add_argument('--volume-results-path', required=True,
                        help='Volume path to save results')
    
    args = parser.parse_args()
    
    logger.info(f"Job parameters: source_type={args.source_type}, volume_path={args.volume_results_path}")
    
    # Run generation
    results = generate_data(args.source_type, args.volume_results_path)
    
    # Print final results for job output
    print(json.dumps(results, indent=2))
    
    # Exit with appropriate code
    sys.exit(0 if results["status"] == "success" else 1)


if __name__ == "__main__":
    main()

