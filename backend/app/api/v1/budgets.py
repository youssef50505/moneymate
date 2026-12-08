"""Monthly budgets per expense category."""

import uuid

from fastapi import APIRouter, Query, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession
from app.core.errors import AppError
from app.models import Budget
from app.schemas.budget import PERIOD_PATTERN, BudgetCreate, BudgetOut, BudgetUpdate
from app.services.access import get_budget, get_category
from app.services.reports import budget_status

router = APIRouter(prefix="/budgets", tags=["budgets"])


def _to_out(item: dict) -> BudgetOut:
    return BudgetOut(
        id=item["budget_id"],
        period=item["period"],
        amount=float(item["amount"]),
        spent=float(item["spent"]),
        remaining=float(item["remaining"]),
        usage_percent=round(item["usage_percent"], 2),
        is_over=item["is_over"],
        category={
            "id": item["category_id"],
            "name": item["category_name"],
            "color": item["color"],
        },
        created_at=item["created_at"],
        updated_at=item["updated_at"],
    )


def _with_budget_timestamps(statuses: dict, rows: list[Budget]) -> list[dict]:
    by_id = {row.id: row for row in rows}
    payload = []
    for item in statuses["items"]:
        budget = by_id.get(item["budget_id"])
        if budget is None:  # pragma: no cover - defensive
            continue
        payload.append(
            {
                **item,
                "period": budget.period,
                "created_at": budget.created_at,
                "updated_at": budget.updated_at,
            }
        )
    return payload


@router.get("", response_model=list[BudgetOut])
def list_budgets(
    user: CurrentUser,
    db: DbSession,
    period: str = Query(pattern=PERIOD_PATTERN, description="Budget month as YYYY-MM"),
) -> list[BudgetOut]:
    statuses = budget_status(db, user.id, period)
    rows = db.scalars(select(Budget).where(Budget.user_id == user.id, Budget.period == period)).all()
    return [_to_out(item) for item in _with_budget_timestamps(statuses, list(rows))]


@router.post("", response_model=BudgetOut, status_code=status.HTTP_201_CREATED)
def create_budget(payload: BudgetCreate, user: CurrentUser, db: DbSession) -> BudgetOut:
    category = get_category(db, payload.category_id, user.id)
    if category.kind != "expense":
        raise AppError(400, "category_kind_mismatch", "Budgets can only be set on expense categories.")

    budget = Budget(
        user_id=user.id,
        category_id=payload.category_id,
        period=payload.period,
        amount=payload.amount,
    )
    db.add(budget)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            409, "duplicate_budget", "A budget for this category and month already exists."
        ) from exc
    db.refresh(budget)
    return _single_out(db, user.id, budget)


def _single_out(db: DbSession, user_id: uuid.UUID, budget: Budget) -> BudgetOut:
    statuses = budget_status(db, user_id, budget.period)
    for item in _with_budget_timestamps(statuses, [budget]):
        return _to_out(item)
    raise AppError(404, "not_found", "Budget not found.")  # pragma: no cover


@router.get("/{budget_id}", response_model=BudgetOut)
def get_budget_detail(budget_id: uuid.UUID, user: CurrentUser, db: DbSession) -> BudgetOut:
    budget = get_budget(db, budget_id, user.id)
    return _single_out(db, user.id, budget)


@router.patch("/{budget_id}", response_model=BudgetOut)
def update_budget(
    budget_id: uuid.UUID, payload: BudgetUpdate, user: CurrentUser, db: DbSession
) -> BudgetOut:
    budget = get_budget(db, budget_id, user.id)
    for field, value in payload.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(budget, field, value)
    db.commit()
    db.refresh(budget)
    return _single_out(db, user.id, budget)


@router.delete("/{budget_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_budget(budget_id: uuid.UUID, user: CurrentUser, db: DbSession) -> Response:
    budget = get_budget(db, budget_id, user.id)
    db.delete(budget)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
