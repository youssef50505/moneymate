"""Income and expense transactions."""

import uuid
from datetime import date, datetime, time, timezone

from fastapi import APIRouter, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUser, DbSession, Pagination, paginate
from app.core.errors import AppError
from app.core.text import like_pattern
from app.models import Category, Transaction
from app.schemas.common import Page
from app.schemas.transaction import TransactionCreate, TransactionOut, TransactionUpdate
from app.services.access import get_account, get_category, get_transaction

router = APIRouter(prefix="/transactions", tags=["transactions"])

_EAGER = (
    selectinload(Transaction.account),
    selectinload(Transaction.category),
)


def _normalise(value: datetime | None) -> datetime:
    if value is None:
        return datetime.now(timezone.utc)
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _validate_references(
    db: DbSession,
    user_id: uuid.UUID,
    account_id: uuid.UUID,
    category_id: uuid.UUID | None,
    kind: str,
) -> Category | None:
    account = get_account(db, account_id, user_id)
    if account.is_archived:
        raise AppError(
            400, "account_archived", "This account is archived and cannot receive transactions."
        )
    if category_id is None:
        return None
    category = get_category(db, category_id, user_id)
    if category.kind != kind:
        raise AppError(
            400,
            "category_kind_mismatch",
            f"Category '{category.name}' is an {category.kind} category and cannot be used for an {kind} transaction.",
        )
    return category


@router.get("", response_model=Page[TransactionOut])
def list_transactions(
    user: CurrentUser,
    db: DbSession,
    pagination: Pagination,
    kind: str | None = Query(default=None, pattern="^(income|expense)$"),
    account_id: uuid.UUID | None = Query(default=None),
    category_id: uuid.UUID | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    search: str | None = Query(default=None, max_length=120),
) -> Page[TransactionOut]:
    if date_from and date_to and date_from > date_to:
        raise AppError(400, "invalid_range", "'date_from' must be on or before 'date_to'.")
    stmt = select(Transaction).options(*_EAGER).where(Transaction.user_id == user.id)
    if kind:
        stmt = stmt.where(Transaction.kind == kind)
    if account_id:
        stmt = stmt.where(Transaction.account_id == account_id)
    if category_id:
        stmt = stmt.where(Transaction.category_id == category_id)
    if date_from:
        stmt = stmt.where(
            Transaction.occurred_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        )
    if date_to:
        stmt = stmt.where(
            Transaction.occurred_at <= datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        )
    if search:
        stmt = stmt.where(Transaction.note.ilike(like_pattern(search.strip()), escape="\\"))
    stmt = stmt.order_by(Transaction.occurred_at.desc(), Transaction.created_at.desc())

    rows, total = paginate(db, stmt, pagination)
    return Page.build(
        [TransactionOut.model_validate(row) for row in rows],
        total,
        pagination.page,
        pagination.page_size,
    )


@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate, user: CurrentUser, db: DbSession
) -> TransactionOut:
    _validate_references(db, user.id, payload.account_id, payload.category_id, payload.kind)
    transaction = Transaction(
        user_id=user.id,
        account_id=payload.account_id,
        category_id=payload.category_id,
        kind=payload.kind,
        amount=payload.amount,
        occurred_at=_normalise(payload.occurred_at),
        note=payload.note,
    )
    db.add(transaction)
    db.commit()
    db.refresh(transaction)
    return TransactionOut.model_validate(transaction)


@router.get("/{transaction_id}", response_model=TransactionOut)
def get_transaction_detail(
    transaction_id: uuid.UUID, user: CurrentUser, db: DbSession
) -> TransactionOut:
    transaction = get_transaction(db, transaction_id, user.id)
    return TransactionOut.model_validate(transaction)


@router.patch("/{transaction_id}", response_model=TransactionOut)
def update_transaction(
    transaction_id: uuid.UUID,
    payload: TransactionUpdate,
    user: CurrentUser,
    db: DbSession,
) -> TransactionOut:
    transaction = get_transaction(db, transaction_id, user.id)
    changes = payload.model_dump(exclude_unset=True)

    kind = changes.get("kind", transaction.kind)
    account_id = changes.get("account_id", transaction.account_id)
    category_id = changes["category_id"] if "category_id" in changes else transaction.category_id

    if "account_id" in changes or "category_id" in changes or "kind" in changes:
        _validate_references(db, user.id, account_id, category_id, kind)

    if "occurred_at" in changes:
        transaction.occurred_at = _normalise(changes.pop("occurred_at"))
    for field, value in changes.items():
        setattr(transaction, field, value)

    db.commit()
    db.refresh(transaction)
    return TransactionOut.model_validate(transaction)


@router.delete("/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(transaction_id: uuid.UUID, user: CurrentUser, db: DbSession) -> Response:
    transaction = get_transaction(db, transaction_id, user.id)
    db.delete(transaction)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
