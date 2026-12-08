"""Ownership lookups shared by the CRUD routers."""

import uuid
from typing import TypeVar

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import Account, Budget, Category, Transaction

T = TypeVar("T")


def get_owned(
    db: Session,
    model: type[T],
    object_id: uuid.UUID,
    user_id: uuid.UUID,
    resource: str,
) -> T:
    """Fetch a row that belongs to ``user_id`` or raise a 404.

    A row owned by someone else returns 404 rather than 403 so the API does not
    reveal that the identifier exists.
    """
    obj = db.scalar(select(model).where(model.id == object_id, model.user_id == user_id))  # type: ignore[attr-defined]
    if obj is None:
        raise AppError(404, "not_found", f"{resource} not found.")
    return obj


def get_account(db: Session, account_id: uuid.UUID, user_id: uuid.UUID) -> Account:
    return get_owned(db, Account, account_id, user_id, "Account")


def get_category(db: Session, category_id: uuid.UUID, user_id: uuid.UUID) -> Category:
    return get_owned(db, Category, category_id, user_id, "Category")


def get_transaction(db: Session, transaction_id: uuid.UUID, user_id: uuid.UUID) -> Transaction:
    return get_owned(db, Transaction, transaction_id, user_id, "Transaction")


def get_budget(db: Session, budget_id: uuid.UUID, user_id: uuid.UUID) -> Budget:
    return get_owned(db, Budget, budget_id, user_id, "Budget")
