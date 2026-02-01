"""
Rate Limiting Module
Based on Anthropic's recommendations for preventing abuse

Uses Lakebase (PostgreSQL) for persistence across workers.
Implements sliding window rate limiting.
"""

from typing import Dict, Tuple
from datetime import datetime, timedelta
from api.security.audit import log_security_event

# Default rate limits (overridable from security_config table)
DEFAULT_LIMITS = {
    'extraction': 10,  # per hour
    'upload': 50,      # per hour
    'api_call': 100,   # per hour
    'merge': 5         # per hour
}

# Time window (1 hour)
RATE_LIMIT_WINDOW = timedelta(hours=1)


def get_rate_limits() -> Dict[str, int]:
    """
    Get current rate limits from security_config table.
    
    Returns:
        Dict of {action_type: limit_per_hour}
    """
    from api.scripts.lakebase import get_db_connection
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT config_key, config_value 
                FROM security_config
                WHERE config_key LIKE 'rate_limit_%'
            """)
            
            config_rows = cursor.fetchall()
            
            limits = DEFAULT_LIMITS.copy()
            
            for key, value in config_rows:
                if key == 'rate_limit_extractions_per_hour':
                    limits['extraction'] = int(value)
                elif key == 'rate_limit_uploads_per_hour':
                    limits['upload'] = int(value)
                elif key == 'rate_limit_api_calls_per_hour':
                    limits['api_call'] = int(value)
            
            return limits
    
    except Exception as e:
        print(f"[SECURITY] Error loading rate limits from config, using defaults: {e}")
        return DEFAULT_LIMITS


def record_action(user_id: str, action_type: str, metadata: Dict = None):
    """
    Record a user action for rate limiting.
    
    Args:
        user_id: User identifier
        action_type: Type of action ('extraction', 'upload', 'api_call', 'merge')
        metadata: Optional metadata to store
    """
    from api.scripts.lakebase import get_db_connection
    import json
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO rate_limits (user_id, action_type, metadata)
                VALUES (%s, %s, %s)
            """, (user_id, action_type, json.dumps(metadata) if metadata else None))
            conn.commit()
    
    except Exception as e:
        print(f"[SECURITY] Error recording action: {e}")
        # Don't fail the request if logging fails


def check_rate_limit(user_id: str, action_type: str) -> Tuple[bool, str, Dict]:
    """
    Check if user has exceeded rate limit for action type.
    
    Args:
        user_id: User identifier
        action_type: Type of action ('extraction', 'upload', 'api_call', 'merge')
        
    Returns:
        (is_allowed, message, details_dict)
    """
    from api.scripts.lakebase import get_db_connection
    
    # Get current limits
    limits = get_rate_limits()
    limit = limits.get(action_type, 100)
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Count actions in last hour
            cursor.execute("""
                SELECT COUNT(*) 
                FROM rate_limits
                WHERE user_id = %s
                AND action_type = %s
                AND timestamp > NOW() - INTERVAL '1 hour'
            """, (user_id, action_type))
            
            count = cursor.fetchone()[0]
            
            remaining = max(0, limit - count)
            
            if count >= limit:
                # Log rate limit exceeded
                log_security_event(
                    event_type='RATE_LIMIT_EXCEEDED',
                    severity='WARNING',
                    user_id=user_id,
                    resource_type='rate_limit',
                    resource_id=action_type,
                    description=f"User exceeded rate limit for {action_type}: {count}/{limit}",
                    details={'action_type': action_type, 'current_count': count, 'limit': limit},
                    action_taken='BLOCKED'
                )
                
                return False, f"Rate limit exceeded: {limit} {action_type}s per hour", {
                    'limit': limit,
                    'current': count,
                    'remaining': 0,
                    'window_minutes': 60
                }
            
            return True, "OK", {
                'limit': limit,
                'current': count,
                'remaining': remaining,
                'window_minutes': 60
            }
    
    except Exception as e:
        print(f"[SECURITY] Error checking rate limit: {e}")
        # On error, allow the request (fail open)
        return True, "OK (rate limit check failed)", {
            'limit': limit,
            'current': 0,
            'remaining': limit,
            'window_minutes': 60,
            'error': str(e)
        }


def get_rate_limit_status(user_id: str) -> Dict:
    """
    Get current rate limit status for a user across all action types.
    
    Args:
        user_id: User identifier
        
    Returns:
        Dict with status for each action type
    """
    from api.scripts.lakebase import get_db_connection
    
    limits = get_rate_limits()
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Get counts for each action type
            cursor.execute("""
                SELECT action_type, COUNT(*) as count
                FROM rate_limits
                WHERE user_id = %s
                AND timestamp > NOW() - INTERVAL '1 hour'
                GROUP BY action_type
            """, (user_id,))
            
            counts = {row[0]: row[1] for row in cursor.fetchall()}
            
            status = {}
            for action_type, limit in limits.items():
                current = counts.get(action_type, 0)
                status[action_type] = {
                    'limit': limit,
                    'used': current,
                    'remaining': max(0, limit - current),
                    'percentage': int((current / limit) * 100) if limit > 0 else 0
                }
            
            return status
    
    except Exception as e:
        print(f"[SECURITY] Error getting rate limit status: {e}")
        return {action_type: {'limit': limit, 'used': 0, 'remaining': limit, 'percentage': 0, 'error': str(e)} 
                for action_type, limit in limits.items()}


def cleanup_old_rate_limits():
    """
    Clean up old rate limit records (>7 days).
    Should be called periodically (e.g., daily cron job).
    
    Returns:
        Number of records deleted
    """
    from api.scripts.lakebase import get_db_connection
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                DELETE FROM rate_limits
                WHERE timestamp < NOW() - INTERVAL '7 days'
            """)
            deleted = cursor.rowcount
            conn.commit()
            
            print(f"[SECURITY] Cleaned up {deleted} old rate limit records")
            return deleted
    
    except Exception as e:
        print(f"[SECURITY] Error cleaning up rate limits: {e}")
        return 0

