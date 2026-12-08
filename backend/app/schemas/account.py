import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator

AccountType = Literal["cash", "bank", "card", "savings", "wallet"]


class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    type: AccountType = "cash"
    currency: str = Field(default="EGP", pattern=r"^[A-Z]{3}$")
    opening_balance: Decimal = Field(default=Decimal("0"), ge=-10**10, le=10**10, max_digits=14, decimal_places=2)
    is_archived: bool = False

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str) -> str:
        cleaned = " ".join(value.split())
        if not cleaned:
            raise ValueError("Name cannot be blank.")
        return cleaned


class AccountUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    type: AccountType | None = None
    currency: str | None = Field(default=None, pattern=r"^[A-Z]{3}$")
    opening_balance: Decimal | None = Field(default=None, ge=-10**10, le=10**10, max_digits=14, decimal_places=2)
    is_archived: bool | None = None

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = " ".join(value.split())
        if not cleaned:
            raise ValueError("Name cannot be blank.")
        return cleaned


class AccountOut(BaseModel):
    id: uuid.UUID
    name: str
    type: str
    currency: str
    opening_balance: float
    balance: float
    is_archived: bool
    created_at: datetime
    updated_at: datetime
