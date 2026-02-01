# Databricks Vision AI Setup Guide

This guide explains how to configure and use Vision AI for extracting dependencies from data model diagrams.

## Overview

The platform supports vision-based extraction from:
- Entity Relationship Diagrams (ERDs)
- Power BI data model screenshots
- Database architecture diagrams
- Any visual representation of data models

## Prerequisites

1. **Databricks Workspace** with a Claude vision-enabled serving endpoint
2. **Databricks Token** with access to the endpoint
3. **Python 3.11+** with required dependencies installed

## Setup Steps

### 1. Configure Databricks Endpoint

Ensure your Databricks workspace has a vision-enabled Claude endpoint. The platform expects:

- **Model Name**: `databricks-claude-3-7-sonnet` (or your custom endpoint name)
- **Endpoint Format**: OpenAI-compatible API format
- **Vision Support**: Must support image inputs via base64 encoding

### 2. Update Environment Variables

Edit your `api/.env` file:

```bash
# Required for Databricks Vision
DATABRICKS_HOST=https://your-workspace.cloud.databricks.com
DATABRICKS_TOKEN=dapi-your-token-here

# Optional: Override default model
DATABRICKS_VISION_MODEL=databricks-claude-3-7-sonnet
```

### 3. Test the Configuration

Run the test script to verify your endpoint supports vision:

```bash
cd api
source venv/bin/activate
python scripts/test_vision_endpoint.py
```

Expected output:
```
✅ Vision endpoint is working!
Model detected image content successfully.
```

## Using Vision AI

### Upload Images

1. Navigate to the **Upload** page
2. Select **"Data Model Diagrams"** as the source type
3. Upload your images (PNG, JPG, JPEG, PDF)
4. Click **"Next: Configure Model"**

### Extract Dependencies

1. The platform automatically selects the vision endpoint
2. Click **"Extract Dependencies"**
3. Wait for processing (typically 10-30 seconds per image)
4. View extracted tables, columns, and relationships

## Supported Image Formats

- **PNG** - Recommended for screenshots
- **JPEG/JPG** - Good for photos
- **PDF** - For multi-page diagrams (first page only)

### Image Quality Tips

- **Resolution**: Higher resolution = better detection (minimum 1024px width recommended)
- **Clarity**: Ensure text in diagrams is readable
- **Contrast**: High contrast between elements improves accuracy
- **Layout**: Structured diagrams work better than freeform sketches

## Model Configuration

The platform uses Claude 3.5 Sonnet for vision analysis because it:
- ✅ Understands complex diagram layouts
- ✅ Produces structured JSON output
- ✅ Identifies relationships and cardinality
- ✅ Handles various diagram styles

### Model Prompt

The vision model is instructed to:
1. Identify all entities/tables in the diagram
2. Extract columns and their data types
3. Detect relationships (foreign keys, joins)
4. Preserve relationship cardinality (1:1, 1:N, N:M)

## Troubleshooting

### Issue: "0 dependencies extracted"

**Possible causes:**
1. Endpoint doesn't support vision
2. Image quality too low
3. Diagram format not recognized

**Solutions:**
- Run `test_vision_endpoint.py` to verify vision support
- Try a higher resolution image
- Ensure diagram has clear labels

### Issue: "Vision extraction failed"

**Possible causes:**
1. Invalid Databricks credentials
2. Endpoint not accessible
3. Image too large (>5MB)

**Solutions:**
- Verify `DATABRICKS_HOST` and `DATABRICKS_TOKEN` in `.env`
- Check endpoint status in Databricks workspace
- Compress large images before upload

### Issue: "Incomplete extraction"

**Possible causes:**
1. Diagram too complex
2. Low contrast/readability
3. Non-standard notation

**Solutions:**
- Split complex diagrams into smaller sections
- Enhance image quality (brightness, contrast)
- Add text labels to diagram elements

## API Details

### Endpoint

```http
POST /api/extract-from-images
```

### Request Format

```json
{
  "session_id": "your-session-id",
  "endpoint_url": "https://your-workspace.cloud.databricks.com/serving-endpoints",
  "api_token": "dapi-your-token",
  "model_name": "databricks-claude-3-7-sonnet"
}
```

### Response Format

```json
{
  "success": true,
  "message": "Extracted 5 objects and 7 relationships",
  "extraction": {
    "nodes": [...],
    "edges": [...],
    "metadata": {...}
  }
}
```

## Implementation Details

The vision extraction uses the OpenAI SDK format:

```python
from openai import OpenAI
import base64

client = OpenAI(
    api_key="dapi-your-token",
    base_url="https://your-workspace.cloud.databricks.com/serving-endpoints"
)

# Encode image
image_data = base64.standard_b64encode(image_bytes).decode("utf-8")

# Call vision model
completion = client.chat.completions.create(
    model="databricks-claude-3-7-sonnet",
    messages=[{
        "role": "user",
        "content": [
            {"type": "text", "text": "Extract data model..."},
            {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{image_data}"}}
        ]
    }]
)
```

## Best Practices

1. **Image Preparation**
   - Use PNG for best quality
   - Minimum 1024px width
   - Clear, high-contrast diagrams

2. **Diagram Style**
   - Use standard ERD notation (Crow's Foot, Chen, etc.)
   - Include clear labels for entities and attributes
   - Show relationship lines explicitly

3. **Validation**
   - Review extracted dependencies before using
   - Check for missing relationships
   - Verify data types and constraints

4. **Performance**
   - Process images one at a time for better accuracy
   - Use smaller images (<2MB) for faster processing
   - Cache results to avoid re-processing

## Security Notes

- Images are stored temporarily in session directories
- Automatic cleanup after 24 hours
- No images are sent to external services (except configured Databricks endpoint)
- All communication uses HTTPS

## Resources

- [Databricks Model Serving Docs](https://docs.databricks.com/machine-learning/model-serving/index.html)
- [Claude Vision Capabilities](https://www.anthropic.com/claude)
- [OpenAI SDK Documentation](https://github.com/openai/openai-python)

## Support

For issues or questions:
1. Check logs in `api/backend.log`
2. Run diagnostic script `scripts/test_vision_endpoint.py`
3. Review extraction results in `data/extracts/image_sources/`

---

**Ready to extract from diagrams?** Upload an image and see the magic happen! 🎨✨
