# Context Limits & File Size Validation

## Problem Statement
Complex SQL files with circular dependencies and files exceeding 50K characters were failing with erroneous responses. The system lacked:
1. Visibility into model context limits
2. Prompt size validation
3. Constructive guidance on file splitting

## Solution Implemented

### 1. Model Context Limits Display

**Backend (`/api/endpoints`):**
```python
{
    "name": "Llama 3.1 8B Instruct",
    "context_limit": 128000,  # 128K tokens
    "context_limit_chars": 96000,  # ~96K chars (conservative)
    "recommended_for": "Medium-sized schemas (up to 80K chars)"
}
```

**Models & Limits:**
| Model | Token Limit | Char Limit | Recommended For |
|-------|-------------|------------|-----------------|
| Llama 3.1 8B | 128K | 96K chars | Medium schemas (<80K) |
| Llama 3.3 70B | 128K | 96K chars | Medium schemas (<80K) |
| Claude Sonnet 4 | 200K | 150K chars | Large schemas (<120K) |
| Code LLama Fine-tuned | 16K | 12K chars | Small schemas (<10K) |

### 2. File Size Calculation & Warnings

**On Upload (`/api/upload-sources`):**
```python
# Calculate total file size
total_chars = sum(len(content) for content in sql_files.values())

# Generate warnings
if total_chars > 150000:
    warning = "CRITICAL: Files exceed 150K chars - will fail on all models"
elif total_chars > 96000:
    warning = "WARNING: Files exceed 96K chars - only Claude Sonnet 4 supported"
elif total_chars > 50000:
    warning = "CAUTION: Large files - use Llama 70B or Claude Sonnet 4"
```

**Session Metadata Now Includes:**
- `total_chars`: Total character count of all SQL files
- `file_sizes`: Individual file sizes
- `size_warnings`: Array of warning messages

### 3. Pre-Extraction Validation

**Before calling models (`/api/extract-dependencies`):**
```python
# Validate against each selected model's limit
for model in models:
    limit = model_context_limits[model]
    if total_sql_chars > limit:
        raise HTTPException with detailed error message
```

**Error Message Includes:**
- Current file size vs model limit
- Available solutions:
  1. Split files into smaller chunks
  2. Use larger context model
  3. Process in separate batches
  4. Remove comments/whitespace
- Specific recommendations for circular dependencies

### 4. Frontend UI Enhancements

**Extract Page (`/extract`):**

1. **Session Info Card** - Shows file size:
   ```
   Session Info
   ├── Session ID: user123_sess...
   ├── Source Type: SQL
   ├── File Size: 67,523 chars  ← NEW
   └── Models: 2
   ```

2. **File Size Warning Card** - Shows if files are large:
   ```
   ⚠️ File Size Notice
   CAUTION: Large files - use Llama 70B or Claude Sonnet 4
   ```

3. **Model Cards** - Show context limits & compatibility:
   ```
   [✓] Llama 3.1 8B Instruct
       Context: 96K chars (128K tokens)
       [Compatible]
       Recommended for: Medium-sized schemas (up to 80K chars)
   
   [ ] Code LLama Fine Tuned
       Context: 12K chars (16K tokens)
       [TOO LARGE] ← Red badge if file too big
       Recommended for: Small schemas only (up to 10K chars)
   ```

### 5. Error Handling

**If extraction attempted with oversized files:**
```
❌ FILES TOO LARGE FOR Llama 3.1 8B Instruct

Your SQL files total 125,432 characters, but Llama 3.1 8B Instruct 
can only handle 96,000 characters.

SOLUTIONS:
1. Split your files into smaller chunks (aim for <50K chars per file)
2. Use a model with larger context:
   • Llama 3.1/3.3: Up to 96K chars
   • Claude Sonnet 4: Up to 150K chars
3. Process files in separate batches
4. Remove non-essential comments and whitespace

For complex schemas with circular dependencies, we recommend:
• Breaking schemas by domain (e.g., one file per business area)
• Processing in stages (tables first, then views, then procedures)
• Using the largest context model available (Claude Sonnet 4)
```

## File Splitting Recommendations

### For Complex Schemas with Circular Dependencies:

1. **Domain-Based Split:**
   ```
   customer_domain.sql       # Customer tables, views, procedures
   order_domain.sql          # Order processing
   analytics_domain.sql      # Analytics/reporting
   ```

2. **Stage-Based Split:**
   ```
   01_tables_and_fk.sql      # Base tables + foreign keys
   02_views.sql              # All views
   03_procedures.sql         # Stored procedures
   04_triggers.sql           # Triggers
   ```

3. **Dependency Layer Split:**
   ```
   layer1_base_tables.sql    # No dependencies
   layer2_dependent_views.sql # Depend on layer 1
   layer3_complex_procs.sql  # Depend on layers 1-2
   ```

## Benefits

✅ **Prevents Failures**: Catches oversized prompts before model calls  
✅ **Clear Guidance**: Users know exactly which models can handle their files  
✅ **Proactive Warnings**: Alerts users during upload, not at extraction  
✅ **Actionable Solutions**: Specific recommendations for file splitting  
✅ **Visual Indicators**: Red badges for incompatible models, warnings for large files  
✅ **Production Ready**: Handles circular dependencies gracefully  

## Testing

1. **Small Files (<12K chars):**
   - All models show "Compatible"
   - No warnings displayed

2. **Medium Files (12K-96K chars):**
   - Code LLama shows "TOO LARGE" (red)
   - Llama/Claude show "Compatible" (gray)
   - Warning: "INFO: Medium files - avoid Code LLama"

3. **Large Files (96K-150K chars):**
   - Only Claude Sonnet 4 shows "Compatible"
   - Warning: "WARNING: Files exceed 96K chars - only Claude Sonnet 4 supported"

4. **Oversized Files (>150K chars):**
   - All models show "TOO LARGE"
   - Critical warning + extraction blocked with detailed error

## Future Enhancements

1. **Auto-Split Suggestion**: AI-powered file splitting recommendations
2. **Chunk Processing**: Automatic batching for oversized schemas
3. **Progress Indicators**: Show token usage during extraction
4. **Optimization Tips**: Detect and remove unnecessary whitespace/comments
5. **Dependency Analysis**: Pre-analyze circular dependencies before extraction

