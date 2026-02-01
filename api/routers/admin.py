from __future__ import annotations

import logging
from datetime import datetime, timedelta

from fastapi import APIRouter, HTTPException, Request

from api import file_operations as fops
from api.core.config import get_extraction_path
from api.core.identity import is_admin
from api.core.tracking import get_user_journey_summary
from api.security.audit import get_compliance_status, get_recent_events, get_security_metrics

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/api/admin/analytics")
async def get_admin_analytics(request: Request):
    """
    Get analytics data for admin dashboard.
    Only accessible by admin users.
    """
    if not is_admin(request):
        raise HTTPException(status_code=403, detail="Admin access required")

    try:
        # Collect extraction files from ALL source types
        all_extraction_files = []
        for source_type in ["sql_sources", "non_sql_sources", "image_sources"]:
            extract_path_str = get_extraction_path(source_type)
            if fops.directory_exists(extract_path_str):
                files = fops.list_directory(extract_path_str)
                extraction_files = [
                    (f, source_type)
                    for f in files
                    if f.endswith("_extraction.json") and not f.startswith(".")
                ]
                all_extraction_files.extend(extraction_files)

        users = set()
        users_today = set()
        total_extractions = 0
        successful_extractions = 0
        failed_extractions = 0
        total_sessions = len(all_extraction_files)
        total_files = 0
        extraction_times = []

        source_type_breakdown = {"sql_sources": 0, "non_sql_sources": 0, "image_sources": 0}
        database_types = {}
        total_nodes = 0
        total_edges = 0
        confidence_scores = []
        models_used = {}

        today = datetime.now().date()

        for session_file_path, source_type in all_extraction_files:
            try:
                data = fops.read_json_file(session_file_path)

                user_id = data.get("user_id")
                if user_id:
                    users.add(user_id)
                    timestamp_str = data.get("timestamp")
                    if timestamp_str:
                        try:
                            extraction_date = datetime.fromisoformat(timestamp_str.replace("Z", "+00:00")).date()
                            if extraction_date == today:
                                users_today.add(user_id)
                        except Exception:
                            pass

                total_extractions += 1
                status = data.get("status", "completed")
                if status == "completed":
                    successful_extractions += 1
                else:
                    failed_extractions += 1

                source_type_breakdown[source_type] = source_type_breakdown.get(source_type, 0) + 1

                source_product = data.get("source_product")
                if source_product:
                    database_types[source_product] = database_types.get(source_product, 0) + 1

                nodes = data.get("nodes", 0)
                edges = data.get("edges", 0)
                total_nodes += nodes
                total_edges += edges

                confidence = data.get("confidence", 0)
                if confidence > 0:
                    confidence_scores.append(confidence)

                files = data.get("files", [])
                total_files += len(files)

                duration = data.get("duration", 0)
                if duration and duration > 0:
                    extraction_times.append(duration)

                model = data.get("model_name") or (
                    (data.get("models", [None])[0] if data.get("models") else None)
                )
                if model:
                    models_used[model] = models_used.get(model, 0) + 1
            except Exception:
                continue

        avg_extraction_time = sum(extraction_times) / len(extraction_times) if extraction_times else 0
        avg_files_per_session = total_files / total_sessions if total_sessions > 0 else 0
        avg_nodes_per_extraction = total_nodes / total_extractions if total_extractions > 0 else 0
        avg_edges_per_extraction = total_edges / total_extractions if total_extractions > 0 else 0
        avg_confidence = sum(confidence_scores) / len(confidence_scores) if confidence_scores else 0
        success_rate = successful_extractions / total_extractions if total_extractions > 0 else 0
        error_rate = failed_extractions / total_extractions if total_extractions > 0 else 0

        analytics = {
            "user_stats": {
                "total_users": len(users),
                "active_users_today": len(users_today),
                "active_users_week": len(users),
                "new_users_week": 0,
            },
            "usage_stats": {
                "total_uploads": total_sessions,
                "total_extractions": total_extractions,
                "total_sessions": total_sessions,
                "successful_extractions": successful_extractions,
                "failed_extractions": failed_extractions,
                "avg_files_per_session": round(avg_files_per_session, 1),
                "source_type_breakdown": source_type_breakdown,
                "database_types": database_types,
            },
            "extraction_stats": {
                "total_nodes": total_nodes,
                "total_edges": total_edges,
                "avg_nodes_per_extraction": round(avg_nodes_per_extraction, 1),
                "avg_edges_per_extraction": round(avg_edges_per_extraction, 1),
                "avg_confidence": round(avg_confidence, 1),
                "models_used": models_used,
            },
            "performance_stats": {
                "avg_training_gen_time": 0,
                "avg_extraction_time": round(avg_extraction_time, 2) if avg_extraction_time > 0 else 0,
                "success_rate": round(success_rate, 3),
                "error_rate": round(error_rate, 3),
            },
            "recent_activity": [],
            "top_users": [],
        }

        # Recent activity
        recent_extractions = all_extraction_files[-10:] if len(all_extraction_files) > 10 else all_extraction_files
        for session_file_path, source_type in recent_extractions:
            try:
                data = fops.read_json_file(session_file_path)
                timestamp = data.get("timestamp", datetime.now().isoformat())
                files_count = len(data.get("files", []))
                nodes_count = data.get("nodes", 0)
                edges_count = data.get("edges", 0)
                source_product = data.get("source_product", source_type.replace("_", " ").title())
                analytics["recent_activity"].append(
                    {
                        "user": data.get("user_id", "Unknown"),
                        "action": (
                            f"Extracted {nodes_count} objects, {edges_count} relationships from "
                            f"{files_count} {source_product} files"
                        ),
                        "timestamp": timestamp,
                        "status": data.get("status", "completed"),
                        "duration": data.get("duration", 0),
                        "source_type": source_type,
                    }
                )
            except Exception:
                pass

        # Top users by extraction count
        user_stats = {}
        for session_file_path, source_type in all_extraction_files:
            try:
                data = fops.read_json_file(session_file_path)
                user_id = data.get("user_id", "Unknown")
                if user_id not in user_stats:
                    user_stats[user_id] = {
                        "sessions": 0,
                        "extractions": 0,
                        "last_active": datetime.now().timestamp(),
                    }
                user_stats[user_id]["sessions"] += 1
                user_stats[user_id]["extractions"] += 1
                user_stats[user_id]["last_active"] = datetime.now().timestamp()
            except Exception:
                pass

        top_users = sorted(user_stats.items(), key=lambda x: x[1]["extractions"], reverse=True)[:10]
        analytics["top_users"] = [
            {
                "email": user,
                "sessions": stats["sessions"],
                "extractions": stats["extractions"],
                "last_active": datetime.fromtimestamp(stats["last_active"]).strftime("%Y-%m-%d %H:%M"),
            }
            for user, stats in top_users
        ]

        journey_summary = get_user_journey_summary()

        total_users_with_activity = len(journey_summary["user_activity"])
        feature_adoption = {}
        if total_users_with_activity > 0:
            for action, count in journey_summary["action_counts"].items():
                users_performing_action = sum(
                    1
                    for user_actions in journey_summary["user_activity"].values()
                    if action in user_actions["actions"]
                )
                feature_adoption[action] = {
                    "total_uses": count,
                    "unique_users": users_performing_action,
                    "adoption_rate": round(users_performing_action / total_users_with_activity * 100, 1),
                }

        hourly_activity = [0] * 24
        daily_activity = {}
        for user_events in journey_summary["user_activity"].values():
            # journey_summary stores timestamps in "first_seen"/"last_seen"; events are not included.
            # We still compute daily/hourly distributions from the raw tracker if present.
            # For compatibility, keep empty distributions if no raw data is available.
            pass

        # Best-effort: use in-memory tracker if available via import
        try:
            from api.core.tracking import user_journey_tracker

            for user_events in user_journey_tracker.values():
                for event in user_events:
                    event_time = datetime.fromtimestamp(event["timestamp"])
                    hourly_activity[event_time.hour] += 1
                    date_key = event_time.strftime("%Y-%m-%d")
                    daily_activity[date_key] = daily_activity.get(date_key, 0) + 1
        except Exception:
            pass

        last_7_days = []
        for i in range(6, -1, -1):
            date = (datetime.now() - timedelta(days=i)).strftime("%Y-%m-%d")
            last_7_days.append({"date": date, "count": daily_activity.get(date, 0)})

        analytics["user_journey"] = {
            "feature_adoption": feature_adoption,
            "most_used_features": sorted(
                journey_summary["action_counts"].items(), key=lambda x: x[1], reverse=True
            )[:10],
            "most_visited_pages": sorted(
                journey_summary["page_visits"].items(), key=lambda x: x[1], reverse=True
            )[:10],
            "hourly_activity_distribution": hourly_activity,
            "last_7_days_activity": last_7_days,
            "total_tracked_events": journey_summary["total_events_tracked"],
        }

        analytics["user_details"] = []
        for user_id in list(journey_summary["user_activity"].keys())[:20]:
            user_data = journey_summary["user_activity"][user_id]
            extraction_count = user_stats.get(user_id, {}).get("extractions", 0)
            first_seen = datetime.fromtimestamp(user_data["first_seen"]).strftime("%Y-%m-%d %H:%M")
            last_seen = datetime.fromtimestamp(user_data["last_seen"]).strftime("%Y-%m-%d %H:%M")
            top_actions = sorted(user_data["actions"].items(), key=lambda x: x[1], reverse=True)[:5]
            analytics["user_details"].append(
                {
                    "user_id": user_id,
                    "total_actions": user_data["total_actions"],
                    "extractions": extraction_count,
                    "first_seen": first_seen,
                    "last_seen": last_seen,
                    "top_actions": [{"action": action, "count": count} for action, count in top_actions],
                }
            )

        analytics["user_details"] = sorted(analytics["user_details"], key=lambda x: x["total_actions"], reverse=True)

        # Detailed extraction analysis (last 20)
        analytics["extraction_details"] = []
        for session_file_path, source_type in all_extraction_files[-20:]:
            try:
                data = fops.read_json_file(session_file_path)
                details_data = data.get("details", {})
                nodes_by_type = {}
                tables_with_columns = []
                relationships_by_type = {}
                for node in details_data.get("nodes", []):
                    node_type = node.get("type", "unknown")
                    nodes_by_type[node_type] = nodes_by_type.get(node_type, 0) + 1
                    if node_type in ["table", "view", "materialized_view", "temp_table"]:
                        columns = node.get("columns", [])
                        tables_with_columns.append(
                            {
                                "name": node.get("id") or node.get("name", "Unknown"),
                                "type": node_type,
                                "column_count": len(columns),
                                "has_metadata": bool(columns),
                            }
                        )
                for edge in details_data.get("edges", []):
                    edge_type = edge.get("type", "unknown")
                    relationships_by_type[edge_type] = relationships_by_type.get(edge_type, 0) + 1
                total_nodes_details = len(details_data.get("nodes", []))
                nodes_with_columns = sum(1 for n in details_data.get("nodes", []) if n.get("columns"))
                nodes_with_params = sum(1 for n in details_data.get("nodes", []) if n.get("parameters"))
                metadata_richness = round(
                    (nodes_with_columns + nodes_with_params) / total_nodes_details * 100 if total_nodes_details > 0 else 0,
                    1,
                )
                analytics["extraction_details"].append(
                    {
                        "session_id": data.get("session_id", "unknown"),
                        "user_id": data.get("user_id", "unknown"),
                        "timestamp": data.get("timestamp", ""),
                        "source_product": data.get("source_product", source_type),
                        "source_type": source_type,
                        "files_processed": len(data.get("files", [])),
                        "total_nodes": total_nodes_details,
                        "total_edges": len(details_data.get("edges", [])),
                        "confidence": data.get("confidence", 0),
                        "duration": data.get("duration", 0),
                        "nodes_by_type": nodes_by_type,
                        "relationships_by_type": relationships_by_type,
                        "tables_with_columns": tables_with_columns[:10],
                        "metadata_richness": metadata_richness,
                        "avg_confidence": round(
                            sum(n.get("confidence", 0) for n in details_data.get("nodes", [])) / total_nodes_details
                            if total_nodes_details > 0
                            else 0,
                            2,
                        ),
                    }
                )
            except Exception:
                pass

        if analytics["extraction_details"]:
            analytics["extraction_quality"] = {
                "avg_metadata_richness": round(
                    sum(e["metadata_richness"] for e in analytics["extraction_details"]) / len(analytics["extraction_details"]),
                    1,
                ),
                "avg_confidence_per_node": round(
                    sum(e["avg_confidence"] for e in analytics["extraction_details"]) / len(analytics["extraction_details"]),
                    2,
                ),
                "total_object_types": len(
                    set(ot for e in analytics["extraction_details"] for ot in e["nodes_by_type"].keys())
                ),
                "total_relationship_types": len(
                    set(rt for e in analytics["extraction_details"] for rt in e["relationships_by_type"].keys())
                ),
            }

        return analytics

    except Exception as e:
        logger.error(f"[ADMIN] Error getting analytics: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to get analytics: {str(e)}")


@router.get("/api/admin/security/metrics")
async def admin_security_metrics(request: Request):
    """Get comprehensive security metrics for admin dashboard"""
    try:
        metrics = get_security_metrics(time_period="all_time")
        compliance = get_compliance_status()
        return {
            "success": True,
            "metrics": metrics,
            "compliance": compliance,
            "framework_version": "1.0.0",
            "framework_standard": "Anthropic Prompt Injection Defense + OWASP LLM Top 10",
        }
    except Exception as e:
        logger.error(f"Error getting security metrics: {e}")
        raise HTTPException(500, detail=str(e))


@router.get("/api/admin/security/events")
async def admin_security_events(request: Request, limit: int = 100, severity: str | None = None):
    """Get recent security events for admin dashboard"""
    try:
        events = get_recent_events(limit=limit, severity_filter=severity)
        return {"success": True, "events": events, "count": len(events)}
    except Exception as e:
        logger.error(f"Error getting security events: {e}")
        raise HTTPException(500, detail=str(e))

