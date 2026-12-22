"""stdio MCP server wrapping Palander HTTP API for Hermes."""

from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP

from client import request_json

mcp = FastMCP("palander")


@mcp.tool()
def palander_get_context() -> dict[str, Any]:
    """Read-only agent context: schedule horizon, free runway windows, domain activity, tasks."""
    return request_json("GET", "/agent/context")


@mcp.tool()
def palander_get_daily_workspace(date: str) -> dict[str, Any]:
    """Daily workspace for ISO date YYYY-MM-DD (today/overdue/completed tasks, notes)."""
    return request_json("GET", "/daily-workspace", params={"date": date})


@mcp.tool()
def palander_list_events(start: str, end: str) -> list[dict[str, Any]]:
    """List events between ISO datetimes start and end (inclusive range query)."""
    return request_json("GET", "/events", params={"start": start, "end": end})


@mcp.tool()
def palander_list_tasks(start: str, end: str) -> list[dict[str, Any]]:
    """List tasks between ISO datetimes start and end (72h radar: use now through now+72h)."""
    return request_json("GET", "/tasks", params={"start": start, "end": end})


@mcp.tool()
def palander_preview_diff(operations: list[dict[str, Any]]) -> dict[str, Any]:
    """Validate a ScheduleDiffBatch (read-only). operations is the diff operations array."""
    return request_json("POST", "/agent/preview-diff", json_body={"operations": operations})


@mcp.tool()
def palander_stage_batch(
    operations: list[dict[str, Any]],
    source_reply: str | None = None,
) -> dict[str, Any]:
    """Stage a proposal in Palander's diff manifest (no commit). User confirms in the UI."""
    body: dict[str, Any] = {"batch": {"operations": operations}, "source": "hermes"}
    if source_reply is not None:
        body["source_reply"] = source_reply
    return request_json("POST", "/agent/batches", json_body=body)


@mcp.tool()
def palander_list_staged_batches() -> dict[str, Any]:
    """List staged diff batches for the service user (status=staged only)."""
    return request_json("GET", "/agent/batches", params={"status": "staged"})


def main() -> None:
    mcp.run(transport="stdio")


if __name__ == "__main__":
    main()