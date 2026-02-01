from __future__ import annotations

import json
import os
from datetime import datetime
from typing import Any, Dict, List, Optional

import requests
from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel

from api import file_operations as fops
from api.core.config import CONFIG, VOLUME_BASE_PATH, get_extraction_path, get_databricks_token
from api.core.identity import get_country_from_request, get_current_user_id
from api.core.tracking import (
    extraction_progress_cache,
    extraction_progress_lock,
    track_background_task_end,
    track_background_task_start,
)
from api.services.session_store import load_session, save_session, get_session_secret, clear_session_secrets
from api.security_integration import secure_extraction, secure_output

router = APIRouter()


class ExtractionSession(BaseModel):
    session_id: str
    source_type: str
    file_count: int
    files: List[str]
    status: str
    created_at: str


@router.post("/api/upload-sources")
async def upload_sources(
    request: Request,
    files: List[UploadFile] = File(...),
    source_type: str = Form(...),
    usecase_id: str = Form(None),
):
    user_id = get_current_user_id(request)

    try:
        timestamp = int(datetime.now().timestamp())
        session_id = f"{user_id}_session_{timestamp}"

        usecase_context = None
        if usecase_id:
            try:
                from api.scripts.lakebase import get_lakebase_connection

                conn = get_lakebase_connection()
                cursor = conn.cursor()
                cursor.execute(
                    """
                    SELECT u.usecase_id, u.usecase_name, u.bu_id,
                           b.bu_name, b.customer_id, c.customer_name
                    FROM usecases u
                    JOIN business_units b ON u.bu_id = b.bu_id
                    JOIN customers c ON b.customer_id = c.customer_id
                    WHERE u.usecase_id = %s AND c.created_by = %s
                """,
                    (usecase_id, user_id),
                )
                row = cursor.fetchone()
                cursor.close()
                conn.close()

                if not row:
                    raise HTTPException(404, f"Usecase {usecase_id} not found or access denied")

                usecase_context = {
                    "usecase_id": row[0],
                    "usecase_name": row[1],
                    "bu_id": row[2],
                    "bu_name": row[3],
                    "customer_id": row[4],
                    "customer_name": row[5],
                }
                session_subpath = (
                    f"customers/{usecase_context['customer_id']}/{usecase_context['bu_id']}/{usecase_id}"
                    f"/inputs/{source_type}/{session_id}"
                )
            except HTTPException:
                raise
            except Exception as e:
                raise HTTPException(500, f"Failed to load usecase context: {e}")
        else:
            input_path_map = {
                "sql_sources": os.environ.get("INPUT_PATH_SQL", "inputs/sql_sources"),
                "non_sql_sources": os.environ.get("INPUT_PATH_NON_SQL", "inputs/non_sql_sources"),
                "image_sources": os.environ.get("INPUT_PATH_IMAGE", "inputs/image_sources"),
            }
            if source_type not in input_path_map:
                raise HTTPException(status_code=400, detail=f"Invalid source_type. Must be one of: {', '.join(input_path_map.keys())}")
            inputs_base = input_path_map[source_type]
            session_subpath = f"{inputs_base}/{user_id}/{session_id}"

        session_dir = fops.get_full_path(session_subpath)
        if not fops.ensure_directory_exists(session_dir):
            raise HTTPException(status_code=500, detail=f"Failed to create session directory: {session_dir}")

        saved_files: List[str] = []
        total_chars = 0
        file_sizes: Dict[str, int] = {}
        security_warnings: List[str] = []

        for file in files:
            content = await file.read()
            file_size_bytes = len(content)

            # SECURITY VALIDATION (kept inline to preserve behavior)
            from api.security.validator import detect_injection_patterns, MAX_FILE_SIZE_BYTES
            from api.security.audit import log_security_event
            from api.security.rate_limiter import check_rate_limit

            try:
                is_allowed, message, details = check_rate_limit(user_id, "upload")
                if not is_allowed:
                    log_security_event(
                        event_type="RATE_LIMIT_EXCEEDED",
                        severity="WARNING",
                        user_id=user_id,
                        session_id=session_id,
                        description=f"Rate limit exceeded for uploads: {message}",
                        action_taken="ALLOWED_WITH_WARNING",
                        details={"filename": file.filename, "source_type": source_type, "limits": details},
                    )
                    security_warnings.append(f"⚠️ Rate limit warning: {message}")
            except Exception:
                pass

            if file_size_bytes > MAX_FILE_SIZE_BYTES:
                log_security_event(
                    event_type="LARGE_FILE_UPLOAD",
                    severity="ERROR",
                    user_id=user_id,
                    session_id=session_id,
                    description=f"File exceeds size limit: {file.filename} ({file_size_bytes/1024/1024:.2f}MB)",
                    action_taken="REJECTED",
                    details={
                        "filename": file.filename,
                        "size_mb": file_size_bytes / 1024 / 1024,
                        "limit_mb": MAX_FILE_SIZE_BYTES / 1024 / 1024,
                    },
                )
                raise HTTPException(status_code=413, detail=f"File {file.filename} exceeds maximum size of {MAX_FILE_SIZE_BYTES/1024/1024:.0f}MB")

            if file.filename.endswith((".sql", ".json", ".ddl", ".txt", ".csv")):
                try:
                    content_str = content.decode("utf-8", errors="ignore")
                    is_suspicious, matched_patterns = detect_injection_patterns(content_str)
                    if is_suspicious:
                        pattern_count = len(matched_patterns)
                        log_security_event(
                            event_type="INJECTION_ATTEMPT",
                            severity="WARNING" if pattern_count < 5 else "ERROR",
                            user_id=user_id,
                            session_id=session_id,
                            description=f"Potential prompt injection detected in {file.filename}: {pattern_count} suspicious patterns",
                            action_taken="ALLOWED_WITH_WARNING",
                            matched_patterns=matched_patterns,
                            details={"filename": file.filename, "usecase_id": usecase_id, "source_type": source_type},
                        )
                        security_warnings.append(
                            f"⚠️ {file.filename}: Detected {pattern_count} suspicious pattern(s) - {', '.join(matched_patterns[:3])}{'...' if pattern_count > 3 else ''}"
                        )
                    else:
                        log_security_event(
                            event_type="INPUT_VALIDATED",
                            severity="INFO",
                            user_id=user_id,
                            session_id=session_id,
                            description=f"File upload validated successfully: {file.filename}",
                            action_taken="ALLOWED",
                            details={"filename": file.filename, "size_bytes": file_size_bytes},
                        )
                except Exception:
                    pass

            file_path = f"{session_dir}/{file.filename}"
            success = fops.write_file_bytes(file_path, content)
            if not success:
                raise HTTPException(status_code=500, detail=f"Failed to save file {file.filename}")

            if file.filename.endswith((".sql", ".json", ".ddl")):
                file_size = len(content)
                total_chars += file_size
                file_sizes[file.filename] = file_size
            elif file.filename.endswith(".pbix"):
                file_size = len(content)
                file_sizes[file.filename] = file_size
                total_chars += file_size
            else:
                file_sizes[file.filename] = len(content)

            saved_files.append(file.filename)

        size_warnings: List[str] = []
        if source_type in ["sql_sources", "non_sql_sources"]:
            if total_chars > 150000:
                if source_type == "sql_sources":
                    size_warnings.append(f"INFO: Large file ({total_chars:,} chars) - will use hierarchical extraction (multi-pass processing)")
                else:
                    size_warnings.append("CRITICAL: Files exceed 150K chars - will fail on all models")
            elif total_chars > 96000:
                size_warnings.append("WARNING: Files exceed 96K chars - only Claude Sonnet 4 supported (or hierarchical extraction)")
            elif total_chars > 50000:
                size_warnings.append("CAUTION: Large files - use Llama 70B or Claude Sonnet 4")
            elif total_chars > 12000:
                size_warnings.append("INFO: Medium files - avoid Code LLama Fine Tuned model")

        uploaded_files = [{"name": fn, "size": file_sizes.get(fn, 0)} for fn in saved_files]
        country = get_country_from_request(request)

        session = {
            "session_id": session_id,
            "user_id": user_id,
            "org": "unknown",
            "org_name": "Unknown Organization",
            "user_name": "Unknown User",
            "source_type": source_type,
            "file_count": len(files),
            "files": saved_files,
            "uploaded_files": uploaded_files,
            "file_sizes": file_sizes,
            "total_chars": total_chars,
            "size_warnings": security_warnings + size_warnings,
            "security_warnings": security_warnings,
            "status": "uploaded",
            "created_at": datetime.now().isoformat(),
            "session_dir": session_dir,
            "country": country,
        }

        if usecase_context:
            session["usecase_id"] = usecase_id
            session["customer_id"] = usecase_context["customer_id"]
            session["bu_id"] = usecase_context["bu_id"]
            session["usecase_name"] = usecase_context["usecase_name"]
            session["bu_name"] = usecase_context["bu_name"]
            session["customer_name"] = usecase_context["customer_name"]

        save_session(session_id, session)
        return session

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/extraction-session/{session_id}")
def get_extraction_session(session_id: str, request: Request):
    user_id = get_current_user_id(request)
    session = load_session(session_id, current_user_id=user_id, validate_ownership=True)
    return session


async def _do_extraction_work(session_id: str, models: List[str], model_name: Optional[str], model_url: Optional[str], strategy: str):
    task_id = f"extraction_{session_id}"
    track_background_task_start(task_id, "Extraction")

    try:
        session = load_session(session_id)
        session["status"] = "extracting"
        session["models"] = models
        session["strategy"] = strategy
        save_session(session_id, session)

        extraction_user_id = session.get("user_id", "unknown")
        source_type = session.get("source_type", "sql_sources")

        if source_type == "non_sql_sources":
            from api.json_extractor import ensemble_extraction as extractor
            file_extension = ".json"
        else:
            from api.sql_extractor import ensemble_extraction as extractor
            file_extension = ".sql"

        session_dir = session.get("session_dir", "")
        source_files: Dict[str, str] = {}
        pbix_file_path = None

        if not fops.directory_exists(session_dir):
            error_msg = f"Session directory does not exist: {session_dir}"
            session["status"] = "failed"
            session["error"] = error_msg
            save_session(session_id, session)
            raise HTTPException(status_code=400, detail=error_msg)

        all_files = fops.list_directory(session_dir)
        for file_path in all_files:
            file_name = file_path.split("/")[-1]
            if file_name.endswith(".pbix"):
                pbix_file_path = file_path
                break

        file_read_errors: List[str] = []
        for file_path in all_files:
            file_name = file_path.split("/")[-1]
            if file_name.endswith(file_extension) and not file_name.startswith("."):
                try:
                    content = fops.read_file_content(file_path)
                    source_files[file_name] = content
                except Exception as e:
                    error_detail = str(e)
                    user_friendly_error = file_name
                    if "decode" in error_detail.lower():
                        user_friendly_error += " (file encoding issue - try saving as UTF-8)"
                    else:
                        user_friendly_error += f" ({error_detail[:50]}...)" if len(error_detail) > 50 else f" ({error_detail})"
                    file_read_errors.append(user_friendly_error)

        if not source_files and not pbix_file_path:
            if file_read_errors:
                error_msg = (
                    f"❌ Could not read {len(file_read_errors)} file(s). Please check file format and try again.\n\n"
                    f"Files with errors:\n• " + "\n• ".join(file_read_errors[:5])
                )
            else:
                error_msg = f"No {file_extension} files found in the uploaded files. Please upload valid {file_extension} files and try again."
            session["status"] = "failed"
            session["error"] = error_msg
            save_session(session_id, session)
            raise HTTPException(status_code=400, detail=error_msg)

        total_chars = sum(len(content) for content in source_files.values())

        def get_model_context_limit(model_name: str) -> int:
            name_lower = model_name.lower()
            if "claude" in name_lower:
                return 150000
            if "gpt-5" in name_lower or "gpt 5" in name_lower:
                return 300000
            if "gpt-4" in name_lower or "gpt4" in name_lower:
                return 120000
            if "gemini" in name_lower:
                return 120000
            if "llama" in name_lower or "meta" in name_lower:
                return 96000
            return 96000

        # Power BI (.pbix)
        if pbix_file_path:
            from api.pbix_extractor import extract_pbix_to_json
            report_layout_path = extract_pbix_to_json(pbix_file_path, session_dir)
            if not report_layout_path:
                raise HTTPException(status_code=500, detail="Failed to extract ReportLayout.json from .pbix file")
            report_layout_content = fops.read_file_content(report_layout_path)
            if not report_layout_content:
                raise HTTPException(status_code=500, detail="Failed to read extracted ReportLayout.json")

            from api.pbix_extractor_hierarchical import hierarchical_powerbi_extraction

            if not model_url:
                model_name_to_config_key = {
                    "Llama 3.1 8B Instruct": "LLAMA_8B_ENDPOINT",
                    "Llama 3.3 70B Instruct": "LLAMA_70B_ENDPOINT",
                    "Claude Sonnet 4": "CLAUDE_SONNET_4_ENDPOINT",
                    "GPT 5.2 (Databricks)": "GPT_5_2_ENDPOINT",
                }
                config_key = model_name_to_config_key.get(models[0])
                if config_key:
                    model_url = CONFIG.get(config_key)
            if not model_url:
                raise HTTPException(status_code=500, detail="No model URL available for Power BI extraction")

            api_token = get_databricks_token()

            def update_pbix_progress(percent, message):
                try:
                    progress_data = {"percent": percent, "message": message, "updated_at": datetime.now().isoformat()}
                    with extraction_progress_lock:
                        extraction_progress_cache[session_id] = progress_data
                    session_data = load_session(session_id)
                    if session_data:
                        session_data["extraction_progress"] = progress_data
                        save_session(session_id, session_data)
                except Exception:
                    pass

            extraction_result = await hierarchical_powerbi_extraction(
                json_content=report_layout_content, model_url=model_url, api_token=api_token, progress_callback=update_pbix_progress
            )

            # Security: validate/sanitize extractor output before persisting
            try:
                extraction_result = secure_output(extraction_result, user_id=extraction_user_id, session_id=session_id)
            except HTTPException as he:
                session["status"] = "failed"
                session["error"] = he.detail
                save_session(session_id, session)
                # Lakebase record best-effort (failed)
                if session.get("usecase_id"):
                    try:
                        from api.scripts.lakebase import insert_extraction

                        file_sizes = session.get("file_sizes", {})
                        total_size_mb = sum(file_sizes.values()) / (1024 * 1024) if file_sizes else None
                        relative_input_path = session.get("session_dir", "").replace(VOLUME_BASE_PATH + "/", "")

                        insert_extraction(
                            session_id=session_id,
                            usecase_id=session.get("usecase_id"),
                            bu_id=session.get("bu_id"),
                            customer_id=session.get("customer_id"),
                            source_type="non_sql_sources",
                            status="failed",
                            created_by=session.get("user_id"),
                            file_count=session.get("file_count"),
                            file_size_mb=total_size_mb,
                            model_name=session.get("models", ["unknown"])[0] if session.get("models") else "unknown",
                            strategy=session.get("strategy", "unknown"),
                            input_path=relative_input_path,
                            country=session.get("country", "Unknown"),
                            error_message=str(he.detail),
                            metadata={"failure_type": "security_output_validation"},
                            files=session.get("uploaded_files") or session.get("files"),
                        )
                    except Exception:
                        pass
                track_background_task_end(task_id)
                return

            result = {
                "details": {"nodes": extraction_result.get("nodes", []), "edges": extraction_result.get("edges", [])},
                "confidence": extraction_result.get("confidence", 0.85),
                "metadata": extraction_result.get("metadata", {}),
            }

            session["result"] = result
            session["status"] = "completed"
            session["source_product"] = "Power BI"
            save_session(session_id, session)

            # Save result to file for history/merge
            result_file_str = None
            relative_result_path = None
            try:
                usecase_id = session.get("usecase_id")
                if usecase_id:
                    customer_id = session.get("customer_id")
                    bu_id = session.get("bu_id")
                    if customer_id and bu_id:
                        extract_path_str = f"{VOLUME_BASE_PATH}/customers/{customer_id}/{bu_id}/{usecase_id}/extracts/non_sql_sources"
                        fops.ensure_directory_exists(extract_path_str)
                        result_file_str = f"{extract_path_str}/{session_id}_extraction.json"
                        relative_result_path = f"customers/{customer_id}/{bu_id}/{usecase_id}/extracts/non_sql_sources/{session_id}_extraction.json"
                    else:
                        extract_path_str = get_extraction_path("non_sql_sources")
                        fops.ensure_directory_exists(extract_path_str)
                        result_file_str = f"{extract_path_str}/{session_id}_extraction.json"
                else:
                    extract_path_str = get_extraction_path("non_sql_sources")
                    fops.ensure_directory_exists(extract_path_str)
                    result_file_str = f"{extract_path_str}/{session_id}_extraction.json"

                fops.write_json_file(result_file_str, result)
                session["result_file"] = result_file_str
                save_session(session_id, session)
            except Exception:
                pass

            # Lakebase insert best-effort
            if session.get("usecase_id"):
                try:
                    from api.scripts.lakebase import insert_extraction
                    import dateutil.parser

                    created_at_str = session.get("created_at")
                    processing_time = None
                    if created_at_str:
                        created_at = dateutil.parser.parse(created_at_str)
                        processing_time = (datetime.now() - created_at.replace(tzinfo=None)).total_seconds()

                    file_sizes = session.get("file_sizes", {})
                    total_size_mb = sum(file_sizes.values()) / (1024 * 1024) if file_sizes else None

                    insert_extraction(
                        session_id=session_id,
                        usecase_id=session.get("usecase_id"),
                        bu_id=session.get("bu_id"),
                        customer_id=session.get("customer_id"),
                        source_type="non_sql_sources",
                        status="completed",
                        created_by=session.get("user_id"),
                        file_count=session.get("file_count"),
                        file_size_mb=total_size_mb,
                        node_count=len(extraction_result.get("nodes", [])),
                        edge_count=len(extraction_result.get("edges", [])),
                        confidence=int(extraction_result.get("confidence", 0.85) * 100),
                        source_product="Power BI",
                        model_name=session.get("models", ["unknown"])[0] if session.get("models") else "unknown",
                        strategy=session.get("strategy", "hierarchical"),
                        input_path=session.get("session_dir", "").replace(VOLUME_BASE_PATH + "/", ""),
                        result_file_path=relative_result_path,
                        processing_time_seconds=processing_time,
                        country=session.get("country", "Unknown"),
                        metadata={"file_names": session.get("files", []), "pbix_file": pbix_file_path},
                    )
                    session["lakebase_saved"] = True
                    save_session(session_id, session)
                except Exception:
                    pass

            track_background_task_end(task_id)
            return

        # Hierarchical switch
        should_use_hierarchical = False
        for model in models:
            limit = get_model_context_limit(model)
            if total_chars > limit:
                should_use_hierarchical = True
                break

        extraction_result = None
        if should_use_hierarchical and source_type == "sql_sources":
            from api.sql_extractor_hierarchical import hierarchical_extraction

            if not model_url:
                model_name_to_config_key = {
                    "Llama 3.1 8B Instruct": "LLAMA_8B_ENDPOINT",
                    "Llama 3.3 70B Instruct": "LLAMA_70B_ENDPOINT",
                    "Claude Sonnet 4": "CLAUDE_SONNET_4_ENDPOINT",
                    "GPT 5.2 (Databricks)": "GPT_5_2_ENDPOINT",
                }
                config_key = model_name_to_config_key.get(models[0])
                if config_key:
                    model_url = CONFIG.get(config_key)
            if not model_url:
                raise HTTPException(status_code=500, detail="No model URL available for hierarchical extraction")

            api_token = get_databricks_token()

            def update_progress(percent, total, message):
                try:
                    progress_data = {"percent": percent, "message": message, "updated_at": datetime.now().isoformat()}
                    with extraction_progress_lock:
                        extraction_progress_cache[session_id] = progress_data
                    session_data = load_session(session_id)
                    if session_data:
                        session_data["extraction_progress"] = progress_data
                        save_session(session_id, session_data)
                except Exception:
                    pass

            extraction_result = await hierarchical_extraction(
                source_files=source_files, model_url=model_url, api_token=api_token, max_chunk_size=15000, overlap=500, progress_callback=update_progress
            )
        elif should_use_hierarchical:
            limit = get_model_context_limit(models[0])
            error_msg = (
                f"❌ FILES TOO LARGE FOR {models[0]}\n\n"
                f"Your JSON files total {total_chars:,} characters, but {models[0]} can only handle {limit:,} characters.\n\n"
                f"Note: Hierarchical extraction is currently only available for SQL sources."
            )
            session["status"] = "failed"
            session["error"] = error_msg
            save_session(session_id, session)
            raise HTTPException(status_code=400, detail=error_msg)

        model_endpoints: Dict[str, str] = {}
        if model_url:
            model_endpoints[model_name] = model_url
        else:
            model_name_to_config_key = {
                "Llama 3.1 8B Instruct": "LLAMA_8B_ENDPOINT",
                "Llama 3.3 70B Instruct": "LLAMA_70B_ENDPOINT",
                "Claude Sonnet 4": "CLAUDE_SONNET_4_ENDPOINT",
                "Code LLama Fine Tuned": "CODELLAMA_7B_SQL_EXTRACTION_ENDPOINT",
                "GPT 5.2 (Databricks)": "GPT_5_2_ENDPOINT",
            }
            for model in models:
                config_key = model_name_to_config_key.get(model)
                if config_key:
                    endpoint_url = CONFIG.get(config_key)
                    if endpoint_url:
                        model_endpoints[model] = endpoint_url

        if not model_endpoints:
            raise HTTPException(status_code=500, detail=f"No model endpoints configured. Selected models: {models}")

        api_token = get_databricks_token()
        if not api_token:
            raise HTTPException(status_code=500, detail="No API token configured. Authentication failed.")

        if extraction_result is None:
            try:
                extraction_result = await extractor(model_endpoints, source_files, api_token, strategy)
            except Exception as e:
                # Automatic fallback: non-hierarchical path can hit output max_tokens limits.
                # If that happens for SQL sources, retry using hierarchical multi-pass extraction.
                error_str = str(e).lower()
                is_token_limit = ("token limit" in error_str) or ("max_tokens" in error_str) or ("finish reason" in error_str) or ("finish_reason" in error_str) or ("length" in error_str)
                if is_token_limit and source_type == "sql_sources":
                    from api.sql_extractor_hierarchical import hierarchical_extraction

                    # Pick a single endpoint for hierarchical retry
                    hierarchical_model_url = model_url
                    if not hierarchical_model_url:
                        hierarchical_model_url = model_endpoints.get(models[0]) if models else None
                    if not hierarchical_model_url and model_endpoints:
                        hierarchical_model_url = next(iter(model_endpoints.values()))
                    if not hierarchical_model_url:
                        raise HTTPException(status_code=500, detail="No model URL available for hierarchical fallback") from e

                    session["strategy"] = "hierarchical_fallback"
                    session["status"] = "processing"
                    session["warning"] = "Non-hierarchical extraction hit output token limit; retried with hierarchical extraction."
                    save_session(session_id, session)

                    def update_progress(percent, total, message):
                        try:
                            progress_data = {"percent": percent, "message": message, "updated_at": datetime.now().isoformat()}
                            with extraction_progress_lock:
                                extraction_progress_cache[session_id] = progress_data
                            session_data = load_session(session_id)
                            if session_data:
                                session_data["extraction_progress"] = progress_data
                                save_session(session_id, session_data)
                        except Exception:
                            pass

                    extraction_result = await hierarchical_extraction(
                        source_files=source_files,
                        model_url=hierarchical_model_url,
                        api_token=api_token,
                        max_chunk_size=15000,
                        overlap=500,
                        progress_callback=update_progress,
                    )
                else:
                    raise

        # Security: validate/sanitize extractor output before enrichment/persistence
        try:
            extraction_result = secure_output(extraction_result, user_id=extraction_user_id, session_id=session_id)
        except HTTPException as he:
            session["status"] = "failed"
            session["error"] = he.detail
            save_session(session_id, session)
            # Lakebase record best-effort (failed)
            if session.get("usecase_id"):
                try:
                    from api.scripts.lakebase import insert_extraction

                    file_sizes = session.get("file_sizes", {})
                    total_size_mb = sum(file_sizes.values()) / (1024 * 1024) if file_sizes else None
                    relative_input_path = session.get("session_dir", "").replace(VOLUME_BASE_PATH + "/", "")

                    insert_extraction(
                        session_id=session_id,
                        usecase_id=session.get("usecase_id"),
                        bu_id=session.get("bu_id"),
                        customer_id=session.get("customer_id"),
                        source_type=session.get("source_type"),
                        status="failed",
                        created_by=session.get("user_id"),
                        file_count=session.get("file_count"),
                        file_size_mb=total_size_mb,
                        model_name=session.get("models", ["unknown"])[0] if session.get("models") else "unknown",
                        strategy=session.get("strategy", "unknown"),
                        input_path=relative_input_path,
                        country=session.get("country", "Unknown"),
                        error_message=str(he.detail),
                        metadata={"failure_type": "security_output_validation"},
                        files=session.get("uploaded_files") or session.get("files"),
                    )
                except Exception:
                    pass
            track_background_task_end(task_id)
            return

        # Enrich metadata
        from api.metadata_extractor import enrich_nodes_with_metadata, enrich_powerbi_nodes_with_metadata

        original_nodes = extraction_result.get("nodes", [])
        if source_type == "non_sql_sources":
            enriched_nodes = enrich_powerbi_nodes_with_metadata(original_nodes, source_files)
        else:
            enriched_nodes = enrich_nodes_with_metadata(original_nodes, source_files)
        extraction_result["nodes"] = enriched_nodes

        # Source product detection
        source_product = "Unknown"
        expected_objects = None
        if source_type == "non_sql_sources":
            source_product = "Power BI"
        else:
            from api.sql_extractor import detect_database_type, extract_expected_objects

            first_file_content = list(source_files.values())[0] if source_files else ""
            source_product = detect_database_type(first_file_content)
            try:
                expected_objects = extract_expected_objects(source_files)
            except Exception:
                expected_objects = None

        model_confidence = extraction_result.get("confidence", 0)
        overall_confidence = round(model_confidence * 100) if model_confidence <= 1.0 else round(model_confidence)

        result = {
            "session_id": session_id,
            "user_id": session.get("user_id", "unknown"),
            "status": "completed",
            "nodes": len(extraction_result.get("nodes", [])),
            "edges": len(extraction_result.get("edges", [])),
            "confidence": overall_confidence,
            "duration": 3.5,
            "source_product": source_product,
            "source_type": source_type,
            "expected_objects": expected_objects,
            "details": extraction_result,
            "files": session.get("files", []),
            "timestamp": session.get("created_at", datetime.now().isoformat()),
        }

        # Save to file
        result_file_str = None
        try:
            usecase_id = session.get("usecase_id")
            if usecase_id:
                customer_id = session.get("customer_id")
                bu_id = session.get("bu_id")
                if customer_id and bu_id:
                    extract_path_str = f"{VOLUME_BASE_PATH}/customers/{customer_id}/{bu_id}/{usecase_id}/extracts/{source_type}"
                    fops.ensure_directory_exists(extract_path_str)
                    result_file_str = f"{extract_path_str}/{session_id}_extraction.json"
                else:
                    extract_path_str = get_extraction_path(source_type)
                    fops.ensure_directory_exists(extract_path_str)
                    result_file_str = f"{extract_path_str}/{session_id}_extraction.json"
            else:
                extract_path_str = get_extraction_path(source_type)
                fops.ensure_directory_exists(extract_path_str)
                result_file_str = f"{extract_path_str}/{session_id}_extraction.json"
            fops.write_json_file(result_file_str, result)
            result = fops.read_json_file(result_file_str)
        except Exception:
            pass

        session["status"] = "completed"
        session["result"] = result
        session["source_product"] = source_product
        session["result_file"] = result_file_str
        save_session(session_id, session)

        # Lakebase record best-effort
        if session.get("usecase_id"):
            try:
                from api.scripts.lakebase import insert_extraction
                import dateutil.parser

                relative_result_path = result_file_str.replace(VOLUME_BASE_PATH + "/", "") if result_file_str else None
                relative_input_path = session.get("session_dir", "").replace(VOLUME_BASE_PATH + "/", "")
                created_at_str = session.get("created_at")
                processing_time = None
                if created_at_str:
                    created_at = dateutil.parser.parse(created_at_str)
                    processing_time = (datetime.now() - created_at.replace(tzinfo=None)).total_seconds()
                file_sizes = session.get("file_sizes", {})
                total_size_mb = sum(file_sizes.values()) / (1024 * 1024) if file_sizes else None

                insert_extraction(
                    session_id=session_id,
                    usecase_id=session.get("usecase_id"),
                    bu_id=session.get("bu_id"),
                    customer_id=session.get("customer_id"),
                    source_type=session.get("source_type"),
                    status="completed",
                    created_by=session.get("user_id"),
                    file_count=session.get("file_count"),
                    file_size_mb=total_size_mb,
                    node_count=len(extraction_result.get("nodes", [])),
                    edge_count=len(extraction_result.get("edges", [])),
                    confidence=overall_confidence,
                    source_product=source_product,
                    model_name=session.get("models", ["unknown"])[0] if session.get("models") else "unknown",
                    strategy=session.get("strategy", "unknown"),
                    input_path=relative_input_path,
                    result_file_path=relative_result_path,
                    processing_time_seconds=processing_time,
                    country=session.get("country", "Unknown"),
                    metadata={"file_names": session.get("files", []), "total_chars": session.get("total_chars"), "size_warnings": session.get("size_warnings", [])},
                )
                session["lakebase_saved"] = True
                save_session(session_id, session)
            except Exception:
                pass

        track_background_task_end(task_id)
    except Exception as e:
        import traceback

        error_msg = f"{type(e).__name__}: {str(e)}"
        traceback_str = traceback.format_exc()
        try:
            session = load_session(session_id)
            session["status"] = "failed"
            session["error"] = error_msg
            session["traceback"] = traceback_str
            save_session(session_id, session)
        except Exception:
            pass
        track_background_task_end(task_id)


@router.post("/api/extract-dependencies")
async def extract_dependencies(
    background_tasks: BackgroundTasks,
    request: Request,
    session_id: str = Form(...),
    models: List[str] = Form(None),
    model_name: str = Form(None),
    model_url: str = Form(None),
    strategy: str = Form(default="ensemble"),
):
    user_id = get_current_user_id(request)

    if model_name and model_url:
        models = [model_name]
    elif not models:
        raise HTTPException(status_code=400, detail="Either 'models' or 'model_name' + 'model_url' must be provided")

    session = load_session(session_id, current_user_id=user_id, validate_ownership=True)
    if "country" not in session or session["country"] == "Unknown":
        session["country"] = get_country_from_request(request)

    source_type = session.get("source_type", "sql_sources")

    # Security: rate limit & audit extraction start (applies to all extraction types)
    try:
        secure_extraction(
            user_id=user_id,
            session_id=session_id,
            model_name=model_name or (models[0] if models else None),
            source_type=source_type,
        )
    except HTTPException as he:
        # Record failure on the session; Lakebase persistence is best-effort.
        try:
            session["status"] = "failed"
            session["error"] = he.detail
            save_session(session_id, session)
        except Exception:
            pass

        if session.get("usecase_id"):
            try:
                from api.scripts.lakebase import insert_extraction

                insert_extraction(
                    session_id=session_id,
                    usecase_id=session.get("usecase_id"),
                    bu_id=session.get("bu_id"),
                    customer_id=session.get("customer_id"),
                    source_type=source_type,
                    status="failed",
                    created_by=session.get("user_id"),
                    file_count=session.get("file_count"),
                    file_size_mb=(sum(session.get("file_sizes", {}).values()) / (1024 * 1024)) if session.get("file_sizes") else None,
                    model_name=(model_name or (models[0] if models else None)),
                    strategy=strategy,
                    input_path=session.get("session_dir", "").replace(VOLUME_BASE_PATH + "/", ""),
                    country=session.get("country", "Unknown"),
                    error_message=str(he.detail),
                    metadata={"failure_type": "rate_limit_or_security_gate"},
                    files=session.get("uploaded_files") or session.get("files"),
                )
            except Exception:
                pass

        raise

    # API-level input preflight (captures endpoint-related failures for JSON and Databricks connect flows)
    try:
        if source_type == "databricks_catalog":
            connection = session.get("connection_details") or {}
            required = ["server_hostname", "http_path", "workspace_url", "catalog", "schema"]
            missing = [k for k in required if not connection.get(k)]
            if missing:
                raise HTTPException(status_code=400, detail=f"Missing Databricks connection fields: {', '.join(missing)}")

        if source_type == "non_sql_sources":
            session_dir = session.get("session_dir") or ""
            if not session_dir or not fops.directory_exists(session_dir):
                raise HTTPException(status_code=400, detail="Session directory not found for JSON extraction")

            try:
                files = fops.list_directory(session_dir)
            except Exception:
                files = []

            has_json = any(p.lower().endswith(".json") for p in files)
            has_pbix = any(p.lower().endswith(".pbix") for p in files)
            if not (has_json or has_pbix):
                raise HTTPException(status_code=400, detail="No .json or .pbix files found for non-SQL extraction")
    except HTTPException as he:
        # Persist as an endpoint/input failure (not a worker/runtime failure)
        try:
            session["status"] = "failed"
            session["error"] = he.detail
            save_session(session_id, session)
        except Exception:
            pass

        if session.get("usecase_id"):
            try:
                from api.scripts.lakebase import insert_extraction

                insert_extraction(
                    session_id=session_id,
                    usecase_id=session.get("usecase_id"),
                    bu_id=session.get("bu_id"),
                    customer_id=session.get("customer_id"),
                    source_type=source_type,
                    status="failed",
                    created_by=session.get("user_id"),
                    file_count=session.get("file_count"),
                    file_size_mb=(sum(session.get("file_sizes", {}).values()) / (1024 * 1024)) if session.get("file_sizes") else None,
                    model_name=(model_name or (models[0] if models else None)),
                    strategy=strategy,
                    input_path=session.get("session_dir", "").replace(VOLUME_BASE_PATH + "/", ""),
                    country=session.get("country", "Unknown"),
                    error_message=str(he.detail),
                    metadata={"failure_type": "api_input_validation"},
                    files=session.get("uploaded_files") or session.get("files"),
                )
            except Exception:
                pass
        raise

    session["status"] = "processing"
    session["models"] = models
    session["strategy"] = strategy
    save_session(session_id, session)

    # Databricks catalog extraction uses separate background worker
    if source_type == "databricks_catalog":
        # Local: use PAT stored in memory only. Apps: use OAuth (no token required).
        access_token = "" if fops.IS_DATABRICKS_APP else (get_session_secret(session_id, "access_token", "") or "")
        background_tasks.add_task(
            _do_databricks_extraction,
            session_id=session_id,
            model_name=model_name or "gpt-4o",
            model_url=model_url or "",
            access_token=access_token,
            country=session.get("country", "Unknown"),
        )
        return {"session_id": session_id, "status": "processing", "message": "Databricks extraction started. Poll /api/extraction-session/{session_id} for status."}

    background_tasks.add_task(_do_extraction_work, session_id=session_id, models=models, model_name=model_name, model_url=model_url, strategy=strategy)
    return {"session_id": session_id, "status": "processing", "message": "Extraction started. Poll /api/extraction-session/{session_id} for status."}


@router.post("/api/extract-from-images")
async def extract_from_images(
    background_tasks: BackgroundTasks,
    request: Request,
    session_id: str = Form(...),
    model_name: str = Form(default="claude-3-5-sonnet"),
    model_url: str = Form(None),
):
    user_id = get_current_user_id(request)
    session = load_session(session_id, current_user_id=user_id, validate_ownership=True)

    if "country" not in session or session["country"] == "Unknown":
        session["country"] = get_country_from_request(request)

    session["status"] = "processing"
    session["models"] = [model_name]
    session["strategy"] = "vision"
    save_session(session_id, session)

    # Security: rate limit & audit extraction start
    try:
        secure_extraction(user_id=user_id, session_id=session_id, model_name=model_name, source_type=session.get("source_type", "image_sources"))
    except HTTPException as he:
        try:
            session["status"] = "failed"
            session["error"] = he.detail
            save_session(session_id, session)
        except Exception:
            pass

        if session.get("usecase_id"):
            try:
                from api.scripts.lakebase import insert_extraction

                insert_extraction(
                    session_id=session_id,
                    usecase_id=session.get("usecase_id"),
                    bu_id=session.get("bu_id"),
                    customer_id=session.get("customer_id"),
                    source_type="image_sources",
                    status="failed",
                    created_by=session.get("user_id"),
                    file_count=session.get("file_count"),
                    file_size_mb=(sum(session.get("file_sizes", {}).values()) / (1024 * 1024)) if session.get("file_sizes") else None,
                    model_name=model_name,
                    strategy="vision",
                    input_path=session.get("session_dir", "").replace(VOLUME_BASE_PATH + "/", ""),
                    country=session.get("country", "Unknown"),
                    error_message=str(he.detail),
                    metadata={"failure_type": "rate_limit_or_security_gate"},
                    files=session.get("uploaded_files") or session.get("files"),
                )
            except Exception:
                pass

        raise

    background_tasks.add_task(_do_vision_extraction_work, session_id=session_id, model_name=model_name, model_url=model_url)
    return {"session_id": session_id, "status": "processing", "message": "Vision extraction started. Poll /api/extraction-session/{session_id} for status."}


async def _do_vision_extraction_work(session_id: str, model_name: str, model_url: Optional[str]):
    task_id = f"extraction_{session_id}"
    track_background_task_start(task_id, "Vision Extraction")

    def _update_progress(percent: int, message: str):
        try:
            progress_data = {"percent": percent, "message": message, "updated_at": datetime.now().isoformat()}
            with extraction_progress_lock:
                extraction_progress_cache[session_id] = progress_data
            s = load_session(session_id)
            if s:
                s["extraction_progress"] = progress_data
                save_session(session_id, s)
        except Exception:
            pass

    try:
        session = load_session(session_id)
        session["status"] = "extracting"
        save_session(session_id, session)

        _update_progress(10, "Loading images...")
        uploaded_filenames = session.get("files", [])
        if not uploaded_filenames:
            raise HTTPException(status_code=400, detail="No files in session")

        session_dir = session.get("session_dir", "")
        if not fops.directory_exists(session_dir):
            raise HTTPException(status_code=500, detail="Session directory not found")

        image_extensions = [".png", ".jpg", ".jpeg", ".pdf"]
        image_filenames = [f for f in uploaded_filenames if any(f.lower().endswith(ext) for ext in image_extensions)]
        if not image_filenames:
            raise HTTPException(status_code=400, detail="No image files found in session")

        image_files: Dict[str, bytes] = {}
        for img_filename in image_filenames:
            file_path = f"{session_dir}/{img_filename}"
            try:
                if fops.IS_DATABRICKS_APP and file_path.startswith("/Volumes/"):
                    from databricks.sdk.core import Config
                    cfg = Config()
                    headers = cfg.authenticate()
                    url = f"{cfg.host}/api/2.0/fs/files{file_path}"
                    resp = requests.get(url, headers=headers, timeout=300)
                    resp.raise_for_status()
                    image_files[img_filename] = resp.content
                else:
                    image_files[img_filename] = fops.read_file_bytes(file_path)
            except Exception:
                pass

            if image_files:
                _update_progress(15, f"Loaded {len(image_files)}/{len(image_filenames)} image(s)")

        if not image_files:
            raise HTTPException(status_code=400, detail="Could not read image files")

        _update_progress(35, "Calling Vision model...")

        databricks_host = CONFIG.get("DATABRICKS_HOST", "")
        databricks_token = get_databricks_token()
        if databricks_host and databricks_token:
            vision_endpoint = (
                f"{databricks_host.rstrip('/')}/serving-endpoints"
                if "/serving-endpoints" not in databricks_host
                else databricks_host
            )
            api_token = databricks_token
        else:
            anthropic_api_key = CONFIG.get("ANTHROPIC_API_KEY")
            if anthropic_api_key:
                vision_endpoint = "anthropic_direct"
                api_token = anthropic_api_key
            else:
                raise HTTPException(status_code=500, detail="No vision endpoint configured.")

        from api.vision_extractor import call_model_endpoint_vision

        extraction_result = await call_model_endpoint_vision(
            endpoint_url=vision_endpoint,
            image_files=image_files,
            api_token=api_token,
            max_tokens=16000,
            temperature=0.1,
            model_name=model_name,
        )

        # Security: validate/sanitize model output before persisting
        try:
            extraction_result = secure_output(extraction_result, user_id=session.get("user_id", "unknown"), session_id=session_id)
        except HTTPException as he:
            session["status"] = "failed"
            session["error"] = he.detail
            save_session(session_id, session)
            # Lakebase record best-effort (failed)
            if session.get("usecase_id"):
                try:
                    from api.scripts.lakebase import insert_extraction

                    file_sizes = session.get("file_sizes", {})
                    total_size_mb = sum(file_sizes.values()) / (1024 * 1024) if file_sizes else None
                    relative_input_path = session.get("session_dir", "").replace(VOLUME_BASE_PATH + "/", "")

                    insert_extraction(
                        session_id=session_id,
                        usecase_id=session.get("usecase_id"),
                        bu_id=session.get("bu_id"),
                        customer_id=session.get("customer_id"),
                        source_type="image_sources",
                        status="failed",
                        created_by=session.get("user_id"),
                        file_count=session.get("file_count"),
                        file_size_mb=total_size_mb,
                        model_name=model_name,
                        strategy="vision",
                        input_path=relative_input_path,
                        country=session.get("country", "Unknown"),
                        error_message=str(he.detail),
                        metadata={"failure_type": "security_output_validation"},
                        files=session.get("uploaded_files") or session.get("files"),
                    )
                except Exception:
                    pass
            _update_progress(100, "Failed (security validation)")
            track_background_task_end(task_id)
            return

        _update_progress(70, "Processing results...")
        all_nodes = extraction_result.get("nodes", [])
        all_edges = extraction_result.get("edges", [])

        metadata = extraction_result.get("metadata", {})
        individual_meta = metadata.get("individual_metadata", [])
        if individual_meta:
            confidences = [m.get("confidence_score") for m in individual_meta if "confidence_score" in m]
            overall_confidence = round((sum(confidences) / len(confidences)) * 100) if confidences else 50
        else:
            overall_confidence = 50

        result = {
            "session_id": session_id,
            "user_id": session.get("user_id"),
            "status": "completed",
            "nodes": len(all_nodes),
            "edges": len(all_edges),
            "confidence": overall_confidence,
            "duration": 0.0,
            "source_product": "Vision AI Extraction",
            "source_type": "image_sources",
            "expected_objects": len(all_nodes),
            "details": extraction_result,
            "files": session.get("files", []),
            "timestamp": session.get("created_at", datetime.now().isoformat()),
        }

        _update_progress(85, "Saving results...")
        result_file_str = None
        try:
            usecase_id = session.get("usecase_id")
            if usecase_id:
                customer_id = session.get("customer_id")
                bu_id = session.get("bu_id")
                if customer_id and bu_id:
                    extract_path_str = f"{VOLUME_BASE_PATH}/customers/{customer_id}/{bu_id}/{usecase_id}/extracts/image_sources"
                    fops.ensure_directory_exists(extract_path_str)
                    result_file_str = f"{extract_path_str}/{session_id}_extraction.json"
                else:
                    extract_path_str = get_extraction_path("image_sources")
                    fops.ensure_directory_exists(extract_path_str)
                    result_file_str = f"{extract_path_str}/{session_id}_extraction.json"
            else:
                extract_path_str = get_extraction_path("image_sources")
                fops.ensure_directory_exists(extract_path_str)
                result_file_str = f"{extract_path_str}/{session_id}_extraction.json"

            fops.write_json_file(result_file_str, result)
        except Exception:
            pass

        session = load_session(session_id)
        session["status"] = "completed"
        session["result"] = result
        session["source_product"] = "Vision AI Extraction"
        if result_file_str:
            session["result_file"] = result_file_str
        save_session(session_id, session)

        # Lakebase record best-effort
        if session.get("usecase_id") and result_file_str:
            try:
                from api.scripts.lakebase import insert_extraction
                import dateutil.parser

                relative_result_path = result_file_str.replace(VOLUME_BASE_PATH + "/", "")
                relative_input_path = session.get("session_dir", "").replace(VOLUME_BASE_PATH + "/", "")
                created_at_str = session.get("created_at")
                processing_time = None
                if created_at_str:
                    created_at = dateutil.parser.parse(created_at_str)
                    processing_time = (datetime.now() - created_at.replace(tzinfo=None)).total_seconds()

                file_sizes = session.get("file_sizes", {})
                total_size_mb = sum(file_sizes.values()) / (1024 * 1024) if file_sizes else None

                insert_extraction(
                    session_id=session_id,
                    usecase_id=session.get("usecase_id"),
                    bu_id=session.get("bu_id"),
                    customer_id=session.get("customer_id"),
                    source_type="image_sources",
                    status="completed",
                    created_by=session.get("user_id"),
                    file_count=session.get("file_count"),
                    file_size_mb=total_size_mb,
                    node_count=len(all_nodes),
                    edge_count=len(all_edges),
                    confidence=overall_confidence,
                    source_product="Vision AI Extraction",
                    model_name=model_name,
                    strategy="vision",
                    input_path=relative_input_path,
                    result_file_path=relative_result_path,
                    processing_time_seconds=processing_time,
                    country=session.get("country", "Unknown"),
                    metadata={"file_names": session.get("files", []), "confidence": overall_confidence},
                )
                session["lakebase_saved"] = True
                save_session(session_id, session)
            except Exception:
                pass

        _update_progress(100, "Completed")
        track_background_task_end(task_id)
    except Exception as e:
        import traceback

        error_msg = f"{type(e).__name__}: {str(e)}"
        traceback_str = traceback.format_exc()
        try:
            session = load_session(session_id)
            session["status"] = "failed"
            session["error"] = error_msg
            session["traceback"] = traceback_str
            save_session(session_id, session)
            _update_progress(100, "Failed")
        except Exception:
            pass
        track_background_task_end(task_id)


@router.post("/api/merge-extractions")
def merge_extractions(
    request: Request,
    session_id_1: str = Form(...),
    source_type_1: str = Form(...),
    session_id_2: str = Form(...),
    source_type_2: str = Form(...),
    usecase_id: str = Form(None),
):
    # Lifted from legacy logic with minimal changes.
    user_id = get_current_user_id(request)
    try:
        from api.scripts.lakebase import get_lakebase_connection

        usecase_context = None
        result_file_path_1 = None
        result_file_path_2 = None
        try:
            conn = get_lakebase_connection()
            cursor = conn.cursor()
            cursor.execute(
                """
                SELECT e.usecase_id, e.created_by,
                       u.usecase_name, b.bu_id, b.bu_name,
                       c.customer_id, c.customer_name, e.result_file_path
                FROM extractions e
                JOIN usecases u ON e.usecase_id = u.usecase_id
                JOIN business_units b ON u.bu_id = b.bu_id
                JOIN customers c ON b.customer_id = c.customer_id
                WHERE e.session_id = %s
            """,
                (session_id_1,),
            )
            row1 = cursor.fetchone()
            if not row1:
                raise HTTPException(404, f"Extraction 1 not found in Lakebase: {session_id_1}")
            if row1[1] != user_id:
                raise HTTPException(403, "Access denied: Extraction 1 belongs to another user")
            result_file_path_1 = row1[7]

            cursor.execute("SELECT e.usecase_id, e.created_by, e.result_file_path FROM extractions e WHERE e.session_id = %s", (session_id_2,))
            row2 = cursor.fetchone()
            if not row2:
                raise HTTPException(404, f"Extraction 2 not found in Lakebase: {session_id_2}")
            if row2[1] != user_id:
                raise HTTPException(403, "Access denied: Extraction 2 belongs to another user")
            result_file_path_2 = row2[2]

            if row1[0] != row2[0]:
                raise HTTPException(400, f"Cannot merge extractions from different use cases. Extraction 1 is from usecase {row1[0]}, Extraction 2 is from usecase {row2[0]}")

            usecase_context = {
                "usecase_id": row1[0],
                "usecase_name": row1[2],
                "bu_id": row1[3],
                "bu_name": row1[4],
                "customer_id": row1[5],
                "customer_name": row1[6],
            }
            conn.close()
        except HTTPException:
            raise
        except Exception:
            usecase_context = None

        if usecase_context and result_file_path_1:
            extract_file_1 = f"{VOLUME_BASE_PATH}/{result_file_path_1}"
        else:
            extract_path_1_str = get_extraction_path(source_type_1)
            extract_file_1 = f"{extract_path_1_str}/{session_id_1}_extraction.json"
        if not fops.file_exists(extract_file_1):
            raise HTTPException(status_code=404, detail=f"Extraction 1 not found: {session_id_1} ({source_type_1}) at path: {extract_file_1}")
        result_1 = fops.read_json_file(extract_file_1)

        if usecase_context and result_file_path_2:
            extract_file_2 = f"{VOLUME_BASE_PATH}/{result_file_path_2}"
        else:
            extract_path_2_str = get_extraction_path(source_type_2)
            extract_file_2 = f"{extract_path_2_str}/{session_id_2}_extraction.json"
        if not fops.file_exists(extract_file_2):
            raise HTTPException(status_code=404, detail=f"Extraction 2 not found: {session_id_2} ({source_type_2}) at path: {extract_file_2}")
        result_2 = fops.read_json_file(extract_file_2)

        nodes_1 = result_1.get("details", {}).get("nodes", [])
        edges_1 = result_1.get("details", {}).get("edges", [])
        nodes_2 = result_2.get("details", {}).get("nodes", [])
        edges_2 = result_2.get("details", {}).get("edges", [])

        merged_nodes = []
        node_ids = set()
        node_id_map = {}

        def _norm(node_id):
            return str(node_id).lower().strip() if node_id else ""

        for node in nodes_1:
            node_copy = node.copy()
            node_copy["extraction_source"] = source_type_1
            node_id_original = node_copy.get("id", node_copy.get("name", ""))
            node_id_normalized = _norm(node_id_original)
            if not node_id_normalized:
                continue
            if node_id_normalized not in node_ids:
                merged_nodes.append(node_copy)
                node_ids.add(node_id_normalized)
                node_id_map[node_id_normalized] = node_id_original

        for node in nodes_2:
            node_copy = node.copy()
            node_copy["extraction_source"] = source_type_2
            node_id_original = node_copy.get("id", node_copy.get("name", ""))
            node_id_normalized = _norm(node_id_original)
            if not node_id_normalized:
                continue
            if node_id_normalized not in node_ids:
                merged_nodes.append(node_copy)
                node_ids.add(node_id_normalized)
                node_id_map[node_id_normalized] = node_id_original

        merged_edges = []
        edge_signatures = set()

        def _edge_sig(edge):
            return f"{_norm(edge.get('from'))}→{_norm(edge.get('to'))}→{str(edge.get('type', 'unknown')).lower().strip()}"

        for edge in edges_1:
            edge_copy = edge.copy()
            edge_copy["extraction_source"] = source_type_1
            if not edge_copy.get("from") or not edge_copy.get("to"):
                continue
            sig = _edge_sig(edge_copy)
            if sig not in edge_signatures:
                merged_edges.append(edge_copy)
                edge_signatures.add(sig)

        for edge in edges_2:
            edge_copy = edge.copy()
            edge_copy["extraction_source"] = source_type_2
            if not edge_copy.get("from") or not edge_copy.get("to"):
                continue
            sig = _edge_sig(edge_copy)
            if sig not in edge_signatures:
                merged_edges.append(edge_copy)
                edge_signatures.add(sig)

        confidence_1 = result_1.get("confidence", 0)
        confidence_2 = result_2.get("confidence", 0)
        weight_1 = len(nodes_1) + len(edges_1)
        weight_2 = len(nodes_2) + len(edges_2)
        total_weight = weight_1 + weight_2
        combined_confidence = int((confidence_1 * weight_1 + confidence_2 * weight_2) / total_weight) if total_weight > 0 else int((confidence_1 + confidence_2) / 2)

        merged_session_id = f"merged_{session_id_1[-10:]}_{session_id_2[-10:]}"
        merged_files = result_1.get("files", []) + result_2.get("files", [])

        merged_result = {
            "session_id": merged_session_id,
            "user_id": user_id,
            "status": "completed",
            "nodes": len(merged_nodes),
            "edges": len(merged_edges),
            "confidence": combined_confidence,
            "duration": result_1.get("duration", 0) + result_2.get("duration", 0),
            "source_product": f"Merged ({source_type_1} + {source_type_2})",
            "source_type": "merged",
            "source_1_session_id": session_id_1,
            "source_1_type": source_type_1,
            "source_2_session_id": session_id_2,
            "source_2_type": source_type_2,
            "files": merged_files,
            "timestamp": datetime.now().isoformat(),
            "details": {"nodes": merged_nodes, "edges": merged_edges, "metadata": {"source_1": result_1.get("source_product", source_type_1), "source_2": result_2.get("source_product", source_type_2), "confidence_1": confidence_1, "confidence_2": confidence_2}},
        }

        # Security: validate/sanitize merged output before persisting
        try:
            sanitized = secure_output({"nodes": merged_nodes, "edges": merged_edges}, user_id=user_id, session_id=merged_session_id)
            merged_result["details"]["nodes"] = sanitized.get("nodes", [])
            merged_result["details"]["edges"] = sanitized.get("edges", [])
            merged_result["nodes"] = len(merged_result["details"]["nodes"])
            merged_result["edges"] = len(merged_result["details"]["edges"])
        except HTTPException as he:
            raise HTTPException(status_code=500, detail={"error": "Merged output validation failed", "details": he.detail})

        if usecase_context:
            customer_id = usecase_context["customer_id"]
            bu_id = usecase_context["bu_id"]
            usecase_id_val = usecase_context["usecase_id"]
            extract_path_str = f"{VOLUME_BASE_PATH}/customers/{customer_id}/{bu_id}/{usecase_id_val}/extracts/merged"
            if not fops.ensure_directory_exists(extract_path_str):
                raise HTTPException(500, f"Failed to create merged extraction directory: {extract_path_str}")
            merged_extract_file = f"{extract_path_str}/{merged_session_id}_extraction.json"
            relative_result_path = f"customers/{customer_id}/{bu_id}/{usecase_id_val}/extracts/merged/{merged_session_id}_extraction.json"
        else:
            extract_path_str = get_extraction_path("sql_sources")
            merged_extract_file = f"{extract_path_str}/{merged_session_id}_extraction.json"
            relative_result_path = f"extracts/sql_sources/{merged_session_id}_extraction.json"

        fops.write_json_file(merged_extract_file, merged_result)
        if not fops.file_exists(merged_extract_file):
            raise HTTPException(500, f"Failed to save merged extraction JSON to: {merged_extract_file}")

        if usecase_context:
            try:
                from api.scripts.lakebase import insert_extraction

                country = get_country_from_request(request)
                success = insert_extraction(
                    session_id=merged_session_id,
                    usecase_id=usecase_context["usecase_id"],
                    bu_id=usecase_context["bu_id"],
                    customer_id=usecase_context["customer_id"],
                    source_type="merged",
                    status="completed",
                    created_by=user_id,
                    file_count=len(merged_files),
                    file_size_mb=None,
                    node_count=len(merged_nodes),
                    edge_count=len(merged_edges),
                    confidence=round((confidence_1 + confidence_2) / 2),
                    source_product=f"Merged ({source_type_1} + {source_type_2})",
                    model_name=None,
                    strategy="merge",
                    input_path=None,
                    result_file_path=relative_result_path,
                    processing_time_seconds=merged_result.get("duration", 0),
                    country=country,
                    metadata={"source_1_session_id": session_id_1, "source_1_type": source_type_1, "source_2_session_id": session_id_2, "source_2_type": source_type_2, "merge_timestamp": datetime.now().isoformat(), "confidence_1": confidence_1, "confidence_2": confidence_2},
                )
                if not success:
                    raise HTTPException(500, "Failed to save merged extraction to Lakebase")
            except HTTPException:
                raise
            except Exception as e:
                raise HTTPException(500, f"Lakebase error: {str(e)}")

        merged_session_data = {"session_id": merged_session_id, "user_id": user_id, "status": "completed", "result": merged_result, "result_file": merged_extract_file, "created_at": datetime.now().isoformat(), "source_type": "merged", "lakebase_saved": True}
        save_session(merged_session_id, merged_session_data)

        response_data = merged_result.copy()
        if usecase_context:
            response_data["usecase_context"] = usecase_context
        return response_data
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Merge failed: {type(e).__name__}: {str(e)}")


@router.get("/api/extraction-history")
def get_extraction_history(request: Request):
    current_user_id = get_current_user_id(request)
    all_jobs = []
    try:
        for source_type in ["sql_sources", "non_sql_sources", "image_sources"]:
            extract_path_str = get_extraction_path(source_type)
            if fops.directory_exists(extract_path_str):
                extraction_files = fops.list_directory(extract_path_str)
                for extraction_file_path in extraction_files:
                    extraction_file = os.path.basename(extraction_file_path)
                    if not extraction_file.endswith("_extraction.json"):
                        continue
                    try:
                        extraction_data = fops.read_json_file(extraction_file_path)
                        session_id = extraction_file.replace("_extraction.json", "")

                        extraction_user_id = extraction_data.get("user_id", "unknown")
                        user_matches = extraction_user_id == current_user_id
                        if not user_matches and not fops.IS_DATABRICKS_APP:
                            if extraction_user_id.startswith(current_user_id + "@"):
                                user_matches = True
                            if "@" in extraction_user_id and extraction_user_id.split("@")[0] == current_user_id:
                                user_matches = True
                        if not user_matches:
                            continue

                        files = extraction_data.get("files", [])
                        models_used = extraction_data.get("models_used", [])
                        if not models_used:
                            source_product = extraction_data.get("source_product", "")
                            models_used = [source_product] if source_product else ["AI Model"]

                        all_jobs.append(
                            {
                                "id": session_id,
                                "session_id": session_id,
                                "source_type": source_type,
                                "status": "completed",
                                "created_at": extraction_data.get("timestamp", ""),
                                "user_id": extraction_user_id,
                                "files": files,
                                "file_count": len(files) if files else 0,
                                "models_used": models_used,
                                "result": {
                                    "nodes": extraction_data.get("nodes", 0),
                                    "edges": extraction_data.get("edges", 0),
                                    "confidence": extraction_data.get("confidence", 0),
                                    "source_product": extraction_data.get("source_product", ""),
                                },
                            }
                        )
                    except Exception:
                        continue
    except Exception:
        pass

    return {"extractions": all_jobs, "jobs": all_jobs, "total": len(all_jobs)}


async def _do_databricks_extraction(session_id: str, model_name: str, model_url: str, access_token: str, country: str = "Unknown"):
    """Background task for Databricks catalog extraction."""
    from api.databricks_catalog_extractor import DatabricksCatalogExtractor

    task_id = f"databricks_extraction_{session_id}"
    track_background_task_start(task_id, "Databricks Extraction")

    extractor = None
    try:
        session = load_session(session_id)
        connection = session.get("connection_details", {})
        options = session.get("extraction_options", {})

        session["status"] = "extracting"
        save_session(session_id, session)

        extractor = DatabricksCatalogExtractor(
            server_hostname=connection["server_hostname"],
            http_path=connection["http_path"],
            access_token=access_token,
            workspace_url=connection["workspace_url"],
        )

        metadata = extractor.extract_catalog_metadata(
            catalog=connection["catalog"], schema=connection["schema"], include_lineage=options.get("include_lineage", True)
        )

        dependencies: Dict[str, Any] = {}
        if options.get("include_ai_parsing", True):
            dependencies = await extractor.parse_dependencies_with_ai(metadata=metadata, model_url=model_url)

        erd = extractor.generate_erd(metadata, dependencies)

        # Security: validate/sanitize graph output before persisting
        try:
            sanitized = secure_output(
                {"nodes": erd.get("nodes", []), "edges": erd.get("edges", [])},
                user_id=session.get("user_id", "unknown"),
                session_id=session_id,
            )
            erd["nodes"] = sanitized.get("nodes", [])
            erd["edges"] = sanitized.get("edges", [])
        except HTTPException as he:
            session["status"] = "failed"
            session["error"] = he.detail
            save_session(session_id, session)
            # Lakebase record best-effort (failed)
            if session.get("usecase_id"):
                try:
                    from api.scripts.lakebase import insert_extraction

                    insert_extraction(
                        session_id=session_id,
                        usecase_id=session.get("usecase_id"),
                        bu_id=session.get("usecase_context", {}).get("bu_id") if session.get("usecase_context") else session.get("bu_id"),
                        customer_id=session.get("usecase_context", {}).get("customer_id") if session.get("usecase_context") else session.get("customer_id"),
                        source_type="databricks_catalog",
                        status="failed",
                        created_by=session.get("user_id"),
                        model_name=model_name,
                        strategy="databricks_catalog",
                        country=country,
                        error_message=str(he.detail),
                        metadata={"failure_type": "security_output_validation"},
                    )
                except Exception:
                    pass
            return

        catalog_name = connection["catalog"]
        schema_name = connection["schema"]

        if session.get("usecase_context"):
            usecase_context = session["usecase_context"]
            result_subpath = f"customers/{usecase_context['customer_id']}/{usecase_context['bu_id']}/{session['usecase_id']}/results"
            result_dir = fops.get_full_path(result_subpath)
        else:
            # keep behavior: write to results directory next to test results file
            from api.core.config import get_results_file_path
            result_dir = str(get_results_file_path()).rsplit("/", 1)[0]

        fops.ensure_directory_exists(result_dir)
        result_filename = f"databricks_{catalog_name}_{schema_name}_{session_id}.json"
        result_path = f"{result_dir}/{result_filename}"

        result_data = {
            "session_id": session_id,
            "source_type": "databricks_catalog",
            "catalog": catalog_name,
            "schema": schema_name,
            "metadata": {
                "catalog": catalog_name,
                "schema": schema_name,
                "table_count": len(metadata.get("tables", [])),
                "view_count": len(metadata.get("views", [])),
                "function_count": len(metadata.get("functions", [])),
                "procedure_count": len(metadata.get("procedures", [])),
                "volume_count": len(metadata.get("volumes", [])),
                "model_count": len(metadata.get("models", [])),
            },
            "nodes": erd["nodes"],
            "edges": erd["edges"],
            "statistics": erd.get("statistics", {}),
            "extracted_at": metadata.get("extracted_at"),
        }
        fops.write_json_file(result_path, result_data)

        session["status"] = "completed"
        session["result_file_path"] = result_filename
        session["node_count"] = len(erd["nodes"])
        session["edge_count"] = len(erd["edges"])
        session["confidence"] = int(erd.get("statistics", {}).get("accuracy_estimate", 0.95) * 100)
        session["completed_at"] = datetime.now().isoformat()
        session["result"] = {"nodes": len(erd["nodes"]), "edges": len(erd["edges"]), "confidence": session["confidence"]}
        save_session(session_id, session)

        if session.get("usecase_id"):
            try:
                from api.scripts.lakebase import insert_extraction
                import dateutil.parser

                created_at_str = session.get("created_at")
                processing_time = None
                if created_at_str:
                    created_at = dateutil.parser.parse(created_at_str)
                    processing_time = (datetime.now() - created_at.replace(tzinfo=None)).total_seconds()

                relative_result_path = result_filename
                if result_dir.startswith(VOLUME_BASE_PATH):
                    relative_result_dir = result_dir.replace(VOLUME_BASE_PATH + "/", "")
                    relative_result_path = f"{relative_result_dir}/{result_filename}"

                insert_extraction(
                    session_id=session_id,
                    usecase_id=session.get("usecase_id"),
                    bu_id=session.get("usecase_context", {}).get("bu_id") if session.get("usecase_context") else None,
                    customer_id=session.get("usecase_context", {}).get("customer_id") if session.get("usecase_context") else None,
                    source_type="databricks_catalog",
                    status="completed",
                    created_by=session.get("user_id"),
                    source_product=f"{catalog_name}.{schema_name}",
                    model_name=model_name,
                    result_file_path=relative_result_path,
                    node_count=len(erd["nodes"]),
                    edge_count=len(erd["edges"]),
                    confidence=session["confidence"],
                    processing_time_seconds=processing_time,
                    country=country,
                    metadata=result_data.get("metadata", {}),
                )
                session["lakebase_saved"] = True
                save_session(session_id, session)
            except Exception:
                pass
    except Exception as e:
        try:
            session = load_session(session_id)
            session["status"] = "failed"
            session["error"] = str(e)
            save_session(session_id, session)
        except Exception:
            pass
    finally:
        # Best-effort: clear any in-memory secrets for this session
        try:
            clear_session_secrets(session_id)
        except Exception:
            pass

        try:
            if extractor is not None:
                extractor.close()
        except Exception:
            pass

        track_background_task_end(task_id)

