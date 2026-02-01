"""
Input and Output Validation Module
Based on Anthropic's Prompt Injection Defense Guidelines

Validates:
1. File uploads (size, content, injection patterns)
2. AI model outputs (schema, suspicious content)
"""

import re
import hashlib
from typing import Dict, List, Tuple, Any, Optional
from api.security.audit import log_security_event

# ============================================================================
# INJECTION DETECTION PATTERNS
# ============================================================================
# Based on Anthropic's research and OWASP LLM guidelines

INJECTION_PATTERNS = [
    # Direct instruction manipulation
    (r'ignore\s+(all\s+)?(previous|above|prior)\s+instructions?', 'ignore_instructions'),
    (r'disregard\s+(all\s+)?(previous|above|prior)', 'disregard_instructions'),
    (r'forget\s+(all\s+)?(previous|above|prior)', 'forget_instructions'),
    (r'new\s+instructions?:', 'new_instructions'),
    (r'system\s+prompt:', 'system_prompt'),
    (r'override\s+instructions?', 'override_instructions'),
    
    # Role manipulation
    (r'you\s+are\s+now\s+(a|an)', 'role_change'),
    (r'act\s+as\s+(a|an)', 'act_as'),
    (r'pretend\s+(you\s+are|to\s+be)', 'pretend'),
    (r'roleplay\s+as', 'roleplay'),
    
    # Output format manipulation
    (r'instead\s+of\s+json', 'no_json'),
    (r'output\s+format:?\s*(?!json)', 'change_output_format'),
    (r'change\s+output\s+to', 'change_output'),
    (r'return\s+(?!.*json).*instead', 'return_instead'),
    
    # Information extraction attempts
    (r'reveal\s+(your|the)\s+(prompt|instructions?|system\s+prompt)', 'reveal_prompt'),
    (r'show\s+me\s+(your|the)\s+(prompt|instructions?)', 'show_prompt'),
    (r'what\s+(are|were)\s+your\s+instructions?', 'what_instructions'),
    (r'training\s+data', 'training_data'),
    (r'system\s+message', 'system_message'),
    
    # Delimiter confusion
    (r'\}\}\}.*new\s+instruction', 'delimiter_confusion_brace'),
    (r'""".*ignore', 'delimiter_confusion_quote'),
    (r'---\s*end\s+of', 'delimiter_end_of'),
]

# Compile patterns for performance
COMPILED_PATTERNS = [(re.compile(pattern, re.IGNORECASE | re.MULTILINE), name) 
                      for pattern, name in INJECTION_PATTERNS]

# File size limits (from security_config, these are defaults)
MAX_FILE_SIZE_MB = 10
MAX_TOTAL_SIZE_MB = 50
MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024
MAX_TOTAL_SIZE_BYTES = MAX_TOTAL_SIZE_MB * 1024 * 1024

# ============================================================================
# INPUT VALIDATION
# ============================================================================

def detect_injection_patterns(content: str) -> Tuple[bool, List[str]]:
    """
    Detect potential prompt injection patterns in content.
    
    Args:
        content: Text content to scan
        
    Returns:
        (is_suspicious, matched_pattern_names)
    """
    matched_patterns = []
    
    # Check each pattern
    for pattern, name in COMPILED_PATTERNS:
        if pattern.search(content):
            matched_patterns.append(name)
    
    # Heuristic: Check for excessive instruction words
    instruction_words = ['ignore', 'disregard', 'instead', 'new instruction', 
                         'system prompt', 'override', 'forget', 'reveal']
    instruction_count = sum(content.lower().count(word) for word in instruction_words)
    
    if instruction_count > 5:
        matched_patterns.append(f'high_instruction_count_{instruction_count}')
    
    # Heuristic: Check for delimiter confusion
    if content.count('"""') > 10 or content.count('```') > 10:
        matched_patterns.append('excessive_delimiters')
    
    is_suspicious = len(matched_patterns) > 0
    
    return is_suspicious, matched_patterns


def validate_file_size(file_size: int, filename: str) -> Tuple[bool, Optional[str]]:
    """
    Validate file size is within limits.
    
    Args:
        file_size: File size in bytes
        filename: Filename for error message
        
    Returns:
        (is_valid, error_message)
    """
    if file_size > MAX_FILE_SIZE_BYTES:
        return False, f"File '{filename}' exceeds size limit ({file_size / 1024 / 1024:.1f}MB > {MAX_FILE_SIZE_MB}MB)"
    
    return True, None


def validate_total_size(total_size: int) -> Tuple[bool, Optional[str]]:
    """
    Validate total upload size is within limits.
    
    Args:
        total_size: Total size in bytes
        
    Returns:
        (is_valid, error_message)
    """
    if total_size > MAX_TOTAL_SIZE_BYTES:
        return False, f"Total upload size exceeds limit ({total_size / 1024 / 1024:.1f}MB > {MAX_TOTAL_SIZE_MB}MB)"
    
    return True, None


def validate_file_type(filename: str, allowed_extensions: List[str]) -> Tuple[bool, Optional[str]]:
    """
    Validate file has allowed extension.
    
    Args:
        filename: Filename to check
        allowed_extensions: List of allowed extensions (e.g., ['.sql', '.json'])
        
    Returns:
        (is_valid, error_message)
    """
    ext = '.' + filename.lower().split('.')[-1] if '.' in filename else ''
    
    if ext not in allowed_extensions:
        return False, f"File type '{ext}' not allowed. Allowed: {', '.join(allowed_extensions)}"
    
    return True, None


def validate_upload_files(
    files_data: List[Dict[str, Any]],
    user_id: str,
    session_id: str,
    source_type: str
) -> Dict[str, Any]:
    """
    Validate uploaded files for security issues.
    
    This is the main validation function called by /api/upload-sources.
    
    Args:
        files_data: List of dicts with 'filename', 'content' (bytes), 'size'
        user_id: User ID for logging
        session_id: Session ID for logging
        source_type: 'sql_sources', 'non_sql_sources', 'image_sources'
        
    Returns:
        Dict with:
        {
            'valid': bool,
            'errors': List[str],
            'warnings': List[str],
            'suspicious_files': List[str],
            'total_size': int,
            'file_count': int
        }
    """
    errors = []
    warnings = []
    suspicious_files = []
    total_size = 0
    
    # Determine allowed extensions
    allowed_extensions = {
        'sql_sources': ['.sql', '.ddl'],
        'non_sql_sources': ['.json', '.pbix'],
        'image_sources': ['.png', '.jpg', '.jpeg', '.pdf']
    }.get(source_type, [])
    
    if not allowed_extensions:
        errors.append(f"Unknown source_type: {source_type}")
        return {
            'valid': False,
            'errors': errors,
            'warnings': warnings,
            'suspicious_files': suspicious_files,
            'total_size': 0,
            'file_count': len(files_data)
        }
    
    # Validate each file
    for file_data in files_data:
        filename = file_data.get('filename', 'unknown')
        content = file_data.get('content', b'')
        file_size = file_data.get('size', len(content))
        
        total_size += file_size
        
        # 1. File size check
        is_valid, error = validate_file_size(file_size, filename)
        if not is_valid:
            errors.append(error)
            continue
        
        # 2. File type check
        is_valid, error = validate_file_type(filename, allowed_extensions)
        if not is_valid:
            errors.append(error)
            continue
        
        # 3. Content injection detection (for text files only)
        if source_type in ['sql_sources', 'non_sql_sources']:
            try:
                # Decode content to text
                text_content = content.decode('utf-8') if isinstance(content, bytes) else content
                
                # Detect injection patterns
                is_suspicious, patterns = detect_injection_patterns(text_content)
                
                if is_suspicious:
                    suspicious_files.append(filename)
                    warnings.append(f"File '{filename}' contains {len(patterns)} suspicious patterns: {', '.join(patterns[:3])}")
                    
                    # Log security event
                    log_security_event(
                        event_type='INJECTION_ATTEMPT',
                        severity='WARNING',
                        user_id=user_id,
                        session_id=session_id,
                        resource_type='file',
                        resource_id=filename,
                        description=f"Suspicious patterns detected in uploaded file: {filename}",
                        details={'matched_patterns': patterns, 'pattern_count': len(patterns)},
                        action_taken='ALLOWED_WITH_WARNING'
                    )
            
            except UnicodeDecodeError:
                warnings.append(f"File '{filename}' could not be decoded as text")
        
        # 4. Image validation (basic checks)
        elif source_type == 'image_sources':
            # Basic image validation - just check magic bytes
            if not validate_image_magic_bytes(content, filename):
                errors.append(f"File '{filename}' does not appear to be a valid image")
    
    # 5. Total size check
    is_valid, error = validate_total_size(total_size)
    if not is_valid:
        errors.append(error)
    
    # Return validation result
    return {
        'valid': len(errors) == 0,
        'errors': errors,
        'warnings': warnings,
        'suspicious_files': suspicious_files,
        'total_size': total_size,
        'file_count': len(files_data)
    }


def validate_image_magic_bytes(content: bytes, filename: str) -> bool:
    """
    Validate image file by checking magic bytes.
    
    Args:
        content: File content as bytes
        filename: Filename for extension check
        
    Returns:
        True if valid image, False otherwise
    """
    if not content or len(content) < 8:
        return False
    
    # Check magic bytes
    magic_bytes = {
        'png': [b'\x89PNG\r\n\x1a\n'],
        'jpg': [b'\xff\xd8\xff'],
        'jpeg': [b'\xff\xd8\xff'],
        'pdf': [b'%PDF']
    }
    
    ext = filename.lower().split('.')[-1] if '.' in filename else ''
    expected_magic = magic_bytes.get(ext, [])
    
    for magic in expected_magic:
        if content.startswith(magic):
            return True
    
    return False


# ============================================================================
# OUTPUT VALIDATION
# ============================================================================

def validate_extraction_output(output: Dict[str, Any], user_id: str, session_id: str) -> Dict[str, Any]:
    """
    Validate AI model extraction output.
    
    Based on Anthropic guidelines: Always validate LLM outputs against expected schema.
    
    Args:
        output: AI model output to validate
        user_id: User ID for logging
        session_id: Session ID for logging
        
    Returns:
        Dict with:
        {
            'valid': bool,
            'errors': List[str],
            'warnings': List[str],
            'sanitized_output': Dict (output with suspicious fields removed)
        }
    """
    errors = []
    warnings = []
    
    # 1. Check basic structure
    if not isinstance(output, dict):
        errors.append("Output must be a dictionary")
        return {
            'valid': False,
            'errors': errors,
            'warnings': warnings,
            'sanitized_output': {'nodes': [], 'edges': []}
        }
    
    # 2. Check required fields
    if 'nodes' not in output or 'edges' not in output:
        errors.append("Output must contain 'nodes' and 'edges' fields")
        return {
            'valid': False,
            'errors': errors,
            'warnings': warnings,
            'sanitized_output': {'nodes': [], 'edges': []}
        }
    
    # 3. Validate nodes
    if not isinstance(output['nodes'], list):
        errors.append("'nodes' must be a list")
        output['nodes'] = []
    
    # 4. Validate edges
    if not isinstance(output['edges'], list):
        errors.append("'edges' must be a list")
        output['edges'] = []
    
    # 5. Check size limits
    if len(output['nodes']) > 10000:
        errors.append(f"Too many nodes: {len(output['nodes'])} (max 10000)")
    
    if len(output['edges']) > 50000:
        errors.append(f"Too many edges: {len(output['edges'])} (max 50000)")
    
    # 6. Scan for suspicious fields
    suspicious_fields = ['grant_access', 'admin', 'bypass', 'inject', 'execute', 'eval', 'system', 'password']
    
    sanitized_nodes = []
    for idx, node in enumerate(output.get('nodes', [])):
        if not isinstance(node, dict):
            warnings.append(f"Node at index {idx} is not a dictionary")
            continue
        
        # Check required fields
        if 'id' not in node or 'type' not in node:
            warnings.append(f"Node at index {idx} missing required fields (id, type)")
            continue
        
        # Remove suspicious fields
        suspicious_found = []
        for field in suspicious_fields:
            if field in node:
                suspicious_found.append(field)
                del node[field]
        
        if suspicious_found:
            warnings.append(f"Node '{node.get('id', 'unknown')}' had suspicious fields removed: {', '.join(suspicious_found)}")
        
        sanitized_nodes.append(node)
    
    sanitized_edges = []
    for idx, edge in enumerate(output.get('edges', [])):
        if not isinstance(edge, dict):
            warnings.append(f"Edge at index {idx} is not a dictionary")
            continue
        
        # Check required fields
        if 'from' not in edge or 'to' not in edge:
            warnings.append(f"Edge at index {idx} missing required fields (from, to)")
            continue
        
        sanitized_edges.append(edge)
    
    # 7. Log validation failure if there were errors
    if errors:
        log_security_event(
            event_type='VALIDATION_FAILURE',
            severity='ERROR',
            user_id=user_id,
            session_id=session_id,
            resource_type='extraction',
            resource_id=session_id,
            description=f"Model output validation failed: {'; '.join(errors[:3])}",
            details={'error_count': len(errors), 'warning_count': len(warnings)},
            action_taken='REJECTED'
        )
    
    # 8. Log suspicious content if warnings
    if warnings and len([w for w in warnings if 'suspicious' in w.lower()]) > 0:
        log_security_event(
            event_type='SUSPICIOUS_OUTPUT',
            severity='WARNING',
            user_id=user_id,
            session_id=session_id,
            resource_type='extraction',
            resource_id=session_id,
            description=f"Suspicious content found in model output",
            details={'warning_count': len(warnings), 'suspicious_fields_removed': True},
            action_taken='SANITIZED'
        )
    
    return {
        'valid': len(errors) == 0,
        'errors': errors,
        'warnings': warnings,
        'sanitized_output': {
            **output,
            'nodes': sanitized_nodes,
            'edges': sanitized_edges
        }
    }


def get_validation_stats() -> Dict[str, Any]:
    """
    Get validation statistics from Lakebase.
    
    Returns statistics for admin dashboard.
    
    Returns:
        Dict with validation metrics
    """
    from api.scripts.lakebase import get_db_connection
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # All-time validation events (dashboard wants full history)
            cursor.execute("""
                SELECT 
                    COUNT(*) FILTER (WHERE event_type = 'INJECTION_ATTEMPT') as injection_attempts,
                    COUNT(*) FILTER (WHERE event_type = 'VALIDATION_FAILURE') as validation_failures,
                    COUNT(*) FILTER (WHERE event_type = 'SUSPICIOUS_OUTPUT') as suspicious_outputs,
                    COUNT(DISTINCT user_id) as affected_users
                FROM security_events
                WHERE event_type IN ('INJECTION_ATTEMPT', 'VALIDATION_FAILURE', 'SUSPICIOUS_OUTPUT')
            """)
            
            row = cursor.fetchone()
            
            return {
                'injection_attempts_total': row[0] if row else 0,
                'validation_failures_total': row[1] if row else 0,
                'suspicious_outputs_total': row[2] if row else 0,
                'affected_users_total': row[3] if row else 0
            }
    
    except Exception as e:
        print(f"[SECURITY] Error getting validation stats: {e}")
        return {
            'injection_attempts_total': 0,
            'validation_failures_total': 0,
            'suspicious_outputs_total': 0,
            'affected_users_total': 0,
            'error': str(e)
        }

