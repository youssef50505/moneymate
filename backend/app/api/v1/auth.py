"""Registration, login, token refresh, logout and the current profile."""

from fastapi import APIRouter, Request, Response, status
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession
from app.core.errors import AppError
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    ensure_utc,
    hash_password,
    hash_token,
    utcnow,
    verify_password,
)
from app.models import RefreshToken, User
from app.schemas.auth import AuthResponse, LoginRequest, RefreshRequest, RegisterRequest, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])


def _issue_tokens(db: DbSession, user: User, user_agent: str | None) -> AuthResponse:
    access_token, access_expires = create_access_token(user.id)
    refresh_token, jti, refresh_expires = create_refresh_token(user.id)

    db.add(
        RefreshToken(
            user_id=user.id,
            jti=jti,
            token_hash=hash_token(refresh_token),
            expires_at=refresh_expires,
            user_agent=(user_agent or "")[:255] or None,
        )
    )
    db.commit()

    return AuthResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=int((access_expires - utcnow()).total_seconds()),
        user=UserOut.model_validate(user),
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: DbSession) -> AuthResponse:
    email = payload.email.strip().lower()
    existing = db.scalar(select(User.id).where(func.lower(User.email) == email))
    if existing is not None:
        raise AppError(409, "email_taken", "An account with this email already exists.")

    user = User(
        email=email,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        currency=payload.currency,
        locale=payload.locale,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _issue_tokens(db, user, request.headers.get("user-agent"))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, request: Request, db: DbSession) -> AuthResponse:
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise AppError(401, "invalid_credentials", "Email or password is incorrect.")
    if not user.is_active:
        raise AppError(403, "account_disabled", "This account is disabled.")
    return _issue_tokens(db, user, request.headers.get("user-agent"))


@router.post("/refresh", response_model=AuthResponse)
def refresh(payload: RefreshRequest, request: Request, db: DbSession) -> AuthResponse:
    claims = decode_token(payload.refresh_token, "refresh")
    jti = claims.get("jti")
    if not jti:
        raise AppError(401, "invalid_token", "Refresh token is missing its identifier.")

    stored = db.scalar(select(RefreshToken).where(RefreshToken.jti == jti))
    if stored is None or stored.token_hash != hash_token(payload.refresh_token):
        raise AppError(401, "invalid_token", "Refresh token is not recognised.")
    if stored.revoked_at is not None:
        raise AppError(401, "invalid_token", "Refresh token has been revoked.")
    if ensure_utc(stored.expires_at) <= utcnow():
        raise AppError(401, "token_expired", "Refresh token has expired.")

    user = db.get(User, stored.user_id)
    if user is None or not user.is_active:
        raise AppError(401, "invalid_token", "Account is not available.")

    stored.revoked_at = utcnow()
    db.commit()
    return _issue_tokens(db, user, request.headers.get("user-agent"))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(payload: RefreshRequest, db: DbSession) -> Response:
    try:
        claims = decode_token(payload.refresh_token, "refresh")
    except AppError:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    stored = db.scalar(select(RefreshToken).where(RefreshToken.jti == claims.get("jti")))
    if stored is not None and stored.revoked_at is None:
        stored.revoked_at = utcnow()
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@router.post("/logout-all", status_code=status.HTTP_204_NO_CONTENT)
def logout_all(user: CurrentUser, db: DbSession) -> Response:
    """Revoke every refresh token issued to the current account."""
    tokens = db.scalars(
        select(RefreshToken).where(
            RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)
        )
    ).all()
    for token in tokens:
        token.revoked_at = utcnow()
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
