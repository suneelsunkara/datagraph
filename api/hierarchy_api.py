"""
Hierarchy API - Customer/BU/Usecase Management
Provides REST endpoints for hierarchical multi-tenant structure
"""
from fastapi import APIRouter, HTTPException, Request, Form, Body
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional
from databricks.sdk import WorkspaceClient
from api.scripts.lakebase import (
    get_db_connection,
    LAKEBASE_INSTANCE,
    LAKEBASE_CATALOG,
    LAKEBASE_SCHEMA
)
import uuid
import os
import logging

from api import file_operations as fops
from api.evaluation.evaluator import ScoreConfig, evaluate_extraction
from api.evaluation.type_coverage import (
    compute_type_coverage_against_expected_types,
    compute_type_coverage_custom_universe,
    extract_detected_types,
)
from api.routers.models import get_databricks_serving_endpoints, suggest_model_upgrade

logger = logging.getLogger(__name__)

router = APIRouter()

# Get Unity Catalog configuration
UC_CATALOG = os.environ.get("UC_CATALOG", "partner_demo_catalog")
UC_SCHEMA = os.environ.get("UC_SCHEMA", "datagraph_schema")
UC_VOLUME = os.environ.get("UC_VOLUME", "data")

# ----------------------------------------------------------------------------
# Recommendation helpers (keep consistent with Extract page filtering)
# ----------------------------------------------------------------------------

def _is_model_suitable_for_extraction(ep: dict) -> bool:
    """
    Mirror frontend Extract page "suitable model" filter (capability-driven).
    We still require READY + foundation model elsewhere; this only checks capability metadata.
    """
    if not isinstance(ep, dict):
        return False

    # If backend hasn't populated capability metadata yet, fall back to allowing known providers
    context_chars = ep.get("context_limit_chars")
    provider = str(ep.get("provider") or "").lower()
    if not context_chars:
        return provider in {"openai", "anthropic", "meta", "google"}

    # Minimum output capacity needed for JSON graphs (conservative).
    min_output_tokens = 8000
    mot = ep.get("max_output_tokens")
    if mot is not None:
        try:
            if int(mot) < min_output_tokens:
                return False
        except Exception:
            # If it isn't parseable, don't block.
            pass

    return True


def _models_debug_snapshot(*, eps: list[dict], eligible: list[dict], require_vision: bool, error: str | None) -> dict:
    def _names(items: list[dict], n: int = 5) -> list[str]:
        out: list[str] = []
        for it in items[:n]:
            if isinstance(it, dict):
                out.append(str(it.get("name") or it.get("model_name") or "unknown"))
        return out

    ready = [e for e in eps if isinstance(e, dict) and e.get("state") == "READY"]
    ready_foundation = [e for e in ready if isinstance(e, dict) and e.get("is_foundation_model")]
    return {
        "raw_count": len(eps),
        "ready_count": len(ready),
        "ready_foundation_count": len(ready_foundation),
        "eligible_count": len(eligible),
        "require_vision": require_vision,
        "sample_raw": _names(eps),
        "sample_eligible": _names(eligible),
        "error": error,
    }

# ============================================================================
# MODELS
# ============================================================================

class CustomerCreate(BaseModel):
    customer_name: str = Field(..., min_length=1, max_length=255)
    industry: Optional[str] = Field(None, max_length=100)
    region: Optional[str] = Field(None, max_length=100)
    metadata: Optional[dict] = None

class BUCreate(BaseModel):
    bu_name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    metadata: Optional[dict] = None

class UsecaseCreate(BaseModel):
    usecase_name: str = Field(..., min_length=1, max_length=255)
    usecase_description: Optional[str] = None
    expected_sources: List[str] = Field(default=["sql_sources"])
    tags: Optional[List[str]] = None
    metadata: Optional[dict] = None

# ============================================================================
# HELPER FUNCTIONS
# ============================================================================

def get_current_user_id(request: Request) -> str:
    """
    Get currently authenticated user ID using header-first strategy.
    
    Strategy (no environment detection needed):
    1. Try headers first (X-Forwarded-Email or X-Forwarded-User)
       - Databricks Apps: Headers exist → use them
       - Localhost: Headers don't exist → continue to step 2
    2. Fall back to system username (getpass.getuser())
       - Localhost: Returns system username
       - Databricks Apps: Won't reach here
    
    Returns:
        User ID string (email for Databricks Apps, username for localhost)
    """
    import getpass
    
    try:
        # STEP 1: Try to get user from request headers (Databricks Apps sets these)
        user_email = request.headers.get("X-Forwarded-Email") or request.headers.get("X-Forwarded-User")
        if user_email:
            logger.info(f"[AUTH] User from headers (Databricks Apps): {user_email}")
            return user_email
        
        # STEP 2: No headers found, use system username (localhost development)
        system_user = getpass.getuser()
        logger.info(f"[AUTH] User from system (localhost): {system_user}")
        return system_user
        
    except Exception as e:
        logger.error(f"[AUTH] Error getting user ID: {e}")
        # Final fallback
        try:
            return getpass.getuser()
        except:
            logger.error(f"[AUTH] All methods failed, using 'unknown_user'")
            return "unknown_user"

def create_volume_folder(path: str):
    """Create a folder in Databricks Volume"""
    try:
        import io
        w = WorkspaceClient()
        # Upload a .gitkeep file to create the folder
        content = io.BytesIO(b"# Folder created by hierarchy API\n")
        w.files.upload(f"{path}/.gitkeep", content, overwrite=True)
        logger.info(f"Created Volume folder: {path}")
    except Exception as e:
        logger.error(f"Failed to create Volume folder {path}: {e}")
        raise HTTPException(500, f"Failed to create Volume folder: {str(e)}")


def _get_usecase_context_for_user(*, usecase_id: str, user_id: str) -> Dict[str, str]:
    """
    Returns {customer_id, bu_id, usecase_id} if the user owns the usecase.
    Raises HTTP 404/403-like via 404 message to avoid leaking existence.
    """
    with get_db_connection() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT uc.usecase_id, bu.bu_id, c.customer_id
            FROM usecases uc
            JOIN business_units bu ON uc.bu_id = bu.bu_id
            JOIN customers c ON bu.customer_id = c.customer_id
            WHERE uc.usecase_id = %s AND c.created_by = %s AND uc.active = TRUE
            """,
            (usecase_id, user_id),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(404, "Use case not found or access denied")
        return {"usecase_id": row[0], "bu_id": row[1], "customer_id": row[2]}


def _usecase_ground_truth_relative_path(ctx: Dict[str, str]) -> str:
    return f"customers/{ctx['customer_id']}/{ctx['bu_id']}/{ctx['usecase_id']}/ground_truth/ground_truth.json"


class GroundTruthPayload(BaseModel):
    nodes: List[Dict[str, Any]] = Field(default_factory=list)
    edges: List[Dict[str, Any]] = Field(default_factory=list)
    metadata: Optional[Dict[str, Any]] = None
    version: Optional[str] = "v1"

# ============================================================================
# DEBUG / HEALTH CHECK
# ============================================================================

@router.get("/api/hierarchy/health")
async def health_check():
    """Check if hierarchy API and database connection are working"""
    status = {
        "api": "ok",
        "database": "unknown",
        "lakebase_instance": LAKEBASE_INSTANCE,
        "lakebase_catalog": LAKEBASE_CATALOG,
        "lakebase_schema": LAKEBASE_SCHEMA,
    }
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*) FROM customers")
            count = cursor.fetchone()[0]
            status["database"] = "ok"
            status["customer_count"] = count
    except Exception as e:
        status["database"] = "error"
        status["error"] = str(e)
        logger.error(f"Database health check failed: {e}", exc_info=True)
    
    return status


# ============================================================================
# CUSTOMERS
# ============================================================================

@router.get("/api/hierarchy/customers")
async def list_customers(request: Request):
    """Get all active customers with counts (filtered by user)"""
    user_id = get_current_user_id(request)
    
    # DEBUG: Log user detection and all relevant headers
    print(f"[DEBUG] list_customers called")
    print(f"[DEBUG] Detected user_id: {user_id}")
    print(f"[DEBUG] Request headers:")
    print(f"  X-Forwarded-Email: {request.headers.get('X-Forwarded-Email')}")
    print(f"  X-Forwarded-User: {request.headers.get('X-Forwarded-User')}")
    print(f"  All headers: {dict(request.headers)}")
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            # Get customers with aggregate counts (filtered by user)
            cursor.execute("""
                SELECT 
                    c.customer_id, 
                    c.customer_name, 
                    c.industry, 
                    c.region, 
                    c.created_at, 
                    c.created_by,
                    COUNT(DISTINCT bu.bu_id) as bu_count,
                    COUNT(DISTINCT uc.usecase_id) as usecase_count,
                    COUNT(DISTINCT ex.session_id) as total_extractions
                FROM customers c
                LEFT JOIN business_units bu ON c.customer_id = bu.customer_id AND bu.active = TRUE
                LEFT JOIN usecases uc ON bu.bu_id = uc.bu_id AND uc.active = TRUE
                LEFT JOIN extractions ex ON uc.usecase_id = ex.usecase_id
                WHERE c.active = TRUE AND c.created_by = %s
                GROUP BY c.customer_id, c.customer_name, c.industry, c.region, c.created_at, c.created_by
                ORDER BY c.customer_name
            """, (user_id,))
            rows = cursor.fetchall()
            
            return [
                {
                    "customer_id": r[0],
                    "customer_name": r[1],
                    "industry": r[2],
                    "region": r[3],
                    "created_at": str(r[4]),
                    "created_by": r[5],
                    "bu_count": r[6],
                    "usecase_count": r[7],
                    "total_extractions": r[8]
                }
                for r in rows
            ]
    except Exception as e:
        logger.error(f"Error listing customers: {e}")
        raise HTTPException(500, f"Database error: {str(e)}")


@router.post("/api/hierarchy/customers")
async def create_customer(customer: CustomerCreate, request: Request):
    """Create new customer - metadata only in Lakebase, no Volume folders yet"""
    customer_id = str(uuid.uuid4())
    user_id = get_current_user_id(request)
    
    # DEBUG: Log user detection during customer creation
    print(f"[DEBUG] create_customer called")
    print(f"[DEBUG] Detected user_id: {user_id}")
    print(f"[DEBUG] Request headers:")
    print(f"  X-Forwarded-Email: {request.headers.get('X-Forwarded-Email')}")
    print(f"  X-Forwarded-User: {request.headers.get('X-Forwarded-User')}")
    
    try:
        from .scripts.lakebase import insert_customer
        
        # Use centralized insert function
        success = insert_customer(
            customer_id=customer_id,
            customer_name=customer.customer_name,
            created_by=user_id,
            industry=customer.industry,
            region=customer.region,
            metadata=customer.metadata
        )
        
        if not success:
            raise HTTPException(500, "Failed to create customer in database")
        
        # NOTE: No Volume folder creation yet - folders created when usecase is created
        logger.info(f"Customer created in Lakebase: {customer_id} - {customer.customer_name}")
        
        return {
            "customer_id": customer_id,
            "customer_name": customer.customer_name,
            "message": "Customer created successfully"
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating customer: {e}")
        if "unique" in str(e).lower():
            raise HTTPException(400, f"Customer name '{customer.customer_name}' already exists")
        raise HTTPException(500, f"Database error: {str(e)}")


@router.get("/api/hierarchy/customers/{customer_id}")
async def get_customer_tree(customer_id: str, request: Request):
    """Get customer with full hierarchy (BUs and usecases) - filtered by user"""
    user_id = get_current_user_id(request)
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Get customer (verify ownership)
            cursor.execute("""
                SELECT customer_id, customer_name, industry, region
                FROM customers
                WHERE customer_id = %s AND active = TRUE AND created_by = %s
            """, (customer_id, user_id))
            customer = cursor.fetchone()
            
            if not customer:
                raise HTTPException(404, "Customer not found")
            
            # Get BUs with usecase counts
            cursor.execute("""
                SELECT bu.bu_id, bu.bu_name, bu.description,
                       COUNT(uc.usecase_id) as usecase_count
                FROM business_units bu
                LEFT JOIN usecases uc ON bu.bu_id = uc.bu_id AND uc.active = TRUE
                WHERE bu.customer_id = %s AND bu.active = TRUE
                GROUP BY bu.bu_id, bu.bu_name, bu.description
                ORDER BY bu.bu_name
            """, (customer_id,))
            bus = cursor.fetchall()
            
            business_units = []
            for bu in bus:
                # Get usecases with extraction counts
                cursor.execute("""
                    SELECT uc.usecase_id, uc.usecase_name, uc.usecase_description,
                           uc.expected_sources, uc.tags,
                           COUNT(ex.session_id) as extraction_count
                    FROM usecases uc
                    LEFT JOIN extractions ex ON uc.usecase_id = ex.usecase_id
                    WHERE uc.bu_id = %s AND uc.active = TRUE
                    GROUP BY uc.usecase_id, uc.usecase_name, uc.usecase_description,
                             uc.expected_sources, uc.tags
                    ORDER BY uc.usecase_name
                """, (bu[0],))
                usecases = cursor.fetchall()
                
                # Build usecases list and calculate total extractions
                usecases_list = [
                    {
                        "usecase_id": uc[0],
                        "usecase_name": uc[1],
                        "usecase_description": uc[2],
                        "expected_sources": uc[3],
                        "tags": uc[4],
                        "extraction_count": uc[5]
                    }
                    for uc in usecases
                ]
                
                # Sum up all extraction counts for this BU
                total_extractions = sum(uc["extraction_count"] for uc in usecases_list)
                
                business_units.append({
                    "bu_id": bu[0],
                    "bu_name": bu[1],
                    "description": bu[2],
                    "usecase_count": bu[3],
                    "total_extractions": total_extractions,
                    "usecases": usecases_list
                })
            
            return {
                "customer_id": customer[0],
                "customer_name": customer[1],
                "industry": customer[2],
                "region": customer[3],
                "business_units": business_units
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting customer tree: {e}")
        raise HTTPException(500, f"Database error: {str(e)}")


# ============================================================================
# BUSINESS UNITS
# ============================================================================

@router.post("/api/hierarchy/customers/{customer_id}/business-units")
async def create_business_unit(customer_id: str, bu: BUCreate, request: Request):
    """Create new business unit under customer - metadata only in Lakebase"""
    bu_id = str(uuid.uuid4())
    user_id = get_current_user_id(request)
    
    try:
        # Verify customer exists AND user owns it
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT 1 FROM customers 
                WHERE customer_id = %s AND active = TRUE AND created_by = %s
            """, (customer_id, user_id))
            if not cursor.fetchone():
                raise HTTPException(404, "Customer not found or access denied")
        
        # Use centralized insert function
        from .scripts.lakebase import insert_business_unit
        success = insert_business_unit(
            bu_id=bu_id,
            bu_name=bu.bu_name,
            customer_id=customer_id,
            created_by=user_id,
            description=bu.description,
            metadata=bu.metadata
        )
        
        if not success:
            raise HTTPException(500, "Failed to create business unit in database")
        
        # NOTE: No Volume folder creation yet - folders created when usecase is created
        logger.info(f"Business unit created in Lakebase: {bu_id} - {bu.bu_name}")
        
        return {
            "bu_id": bu_id,
            "bu_name": bu.bu_name,
            "customer_id": customer_id,
            "message": "Business unit created successfully"
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating BU: {e}")
        if "unique" in str(e).lower():
            raise HTTPException(400, f"Business unit '{bu.bu_name}' already exists in this customer")
        raise HTTPException(500, f"Database error: {str(e)}")


# ============================================================================
# USE CASES
# ============================================================================

@router.post("/api/hierarchy/business-units/{bu_id}/usecases")
async def create_usecase(bu_id: str, usecase: UsecaseCreate, request: Request):
    """Create new use case under business unit"""
    usecase_id = str(uuid.uuid4())
    user_id = get_current_user_id(request)
    
    try:
        # Get customer_id and verify BU exists AND user owns the parent customer
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT bu.customer_id 
                FROM business_units bu
                JOIN customers c ON bu.customer_id = c.customer_id
                WHERE bu.bu_id = %s AND bu.active = TRUE AND c.created_by = %s
            """, (bu_id, user_id))
            result = cursor.fetchone()
            
            if not result:
                raise HTTPException(404, "Business unit not found or access denied")
            
            customer_id = result[0]
        
        # Use centralized insert function
        from .scripts.lakebase import insert_usecase
        success = insert_usecase(
            usecase_id=usecase_id,
            usecase_name=usecase.usecase_name,
            bu_id=bu_id,
            customer_id=customer_id,
            created_by=user_id,
            usecase_description=usecase.usecase_description,
            tags=usecase.tags,
            expected_sources=usecase.expected_sources,
            metadata=usecase.metadata
        )
        
        if not success:
            raise HTTPException(500, "Failed to create usecase in database")
        
        # Create Volume folders (inputs and extracts)
        base_path = f"/Volumes/{UC_CATALOG}/{UC_SCHEMA}/{UC_VOLUME}/customers/{customer_id}/{bu_id}/{usecase_id}"
        
        for subdir in ["inputs", "extracts"]:
            folder_path = f"{base_path}/{subdir}"
            create_volume_folder(folder_path)
        
        return {
            "usecase_id": usecase_id,
            "usecase_name": usecase.usecase_name,
            "bu_id": bu_id,
            "customer_id": customer_id,
            "message": "Use case created successfully"
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating usecase: {e}")
        if "unique" in str(e).lower():
            raise HTTPException(400, f"Use case '{usecase.usecase_name}' already exists in this business unit")
        raise HTTPException(500, f"Database error: {str(e)}")


@router.get("/api/hierarchy/business-units/{bu_id}")
async def get_business_unit(bu_id: str, request: Request):
    """Get business unit details with hierarchy context - filtered by user"""
    user_id = get_current_user_id(request)
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Get BU details with customer info (filtered by user ownership)
            cursor.execute("""
                SELECT 
                    b.bu_id,
                    b.bu_name,
                    b.description,
                    b.customer_id,
                    c.customer_name,
                    c.industry,
                    c.region
                FROM business_units b
                JOIN customers c ON b.customer_id = c.customer_id
                WHERE b.bu_id = %s AND c.created_by = %s
            """, (bu_id, user_id))
            
            row = cursor.fetchone()
            if not row:
                raise HTTPException(404, f"Business unit not found or access denied")
            
            # Get usecases for this BU with extraction counts
            cursor.execute("""
                SELECT 
                    u.usecase_id,
                    u.usecase_name,
                    u.usecase_description,
                    u.expected_sources,
                    u.tags,
                    u.active,
                    u.created_at,
                    COUNT(e.session_id) as extraction_count
                FROM usecases u
                LEFT JOIN extractions e ON u.usecase_id = e.usecase_id
                WHERE u.bu_id = %s
                GROUP BY u.usecase_id, u.usecase_name, u.usecase_description, 
                         u.expected_sources, u.tags, u.active, u.created_at
                ORDER BY u.created_at DESC
            """, (bu_id,))
            usecase_rows = cursor.fetchall()
            
            usecases = []
            for uc_row in usecase_rows:
                usecases.append({
                    "usecase_id": uc_row[0],
                    "usecase_name": uc_row[1],
                    "usecase_description": uc_row[2],
                    "expected_sources": uc_row[3] or [],
                    "tags": uc_row[4] or [],
                    "is_active": uc_row[5],
                    "created_at": uc_row[6].isoformat() if uc_row[6] else None,
                    "extraction_count": uc_row[7]
                })
            
            cursor.close()
            
            return {
                "bu_id": row[0],
                "bu_name": row[1],
                "bu_description": row[2],
                "customer_id": row[3],
                "customer_name": row[4],
                "customer_industry": row[5],
                "customer_region": row[6],
                "usecase_count": len(usecases),
                "usecases": usecases
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching business unit: {e}")
        raise HTTPException(500, f"Database error: {str(e)}")


@router.get("/api/hierarchy/usecases/{usecase_id}")
async def get_usecase(usecase_id: str, request: Request):
    """Get usecase details with hierarchy context - filtered by user"""
    user_id = get_current_user_id(request)
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT 
                    uc.usecase_id, uc.usecase_name, uc.usecase_description,
                    uc.expected_sources, uc.tags,
                    bu.bu_id, bu.bu_name,
                    c.customer_id, c.customer_name
                FROM usecases uc
                JOIN business_units bu ON uc.bu_id = bu.bu_id
                JOIN customers c ON bu.customer_id = c.customer_id
                WHERE uc.usecase_id = %s AND uc.active = TRUE AND c.created_by = %s
            """, (usecase_id, user_id))
            row = cursor.fetchone()
            
            if not row:
                raise HTTPException(404, "Use case not found")
            
            return {
                "usecase_id": row[0],
                "usecase_name": row[1],
                "usecase_description": row[2],
                "expected_sources": row[3],
                "tags": row[4],
                "bu_id": row[5],
                "bu_name": row[6],
                "customer_id": row[7],
                "customer_name": row[8]
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting usecase: {e}")
        raise HTTPException(500, f"Database error: {str(e)}")


# ============================================================================
# EXTRACTIONS
# ============================================================================

@router.get("/api/hierarchy/usecases/{usecase_id}/extractions")
async def list_usecase_extractions(usecase_id: str, request: Request, limit: int = 50, offset: int = 0):
    """List all extractions for a use case - filtered by user"""
    user_id = get_current_user_id(request)
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Verify user owns this usecase
            cursor.execute("""
                SELECT 1 FROM usecases uc
                JOIN business_units bu ON uc.bu_id = bu.bu_id
                JOIN customers c ON bu.customer_id = c.customer_id
                WHERE uc.usecase_id = %s AND c.created_by = %s
            """, (usecase_id, user_id))
            
            if not cursor.fetchone():
                raise HTTPException(404, "Use case not found or access denied")
            
            # Get total count
            cursor.execute("""
                SELECT COUNT(*) FROM extractions WHERE usecase_id = %s
            """, (usecase_id,))
            total = cursor.fetchone()[0]
            
            # Get paginated results
            cursor.execute("""
                SELECT 
                    session_id, source_type, status, file_count, file_size_mb,
                    node_count, edge_count, confidence, source_product, model_name,
                    processing_time_seconds, created_at, created_by, completed_at,
                    input_path, result_file_path
                FROM extractions
                WHERE usecase_id = %s
                ORDER BY created_at DESC
                LIMIT %s OFFSET %s
            """, (usecase_id, limit, offset))
            rows = cursor.fetchall()
            
            return {
                "total": total,
                "limit": limit,
                "offset": offset,
                "extractions": [
                    {
                        "session_id": r[0],
                        "source_type": r[1],
                        "status": r[2],
                        "file_count": r[3],
                        "file_size_mb": float(r[4]) if r[4] else None,
                        "node_count": r[5],
                        "edge_count": r[6],
                        "confidence": r[7] if r[7] is not None else 0,  # NEW: confidence from Lakebase
                        "source_product": r[8],
                        "model_name": r[9],
                        "processing_time_seconds": float(r[10]) if r[10] else None,
                        "created_at": str(r[11]),
                        "created_by": r[12],
                        "completed_at": str(r[13]) if r[13] else None,
                        "input_path": r[14],
                        "result_file_path": r[15]
                    }
                    for r in rows
                ]
            }
    
    except Exception as e:
        logger.error(f"Error listing extractions: {e}")
        raise HTTPException(500, f"Database error: {str(e)}")


# ============================================================================
# EVALUATIONS (GROUND TRUTH vs EXTRACTION)
# ============================================================================

@router.get("/api/hierarchy/usecases/{usecase_id}/ground-truth")
async def get_usecase_ground_truth(usecase_id: str, request: Request):
    """Get ground truth JSON for a use case (user-scoped)."""
    user_id = get_current_user_id(request)
    ctx = _get_usecase_context_for_user(usecase_id=usecase_id, user_id=user_id)
    rel_path = _usecase_ground_truth_relative_path(ctx)
    full_path = fops.get_full_path(rel_path)
    if not fops.file_exists(full_path):
        raise HTTPException(404, "Ground truth not found for this use case")
    try:
        return fops.read_json_file(full_path)
    except Exception as e:
        raise HTTPException(500, f"Failed to read ground truth: {str(e)}")


@router.post("/api/hierarchy/usecases/{usecase_id}/ground-truth")
async def upsert_usecase_ground_truth(
    usecase_id: str,
    request: Request,
    payload: GroundTruthPayload = Body(...),
):
    """
    Save/replace ground truth JSON for a use case (user-scoped).
    Expected format: { nodes: [...], edges: [...] } (metadata optional).
    """
    user_id = get_current_user_id(request)
    ctx = _get_usecase_context_for_user(usecase_id=usecase_id, user_id=user_id)
    rel_path = _usecase_ground_truth_relative_path(ctx)
    full_path = fops.get_full_path(rel_path)

    # Ensure directory exists
    dir_path = full_path.rsplit("/", 1)[0]
    if not fops.ensure_directory_exists(dir_path):
        raise HTTPException(500, "Failed to create ground truth directory")

    ok = fops.write_json_file(full_path, payload.model_dump())
    if not ok:
        raise HTTPException(500, "Failed to save ground truth")
    return {"success": True, "ground_truth_path": rel_path}


@router.get("/api/hierarchy/usecases/{usecase_id}/evaluations")
async def list_usecase_evaluations(
    usecase_id: str,
    request: Request,
    limit: int = 50,
    offset: int = 0,
    baseline_session_id: str | None = None,
    w_objects: float = 0.6,
    w_dependencies: float = 0.4,
    pass_score_threshold: float = 80.0,
    min_object_recall: float = 0.7,
    min_dependency_recall: float = 0.6,
):
    """
    Evaluate each extraction run for a use case.

    Type-based "ground truth" is source-specific:
    - SQL + merged: baseline-based expected types (from baseline run output)
    - Databricks catalog: Databricks-specific object types as ground truth (table/view/function/procedure/volume)
    - Image / PowerBI: no type ground truth; if extraction completed -> pass
    """
    user_id = get_current_user_id(request)
    ctx = _get_usecase_context_for_user(usecase_id=usecase_id, user_id=user_id)

    # NOTE: Curated ground-truth JSON is intentionally not required for type-based evaluation.
    # The endpoint focuses on baseline type ground truth to avoid dependency on manual GT artifacts.
    gt_rel = _usecase_ground_truth_relative_path(ctx)

    score_cfg = ScoreConfig(
        w_objects=w_objects,
        w_dependencies=w_dependencies,
        pass_score_threshold=pass_score_threshold,
        min_object_recall=min_object_recall,
        min_dependency_recall=min_dependency_recall,
    )

    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                SELECT
                    session_id, source_type, status, created_at, completed_at,
                    confidence, result_file_path, model_name, source_product
                FROM extractions
                WHERE usecase_id = %s
                ORDER BY created_at DESC
                LIMIT %s OFFSET %s
                """,
                (usecase_id, limit, offset),
            )
            rows = cursor.fetchall()

            # Determine baselines (SQL vs Databricks)
            sql_baseline_row = None
            databricks_baseline_row = None

            if baseline_session_id:
                cursor.execute(
                    """
                    SELECT session_id, source_type, status, result_file_path
                    FROM extractions
                    WHERE usecase_id = %s AND session_id = %s
                    """,
                    (usecase_id, baseline_session_id),
                )
                chosen = cursor.fetchone()
                if chosen:
                    _, c_source_type, _, _ = chosen
                    cst = str(c_source_type or "").lower().strip()
                    if cst in {"databricks", "databricks_catalog"}:
                        databricks_baseline_row = chosen
                    else:
                        sql_baseline_row = chosen

            if not sql_baseline_row:
                cursor.execute(
                    """
                    SELECT session_id, source_type, status, result_file_path
                    FROM extractions
                    WHERE usecase_id = %s
                      AND status = 'completed'
                      AND result_file_path IS NOT NULL
                      AND source_type IN ('merged', 'sql', 'sql_sources')
                    ORDER BY (CASE WHEN source_type = 'merged' THEN 0 WHEN source_type IN ('sql', 'sql_sources') THEN 1 ELSE 2 END),
                             created_at DESC
                    LIMIT 1
                    """,
                    (usecase_id,),
                )
                sql_baseline_row = cursor.fetchone()

            if not databricks_baseline_row:
                cursor.execute(
                    """
                    SELECT session_id, source_type, status, result_file_path
                    FROM extractions
                    WHERE usecase_id = %s
                      AND status = 'completed'
                      AND result_file_path IS NOT NULL
                      AND source_type IN ('databricks', 'databricks_catalog')
                    ORDER BY created_at DESC
                    LIMIT 1
                    """,
                    (usecase_id,),
                )
                databricks_baseline_row = cursor.fetchone()

        def _full_path(maybe_rel: str | None) -> str | None:
            if not maybe_rel:
                return None
            return (
                str(maybe_rel)
                if str(maybe_rel).startswith("/Volumes/") or str(maybe_rel).startswith("/")
                else fops.get_full_path(str(maybe_rel))
            )

        def _extract_nodes_edges_any(payload: dict) -> tuple[list[dict], list[dict]]:
            details = payload.get("details")
            if isinstance(details, dict):
                nodes = details.get("nodes")
                edges = details.get("edges")
                if isinstance(nodes, list) and isinstance(edges, list):
                    return nodes, edges
            nodes = payload.get("nodes")
            edges = payload.get("edges")
            return (nodes if isinstance(nodes, list) else [], edges if isinstance(edges, list) else [])

        def _norm(s: str | None) -> str:
            return str(s or "").lower().strip()

        def _edge_sig(e: dict) -> str:
            return f"{_norm(e.get('from'))}→{_norm(e.get('to'))}→{_norm(e.get('type') or 'unknown')}"

        def _build_baseline_sets(b_json: dict) -> dict:
            nodes, edges = _extract_nodes_edges_any(b_json)
            node_map: dict[str, dict] = {}
            for n in nodes:
                raw_id = n.get("id") or n.get("name")
                if not raw_id:
                    continue
                node_map[_norm(raw_id)] = {"id": raw_id, "type": n.get("type") or "unknown"}
            edge_map: dict[str, dict] = {}
            for e in edges:
                if not e.get("from") or not e.get("to"):
                    continue
                sig = _edge_sig(e)
                edge_map[sig] = {"from": e.get("from"), "to": e.get("to"), "type": e.get("type") or "unknown"}
            detected_types = extract_detected_types(b_json)
            return {
                "expected_node_types": detected_types["node_types"],
                "expected_edge_types": detected_types["edge_types"],
                "node_map": node_map,
                "edge_map": edge_map,
            }

        baselines: dict[str, dict | None] = {"sql": None, "databricks": None}

        sql_expected_node_types: set[str] = set()
        sql_expected_edge_types: set[str] = set()
        sql_node_map: dict[str, dict] = {}
        sql_edge_map: dict[str, dict] = {}

        db_expected_node_types: set[str] = set()
        db_expected_edge_types: set[str] = set()
        db_node_map: dict[str, dict] = {}
        db_edge_map: dict[str, dict] = {}

        if sql_baseline_row:
            b_session_id, b_source_type, b_status, b_result_file_path = sql_baseline_row
            baselines["sql"] = {"session_id": b_session_id, "source_type": b_source_type, "status": b_status}
            b_full = _full_path(b_result_file_path)
            if b_status == "completed" and b_full and fops.file_exists(b_full):
                try:
                    b_json = fops.read_json_file(b_full)
                    b_sets = _build_baseline_sets(b_json)
                    sql_expected_node_types = b_sets["expected_node_types"]
                    sql_expected_edge_types = b_sets["expected_edge_types"]
                    sql_node_map = b_sets["node_map"]
                    sql_edge_map = b_sets["edge_map"]
                except Exception:
                    baselines["sql"] = {**baselines["sql"], "error": "Failed to load SQL baseline result JSON"}
            elif b_full and not fops.file_exists(b_full):
                baselines["sql"] = {**baselines["sql"], "error": "SQL baseline result file not found"}

        if databricks_baseline_row:
            b_session_id, b_source_type, b_status, b_result_file_path = databricks_baseline_row
            baselines["databricks"] = {"session_id": b_session_id, "source_type": b_source_type, "status": b_status}
            b_full = _full_path(b_result_file_path)
            if b_status == "completed" and b_full and fops.file_exists(b_full):
                try:
                    b_json = fops.read_json_file(b_full)
                    b_sets = _build_baseline_sets(b_json)
                    db_expected_node_types = b_sets["expected_node_types"]
                    db_expected_edge_types = b_sets["expected_edge_types"]
                    db_node_map = b_sets["node_map"]
                    db_edge_map = b_sets["edge_map"]
                except Exception:
                    baselines["databricks"] = {**baselines["databricks"], "error": "Failed to load Databricks baseline result JSON"}
            elif b_full and not fops.file_exists(b_full):
                baselines["databricks"] = {**baselines["databricks"], "error": "Databricks baseline result file not found"}

        evaluations: List[Dict[str, Any]] = []
        # Centralized model policy comes from /api/databricks/serving-endpoints logic.
        # Fetch once per request to avoid repeated Databricks control-plane calls.
        _models_payload: dict | None = None
        _models_list: list[dict] = []
        _models_error: str | None = None

        def _get_models_list() -> list[dict]:
            nonlocal _models_payload, _models_list
            if _models_payload is None:
                try:
                    _models_payload = get_databricks_serving_endpoints()
                    eps = _models_payload.get("endpoints") if isinstance(_models_payload, dict) else None
                    _models_list = eps if isinstance(eps, list) else []
                except Exception:
                    nonlocal _models_error
                    _models_error = "get_databricks_serving_endpoints() failed"
                    _models_list = []
            return _models_list

        def _get_models_for_recommendation(source_type_norm: str) -> tuple[list[dict], dict]:
            eps = _get_models_list()
            require_vision = source_type_norm in {"image_sources", "image", "vision"}
            eligible: list[dict] = []
            for ep in eps:
                if not isinstance(ep, dict):
                    continue
                if ep.get("state") != "READY":
                    continue
                if not ep.get("is_foundation_model"):
                    continue
                if require_vision and not ep.get("supports_vision"):
                    continue
                if not _is_model_suitable_for_extraction(ep):
                    continue
                eligible.append(ep)
            debug = _models_debug_snapshot(
                eps=[e for e in eps if isinstance(e, dict)],
                eligible=eligible,
                require_vision=require_vision,
                error=_models_error,
            )
            return eligible, debug

        for r in rows:
            session_id, source_type, status, created_at, completed_at, confidence, result_file_path, model_name, source_product = r
            st = str(source_type or "").lower().strip()
            success_rate_threshold = 80

            item: Dict[str, Any] = {
                "session_id": session_id,
                "source_type": source_type,
                "status": status,
                "created_at": str(created_at),
                "completed_at": str(completed_at) if completed_at else None,
                # Will be overwritten below with evaluation-based confidence (not model-reported)
                "extraction_confidence": confidence if confidence is not None else 0,
                "model_reported_confidence": confidence if confidence is not None else 0,
                "result_file_path": result_file_path,
                "model_name": model_name,
                "source_product": source_product,
                "recommendation": None,
                "artifacts": {
                    "output_json": f"/api/hierarchy/extractions/{session_id}/output-json",
                    "input_files": f"/api/hierarchy/extractions/{session_id}/input-files",
                },
            }

            # Result column: reflect extraction success/error ONLY (not evaluation)
            if str(status) == "completed":
                item["result"] = {"status": "pass", "reason": "completed"}
            elif str(status) == "failed":
                item["result"] = {"status": "fail", "reason": "failed"}
            else:
                item["result"] = {"status": "na", "reason": str(status)}

            if status != "completed" or not result_file_path:
                item["evaluation"] = None
                item["type_coverage"] = None
                item["error"] = "Extraction not completed or missing result_file_path"
                item["diff"] = None
                # Recommend purely based on Success Rate + misses (no other conditions).
                sr = int(item["extraction_confidence"] or 0)
                should_reco = (sr < success_rate_threshold)
                if should_reco:
                    models_for_rec, models_debug = _get_models_for_recommendation(st)
                    item["recommendation"] = suggest_model_upgrade(
                        source_type=st,
                        missed_objects_count=0,
                        missed_dependencies_count=0,
                        success_rate=sr,
                        success_rate_threshold=success_rate_threshold,
                        current_model_name=model_name or source_product,
                        serving_endpoints=models_for_rec,
                    )
                    if isinstance(item.get("recommendation"), dict) and item["recommendation"].get("model") is None:
                        item["recommendation"]["debug"] = models_debug
                evaluations.append(item)
                continue

            full_result_path = _full_path(result_file_path)

            if not full_result_path or not fops.file_exists(full_result_path):
                item["evaluation"] = None
                item["type_coverage"] = None
                item["error"] = f"Result file not found: {result_file_path}"
                item["diff"] = None
                sr = int(item["extraction_confidence"] or 0)
                should_reco = (sr < success_rate_threshold)
                if should_reco:
                    models_for_rec, models_debug = _get_models_for_recommendation(st)
                    item["recommendation"] = suggest_model_upgrade(
                        source_type=st,
                        missed_objects_count=0,
                        missed_dependencies_count=0,
                        success_rate=sr,
                        success_rate_threshold=success_rate_threshold,
                        current_model_name=model_name or source_product,
                        serving_endpoints=models_for_rec,
                    )
                    if isinstance(item.get("recommendation"), dict) and item["recommendation"].get("model") is None:
                        item["recommendation"]["debug"] = models_debug
                evaluations.append(item)
                continue

            try:
                detected = fops.read_json_file(full_result_path)

                # 1) Image + PowerBI: no type ground truth
                if st in {"image_sources", "image", "vision", "non_sql_sources", "non_sql"}:
                    item["type_coverage"] = None
                    item["evaluation"] = None
                    item["diff"] = None
                    # No ground truth for these sources today. Treat any non-empty extraction as 100%,
                    # and empty output as 0% (failure).
                    nodes_now, edges_now = _extract_nodes_edges_any(detected if isinstance(detected, dict) else {})
                    total_items = len(nodes_now) + len(edges_now)
                    item["extraction_confidence"] = 100 if total_items > 0 else 0
                    sr = int(item["extraction_confidence"] or 0)
                    should_reco = (sr < success_rate_threshold)
                    if should_reco:
                        models_for_rec, models_debug = _get_models_for_recommendation(st)
                        item["recommendation"] = suggest_model_upgrade(
                            source_type=st,
                            missed_objects_count=0,
                            missed_dependencies_count=0,
                            success_rate=sr,
                            success_rate_threshold=success_rate_threshold,
                            current_model_name=model_name or source_product,
                            serving_endpoints=models_for_rec,
                        )
                        if isinstance(item.get("recommendation"), dict) and item["recommendation"].get("model") is None:
                            item["recommendation"]["debug"] = models_debug

                # 2) Databricks catalog: baseline (databricks) for type coverage + missed object names
                elif st in {"databricks", "databricks_catalog"}:
                    universe_node_types = {"table", "view", "function", "procedure", "volume", "model"}
                    universe_edge_types = {"lineage", "references"}

                    item["type_coverage"] = (
                        compute_type_coverage_custom_universe(
                            universe_node_types=universe_node_types,
                            universe_edge_types=universe_edge_types,
                            expected_node_types=set(db_expected_node_types),
                            expected_edge_types=set(db_expected_edge_types),
                            extraction_json=detected,
                        )
                        if (db_expected_node_types or db_expected_edge_types)
                        else None
                    )
                    nodes_now, edges_now = _extract_nodes_edges_any(detected if isinstance(detected, dict) else {})
                    now_node_keys = {_norm(n.get("id") or n.get("name")) for n in nodes_now if (n.get("id") or n.get("name"))}
                    now_edge_keys = {_edge_sig(e) for e in edges_now if e.get("from") and e.get("to")}
                    missed_nodes = [db_node_map[k] for k in db_node_map.keys() if k not in now_node_keys]
                    missed_edges = [db_edge_map[k] for k in db_edge_map.keys() if k not in now_edge_keys]
                    item["diff"] = {
                        "missed_objects": missed_nodes[:500],
                        "missed_dependencies": missed_edges[:500],
                        "missed_objects_count": len(missed_nodes),
                        "missed_dependencies_count": len(missed_edges),
                    }
                    item["evaluation"] = None
                    # Confidence based on completeness vs baseline (objects + deps)
                    baseline_nodes = len(db_node_map)
                    baseline_edges = len(db_edge_map)
                    det_nodes = max(0, baseline_nodes - len(missed_nodes))
                    det_edges = max(0, baseline_edges - len(missed_edges))
                    node_ratio = (det_nodes / baseline_nodes) if baseline_nodes > 0 else 1.0
                    edge_ratio = (det_edges / baseline_edges) if baseline_edges > 0 else 1.0
                    item["extraction_confidence"] = int(round(100 * (0.6 * node_ratio + 0.4 * edge_ratio)))

                    missed_total = len(missed_nodes) + len(missed_edges)
                    sr = int(item["extraction_confidence"] or 0)
                    should_reco = (missed_total > 0) or (sr < success_rate_threshold)
                    if should_reco:
                        models_for_rec, models_debug = _get_models_for_recommendation(st)
                        item["recommendation"] = suggest_model_upgrade(
                            source_type=st,
                            missed_objects_count=len(missed_nodes),
                            missed_dependencies_count=len(missed_edges),
                            success_rate=sr,
                            success_rate_threshold=success_rate_threshold,
                            current_model_name=model_name or source_product,
                            serving_endpoints=models_for_rec,
                        )
                        if isinstance(item.get("recommendation"), dict) and item["recommendation"].get("model") is None:
                            item["recommendation"]["debug"] = models_debug

                # 3) SQL + merged: baseline-based expected types
                elif st in {"sql", "sql_sources", "merged"}:
                    if sql_expected_node_types or sql_expected_edge_types:
                        item["type_coverage"] = compute_type_coverage_against_expected_types(
                            expected_node_types=set(sql_expected_node_types),
                            expected_edge_types=set(sql_expected_edge_types),
                            extraction_json=detected,
                        )
                    else:
                        item["type_coverage"] = None
                    item["evaluation"] = None
                    nodes_now, edges_now = _extract_nodes_edges_any(detected if isinstance(detected, dict) else {})
                    now_node_keys = {_norm(n.get("id") or n.get("name")) for n in nodes_now if (n.get("id") or n.get("name"))}
                    now_edge_keys = {_edge_sig(e) for e in edges_now if e.get("from") and e.get("to")}
                    missed_nodes = [sql_node_map[k] for k in sql_node_map.keys() if k not in now_node_keys]
                    missed_edges = [sql_edge_map[k] for k in sql_edge_map.keys() if k not in now_edge_keys]
                    item["diff"] = {
                        "missed_objects": missed_nodes[:500],
                        "missed_dependencies": missed_edges[:500],
                        "missed_objects_count": len(missed_nodes),
                        "missed_dependencies_count": len(missed_edges),
                    }
                    baseline_nodes = len(sql_node_map)
                    baseline_edges = len(sql_edge_map)
                    det_nodes = max(0, baseline_nodes - len(missed_nodes))
                    det_edges = max(0, baseline_edges - len(missed_edges))
                    node_ratio = (det_nodes / baseline_nodes) if baseline_nodes > 0 else 1.0
                    edge_ratio = (det_edges / baseline_edges) if baseline_edges > 0 else 1.0
                    item["extraction_confidence"] = int(round(100 * (0.6 * node_ratio + 0.4 * edge_ratio)))

                    missed_total = len(missed_nodes) + len(missed_edges)
                    sr = int(item["extraction_confidence"] or 0)
                    should_reco = (missed_total > 0) or (sr < success_rate_threshold)
                    if should_reco:
                        models_for_rec, models_debug = _get_models_for_recommendation(st)
                        item["recommendation"] = suggest_model_upgrade(
                            source_type=st,
                            missed_objects_count=len(missed_nodes),
                            missed_dependencies_count=len(missed_edges),
                            success_rate=sr,
                            success_rate_threshold=success_rate_threshold,
                            current_model_name=model_name or source_product,
                            serving_endpoints=models_for_rec,
                        )
                        if isinstance(item.get("recommendation"), dict) and item["recommendation"].get("model") is None:
                            item["recommendation"]["debug"] = models_debug

                # Other sources: treat as pass if completed
                else:
                    item["type_coverage"] = None
                    item["evaluation"] = None
                    item["diff"] = None
                    nodes_now, edges_now = _extract_nodes_edges_any(detected if isinstance(detected, dict) else {})
                    total_items = len(nodes_now) + len(edges_now)
                    item["extraction_confidence"] = 70 if total_items > 0 else 0
                    sr = int(item["extraction_confidence"] or 0)
                    should_reco = (sr < success_rate_threshold)
                    if should_reco:
                        models_for_rec, models_debug = _get_models_for_recommendation(st)
                        item["recommendation"] = suggest_model_upgrade(
                            source_type=st,
                            missed_objects_count=0,
                            missed_dependencies_count=0,
                            success_rate=sr,
                            success_rate_threshold=success_rate_threshold,
                            current_model_name=model_name or source_product,
                            serving_endpoints=models_for_rec,
                        )
                        if isinstance(item.get("recommendation"), dict) and item["recommendation"].get("model") is None:
                            item["recommendation"]["debug"] = models_debug
            except Exception as e:
                item["evaluation"] = None
                item["type_coverage"] = None
                item["error"] = f"Evaluation failed: {type(e).__name__}: {str(e)}"
                item["diff"] = None
                # On evaluation errors, recommend only if Success Rate is low (miss counts unknown).
                sr = int(item["extraction_confidence"] or 0)
                if sr < success_rate_threshold:
                    models_for_rec, models_debug = _get_models_for_recommendation(st)
                    item["recommendation"] = suggest_model_upgrade(
                        source_type=st,
                        missed_objects_count=0,
                        missed_dependencies_count=0,
                        success_rate=sr,
                        success_rate_threshold=success_rate_threshold,
                        current_model_name=model_name or source_product,
                        serving_endpoints=models_for_rec,
                    )
                    if isinstance(item.get("recommendation"), dict) and item["recommendation"].get("model") is None:
                        item["recommendation"]["debug"] = models_debug

            evaluations.append(item)

        return {
            "usecase_id": usecase_id,
            "baseline": baselines.get("sql"),
            "baselines": baselines,
            "ground_truth": {"exists": False, "path": gt_rel},
            "evaluations": evaluations,
        }
    except Exception as e:
        logger.error(f"Error listing evaluations: {e}")
        raise HTTPException(500, f"Database error: {str(e)}")


@router.get("/api/hierarchy/extractions/{session_id}")
async def get_extraction_details(session_id: str):
    """Get extraction details"""
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT 
                    e.session_id, e.usecase_id, e.source_type, e.status,
                    e.file_count, e.file_size_mb, e.node_count, e.edge_count,
                    e.source_product, e.model_name, e.strategy,
                    e.processing_time_seconds, e.created_at, e.created_by,
                    e.completed_at, e.input_path, e.result_file_path,
                    e.error_message, e.metadata, e.files,
                    uc.usecase_name, bu.bu_name, c.customer_name
                FROM extractions e
                JOIN usecases uc ON e.usecase_id = uc.usecase_id
                JOIN business_units bu ON e.bu_id = bu.bu_id
                JOIN customers c ON e.customer_id = c.customer_id
                WHERE e.session_id = %s
            """, (session_id,))
            row = cursor.fetchone()
            
            if not row:
                raise HTTPException(404, "Extraction not found")
            
            return {
                "session_id": row[0],
                "usecase_id": row[1],
                "source_type": row[2],
                "status": row[3],
                "file_count": row[4],
                "file_size_mb": float(row[5]) if row[5] else None,
                "node_count": row[6],
                "edge_count": row[7],
                "source_product": row[8],
                "model_name": row[9],
                "strategy": row[10],
                "processing_time_seconds": float(row[11]) if row[11] else None,
                "created_at": str(row[12]),
                "created_by": row[13],
                "completed_at": str(row[14]) if row[14] else None,
                "input_path": row[15],
                "result_file_path": row[16],
                "error_message": row[17],
                "metadata": row[18],
                "files": row[19],
                "usecase_name": row[20],
                "bu_name": row[21],
                "customer_name": row[22]
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting extraction: {e}")
        raise HTTPException(500, f"Database error: {str(e)}")


@router.get("/api/hierarchy/extractions/{session_id}/output-json")
async def get_extraction_output_json(session_id: str, request: Request):
    """Download the extraction output JSON for a session (user-scoped)."""
    user_id = get_current_user_id(request)
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                SELECT e.result_file_path
                FROM extractions e
                JOIN usecases u ON e.usecase_id = u.usecase_id
                JOIN business_units b ON u.bu_id = b.bu_id
                JOIN customers c ON b.customer_id = c.customer_id
                WHERE e.session_id = %s AND c.created_by = %s
                """,
                (session_id, user_id),
            )
            row = cursor.fetchone()
            if not row or not row[0]:
                raise HTTPException(404, "Output JSON not found")
            result_file_path = row[0]

        full_path = (
            str(result_file_path)
            if str(result_file_path).startswith("/Volumes/") or str(result_file_path).startswith("/")
            else fops.get_full_path(str(result_file_path))
        )
        if not fops.file_exists(full_path):
            raise HTTPException(404, "Output JSON file missing")
        return fops.read_json_file(full_path)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Failed to load output JSON: {str(e)}")


@router.get("/api/hierarchy/extractions/{session_id}/input-files")
async def list_extraction_input_files(session_id: str, request: Request):
    """List input files for a session (user-scoped)."""
    user_id = get_current_user_id(request)
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                SELECT e.input_path, e.source_type
                FROM extractions e
                JOIN usecases u ON e.usecase_id = u.usecase_id
                JOIN business_units b ON u.bu_id = b.bu_id
                JOIN customers c ON b.customer_id = c.customer_id
                WHERE e.session_id = %s AND c.created_by = %s
                """,
                (session_id, user_id),
            )
            row = cursor.fetchone()
            if not row:
                raise HTTPException(404, "Extraction not found")
            input_path, source_type = row

        if not input_path:
            return {"session_id": session_id, "source_type": source_type, "files": []}

        full_dir = (
            str(input_path)
            if str(input_path).startswith("/Volumes/") or str(input_path).startswith("/")
            else fops.get_full_path(str(input_path))
        )
        if not fops.directory_exists(full_dir):
            return {"session_id": session_id, "source_type": source_type, "files": []}

        files = []
        for p in fops.list_directory(full_dir):
            name = str(p).split("/")[-1]
            if name.startswith("."):
                continue
            files.append(
                {
                    "name": name,
                    "download_url": f"/api/hierarchy/extractions/{session_id}/input-files/{name}",
                }
            )

        return {"session_id": session_id, "source_type": source_type, "files": sorted(files, key=lambda x: x["name"])}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Failed to list input files: {str(e)}")


@router.get("/api/hierarchy/extractions/{session_id}/input-files/{filename}")
async def get_extraction_input_file(session_id: str, filename: str, request: Request):
    """Download a single input file for a session (user-scoped)."""
    user_id = get_current_user_id(request)
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                SELECT e.input_path
                FROM extractions e
                JOIN usecases u ON e.usecase_id = u.usecase_id
                JOIN business_units b ON u.bu_id = b.bu_id
                JOIN customers c ON b.customer_id = c.customer_id
                WHERE e.session_id = %s AND c.created_by = %s
                """,
                (session_id, user_id),
            )
            row = cursor.fetchone()
            if not row or not row[0]:
                raise HTTPException(404, "Input file not found")
            input_path = row[0]

        full_dir = (
            str(input_path)
            if str(input_path).startswith("/Volumes/") or str(input_path).startswith("/")
            else fops.get_full_path(str(input_path))
        )
        full_path = f"{full_dir.rstrip('/')}/{filename}"
        if not fops.file_exists(full_path):
            raise HTTPException(404, "Input file missing")

        # Best-effort: return text if decodable, else bytes base64 would be needed (skip for now).
        content = fops.read_file_content(full_path)
        return {"session_id": session_id, "filename": filename, "content": content}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Failed to load input file: {str(e)}")


# ============================================================================
# RESULT FILES
# ============================================================================

@router.get("/api/hierarchy/results/{customer_id}/{bu_id}/{usecase_id}/{filename}")
async def get_result_file(
    customer_id: str,
    bu_id: str,
    usecase_id: str,
    filename: str,
    request: Request
):
    """
    Serve extraction result files from hierarchical storage.
    
    Used by visualize-erd and other visualization pages to load full extraction results.
    """
    from . import file_operations as fops
    
    # Get current user and validate access
    user_id = get_current_user_id(request)
    
    try:
        # Validate ownership by checking if user owns the customer
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT c.customer_id 
                FROM customers c
                WHERE c.customer_id = %s AND c.created_by = %s AND c.active = TRUE
            """, (customer_id, user_id))
            
            if not cursor.fetchone():
                raise HTTPException(403, "Access denied: You don't have access to this customer's data")
        
        # Construct file path
        result_path = f"customers/{customer_id}/{bu_id}/{usecase_id}/results/{filename}"
        full_path = fops.get_full_path(result_path)
        
        # Check if file exists
        if not fops.file_exists(full_path):
            raise HTTPException(404, f"Result file not found: {filename}")
        
        # Read and return the file
        result_data = fops.read_json_file(full_path)
        return result_data
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error serving result file: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(500, f"Failed to load result file: {str(e)}")


# ============================================================================
# HIERARCHY SUMMARY
# ============================================================================

@router.get("/api/hierarchy/summary")
async def get_hierarchy_summary():
    """Get complete hierarchy summary using the view"""
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT * FROM v_hierarchy_summary
                WHERE customer_active = TRUE
                ORDER BY customer_name, bu_name, usecase_name
            """)
            rows = cursor.fetchall()
            
            # Group by customer
            customers = {}
            for row in rows:
                customer_id = row[0]
                if customer_id not in customers:
                    customers[customer_id] = {
                        "customer_id": customer_id,
                        "customer_name": row[1],
                        "industry": row[2],
                        "region": row[3],
                        "business_units": {}
                    }
                
                bu_id = row[5]
                if bu_id and bu_id not in customers[customer_id]["business_units"]:
                    customers[customer_id]["business_units"][bu_id] = {
                        "bu_id": bu_id,
                        "bu_name": row[6],
                        "usecases": []
                    }
                
                usecase_id = row[8]
                if usecase_id:
                    customers[customer_id]["business_units"][bu_id]["usecases"].append({
                        "usecase_id": usecase_id,
                        "usecase_name": row[9],
                        "usecase_description": row[10],
                        "tags": row[11],
                        "extraction_count": row[12],
                        "completed_count": row[13],
                        "failed_count": row[14],
                        "last_extraction_date": str(row[15]) if row[15] else None
                    })
            
            # Convert to list format
            return {
                "customers": [
                    {
                        **c,
                        "business_units": list(c["business_units"].values())
                    }
                    for c in customers.values()
                ]
            }
    
    except Exception as e:
        logger.error(f"Error getting hierarchy summary: {e}")
        raise HTTPException(500, f"Database error: {str(e)}")

