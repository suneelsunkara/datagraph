# Run Locally

## 1. Configure Model Endpoints

Create `api/.env` file:

```bash
cd api
cp .env.example .env
```

Edit `api/.env` and add your:
- Databricks token
- Model serving endpoint URLs

Get endpoints from: **Databricks UI → Serving → Endpoints**

## 2. Start API

```bash
cd api
source venv/bin/activate
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## 3. Start Frontend

```bash
cd frontend
npm install
npm run dev
```

Open: http://localhost:3000

