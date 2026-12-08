"""Income and expense categories."""

import uuid

from fastapi import APIRouter, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession, Pagination, paginate
from app.core.errors import AppError
from app.models import Category
from app.schemas.category import CategoryCreate, CategoryOut, CategoryUpdate
from app.schemas.common import Page
from app.services.access import get_category

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("", response_model=Page[CategoryOut])
def list_categories(
    user: CurrentUser,
    db: DbSession,
    pagination: Pagination,
    kind: str | None = Query(default=None, pattern="^(income|expense)$"),
    search: str | None = Query(default=None, max_length=60),
) -> Page[CategoryOut]:
    stmt = select(Category).where(Category.user_id == user.id)
    if kind:
        stmt = stmt.where(Category.kind == kind)
    if search:
        stmt = stmt.where(Category.name.ilike(f"%{search.strip()}%"))
    stmt = stmt.order_by(Category.kind.asc(), Category.name.asc())

    rows, total = paginate(db, stmt, pagination)
    return Page.build(
        [CategoryOut.model_validate(row) for row in rows], total, pagination.page, pagination.page_size
    )


@router.post("", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(payload: CategoryCreate, user: CurrentUser, db: DbSession) -> CategoryOut:
    category = Category(
        user_id=user.id, name=payload.name, kind=payload.kind, color=payload.color
    )
    db.add(category)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            409, "duplicate_category", "A category with this name and type already exists."
        ) from exc
    db.refresh(category)
    return CategoryOut.model_validate(category)


@router.get("/{category_id}", response_model=CategoryOut)
def get_category_detail(category_id: uuid.UUID, user: CurrentUser, db: DbSession) -> CategoryOut:
    return CategoryOut.model_validate(get_category(db, category_id, user.id))


@router.patch("/{category_id}", response_model=CategoryOut)
def update_category(
    category_id: uuid.UUID, payload: CategoryUpdate, user: CurrentUser, db: DbSession
) -> CategoryOut:
    category = get_category(db, category_id, user.id)
    for field, value in payload.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(category, field, value)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            409, "duplicate_category", "A category with this name and type already exists."
        ) from exc
    db.refresh(category)
    return CategoryOut.model_validate(category)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(category_id: uuid.UUID, user: CurrentUser, db: DbSession) -> Response:
    category = get_category(db, category_id, user.id)
    db.delete(category)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
