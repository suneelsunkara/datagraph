# Metrics Endpoint Implementation

## Problem
The Databricks App was experiencing numerous 404 errors from GrafanaAgent trying to scrape metrics from the `/metrics` endpoint:

```
INFO:     127.0.0.1:52276 - "GET /metrics HTTP/1.1" 404 Not Found
```

This was happening every ~15-30 seconds as Grafana attempted to collect application metrics for monitoring.

## Solution
Added a Prometheus-compatible `/metrics` endpoint to the FastAPI backend (`api/main.py`) that exports application metrics in the standard Prometheus exposition format.

## Implementation Details

### Location
**File**: `api/main.py`  
**Line**: ~1024 (after the health check endpoint)

### Metrics Exported

The endpoint now exposes the following metrics:

| Metric Name | Type | Description |
|------------|------|-------------|
| `datagraph_workers_total` | gauge | Total number of configured uvicorn workers |
| `datagraph_workers_active` | gauge | Number of workers currently processing requests |
| `datagraph_workers_utilization_percent` | gauge | Worker utilization percentage (0-100) |
| `datagraph_requests_peak` | gauge | Peak concurrent requests since startup |
| `datagraph_requests_total` | counter | Total requests served since startup |
| `datagraph_background_tasks` | gauge | Number of active background tasks (extractions, etc.) |
| `datagraph_active_users` | gauge | Number of active users in the last 5 minutes |
| `datagraph_memory_bytes` | gauge | Memory usage in bytes across all workers |
| `datagraph_cpu_percent` | gauge | CPU usage percentage across all workers |

### Response Format

The endpoint returns metrics in Prometheus text format:

```
# HELP datagraph_workers_total Total number of configured uvicorn workers
# TYPE datagraph_workers_total gauge
datagraph_workers_total 4

# HELP datagraph_workers_active Number of workers currently processing requests
# TYPE datagraph_workers_active gauge
datagraph_workers_active 1
...
```

## Testing

### Local Testing

```bash
# Test the metrics endpoint
curl http://localhost:8001/metrics

# Or if testing through Next.js proxy
curl http://localhost:8000/metrics
```

### Expected Response
You should see Prometheus-formatted metrics with no 404 error.

### In Databricks App

Once deployed, GrafanaAgent will automatically start scraping metrics successfully. The 404 errors will stop appearing in the application logs.

## Benefits

1. **Eliminates 404 Errors**: GrafanaAgent can now successfully scrape metrics
2. **Enables Monitoring**: Databricks monitoring dashboard can display application health
3. **Performance Insights**: Metrics provide visibility into:
   - Worker utilization and capacity
   - Request throughput and concurrency
   - Memory and CPU usage
   - Background task activity (extraction jobs)
   - Active user sessions

## Deployment

The fix will be included in the next deployment. No configuration changes are needed - Databricks Apps automatically configure GrafanaAgent to scrape `/metrics`.

### Deploy Command

```bash
# From project root
./deploy_new.sh
```

## Monitoring in Databricks

After deployment:

1. Navigate to **Databricks Apps** → **datagraph** → **Monitoring**
2. You should see metrics being collected from the `/metrics` endpoint
3. Create custom dashboards using the exported metrics

## Performance Impact

- **Minimal**: The endpoint uses cached metrics from existing tracking
- **Fast**: Response time ~1-5ms
- **Non-blocking**: Uses existing global counters, no expensive operations

## Related Files

- `api/main.py` - Main application with metrics endpoint
- `app.yaml` - Databricks App configuration (4 workers)
- `docs/METRICS_ENDPOINT_FIX.md` - This document

## Future Enhancements

Consider adding:
- Request latency histograms
- Per-endpoint request counts
- Extraction success/failure rates
- Database connection pool metrics
- Unity Catalog query metrics

