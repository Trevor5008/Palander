# Palander MCP server (Hermes)

stdio MCP tools that call the Palander FastAPI API using scoped service auth (`X-API-Key`). There is **no** `commit-diff` tool—schedule changes must be confirmed in the Palander diff manifest UI.

## Setup

```bash
cd mcp/palander
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Configure the API (dogfood or local):

| Variable | Purpose |
|----------|---------|
| `PALANDER_API_BASE_URL` | Default `http://127.0.0.1:8000` (via nginx dogfood: `http://localhost:8080`) |
| `PALANDER_SERVICE_TOKEN` | Same secret as API `PALANDER_SERVICE_TOKEN` |
| API `PALANDER_SERVICE_USER_ID` | User id whose schedule Hermes reads/stages |

## Run

From repo root:

```bash
./scripts/run-palander-mcp.sh
```

Or:

```bash
export PALANDER_SERVICE_TOKEN=your-secret
export PALANDER_API_BASE_URL=http://127.0.0.1:8000
cd mcp/palander && python server.py
```

## Cursor MCP config (example)

```json
{
  "mcpServers": {
    "palander": {
      "command": "/home/you/repos/Palander/scripts/run-palander-mcp.sh",
      "env": {
        "PALANDER_SERVICE_TOKEN": "your-secret",
        "PALANDER_API_BASE_URL": "http://127.0.0.1:8000"
      }
    }
  }
}
```

## Tools

- `palander_get_context` — `GET /agent/context`
- `palander_get_daily_workspace` — `GET /daily-workspace?date=`
- `palander_list_events` / `palander_list_tasks` — range reads
- `palander_preview_diff` — `POST /agent/preview-diff`
- `palander_stage_batch` — `POST /agent/batches` (shows in diff manifest)
- `palander_list_staged_batches` — `GET /agent/batches?status=staged`