# Hierarchical Extraction API Design

## Problem Statement

Large SQL files (>52K chars) exceed the context limits of most AI models, causing:
- Token limit exceeded errors
- Incomplete extractions
- Missing dependencies
- Poor user experience

## Solution: Hierarchical Multi-Pass Extraction

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│  Large SQL File (>52K chars)                                │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│  PASS 1: Object Discovery                                   │
│  Extract: Object names, types, signatures only             │
│  Chunks: 10K chars each (fast, lightweight)                │
└──────────────────────┬──────────────────────────────────────┘
                       │ Results: {tables: [...], procedures: [...]}
                       ▼
┌─────────────────────────────────────────────────────────────┐
│  PASS 2: Dependency Extraction                              │
│  For each object type:                                      │
│  - Extract dependencies in batches                          │
│  - Process related objects together                         │
│  Chunks: 15K chars each (focused extraction)               │
└──────────────────────┬──────────────────────────────────────┘
                       │ Results: {edges: [...]}
                       ▼
┌─────────────────────────────────────────────────────────────┐
│  PASS 3: Merge & Validate                                   │
│  - Deduplicate nodes and edges                             │
│  - Resolve conflicts (higher confidence wins)              │
│  - Validate cross-references                               │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
                  Final Result
```

## API Endpoint Design

### POST `/api/extract-dependencies-hierarchical`

**Request:**
```json
{
  "session_id": "user_session_123",
  "model_name": "databricks-claude-3-7-sonnet",
  "model_url": "https://...",
  "strategy": "hierarchical",
  "max_chunk_size": 15000,  // chars per chunk
  "overlap": 500  // chars overlap between chunks
}
```

**Response:**
```json
{
  "session_id": "user_session_123",
  "status": "completed",
  "strategy": "hierarchical",
  "passes": 3,
  "chunks_processed": 12,
  "nodes": 145,
  "edges": 387,
  "confidence": 0.92,
  "duration": 24.5,
  "details": {
    "nodes": [...],
    "edges": [...],
    "metadata": {
      "pass1_objects": 145,
      "pass2_dependencies": 387,
      "conflicts_resolved": 8,
      "cross_chunk_refs": 23
    }
  }
}
```

## Implementation Details

### 1. Smart Chunking Algorithm

```python
def smart_chunk_sql(content: str, max_size: int = 15000):
    """
    Split SQL content by object boundaries, not arbitrary positions.
    Preserves complete CREATE statements.
    """
    objects = []
    
    # Find all CREATE statements
    pattern = r'CREATE\s+(?:OR\s+REPLACE\s+)?(?:TABLE|VIEW|PROCEDURE|FUNCTION|TYPE)\s+([^\s(]+)'
    matches = re.finditer(pattern, content, re.IGNORECASE)
    
    chunks = []
    current_chunk = ""
    current_objects = []
    
    for match in matches:
        object_start = match.start()
        object_name = match.group(1)
        
        # Find end of this object (next CREATE or end of file)
        next_match = pattern.search(content, match.end())
        object_end = next_match.start() if next_match else len(content)
        
        object_sql = content[object_start:object_end]
        
        # If adding this object exceeds max_size, start new chunk
        if len(current_chunk) + len(object_sql) > max_size and current_chunk:
            chunks.append({
                "content": current_chunk,
                "objects": current_objects.copy()
            })
            current_chunk = object_sql
            current_objects = [object_name]
        else:
            current_chunk += object_sql
            current_objects.append(object_name)
    
    # Add final chunk
    if current_chunk:
        chunks.append({
            "content": current_chunk,
            "objects": current_objects
        })
    
    return chunks
```

### 2. Pass 1: Object Discovery

**Goal**: Identify all objects quickly without dependencies

**Prompt** (simplified):
```
Extract ONLY object definitions from this SQL:
- Object name
- Object type (table, view, procedure, function, type)
- Source file
- DO NOT extract dependencies yet

Return JSON:
{
  "objects": [
    {"id": "schema.table_name", "type": "table", "source_file": "file.sql"},
    ...
  ]
}
```

**Characteristics**:
- Fast (small output)
- Can process 10K char chunks reliably
- Builds complete object catalog

### 3. Pass 2: Dependency Extraction

**Goal**: Extract dependencies with full context

**Strategy**:
- Group related objects (e.g., all procedures that might reference Table X)
- Process in focused batches
- Use object catalog from Pass 1 to guide extraction

**Prompt**:
```
Given these objects: [list from Pass 1]

Extract dependencies from this SQL chunk:
- Which procedures reference which tables?
- Which views use which tables?
- Include confidence scores

Context: These objects are known to exist: {object_catalog}
```

**Characteristics**:
- Focused extraction
- Uses Pass 1 results as context
- Higher accuracy with smaller chunks

### 4. Pass 3: Merge & Validate

**Conflict Resolution Rules**:

1. **Duplicate Nodes**: Keep highest confidence
2. **Duplicate Edges**: Keep highest confidence
3. **Missing References**: Flag in validation
4. **Cross-Chunk Dependencies**: Validate both objects exist

```python
def merge_results(pass1_results, pass2_results):
    """
    Merge results from multiple passes and chunks.
    """
    # Deduplicate nodes (by ID)
    node_map = {}
    for node in pass1_results["objects"]:
        node_id = node["id"]
        if node_id not in node_map or node.get("confidence", 0) > node_map[node_id].get("confidence", 0):
            node_map[node_id] = node
    
    # Deduplicate edges (by from+to+type)
    edge_map = {}
    for chunk_results in pass2_results:
        for edge in chunk_results.get("edges", []):
            edge_key = f"{edge['from']}:{edge['to']}:{edge['type']}"
            if edge_key not in edge_map or edge.get("confidence", 0) > edge_map[edge_key].get("confidence", 0):
                edge_map[edge_key] = edge
    
    return {
        "nodes": list(node_map.values()),
        "edges": list(edge_map.values())
    }
```

## Automatic Fallback Logic

### In Main Extraction Endpoint

```python
@app.post("/api/extract-dependencies")
async def extract_dependencies(...):
    # Calculate size
    total_chars = sum(len(content) for content in source_files.values())
    
    # Automatic hierarchical fallback
    if total_chars > 52000:
        print(f"[EXTRACTION] File size {total_chars} > 52K, using hierarchical extraction")
        return await extract_hierarchical(
            session_id=session_id,
            model_name=model_name,
            model_url=model_url,
            source_files=source_files,
            api_token=api_token
        )
    
    # Normal single-pass extraction
    ...
```

## Frontend Integration

### Option 1: Automatic (Recommended)
- Backend automatically chooses hierarchical for large files
- Frontend shows progress: "Using hierarchical extraction for large file..."
- No user configuration needed

### Option 2: User Choice
- Let user choose strategy in UI
- Add toggle: "Use hierarchical extraction (recommended for large files)"
- Show estimated chunks and time

### Progress Updates

```typescript
// WebSocket or polling for progress
{
  "status": "processing",
  "strategy": "hierarchical",
  "current_pass": 2,
  "total_passes": 3,
  "chunks_completed": 8,
  "chunks_total": 12,
  "progress_percent": 67
}
```

## Performance Estimates

### Single-Pass (Current)
- File Size: 52K chars
- Model Calls: 1
- Time: 15-30 seconds
- **Success Rate: 40% (token limits)**

### Hierarchical
- File Size: 52K chars
- Chunks: ~4-6
- Model Calls: 6-8 (Pass 1) + 4-6 (Pass 2)
- Time: 45-60 seconds
- **Success Rate: 95%**

### Trade-offs
✅ Pros:
- Handles unlimited file sizes
- No token limit errors
- Better accuracy (focused extraction)
- Parallelizable (can run chunks in parallel)

❌ Cons:
- Slower (more API calls)
- More complex
- Potential for merge conflicts (handled by validation)

## Implementation Priority

### Phase 1: Core Hierarchical Extraction (High Priority)
- [ ] Smart chunking algorithm
- [ ] Pass 1: Object discovery
- [ ] Pass 2: Dependency extraction
- [ ] Pass 3: Merge logic
- [ ] New API endpoint

### Phase 2: Automatic Fallback (High Priority)
- [ ] Size detection in main endpoint
- [ ] Automatic hierarchical routing
- [ ] Progress tracking

### Phase 3: Frontend Progress (Medium Priority)
- [ ] Progress indicator for hierarchical extraction
- [ ] Show chunks being processed
- [ ] Detailed breakdown in workflow tab

### Phase 4: Optimizations (Low Priority)
- [ ] Parallel chunk processing
- [ ] Caching Pass 1 results
- [ ] Smart chunk sizing based on model

## Testing Strategy

### Test Cases

1. **Small File** (10K chars)
   - Should use single-pass
   - Verify no hierarchical overhead

2. **Medium File** (52K chars)
   - Triggers hierarchical
   - Verify all objects found
   - Compare with single-pass (if it works)

3. **Large File** (150K chars)
   - Multiple chunks
   - Verify cross-chunk references
   - Check merge correctness

4. **Edge Cases**
   - Objects split across natural boundaries
   - Circular dependencies across chunks
   - Duplicate object names in different schemas

## Success Metrics

- ✅ Handle files up to 500K chars
- ✅ 95%+ success rate (no token errors)
- ✅ Accuracy within 5% of single-pass
- ✅ Completion time < 2 minutes for 100K file
- ✅ Zero loss of dependencies across chunk boundaries

## Future Enhancements

1. **Adaptive Chunking**: Adjust chunk size based on model and content complexity
2. **Incremental Extraction**: Process new changes only (not full file)
3. **Confidence Scoring**: Use hierarchical structure to compute confidence
4. **Parallel Processing**: Run chunks in parallel for speed
5. **Smart Caching**: Cache Pass 1 results for re-extraction

---

## Next Steps

1. Implement `smart_chunk_sql()` in `api/sql_extractor_hierarchical.py`
2. Create new endpoint `/api/extract-dependencies-hierarchical`
3. Add automatic fallback logic in main endpoint
4. Update frontend to show hierarchical progress
5. Test with large real-world SQL files

This approach will dramatically improve success rates for large schemas while maintaining accuracy! 🚀

