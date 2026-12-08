"""Shared FastAPI dependencies: database session, current user, pagination."""

import uuid
from typing import Annotated

from fastapi import Depends, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import decode_token
from app.db.session import get_db
from app.models import User

bearer_scheme = HTTPBearer(auto_error=False, scheme_name="Bearer")
DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: DbSession,
) -> User:
    if credentials is None or not credentials.credentials:
        raise AppError(401, "not_authenticated", "Authorization header with a bearer token is required.")
    payload = decode_token(credentials.credentials, "access")
    try:
        user_id = uuid.UUID(payload["sub"])
    except (KeyError, ValueError) as exc:
        raise AppError(401, "invalid_token", "Token subject is malformed.") from exc

    user = db.get(User, user_id)
    if user is None:
        raise AppError(401, "invalid_token", "Account no longer exists.")
    if not user.is_active:
        raise AppError(403, "account_disabled", "This account is disabled.")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


class PaginationParams:
    def __init__(
        self,
        page: Annotated[int, Query(ge=1, description="1-based page number")] = 1,
        page_size: Annotated[int, Query(ge=1, le=100, description="Items per page")] = 20,
    ) -> None:
        self.page = page
        self.page_size = page_size


Pagination = Annotated[PaginationParams, Depends(PaginationParams)]


def paginate(db: Session, stmt: Select, pagination: PaginationParams) -> tuple[list, int]:
    """Run a paginated select and return the rows plus the unpaginated total."""
    count_stmt = select(func.count()).select_from(stmt.order_by(None).subquery())
    total = db.scalar(count_stmt) or 0
    rows = db.scalars(
        stmt.limit(pagination.page_size).offset((pagination.page - 1) * pagination.page_size)
    ).all()
    return list(rows), int(total)
