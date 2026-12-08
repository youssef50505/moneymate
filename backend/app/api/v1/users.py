"""Profile and password management for the signed-in user."""

from fastapi import APIRouter, Response, status
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession
from app.core.errors import AppError
from app.core.security import hash_password, utcnow, verify_password
from app.models import RefreshToken
from app.schemas.auth import PasswordChange, UserOut, UserUpdate

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserOut)
def read_profile(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@router.patch("/me", response_model=UserOut)
def update_profile(payload: UserUpdate, user: CurrentUser, db: DbSession) -> UserOut:
    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    for field, value in changes.items():
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.post("/me/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(payload: PasswordChange, user: CurrentUser, db: DbSession) -> Response:
    if not verify_password(payload.current_password, user.hashed_password):
        raise AppError(400, "invalid_password", "Current password is incorrect.")
    if payload.current_password == payload.new_password:
        raise AppError(400, "password_reused", "New password must differ from the current one.")

    user.hashed_password = hash_password(payload.new_password)
    tokens = db.scalars(
        select(RefreshToken).where(
            RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)
        )
    ).all()
    for token in tokens:
        token.revoked_at = utcnow()
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
