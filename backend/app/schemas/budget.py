import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field

from app.schemas.transaction import CategoryBriefOut

PERIOD_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"


class BudgetCreate(BaseModel):
    category_id: uuid.UUID
    period: str = Field(pattern=PERIOD_PATTERN)
    amount: Decimal = Field(gt=0, le=10**10, max_digits=14, decimal_places=2)


class BudgetUpdate(BaseModel):
    amount: Decimal | None = Field(default=None, gt=0, le=10**10, max_digits=14, decimal_places=2)


class BudgetOut(BaseModel):
    id: uuid.UUID
    period: str
    amount: float
    spent: float
    remaining: float
    usage_percent: float
    is_over: bool
    category: CategoryBriefOut
    created_at: datetime
    updated_at: datetime
