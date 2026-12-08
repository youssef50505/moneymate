"""Accounts (wallets, bank accounts, cards) owned by the signed-in user."""

import uuid
from decimal import Decimal

from fastapi import APIRouter, Query, Response, status
from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, DbSession, Pagination
from app.core.errors import AppError
from app.core.text import like_pattern
from app.models import Account, Transaction
from app.schemas.account import AccountCreate, AccountOut, AccountUpdate
from app.schemas.common import Page
from app.services.access import get_account

router = APIRouter(prefix="/accounts", tags=["accounts"])

_DELTA = func.sum(
    case((Transaction.kind == "income", Transaction.amount), else_=-Transaction.amount)
)


def _movement_subquery(user_id: uuid.UUID):
    return (
        select(
            Transaction.account_id.label("account_id"),
            _DELTA.label("delta"),
        )
        .where(Transaction.user_id == user_id)
        .group_by(Transaction.account_id)
        .subquery()
    )


def _to_out(account: Account, delta) -> AccountOut:
    balance = Decimal(account.opening_balance) + (Decimal(delta) if delta is not None else Decimal("0"))
    return AccountOut(
        id=account.id,
        name=account.name,
        type=account.type,
        currency=account.currency,
        opening_balance=float(account.opening_balance),
        balance=float(balance),
        is_archived=account.is_archived,
        created_at=account.created_at,
        updated_at=account.updated_at,
    )


def _account_with_delta(db: Session, account: Account) -> AccountOut:
    delta = db.scalar(
        select(_DELTA).where(
            Transaction.user_id == account.user_id, Transaction.account_id == account.id
        )
    )
    return _to_out(account, delta)


@router.get("", response_model=Page[AccountOut])
def list_accounts(
    user: CurrentUser,
    db: DbSession,
    pagination: Pagination,
    include_archived: bool = Query(default=False),
    search: str | None = Query(default=None, max_length=80),
) -> Page[AccountOut]:
    movement = _movement_subquery(user.id)
    stmt = (
        select(Account, movement.c.delta)
        .outerjoin(movement, movement.c.account_id == Account.id)
        .where(Account.user_id == user.id)
    )
    if not include_archived:
        stmt = stmt.where(Account.is_archived.is_(False))
    if search:
        stmt = stmt.where(Account.name.ilike(like_pattern(search.strip()), escape="\\"))
    stmt = stmt.order_by(Account.is_archived.asc(), Account.created_at.asc())

    count_stmt = select(func.count()).select_from(stmt.order_by(None).subquery())
    total = int(db.scalar(count_stmt) or 0)
    rows = db.execute(
        stmt.limit(pagination.page_size).offset((pagination.page - 1) * pagination.page_size)
    ).all()

    return Page.build(
        [_to_out(account, delta) for account, delta in rows],
        total,
        pagination.page,
        pagination.page_size,
    )


@router.post("", response_model=AccountOut, status_code=status.HTTP_201_CREATED)
def create_account(payload: AccountCreate, user: CurrentUser, db: DbSession) -> AccountOut:
    account = Account(
        user_id=user.id,
        name=payload.name,
        type=payload.type,
        currency=payload.currency,
        opening_balance=payload.opening_balance,
        is_archived=payload.is_archived,
    )
    db.add(account)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(409, "duplicate_account", "An account with this name already exists.") from exc
    db.refresh(account)
    return _to_out(account, Decimal("0"))


@router.get("/{account_id}", response_model=AccountOut)
def get_account_detail(account_id: uuid.UUID, user: CurrentUser, db: DbSession) -> AccountOut:
    account = get_account(db, account_id, user.id)
    return _account_with_delta(db, account)


@router.patch("/{account_id}", response_model=AccountOut)
def update_account(
    account_id: uuid.UUID, payload: AccountUpdate, user: CurrentUser, db: DbSession
) -> AccountOut:
    account = get_account(db, account_id, user.id)
    for field, value in payload.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(account, field, value)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(409, "duplicate_account", "An account with this name already exists.") from exc
    db.refresh(account)
    return _account_with_delta(db, account)


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(account_id: uuid.UUID, user: CurrentUser, db: DbSession) -> Response:
    account = get_account(db, account_id, user.id)
    db.delete(account)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
