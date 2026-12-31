"""Sign-up gating (open signup vs invite token vs disabled)."""

from __future__ import annotations

import secrets
from typing import Literal

from fastapi import HTTPException, status

from app.config import settings

RegistrationMode = Literal["disabled", "open", "invite"]


def registration_mode() -> RegistrationMode:
    if settings.allow_signup:
        return "open"
    if settings.signup_invite_token:
        return "invite"
    return "disabled"


def assert_registration_allowed(invite_token: str | None) -> None:
    mode = registration_mode()
    if mode == "open":
        return
    if mode == "invite":
        configured = settings.signup_invite_token
        if (
            invite_token
            and configured
            and secrets.compare_digest(invite_token, configured)
        ):
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Registration requires a valid invite token",
        )
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Registration is disabled",
    )