"""Password hashing and JWT issuing/verification."""

import hashlib
import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from app.core.config import get_settings
from app.core.errors import AppError

settings = get_settings()

ACCESS_TOKEN_TYPE = "access"
REFRESH_TOKEN_TYPE = "refresh"


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_utc(value: datetime) -> datetime:
    """Databases without timezone support return naive datetimes; treat them as UTC."""
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=settings.bcrypt_rounds)).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def hash_token(token: str) -> str:
    """Refresh tokens are stored as a SHA-256 digest, never in clear text."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _encode(subject: uuid.UUID, token_type: str, expires_at: datetime, jti: str | None) -> str:
    payload = {
        "sub": str(subject),
        "type": token_type,
        "iat": utcnow(),
        "exp": expires_at,
    }
    if jti is not None:
        payload["jti"] = jti
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def create_access_token(subject: uuid.UUID) -> tuple[str, datetime]:
    expires_at = utcnow() + timedelta(minutes=settings.access_token_expire_minutes)
    return _encode(subject, ACCESS_TOKEN_TYPE, expires_at, None), expires_at


def create_refresh_token(subject: uuid.UUID) -> tuple[str, str, datetime]:
    jti = str(uuid.uuid4())
    expires_at = utcnow() + timedelta(days=settings.refresh_token_expire_days)
    return _encode(subject, REFRESH_TOKEN_TYPE, expires_at, jti), jti, expires_at


def decode_token(token: str, expected_type: str) -> dict:
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
    except jwt.ExpiredSignatureError as exc:
        raise AppError(401, "token_expired", "Token has expired.") from exc
    except jwt.PyJWTError as exc:
        raise AppError(401, "invalid_token", "Token is invalid.") from exc

    if payload.get("type") != expected_type:
        raise AppError(401, "invalid_token", f"Expected a {expected_type} token.")
    if not payload.get("sub"):
        raise AppError(401, "invalid_token", "Token is missing a subject.")
    return payload
