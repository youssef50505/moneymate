import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ORMModel

CategoryKind = Literal["income", "expense"]
HEX_COLOR = r"^#[0-9a-fA-F]{6}$"


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    kind: CategoryKind = "expense"
    color: str = Field(default="#4f46e5", pattern=HEX_COLOR)

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str) -> str:
        cleaned = " ".join(value.split())
        if not cleaned:
            raise ValueError("Name cannot be blank.")
        return cleaned


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    kind: CategoryKind | None = None
    color: str | None = Field(default=None, pattern=HEX_COLOR)

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = " ".join(value.split())
        if not cleaned:
            raise ValueError("Name cannot be blank.")
        return cleaned


class CategoryBrief(BaseModel):
    id: uuid.UUID
    name: str
    color: str


class CategoryOut(ORMModel):
    id: uuid.UUID
    name: str
    kind: str
    color: str
    created_at: datetime
    updated_at: datetime
