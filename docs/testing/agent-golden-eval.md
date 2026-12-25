# Pal agent golden evaluation (offline)

Regression tests for Pal’s JSON response shape: conversational `reply` plus `operations[]` (entity / op / data) validated as a `ScheduleDiffBatch`. No live Gemini calls in CI.

## Where things live

| Path | Role |
|------|------|
| [`backend/app/agent_chat/response.py`](../../backend/app/agent_chat/response.py) | Parses model JSON; task CREATE `due_at` default from `planned_for` |
| [`backend/tests/fixtures/agent_golden/`](../../backend/tests/fixtures/agent_golden/) | One JSON file per golden case (18+ cases) |
| [`backend/tests/test_agent_golden.py`](../../backend/tests/test_agent_golden.py) | Parametrized assertions over fixtures |

## Running

```bash
./scripts/test-backend.sh                          # full suite (CI)
./scripts/test-backend.sh -m agent_golden             # golden cases only
./scripts/test-backend.sh tests/test_agent_golden.py -q
```

## Adding a case

1. Add `backend/tests/fixtures/agent_golden/NNN_short_name.json`:

```json
{
  "id": "short_name",
  "model_response": {
    "reply": "...",
    "operations": []
  },
  "expect": {
    "parse_errors_empty": true,
    "operation_count": 0
  }
}
```

For invalid JSON strings, use `"raw_text": "..."` instead of `model_response`.

2. Supported `expect` keys: `parse_errors_empty`, `parse_errors_nonempty`, `batch_null`, `operation_count`, `first_operation` (`entity`, `op`), `first_task_due_at`, `reply_contains`, `reply_min_length`, `error_contains`, `includes_operations` (list of `{entity, op, task_status?}` for multi-op cases such as `019_completed_block_task_complete`, `020_future_block_event_only`), `event_create_count`, `event_title_substrings` (e.g. `021_bundled_retro_two_events`).

3. Mark is optional (`@pytest.mark.agent_golden`); discovery is automatic via filename glob.

## API failure tests

[`backend/tests/test_agent_chat.py`](../../backend/tests/test_agent_chat.py) mocks Gemini transport failures (`TimeoutError`, `ConnectionError`) and asserts `/agent/chat` returns **502** with the exception class in `detail`.