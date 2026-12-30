from __future__ import annotations

from typing import Protocol

CANONICAL_DOMAIN_SLUGS = frozenset({"career", "health", "finances", "school", "life"})
BLOCK_KIND_SLEEP = "sleep"
ALLOWED_BLOCK_KINDS = frozenset({BLOCK_KIND_SLEEP})


class _DomainLike(Protocol):
    exclude_from_neglect: bool


class _EventLike(Protocol):
    block_kind: str | None


def domain_excludes_neglect(domain: _DomainLike) -> bool:
    return bool(domain.exclude_from_neglect)


def event_is_sleep(event: _EventLike) -> bool:
    return event.block_kind == BLOCK_KIND_SLEEP


def event_counts_toward_domain_budget(event: _EventLike) -> bool:
    return not event_is_sleep(event)