from __future__ import annotations

import asyncio
import json
import time
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from api import file_operations as fops
from api.core.config import LOCAL_DATA_PATH, LOCAL_TRAINING_DATA_PATH_SQL

router = APIRouter()


class JobSubmitRequest(BaseModel):
    job_type: str  # "generate_data", "validate_data", "run_tests"
    source_type: str  # "sql_sources" or "non_sql_sources"
    model_endpoint: Optional[str] = None  # For run_tests


class JobStatusResponse(BaseModel):
    job_run_id: int
    status: str
    details: Dict[str, Any]


class JobResultsResponse(BaseModel):
    job_run_id: int
    results: Dict[str, Any]
    results_file: Optional[str] = None


@router.post("/api/jobs/submit")
async def submit_job(request: JobSubmitRequest):
    raise HTTPException(
        status_code=501,
        detail="Databricks Jobs API integration is not yet implemented. This feature is coming soon.",
    )


@router.get("/api/jobs/status/{job_run_id}", response_model=JobStatusResponse)
async def get_job_status(job_run_id: int):
    raise HTTPException(status_code=501, detail="Databricks Jobs API integration is not yet implemented.")


@router.get("/api/jobs/output/{job_run_id}")
async def get_job_output(job_run_id: int):
    raise HTTPException(status_code=501, detail="Databricks Jobs API integration is not yet implemented.")


@router.post("/api/jobs/cancel/{job_run_id}")
async def cancel_job(job_run_id: int):
    raise HTTPException(status_code=501, detail="Databricks Jobs API integration is not yet implemented.")


@router.get("/api/jobs/results/{job_run_id}", response_model=JobResultsResponse)
async def get_job_results(job_run_id: int):
    raise HTTPException(status_code=501, detail="Databricks Jobs API integration is not yet implemented.")


@router.post("/api/generate-data")
async def generate_data(num_schemas: int = 700):
    """
    Generate training data - Databricks Apps compatible version.
    """

    async def generate_progress():
        try:
            import importlib.util
            import sys

            script_path = Path(__file__).parent.parent / "scripts" / "00_load_training_data.py"
            spec = importlib.util.spec_from_file_location("training_data_generator", script_path)
            if not spec or not spec.loader:
                yield f"data: {json.dumps({'type': 'error', 'message': f'Could not load script at {script_path}'})}\n\n"
                return

            training_module = importlib.util.module_from_spec(spec)
            sys.modules["training_data_generator"] = training_module
            spec.loader.exec_module(training_module)

            EnhancedSQLGenerator = training_module.EnhancedSQLGenerator

            sql_output_dir = LOCAL_TRAINING_DATA_PATH_SQL
            yield f"data: {json.dumps({'type': 'progress', 'message': f'Starting data generation to {sql_output_dir}...', 'progress': 0})}\n\n"

            if not fops.ensure_directory_exists(sql_output_dir):
                yield f"data: {json.dumps({'type': 'error', 'message': f'Failed to create directory: {sql_output_dir}'})}\n\n"
                return

            yield f"data: {json.dumps({'type': 'progress', 'message': 'Initializing SQL generator...', 'progress': 5})}\n\n"
            await asyncio.sleep(0)

            generator = EnhancedSQLGenerator(output_dir=str(sql_output_dir))

            yield f"data: {json.dumps({'type': 'progress', 'message': f'Generating {num_schemas} schemas...', 'progress': 10})}\n\n"

            train_ratio = 0.70
            val_ratio = 0.15
            test_ratio = 0.15

            import contextlib
            import io

            stdout_buffer = io.StringIO()
            stderr_buffer = io.StringIO()

            with contextlib.redirect_stdout(stdout_buffer), contextlib.redirect_stderr(stderr_buffer):
                try:
                    total_generated = generator.generate_all_schemas(
                        num_schemas=num_schemas,
                        train_ratio=train_ratio,
                        val_ratio=val_ratio,
                        test_ratio=test_ratio,
                    )
                except Exception as gen_error:
                    import traceback

                    error_trace = traceback.format_exc()
                    yield f"data: {json.dumps({'type': 'error', 'message': f'Generation failed: {str(gen_error)}'})}\n\n"
                    yield f"data: {json.dumps({'type': 'log', 'message': error_trace})}\n\n"
                    return

            stdout_text = stdout_buffer.getvalue()
            stderr_text = stderr_buffer.getvalue()

            if stdout_text:
                for line in stdout_text.strip().split("\n"):
                    if line.strip():
                        yield f"data: {json.dumps({'type': 'log', 'message': line})}\n\n"
                        await asyncio.sleep(0)

            if stderr_text:
                for line in stderr_text.strip().split("\n"):
                    if line.strip():
                        yield f"data: {json.dumps({'type': 'warning', 'message': line})}\n\n"
                        await asyncio.sleep(0)

            yield f"data: {json.dumps({'type': 'progress', 'message': 'Finalizing...', 'progress': 95})}\n\n"
            await asyncio.sleep(0)

            yield f"data: {json.dumps({'type': 'complete', 'message': f'Successfully generated {total_generated} schemas in {sql_output_dir}!', 'progress': 100})}\n\n"
        except ImportError as e:
            yield f"data: {json.dumps({'type': 'error', 'message': f'Failed to import generator: {str(e)}. Check that scripts/00_load_training_data.py exists.'})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'message': f'Generation failed: {str(e)}'})}\n\n"

    return StreamingResponse(
        generate_progress(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


@router.post("/api/validate-data")
async def validate_data():
    """Validate training data using local script (streaming response)"""
    import subprocess
    import sys

    async def stream_validation():
        script_path = Path(__file__).parent.parent / "scripts" / "validate_training_data.py"

        if Path(LOCAL_DATA_PATH).is_absolute():
            data_dir = Path(LOCAL_DATA_PATH)
        else:
            data_dir = (Path(__file__).parent.parent / LOCAL_DATA_PATH).resolve()

        if not script_path.exists():
            yield f"data: {json.dumps({'type': 'error', 'message': f'Script not found at {script_path}'})}\n\n"
            return

        if not data_dir.exists():
            yield f"data: {json.dumps({'type': 'error', 'message': f'Data directory not found: {data_dir}'})}\n\n"
            return

        try:
            yield f"data: {json.dumps({'type': 'start', 'message': 'Starting validation...', 'progress': 0})}\n\n"

            import tempfile

            report_file = Path(tempfile.gettempdir()) / f"validation_report_{int(time.time())}.json"

            process = subprocess.Popen(
                [sys.executable, str(script_path), "--data-path", str(data_dir), "--export-report", str(report_file)],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
            )

            line_count = 0
            assert process.stdout is not None
            for line in process.stdout:
                line_count += 1
                line = line.strip()
                if line:
                    progress = min((line_count / 150) * 100, 95)
                    yield f"data: {json.dumps({'type': 'progress', 'message': line, 'progress': progress})}\n\n"
                await asyncio.sleep(0)

            process.wait()

            metrics = None
            if report_file.exists():
                try:
                    with open(report_file, "r") as f:
                        metrics = json.load(f)
                    report_file.unlink()
                except Exception:
                    pass

            if process.returncode == 0:
                status = "success"
                message = "✓ Data validation passed - no issues found!"
            elif process.returncode == 1:
                status = "warning"
                message = "⚠ Data validation completed - issues found (see output above)"
            else:
                status = "error"
                message = f"✗ Validation script failed with exit code {process.returncode}"

            yield f"data: {json.dumps({'type': 'complete', 'status': status, 'message': message, 'progress': 100, 'exit_code': process.returncode, 'metrics': metrics})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'message': f'Validation error: {str(e)}'})}\n\n"

    return StreamingResponse(
        stream_validation(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive", "X-Accel-Buffering": "no"},
    )

