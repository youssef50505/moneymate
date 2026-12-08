import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel

TransactionKind = Literal["income", "expense"]


class AccountBrief(ORMModel):
    id: uuid.UUID
    name: str
    type: str
    currency: str


class TransactionCreate(BaseModel):
    account_id: uuid.UUID
    category_id: uuid.UUID | None = None
    kind: TransactionKind = "expense"
    amount: Decimal = Field(gt=0, le=10**10, max_digits=14, decimal_places=2)
    occurred_at: datetime | None = None
    note: str | None = Field(default=None, max_length=255)


class TransactionUpdate(BaseModel):
    account_id: uuid.UUID | None = None
    category_id: uuid.UUID | None = None
    kind: TransactionKind | None = None
    amount: Decimal | None = Field(default=None, gt=0, le=10**10, max_digits=14, decimal_places=2)
    occurred_at: datetime | None = None
    note: str | None = Field(default=None, max_length=255)


class TransactionOut(ORMModel):
    id: uuid.UUID
    kind: str
    amount: float
    occurred_at: datetime
    note: str | None
    account: AccountBrief
    category: "CategoryBriefOut | None"
    created_at: datetime
    updated_at: datetime


class CategoryBriefOut(ORMModel):
    id: uuid.UUID
    name: str
    color: str


TransactionOut.model_rebuild()
