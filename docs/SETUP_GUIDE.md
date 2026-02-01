# Setup Guide - SQL Dependency Extraction System

## Overview

This system extracts SQL dependencies using foundation models with comprehensive prompt engineering. It includes a REST API backend, modern web interface, and synthetic training data for validation.

---

## System Requirements

### Local Development
- **Python 3.9+** (for API backend)
- **Node.js 18+** and npm (for frontend)
- **8GB RAM minimum** (16GB recommended)
- **5GB disk space** for dependencies and data

### For Databricks Deployment
- **Databricks Workspace** (AWS, Azure, or GCP)
- **Unity Catalog** enabled
- **Model Serving endpoints** configured
- **DBU allocation** for compute and model serving

---

## Project Structure

```
data-model-nel-archiecture/
├── api/                          # FastAPI backend
│   ├── main.py                   # Main API server
│   ├── sql_extractor.py          # Extraction logic
│   ├── backfill_complexity.py    # Utility script
│   └── requirements.txt          # Python dependencies
│
├── frontend/                     # Next.js web interface
│   ├── app/                      # App router pages
│   ├── components/               # Reusable UI components
│   ├── package.json              # Node dependencies
│   └── README.md                 # Frontend documentation
│
├── phase1_training_data/         # Synthetic data generation
│   ├── configs/                  # Training configurations
│   ├── data/                     # Generated schemas
│   ├── training/                 # Training scripts
│   └── README.md                 # Training data docs
│
├── phase1_hierarchical_approach/ # Hierarchical fine-tuning (archived)
│   ├── configs/                  # Hierarchical configs
│   ├── training/                 # Training scripts
│   └── README.md                 # Architecture documentation
│
└── web_ui/                       # Legacy Streamlit UI (optional)
    └── README.md                 # Web UI documentation
```

---

## Quick Start (Local Development)

### 1. Clone and Navigate
```bash
git clone <repository-url>
cd data-model-nel-archiecture
```

### 2. Backend Setup (API)

```bash
cd api

# Create virtual environment
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure environment variables
cp .env.example .env  # Create from example if exists
# Edit .env with your model endpoint URLs

# Start API server
uvicorn main:app --reload --port 8000
```

**API will be available at:** `http://localhost:8000`
**API docs:** `http://localhost:8000/docs`

### 3. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

**Frontend will be available at:** `http://localhost:3000`

### 4. Verify Setup

1. Open `http://localhost:3000` in your browser
2. Check that the API is responding: `http://localhost:8000/api/health`
3. Navigate to the "Run Tests" page to verify model endpoints

---

## Configuration

### API Configuration

Create `api/.env` or set environment variables:

```bash
# Model Endpoints (required)
LLAMA_8B_ENDPOINT=https://your-endpoint.cloud.databricks.com/serving-endpoints/llama-8b
LLAMA_70B_ENDPOINT=https://your-endpoint.cloud.databricks.com/serving-endpoints/llama-70b
CLAUDE_SONNET_4_ENDPOINT=https://your-endpoint.cloud.databricks.com/serving-endpoints/claude-sonnet-4

# Databricks Authentication
DATABRICKS_TOKEN=your_token_here
DATABRICKS_HOST=https://your-workspace.cloud.databricks.com

# Data Paths (adjust as needed)
LOCAL_DATA_PATH=../phase1_training_data/data/sql_sources
LOCAL_RESULTS_PATH=../phase1_training_data/data/test_results
```

### Frontend Configuration

Edit `frontend/.env.local` (create if doesn't exist):

```bash
# API Backend URL
NEXT_PUBLIC_API_URL=http://localhost:8000
```

---

## Running Tests

### Backend Tests
```bash
cd api
pytest tests/  # If tests exist
```

### Frontend Tests
```bash
cd frontend
npm run test  # If configured
npm run lint  # Check for linting errors
```

---

## Data Preparation

### Load Synthetic Training Data

```bash
cd phase1_training_data

# Generate synthetic schemas (if needed)
python 00_load_training_data_BASIC_PHASE1_ONLY.py

# Validate generated data
python validate_training_data.py
```

This creates 700 synthetic SQL schemas across:
- **4 databases:** Oracle, PostgreSQL, MySQL, SQL Server
- **10 domains:** Ecommerce, Healthcare, Finance, etc.
- **3 splits:** train (70%), val (15%), test (15%)

---

## Common Issues

### Port Already in Use
```bash
# Kill process on port 8000
lsof -ti:8000 | xargs kill -9

# Or use different port
uvicorn main:app --reload --port 8001
```

### Module Not Found
```bash
# Ensure virtual environment is activated
source venv/bin/activate  # or venv\Scripts\activate on Windows

# Reinstall dependencies
pip install -r requirements.txt
```

### Frontend Build Errors
```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm install
```

### CORS Errors
Ensure API `main.py` has proper CORS configuration:
```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],  # Frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

---

## Development Workflow

### Adding New Features

1. **Backend (API):**
   - Add endpoint in `api/main.py`
   - Update dependencies in `api/requirements.txt`
   - Test with FastAPI docs: `http://localhost:8000/docs`

2. **Frontend:**
   - Create page in `frontend/app/your-feature/page.tsx`
   - Add to sidebar in `frontend/components/app-sidebar.tsx`
   - Use existing UI components from `frontend/components/ui/`

3. **Testing:**
   - Test API endpoint manually or with curl
   - Test frontend in browser at `http://localhost:3000`

### Code Style

- **Python:** Follow PEP 8
- **TypeScript/React:** Use ESLint rules configured in project
- **Formatting:** Use Prettier for frontend

---

## Next Steps

- ✅ **Local development setup complete**
- 📖 **Read `DATABRICKS_DEPLOYMENT.md` for production deployment**
- 📊 **Explore `phase1_training_data/README.md` for data generation**
- 🏗️ **Review `phase1_hierarchical_approach/README.md` for fine-tuning architecture**

---

## Support

For issues or questions:
1. Check documentation in each folder's README
2. Review API documentation at `http://localhost:8000/docs`
3. Check logs in console output for detailed error messages

---

**Last Updated:** November 2024

