"""
Security Integration Helper
Provides easy integration points for adding security to existing endpoints

Usage in main.py:
    from .security_integration import secure_upload, secure_extraction, secure_output
"""

from typing import Dict, Any, List
from fastapi import HTTPException

# Import from security submodule (api/security/)
from api.security.validator import validate_upload_files, validate_extraction_output
from api.security.rate_limiter import check_rate_limit, record_action
from api.security.audit import log_security_event, get_recent_events, get_security_metrics


def secure_upload(
    files_data: List[Dict[str, Any]],
    user_id: str,
    session_id: str,
    source_type: str
) -> Dict[str, Any]:
    """
    Secure file upload with validation and rate limiting.
    
    Call this in /api/upload-sources endpoint.
    
    Args:
        files_data: List of dicts with 'filename', 'content' (bytes), 'size'
        user_id: User ID
        session_id: Session ID
        source_type: 'sql_sources', 'non_sql_sources', 'image_sources'
        
    Returns:
        Validation result dict
        
    Raises:
        HTTPException: If rate limit exceeded or validation fails
    """
    # 1. Check rate limit
    is_allowed, message, details = check_rate_limit(user_id, 'upload')
    if not is_allowed:
        raise HTTPException(status_code=429, detail={
            'error': message,
            'limits': details
        })
    
    # 2. Validate files
    validation = validate_upload_files(
        files_data=files_data,
        user_id=user_id,
        session_id=session_id,
        source_type=source_type
    )
    
    if not validation['valid']:
        raise HTTPException(
            status_code=400,
            detail={
                'error': 'File validation failed',
                'details': validation['errors']
            }
        )
    
    # 3. Record action
    record_action(user_id, 'upload', {
        'session_id': session_id,
        'file_count': len(files_data),
        'total_size': validation['total_size'],
        'source_type': source_type
    })
    
    # 4. Log warnings if suspicious
    if validation['suspicious_files']:
        print(f"[SECURITY] User {user_id} uploaded {len(validation['suspicious_files'])} suspicious files")
    
    return validation


def secure_extraction(
    user_id: str,
    session_id: str,
    model_name: str = None,
    source_type: str = None
) -> None:
    """
    Secure extraction start with rate limiting.
    
    Call this at the beginning of /api/extract-dependencies endpoint.
    
    Args:
        user_id: User ID
        session_id: Session ID
        model_name: Optional model name for logging
        source_type: Optional source type for logging
        
    Raises:
        HTTPException: If rate limit exceeded
    """
    # Check rate limit
    is_allowed, message, details = check_rate_limit(user_id, 'extraction')
    if not is_allowed:
        raise HTTPException(status_code=429, detail={
            'error': message,
            'limits': details,
            'retry_after': 3600  # 1 hour in seconds
        })
    
    # Record action
    record_action(user_id, 'extraction', {
        'session_id': session_id,
        'model_name': model_name,
        'source_type': source_type
    })


def secure_output(
    output: Dict[str, Any],
    user_id: str,
    session_id: str
) -> Dict[str, Any]:
    """
    Secure AI model output with validation and sanitization.
    
    Call this in each extractor after getting model response.
    
    Args:
        output: Raw AI model output
        user_id: User ID
        session_id: Session ID
        
    Returns:
        Sanitized output
        
    Raises:
        HTTPException: If output validation fails critically
    """
    validation = validate_extraction_output(
        output=output,
        user_id=user_id,
        session_id=session_id
    )
    
    if not validation['valid']:
        # Log critical validation failure
        log_security_event(
            event_type='VALIDATION_FAILURE',
            severity='ERROR',
            user_id=user_id,
            session_id=session_id,
            resource_type='extraction_output',
            resource_id=session_id,
            description=f"Critical output validation failed: {'; '.join(validation['errors'][:3])}",
            details={'error_count': len(validation['errors'])},
            action_taken='REJECTED'
        )
        
        raise HTTPException(
            status_code=500,
            detail={
                'error': 'Model output validation failed',
                'details': validation['errors'][:3]  # Don't expose all errors to user
            }
        )
    
    # Log warnings if suspicious content was sanitized
    if validation['warnings']:
        print(f"[SECURITY] Sanitized output for session {session_id}: {len(validation['warnings'])} warnings")
    
    return validation['sanitized_output']


def get_user_security_status(user_id: str) -> Dict[str, Any]:
    """
    Get security status for a user (for UI display).
    
    Returns rate limit status and recent security events.
    
    Args:
        user_id: User ID
        
    Returns:
        Dict with security status
    """
    from security.rate_limiter import get_rate_limit_status
    from security.audit import get_recent_events as get_events
    
    # Get rate limit status
    rate_limits = get_rate_limit_status(user_id)
    
    # Get recent events for this user
    events = get_events(limit=10, user_id_filter=user_id)
    
    return {
        'rate_limits': rate_limits,
        'recent_events': events,
        'has_warnings': any(e['severity'] in ['WARNING', 'ERROR'] for e in events)
    }

