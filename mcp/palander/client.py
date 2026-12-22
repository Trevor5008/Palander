from __future__ import annotations

import os
from typing import Any

import httpx

DEFAULT_BASE_URL = "http://127.0.0.1:8000"


def palander_base_url() -> str:
    return os.environ.get("PALANDER_API_BASE_URL", DEFAULT_BASE_URL).rstrip("/")


def palander_headers() -> dict[str, str]:
    token = os.environ.get("PALANDER_SERVICE_TOKEN", "").strip()
    if not token:
        raise RuntimeError("PALANDER_SERVICE_TOKEN is required for the Palander MCP server")
    return {"X-API-Key": token}


def request_json(
    method: str,
    path: str,
    *,
    params: dict[str, Any] | None = None,
    json_body: Any | None = None,
    timeout: float = 120.0,
) -> Any:
    url = f"{palander_base_url()}{path}"
    with httpx.Client(headers=palander_headers(), timeout=timeout) as client:
        response = client.request(method, url, params=params, json=json_body)
        response.raise_for_status()
        if response.content:
            return response.json()
        return None