# API Documentation

## Overview

FastAPI-based REST API for SQL dependency extraction using foundation models. Provides endpoints for extraction, testing, model comparison, and result management.

---

## Architecture

```
api/
├── main.py              # Main API server with all endpoints
├── sql_extractor.py     # Core extraction logic and prompt engineering
├── local_test_results/     # Local test results storage
├── requirements.txt     # Python dependencies
└── README.md           # This file
```

---

## Core Files

### `main.py`

**Purpose:** FastAPI application with all HTTP endpoints

**Key Components:**

1. **Health & Configuration**
   - `GET /api/health` - Health check
   - `GET /api/endpoints` - List available model endpoints
   - `GET /api/dataset-composition` - Training data statistics

2. **Testing Workflow**
   - `POST /api/run-tests` - Run batch tests (streaming response)
   - `GET /api/test-results-history` - Get historical test results
   - `GET /api/model-metrics` - Aggregated model performance metrics

3. **Production Workflow**
   - `POST /api/upload` - Upload SQL files
   - `POST /api/extract-dependencies` - Extract from uploaded files
   - `GET /api/extraction-session/{id}` - Get extraction results
   - `GET /api/extraction-history` - User's extraction history

**Key Functions:**

```python
def load_test_schemas_local(split: str, limit: int)
    # Loads schemas from local filesystem
    # Falls back across splits (train, val, test) to find ground truth
    
def calculate_metrics(predicted: Dict, ground_truth: Dict)
    # Calculates F1 scores for nodes and edges
    # Returns: node_f1, edge_f1, overall_f1
    
def create_prompt(sql_files: Dict, database: str)
    # Creates comprehensive prompt for extraction
    # Includes 25+ dependency types with examples
```

**Configuration:**

```python
# Environment variables required
DATABRICKS_HOST = "https://your-workspace.cloud.databricks.com"
DATABRICKS_TOKEN = "your_token"
LLAMA_8B_ENDPOINT = "endpoint_url"
LLAMA_70B_ENDPOINT = "endpoint_url"
CLAUDE_SONNET_4_ENDPOINT = "endpoint_url"
LOCAL_TRAINING_DATA_PATH_SQL = "../phase1_training_data/data/sql_sources"
LOCAL_TRAINING_RESULTS_PATH_SQL = "../phase1_training_data/data/test_results"
```

### `sql_extractor.py`

**Purpose:** Core extraction logic and prompt engineering

**Key Components:**

1. **Prompt Engineering**
   ```python
   EXTRACTION_INSTRUCTION = """Extract ALL SQL objects and their dependencies..."""
   # Comprehensive 100+ line prompt with:
   # - 12 object types to identify
   # - 25+ dependency types to detect
   # - Dialect-specific guidance
   # - Confidence scoring
   # - Oracle cursor examples
   ```

2. **Model Interface**
   ```python
   def call_model_api(endpoint_url, prompt, api_token, max_tokens)
       # Calls Databricks model serving endpoint
       # Returns: response text, elapsed time, token usage
   ```

3. **Result Processing**
   ```python
   def parse_json_from_model(response_text)
       # Extracts JSON from markdown or mixed responses
       # Handles various model output formats
   ```

**Extraction Workflow:**

1. Detect database type from SQL syntax
2. Create comprehensive prompt with examples
3. Call model endpoint
4. Parse and validate JSON response
5. Calculate confidence scores

### Utility Scripts

**Note:** Utility scripts have been moved to `../scripts/` directory.

**backfill_complexity.py** - Add complexity values to existing test results:
```bash
python ../scripts/backfill_complexity.py
```

**What it does:**
1. Loads test results history
2. For each result without complexity:
   - Finds corresponding ground truth file
   - Calculates complexity (number of SQL objects)
   - Updates result with complexity value
3. Creates backup before saving
4. Searches across all splits (train, val, test)

---

## API Endpoints Reference

### Health & Configuration

#### `GET /api/health`
Returns API health status.

**Response:**
```json
{
  "status": "healthy",
  "version": "1.0.0",
  "timestamp": "2024-11-03T10:00:00Z"
}
```

#### `GET /api/endpoints`
Lists available model serving endpoints.

**Response:**
```json
{
  "endpoints": [
    {
      "name": "Llama 3.1 8B Instruct",
      "url": "https://...",
      "context_limit": 128000,
      "context_limit_chars": 96000,
      "recommended_for": "Small to medium schemas"
    }
  ]
}
```

---

### Testing Workflow

#### `POST /api/run-tests`
Run batch tests on models (streaming response).

**Request:**
```json
{
  "models": ["Llama 3.1 8B Instruct", "Claude Sonnet 4"],
  "num_samples": 100,
  "data_split": "test",
  "max_tokens": 8000
}
```

**Response:** Server-Sent Events stream
```
data: {"type": "progress", "message": "Loading schemas...", "percent": 0}
data: {"type": "result", "result": {"schema": "...", "model": "...", "node_f1": 0.92, ...}}
data: {"type": "complete"}
```

**Result Object:**
```json
{
  "schema": "mysql_ecommerce_schema_597",
  "model": "Llama 3.1 8B Instruct",
  "database": "MYSQL",
  "node_f1": 0.92,
  "edge_f1": 0.88,
  "overall_f1": 0.90,
  "time_seconds": 8.5,
  "complexity": 12,
  "status": "success"
}
```

#### `GET /api/test-results-history`
Get historical test results.

**Response:**
```json
{
  "runs": [
    {
      "run_id": "run_20241103_120000",
      "timestamp": "2024-11-03T12:00:00Z",
      "summary": {
        "total_tests": 100,
        "successful": 95,
        "failed": 5,
        "avg_overall_f1": 0.91,
        "models": ["Llama 3.1 8B Instruct"]
      },
      "results": [...]
    }
  ]
}
```

---

### Production Workflow

#### `POST /api/upload`
Upload SQL files for extraction.

**Request:** multipart/form-data
```
files: [File, File, ...]
database: "ORACLE" | "POSTGRESQL" | "MYSQL" | "SQLSERVER"
```

**Response:**
```json
{
  "session_id": "session_uuid",
  "files": ["tables.sql", "views.sql"],
  "total_chars": 25000,
  "warnings": []
}
```

#### `POST /api/extract-dependencies`
Extract dependencies from uploaded files.

**Request:**
```json
{
  "session_id": "session_uuid",
  "model_name": "Claude Sonnet 4",
  "database": "ORACLE"
}
```

**Response:** Streaming
```
data: {"type": "progress", "message": "Extracting dependencies..."}
data: {"type": "result", "nodes": [...], "edges": [...], "confidence": 0.95}
data: {"type": "complete"}
```

---

## Metrics Calculation

### F1 Score Calculation

The system calculates F1 scores for:
1. **Node F1:** SQL object detection accuracy
2. **Edge F1:** Dependency relationship accuracy
3. **Overall F1:** Combined score

**Formula:**
```
Precision = True Positives / (True Positives + False Positives)
Recall = True Positives / (True Positives + False Negatives)
F1 = 2 * (Precision * Recall) / (Precision + Recall)
```

**Node Matching:**
- Matches by `id` (fully qualified name)
- Example: `ecommerce.customers` must match exactly

**Edge Matching:**
- Matches by `(from, to, type)` tuple
- All three fields must match

### Complexity Calculation

**Formula:**
```python
complexity = len(ground_truth['nodes'])
```

**Bins:**
- Simple: ≤12 objects
- Medium: 13-16 objects
- Complex: 17-20 objects
- Very Complex: >20 objects

---

## Prompt Engineering Details

### Comprehensive Instruction

The prompt includes:

1. **12 Object Types:**
   - Tables, Views, Materialized Views
   - Functions, Procedures, Triggers
   - CTEs, Foreign Keys, Indexes
   - Sequences, User-Defined Types, Temporary Tables

2. **25+ Dependency Types:**
   - view_dependency, function_dependency, procedure_dependency
   - cte_dependency, view_uses_cte, function_uses_cte
   - trigger_on_table, trigger_executes_function, trigger_modifies_table
   - foreign_key, mview_dependency, temp_table_dependency
   - function_calls_function, procedure_calls_procedure
   - recursive_cte, cross_schema_dependency, cross_database_dependency
   - And more...

3. **Dialect-Specific Examples:**
   - Oracle cursor patterns
   - PostgreSQL trigger functions
   - MySQL events
   - SQL Server specifics

4. **Output Format:**
   - Structured JSON with nodes and edges
   - Confidence scores for each node and edge
   - Metadata about complexity

---

## Error Handling

### Common Errors

1. **Model Endpoint Unavailable**
   ```json
   {"status": "error", "error": "Model endpoint unreachable"}
   ```

2. **Invalid JSON Response**
   ```json
   {"status": "error", "error": "Could not parse model response"}
   ```

3. **Ground Truth Missing**
   ```json
   {"status": "no_ground_truth", "error": "Missing ground truth"}
   ```

### Retry Logic

- Model timeouts: 120 seconds
- Automatic retries: None (manual retry by user)
- Error logging to console

---

## Performance Optimization

### Caching
Currently no caching implemented. Future: Redis for frequent schemas.

### Batch Processing
Tests can process 100+ schemas in batch with streaming progress.

### Async Processing
FastAPI async endpoints for non-blocking operations.

---

## Development

### Running Locally

```bash
# Install dependencies
pip install -r requirements.txt

# Start server
uvicorn main:app --reload --port 8000

# API docs
open http://localhost:8000/docs
```

### Testing

```bash
# Test health endpoint
curl http://localhost:8000/api/health

# Test extraction (with test files)
curl -X POST http://localhost:8000/api/run-tests \
  -H "Content-Type: application/json" \
  -d '{"models": ["Llama 3.1 8B Instruct"], "num_samples": 5, "data_split": "test"}'
```

### Adding New Endpoints

1. Add endpoint function in `main.py`:
   ```python
   @app.get("/api/new-endpoint")
   async def new_endpoint():
       return {"message": "New endpoint"}
   ```

2. Test in FastAPI docs: `http://localhost:8000/docs`

3. Add to frontend API client if needed

---

## Dependencies

Key packages (see `requirements.txt` for full list):

- **FastAPI**: Web framework
- **uvicorn**: ASGI server
- **requests**: HTTP client for model endpoints
- **python-multipart**: File upload handling
- **pydantic**: Data validation

---

## Troubleshooting

### Port Already in Use
```bash
lsof -ti:8000 | xargs kill -9
```

### Model Endpoint Errors
1. Check `DATABRICKS_TOKEN` is valid
2. Verify endpoint URLs are correct
3. Test endpoint directly with curl

### Data Not Found
1. Check `LOCAL_TRAINING_DATA_PATH_SQL` environment variable
2. Verify data exists at path
3. Check file permissions

---

**Last Updated:** November 2024

