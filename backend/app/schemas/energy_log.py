from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

EnergyTier = Literal["low", "medium", "high"]


class EnergyLogCreate(BaseModel):
    tier: EnergyTier
    tags: list[str] = Field(default_factory=list, max_length=20)


class EnergyLogRead(BaseModel):
    id: int
    tier: EnergyTier
    tags: list[Any]
    logged_at: datetime

    model_config = {"from_attributes": True}