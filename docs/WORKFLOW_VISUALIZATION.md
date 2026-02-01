# Workflow Visualization Feature

## Overview

The Workflow Visualization feature provides a comprehensive, single-view UI that shows the entire dependency extraction process from file upload to final results, including objects that were missed by the AI model.

## Key Features

### 1. **Visual Workflow Steps**
Shows a flowchart-style view of the extraction process:
- ✅ Files Uploaded - Shows uploaded files and their sizes
- ✅ Source Preparation - Indicates source parsing completed
- ✅ AI Model Extraction - Shows which model was used
- ✅ Parse Results - Displays extracted objects and dependencies
- ✅ Validation & Analysis - Highlights any missed objects

### 2. **Extraction Results Summary**
Three key metrics displayed in cards:
- **Objects Found** - Number of database objects identified
- **Dependencies** - Number of relationships mapped
- **Missed Objects** - Objects in source code but not identified by AI (with amber warning if > 0)

### 3. **Detailed Object Breakdown**

#### Identified Objects Panel
- Groups objects by type (tables, views, procedures, functions, etc.)
- Shows confidence scores for each object
- Color-coded confidence badges:
  - Green: ≥ 90% confidence
  - Blue: 70-89% confidence
  - Amber: < 70% confidence

#### Missed Objects Panel (When Applicable)
- **Purpose**: Shows objects found in source code but NOT identified by the AI model
- **Categories**: Procedures, Functions, Tables, Views
- **Why It Matters**: Helps identify:
  - Parsing challenges the model encountered
  - Objects that may need manual review
  - Model limitations or edge cases
  - Areas for model improvement

### 4. **Dependency Relationships View**
- Shows first 20 dependencies with:
  - From → To relationship mapping
  - Dependency type (e.g., view_dependency, procedure_dependency)
  - Confidence scores

## Technical Implementation

### Frontend Components

#### ExtractionWorkflow Component
Location: `/frontend/components/extraction-workflow.tsx`

Props:
```typescript
{
  sessionId: string;
  sourceType: string;
  uploadedFiles?: { name: string; size: number }[];
  extractionData?: {
    nodes: ExtractedNode[];
    edges: ExtractedEdge[];
    confidence: number;
    metadata?: any;
  };
  expectedObjects?: {
    procedures: string[];
    functions: string[];
    tables: string[];
    views: string[];
    total: number;
  };
  modelName?: string;
  isExtracting?: boolean;
}
```

Key Functions:
- `getMissedObjects()` - Compares extracted nodes with expected objects to find gaps
- `getObjectIcon()` - Returns appropriate icon for each object type
- Step status management (pending, processing, completed, error)

### Backend API Updates

#### Upload Endpoint Enhancement
Location: `/api/main.py` - `@app.post("/api/upload-sources")`

Added:
```python
uploaded_files = [
    {"name": filename, "size": file_sizes.get(filename, 0)}
    for filename in saved_files
]
```

#### Extraction Endpoint Enhancement
Location: `/api/main.py` - `@app.post("/api/extract-dependencies")`

Added:
```python
# Import and call extract_expected_objects
from sql_extractor import extract_expected_objects
expected_objects = extract_expected_objects(source_files)

# Include in result
result = {
    ...
    "expected_objects": expected_objects,
    ...
}
```

#### Session Response
Location: `/api/main.py` - `@app.get("/api/extraction-session/{session_id}")`

Now returns:
- `uploaded_files` - Array of {name, size} objects
- `result.expected_objects` - Objects expected in source code
- `result.details` - Full extraction results with nodes and edges

### Frontend Integration

#### Visualize Dependencies Page
Location: `/frontend/app/visualize-dependencies/page.tsx`

Changes:
1. Added import: `import { ExtractionWorkflow } from "@/components/extraction-workflow"`
2. Added state: `workflowData` to store workflow-related data
3. Added new tab: "Workflow" (default tab)
4. Tab displays ExtractionWorkflow component with all necessary data

## Usage Flow

1. **Upload Files** → Navigate to Upload page and upload SQL/JSON files
2. **Extract Dependencies** → Select AI model and run extraction
3. **View Workflow** → Automatically redirected to Visualize Dependencies page
4. **Workflow Tab (Default)** → Shows complete process visualization including:
   - All workflow steps with status
   - Summary cards with metrics
   - Identified objects with confidence scores
   - **Missed objects** (if any) - highlighting what the model didn't catch
   - Dependency relationships

## Benefits

1. **Transparency** - Users can see the entire process at a glance
2. **Validation** - Missed objects help identify gaps in extraction
3. **Confidence** - Color-coded confidence scores show reliability
4. **Debugging** - Easy to identify where issues occurred
5. **Model Assessment** - Understand model strengths and limitations

## Missed Objects Feature - Deep Dive

### What Are Missed Objects?

Missed objects are database objects (procedures, functions, tables, views) that exist in the source code but were NOT identified by the AI model during extraction.

### How It Works

1. **Source Analysis**: The backend parses SQL files using regex to find all CREATE statements
2. **AI Extraction**: The AI model analyzes the same files and extracts objects
3. **Comparison**: Frontend compares `expected_objects` vs. `extracted nodes`
4. **Display**: Shows objects in expected list but not in extracted nodes

### Why Objects Are Missed

Common reasons:
- **Complex SQL Syntax**: Unusual formatting or dialect-specific syntax
- **Context Overflow**: Very large files may exceed model context limits
- **Dynamic SQL**: Runtime-generated SQL that's hard to parse
- **Embedded Comments**: Heavy commenting that confuses the model
- **Non-Standard Patterns**: Vendor-specific extensions or features

### Using Missed Objects Data

1. **Immediate Action**: Review missed objects manually
2. **Model Selection**: Try a different AI model with larger context
3. **File Splitting**: Break large files into smaller chunks
4. **Code Cleanup**: Remove excessive comments or simplify syntax
5. **Feedback Loop**: Report patterns to improve model training

### Example Output

```
Missed Objects (3)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
These objects were found in the source code but not 
identified by the AI model. This could indicate parsing 
challenges or objects that need attention.

📌 Procedures (2)
  • SCHEMA.COMPLEX_PROC_WITH_DYNAMIC_SQL
  • SCHEMA.LEGACY_PROC_ORACLE_SPECIFIC

🔢 Functions (1)
  • SCHEMA.INLINE_TABLE_FUNCTION

📊 Tables (0)
👁️ Views (0)
```

## Future Enhancements

Potential improvements:
1. **Interactive Workflow** - Click on steps to see detailed logs
2. **Progress Bar** - Real-time progress during extraction
3. **Retry Failed Steps** - Ability to re-run specific steps
4. **Export Workflow** - Save workflow diagram as image
5. **Comparison View** - Compare multiple extraction runs
6. **Automated Suggestions** - AI-powered recommendations for missed objects
7. **Confidence Improvement** - Tips to improve extraction confidence

## Troubleshooting

### Workflow Not Showing
- Ensure extraction has completed successfully
- Check browser console for errors
- Verify session ID is valid

### Missed Objects Always Zero
- This is good! It means the model found everything
- Verify expected_objects is being calculated correctly in backend

### High Number of Missed Objects
- Check file size - may exceed model context
- Try a model with larger context (Claude, GPT-4)
- Split files into smaller chunks
- Review SQL syntax for complexity

## Related Documentation

- [Model Selection Guide](/docs/MODEL_ADAPTER_GUIDE.md)
- [API Documentation](/docs/API_AUTO_EXECUTION_FIX.md)
- [Hierarchical Architecture](/docs/HIERARCHICAL_QUICK_START.md)

