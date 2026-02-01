"""
Security Audit Logging Module
Based on OWASP and Anthropic guidelines

Logs all security events to Lakebase for compliance and incident response.
"""

from typing import Dict, List, Any, Optional
from datetime import datetime


def log_security_event(
    event_type: str,
    severity: str,
    user_id: str,
    session_id: str = None,
    ip_address: str = None,
    resource_type: str = None,
    resource_id: str = None,
    description: str = None,
    details: Dict = None,
    action_taken: str = None,
    matched_patterns: List[str] = None
):
    """
    Log a security event to Lakebase.
    
    Args:
        event_type: Type of event ('INJECTION_ATTEMPT', 'RATE_LIMIT_EXCEEDED', etc.)
        severity: 'INFO', 'WARNING', 'ERROR', 'CRITICAL'
        user_id: User identifier
        session_id: Session ID (optional)
        ip_address: IP address (optional)
        resource_type: Type of resource ('file', 'extraction', 'api_endpoint')
        resource_id: Resource identifier
        description: Human-readable description
        details: Additional JSON details
        action_taken: Action taken ('LOGGED', 'BLOCKED', 'REJECTED', 'ALLOWED_WITH_WARNING')
        matched_patterns: List of injection patterns matched
    """
    from api.scripts.lakebase import get_db_connection
    import json
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            cursor.execute("""
                INSERT INTO security_events 
                (event_type, severity, user_id, session_id, ip_address, 
                 resource_type, resource_id, description, details, action_taken, matched_patterns)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (
                event_type,
                severity,
                user_id,
                session_id,
                ip_address,
                resource_type,
                resource_id,
                description,
                json.dumps(details) if details else None,
                action_taken,
                matched_patterns
            ))
            
            conn.commit()
            
            # Also print to console for immediate visibility
            print(f"[SECURITY] {severity} | {event_type} | User: {user_id} | {description or 'No description'}")
    
    except Exception as e:
        # Don't fail requests if logging fails
        print(f"[SECURITY] Error logging security event: {e}")
        print(f"[SECURITY] Event was: {event_type} | {severity} | {user_id} | {description}")


def get_recent_events(limit: int = 100, severity_filter: str = None, user_id_filter: str = None) -> List[Dict]:
    """
    Get recent security events from Lakebase.
    
    Args:
        limit: Maximum number of events to return
        severity_filter: Filter by severity ('WARNING', 'ERROR', 'CRITICAL')
        user_id_filter: Filter by user ID
        
    Returns:
        List of security events
    """
    from api.scripts.lakebase import get_db_connection
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Build query with optional filters
            query = """
                SELECT event_id, timestamp, event_type, severity, user_id, 
                       session_id, description, action_taken, matched_patterns, details
                FROM security_events
                WHERE 1=1
            """
            params = []
            
            if severity_filter:
                query += " AND severity = %s"
                params.append(severity_filter)
            
            if user_id_filter:
                query += " AND user_id = %s"
                params.append(user_id_filter)
            
            query += " ORDER BY timestamp DESC LIMIT %s"
            params.append(limit)
            
            cursor.execute(query, tuple(params))
            
            events = []
            for row in cursor.fetchall():
                events.append({
                    'event_id': row[0],
                    'timestamp': row[1].isoformat() if row[1] else None,
                    'event_type': row[2],
                    'severity': row[3],
                    'user_id': row[4],
                    'session_id': row[5],
                    'description': row[6],
                    'action_taken': row[7],
                    'matched_patterns': row[8],
                    'details': row[9]
                })
            
            return events
    
    except Exception as e:
        print(f"[SECURITY] Error getting recent events: {e}")
        return []


def get_security_metrics(time_period: str = "all_time") -> Dict[str, Any]:
    """
    Get security metrics for admin dashboard.
    
    Default aggregates over all data. Optionally supports "last_24h".
    
    Returns:
        Dict with comprehensive security metrics
    """
    from api.scripts.lakebase import get_db_connection
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()

            where_clause = ""
            if time_period == "last_24h":
                where_clause = "WHERE timestamp > NOW() - INTERVAL '24 hours'"

            cursor.execute(
                f"""
                SELECT
                    %s AS time_period,
                    COUNT(*) AS total_events,
                    COUNT(*) FILTER (WHERE severity = 'INFO') AS info_count,
                    COUNT(*) FILTER (WHERE severity = 'WARNING') AS warning_count,
                    COUNT(*) FILTER (WHERE severity = 'ERROR') AS error_count,
                    COUNT(*) FILTER (WHERE severity = 'CRITICAL') AS critical_count,
                    COUNT(*) FILTER (WHERE event_type = 'INJECTION_ATTEMPT') AS injection_attempts,
                    COUNT(*) FILTER (WHERE event_type = 'RATE_LIMIT_EXCEEDED') AS rate_limit_violations,
                    COUNT(*) FILTER (WHERE event_type = 'VALIDATION_FAILURE') AS validation_failures,
                    COUNT(*) FILTER (WHERE event_type = 'UNAUTHORIZED_ACCESS') AS unauthorized_access,
                    COUNT(*) FILTER (WHERE event_type = 'LARGE_FILE_UPLOAD') AS large_file_uploads,
                    COUNT(DISTINCT user_id) AS affected_users,
                    MIN(timestamp) AS earliest_event,
                    MAX(timestamp) AS latest_event
                FROM security_events
                {where_clause}
                """,
                (time_period,),
            )

            row = cursor.fetchone()
            if not row:
                return {"time_period": time_period, "total_events": 0}

            return {
                "time_period": row[0],
                "total_events": row[1] or 0,
                "info_count": row[2] or 0,
                "warning_count": row[3] or 0,
                "error_count": row[4] or 0,
                "critical_count": row[5] or 0,
                "injection_attempts": row[6] or 0,
                "rate_limit_violations": row[7] or 0,
                "validation_failures": row[8] or 0,
                "unauthorized_access": row[9] or 0,
                "large_file_uploads": row[10] or 0,
                "affected_users": row[11] or 0,
                "earliest_event": row[12].isoformat() if row[12] else None,
                "latest_event": row[13].isoformat() if row[13] else None,
            }
    
    except Exception as e:
        print(f"[SECURITY] Error getting security metrics: {e}")
        return {
            'error': str(e),
            'total_events': 0
        }


def get_compliance_status(time_period: str = "all_time") -> Dict[str, Any]:
    """
    Get OWASP LLM Top 10 compliance status.
    
    Returns status for each OWASP category.
    
    Returns:
        Dict with compliance metrics
    """
    from api.scripts.lakebase import get_db_connection
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            where_clause = ""
            if time_period == "last_30d":
                where_clause = "WHERE timestamp > NOW() - INTERVAL '30 days'"
            elif time_period == "last_24h":
                where_clause = "WHERE timestamp > NOW() - INTERVAL '24 hours'"
            elif time_period == "all_time":
                where_clause = ""

            # Get detection/prevention counts
            cursor.execute(
                f"""
                SELECT
                    COUNT(*) FILTER (WHERE event_type = 'INJECTION_ATTEMPT' AND action_taken IN ('BLOCKED', 'ALLOWED_WITH_WARNING')) AS injection_detected,
                    COUNT(*) FILTER (WHERE event_type = 'VALIDATION_FAILURE' AND action_taken = 'REJECTED') AS output_validated,
                    COUNT(*) FILTER (WHERE event_type = 'RATE_LIMIT_EXCEEDED' AND action_taken = 'BLOCKED') AS dos_prevented,
                    COUNT(*) FILTER (WHERE event_type = 'UNAUTHORIZED_ACCESS' AND action_taken = 'BLOCKED') AS unauthorized_blocked
                FROM security_events
                {where_clause}
                """
            )
            
            row = cursor.fetchone()

            # NOTE: These statuses represent "controls integrated & enforced in the running app",
            # not "no incidents occurred". They are intentionally conservative.
            category_status = {
                # Upload endpoint performs injection scanning + logs events.
                "LLM01_PromptInjection": "PROTECTED",
                # Output validation is now integrated into extractors (secure_output).
                "LLM02_InsecureOutput": "PROTECTED",
                # Rate limiting blocks extraction start, but upload currently only warns.
                "LLM04_ModelDoS": "PARTIAL",
                # Session access control / strict data isolation is still roadmap in this codebase.
                "LLM06_SensitiveDataDisclosure": "ROADMAP",
            }

            status_weight = {"PROTECTED": 1.0, "PARTIAL": 0.5, "ROADMAP": 0.0}
            score = sum(status_weight.get(s, 0.0) for s in category_status.values()) / max(1, len(category_status))
            score_pct = int(round(score * 100))
            
            return {
                'framework': 'OWASP LLM Top 10',
                'time_period': time_period,
                'overall_score': score,
                'overall_compliance': f"{score_pct}%",
                'categories': {
                    'LLM01_PromptInjection': {
                        'status': category_status["LLM01_PromptInjection"],
                        'detections_total': row[0] if row else 0,
                        'controls': ['Input validation', 'Pattern detection', 'Structured prompts']
                    },
                    'LLM02_InsecureOutput': {
                        'status': category_status["LLM02_InsecureOutput"],
                        'validations_total': row[1] if row else 0,
                        'controls': ['Schema validation', 'Suspicious field removal']
                    },
                    'LLM04_ModelDoS': {
                        'status': category_status["LLM04_ModelDoS"],
                        'preventions_total': row[2] if row else 0,
                        'controls': ['Rate limiting', 'Size limits']
                    },
                    'LLM06_SensitiveDataDisclosure': {
                        'status': category_status["LLM06_SensitiveDataDisclosure"],
                        'blocks_total': row[3] if row else 0,
                        'controls': ['Multi-tenancy', 'Row-level security', 'Audit logging']
                    }
                }
            }
    
    except Exception as e:
        print(f"[SECURITY] Error getting compliance status: {e}")
        return {
            'framework': 'OWASP LLM Top 10',
            'error': str(e)
        }

