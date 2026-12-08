import uuid
from datetime import date
from typing import Literal

from pydantic import BaseModel


class SummaryOut(BaseModel):
    date_from: date | None
    date_to: date | None
    income: float
    expense: float
    net: float
    transaction_count: int
    accounts_balance: float
    currency: str


class CategoryReportItem(BaseModel):
    category_id: uuid.UUID | None
    category_name: str
    color: str
    total: float
    share: float
    transaction_count: int


class CategoryReportOut(BaseModel):
    kind: Literal["income", "expense"]
    total: float
    items: list[CategoryReportItem]


class MonthlyPoint(BaseModel):
    period: str
    income: float
    expense: float
    net: float


class MonthlyReportOut(BaseModel):
    months: list[MonthlyPoint]


class BudgetStatusItem(BaseModel):
    budget_id: uuid.UUID
    category_id: uuid.UUID
    category_name: str
    color: str
    amount: float
    spent: float
    remaining: float
    usage_percent: float
    is_over: bool


class BudgetStatusOut(BaseModel):
    period: str
    total_budget: float
    total_spent: float
    items: list[BudgetStatusItem]
