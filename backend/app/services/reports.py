"""Aggregations behind the reports endpoints.

Money is summed in SQL with ``Decimal``-safe ``NUMERIC`` columns and only turned
into ``float`` at the schema boundary.
"""

import calendar
import uuid
from collections import defaultdict
from datetime import date, datetime, time, timezone
from decimal import Decimal

from sqlalchemy import case, extract, func, select
from sqlalchemy.orm import Session

from app.models import Account, Budget, Category, Transaction


def day_start(value: date) -> datetime:
    return datetime.combine(value, time.min, tzinfo=timezone.utc)


def day_end(value: date) -> datetime:
    return datetime.combine(value, time.max, tzinfo=timezone.utc)


def month_bounds(period: str) -> tuple[datetime, datetime]:
    year, month = (int(part) for part in period.split("-"))
    last_day = calendar.monthrange(year, month)[1]
    return day_start(date(year, month, 1)), day_end(date(year, month, last_day))


def shift_month(period: str, delta: int) -> str:
    year, month = (int(part) for part in period.split("-"))
    index = year * 12 + (month - 1) + delta
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def _range_conditions(user_id: uuid.UUID, date_from: date | None, date_to: date | None) -> list:
    conditions = [Transaction.user_id == user_id]
    if date_from is not None:
        conditions.append(Transaction.occurred_at >= day_start(date_from))
    if date_to is not None:
        conditions.append(Transaction.occurred_at <= day_end(date_to))
    return conditions


def _as_decimal(value) -> Decimal:
    if value is None:
        return Decimal("0")
    return value if isinstance(value, Decimal) else Decimal(str(value))


def summary(db: Session, user_id: uuid.UUID, date_from: date | None, date_to: date | None) -> dict:
    rows = db.execute(
        select(Transaction.kind, func.sum(Transaction.amount), func.count())
        .where(*_range_conditions(user_id, date_from, date_to))
        .group_by(Transaction.kind)
    ).all()

    income = expense = Decimal("0")
    count = 0
    for kind, total, row_count in rows:
        count += int(row_count)
        if kind == "income":
            income = _as_decimal(total)
        elif kind == "expense":
            expense = _as_decimal(total)

    opening = _as_decimal(db.scalar(select(func.sum(Account.opening_balance)).where(Account.user_id == user_id)))
    all_income = _as_decimal(
        db.scalar(
            select(func.sum(Transaction.amount)).where(
                Transaction.user_id == user_id, Transaction.kind == "income"
            )
        )
    )
    all_expense = _as_decimal(
        db.scalar(
            select(func.sum(Transaction.amount)).where(
                Transaction.user_id == user_id, Transaction.kind == "expense"
            )
        )
    )
    return {
        "income": income,
        "expense": expense,
        "net": income - expense,
        "transaction_count": count,
        "accounts_balance": opening + all_income - all_expense,
    }


def by_category(
    db: Session,
    user_id: uuid.UUID,
    kind: str,
    date_from: date | None,
    date_to: date | None,
) -> dict:
    stmt = (
        select(
            Transaction.category_id,
            Category.name,
            Category.color,
            func.sum(Transaction.amount),
            func.count(),
        )
        .outerjoin(Category, Category.id == Transaction.category_id)
        .where(*_range_conditions(user_id, date_from, date_to), Transaction.kind == kind)
        .group_by(Transaction.category_id, Category.name, Category.color)
    )
    rows = db.execute(stmt).all()
    total = sum((_as_decimal(row[3]) for row in rows), Decimal("0"))

    items = []
    for category_id, name, color, amount, count in rows:
        amount = _as_decimal(amount)
        items.append(
            {
                "category_id": category_id,
                "category_name": name or "Uncategorized",
                "color": color or "#94a3b8",
                "total": amount,
                "share": float(amount / total * 100) if total else 0.0,
                "transaction_count": int(count),
            }
        )
    items.sort(key=lambda item: item["total"], reverse=True)
    return {"kind": kind, "total": total, "items": items}


def monthly(db: Session, user_id: uuid.UUID, months: int, end_period: str | None = None) -> dict:
    end_period = end_period or datetime.now(timezone.utc).strftime("%Y-%m")
    first_period = shift_month(end_period, -(months - 1))
    start = month_bounds(first_period)[0]
    finish = month_bounds(end_period)[1]

    rows = db.execute(
        select(
            extract("year", Transaction.occurred_at).label("year"),
            extract("month", Transaction.occurred_at).label("month"),
            func.sum(case((Transaction.kind == "income", Transaction.amount), else_=0)),
            func.sum(case((Transaction.kind == "expense", Transaction.amount), else_=0)),
        )
        .where(Transaction.user_id == user_id, Transaction.occurred_at.between(start, finish))
        .group_by("year", "month")
        .order_by("year", "month")
    ).all()

    buckets: dict[str, dict[str, Decimal]] = {
        shift_month(first_period, offset): {"income": Decimal("0"), "expense": Decimal("0")}
        for offset in range(months)
    }
    for year, month, income, expense in rows:
        key = f"{int(year):04d}-{int(month):02d}"
        if key in buckets:
            buckets[key]["income"] = _as_decimal(income)
            buckets[key]["expense"] = _as_decimal(expense)

    points = [
        {
            "period": period,
            "income": values["income"],
            "expense": values["expense"],
            "net": values["income"] - values["expense"],
        }
        for period, values in sorted(buckets.items())
    ]
    return {"months": points}


def budget_status(db: Session, user_id: uuid.UUID, period: str) -> dict:
    start, end = month_bounds(period)
    budgets = db.execute(
        select(Budget, Category)
        .join(Category, Category.id == Budget.category_id)
        .where(Budget.user_id == user_id, Budget.period == period)
        .order_by(Category.name)
    ).all()

    spent_rows = db.execute(
        select(Transaction.category_id, func.sum(Transaction.amount))
        .where(
            Transaction.user_id == user_id,
            Transaction.kind == "expense",
            Transaction.occurred_at.between(start, end),
        )
        .group_by(Transaction.category_id)
    ).all()
    spent_by_category = defaultdict(lambda: Decimal("0"))
    for category_id, total in spent_rows:
        spent_by_category[category_id] = _as_decimal(total)

    items = []
    total_budget = Decimal("0")
    total_spent = Decimal("0")
    for budget, category in budgets:
        amount = _as_decimal(budget.amount)
        spent = spent_by_category.get(budget.category_id, Decimal("0"))
        remaining = amount - spent
        total_budget += amount
        total_spent += spent
        items.append(
            {
                "budget_id": budget.id,
                "category_id": category.id,
                "category_name": category.name,
                "color": category.color,
                "amount": amount,
                "spent": spent,
                "remaining": remaining,
                "usage_percent": float(spent / amount * 100) if amount else 0.0,
                "is_over": spent > amount,
            }
        )
    return {"period": period, "total_budget": total_budget, "total_spent": total_spent, "items": items}
