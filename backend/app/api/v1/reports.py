"""Aggregated views used by the dashboard."""

from datetime import date

from fastapi import APIRouter, Query

from app.api.deps import CurrentUser, DbSession
from app.core.errors import AppError
from app.schemas.budget import PERIOD_PATTERN
from app.schemas.report import BudgetStatusOut, CategoryReportOut, MonthlyReportOut, SummaryOut
from app.services import reports

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/summary", response_model=SummaryOut)
def summary_report(
    user: CurrentUser,
    db: DbSession,
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
) -> SummaryOut:
    if date_from and date_to and date_from > date_to:
        raise AppError(400, "invalid_range", "'date_from' must be on or before 'date_to'.")
    data = reports.summary(db, user.id, date_from, date_to)
    return SummaryOut(
        date_from=date_from,
        date_to=date_to,
        income=float(data["income"]),
        expense=float(data["expense"]),
        net=float(data["net"]),
        transaction_count=data["transaction_count"],
        accounts_balance=float(data["accounts_balance"]),
        currency=user.currency,
    )


@router.get("/by-category", response_model=CategoryReportOut)
def by_category_report(
    user: CurrentUser,
    db: DbSession,
    kind: str = Query(default="expense", pattern="^(income|expense)$"),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
) -> CategoryReportOut:
    data = reports.by_category(db, user.id, kind, date_from, date_to)
    return CategoryReportOut(
        kind=data["kind"],
        total=float(data["total"]),
        items=[
            {
                "category_id": item["category_id"],
                "category_name": item["category_name"],
                "color": item["color"],
                "total": float(item["total"]),
                "share": round(item["share"], 2),
                "transaction_count": item["transaction_count"],
            }
            for item in data["items"]
        ],
    )


@router.get("/monthly", response_model=MonthlyReportOut)
def monthly_report(
    user: CurrentUser,
    db: DbSession,
    months: int = Query(default=6, ge=1, le=24),
    end_period: str | None = Query(default=None, pattern=PERIOD_PATTERN),
) -> MonthlyReportOut:
    data = reports.monthly(db, user.id, months, end_period)
    return MonthlyReportOut(
        months=[
            {
                "period": point["period"],
                "income": float(point["income"]),
                "expense": float(point["expense"]),
                "net": float(point["net"]),
            }
            for point in data["months"]
        ]
    )


@router.get("/budgets", response_model=BudgetStatusOut)
def budget_report(
    user: CurrentUser,
    db: DbSession,
    period: str = Query(pattern=PERIOD_PATTERN, description="Month as YYYY-MM"),
) -> BudgetStatusOut:
    data = reports.budget_status(db, user.id, period)
    return BudgetStatusOut(
        period=data["period"],
        total_budget=float(data["total_budget"]),
        total_spent=float(data["total_spent"]),
        items=[
            {
                "budget_id": item["budget_id"],
                "category_id": item["category_id"],
                "category_name": item["category_name"],
                "color": item["color"],
                "amount": float(item["amount"]),
                "spent": float(item["spent"]),
                "remaining": float(item["remaining"]),
                "usage_percent": round(item["usage_percent"], 2),
                "is_over": item["is_over"],
            }
            for item in data["items"]
        ],
    )
