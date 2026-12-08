"""Test configuration.

The suite runs against a real migrated SQLite database: Alembic creates the
schema, so the migrations themselves are exercised on every run. Each test
starts from empty tables.
"""

import os
import secrets
import tempfile

_TMP_DIR = tempfile.mkdtemp(prefix="moneymate-tests-")
# Local runs use SQLite; CI sets DATABASE_URL to a PostgreSQL service container so
# the same suite exercises the production dialect.
os.environ.setdefault("DATABASE_URL", f"sqlite:///{os.path.join(_TMP_DIR, 'test.db')}")
os.environ["JWT_SECRET_KEY"] = secrets.token_urlsafe(48)
os.environ["ENVIRONMENT"] = "test"
os.environ["BCRYPT_ROUNDS"] = "4"
os.environ["CORS_ORIGINS"] = "http://localhost:5173"

import pathlib
import sys
from collections.abc import Callable, Iterator

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

BACKEND_DIR = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.db.base import Base  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import create_app  # noqa: E402

DEFAULT_PASSWORD = "Sup3rSecret!"


@pytest.fixture(scope="session")
def engine():
    url = os.environ["DATABASE_URL"]
    alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(alembic_cfg, "head")

    engine = build_engine(url)
    yield engine
    engine.dispose()


@pytest.fixture()
def db(engine) -> Iterator[Session]:
    session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()

    yield session

    session.close()
    with engine.begin() as connection:
        for table in reversed(Base.metadata.sorted_tables):
            connection.execute(table.delete())


@pytest.fixture()
def client(db: Session) -> Iterator[TestClient]:
    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def register_user(
    client: TestClient,
    email: str = "youssef@example.com",
    password: str = DEFAULT_PASSWORD,
    full_name: str = "Youssef Hassan",
) -> dict:
    response = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "full_name": full_name},
    )
    assert response.status_code == 201, response.text
    payload = response.json()
    payload["password"] = password
    payload["headers"] = {"Authorization": f"Bearer {payload['access_token']}"}
    return payload


@pytest.fixture()
def user(client: TestClient) -> dict:
    return register_user(client)


@pytest.fixture()
def auth_headers(user: dict) -> dict:
    return user["headers"]


@pytest.fixture()
def other_user(client: TestClient) -> dict:
    return register_user(client, email="kerolos@example.com", full_name="Kerolos Nabil")


@pytest.fixture()
def other_headers(other_user: dict) -> dict:
    return other_user["headers"]


@pytest.fixture()
def make_account(client: TestClient) -> Callable[..., dict]:
    def _make(headers: dict, name: str = "Cash", opening_balance: float = 0.0, **extra) -> dict:
        response = client.post(
            "/api/v1/accounts",
            json={"name": name, "opening_balance": opening_balance, **extra},
            headers=headers,
        )
        assert response.status_code == 201, response.text
        return response.json()

    return _make


@pytest.fixture()
def make_category(client: TestClient) -> Callable[..., dict]:
    def _make(headers: dict, name: str = "Food", kind: str = "expense", **extra) -> dict:
        response = client.post(
            "/api/v1/categories",
            json={"name": name, "kind": kind, **extra},
            headers=headers,
        )
        assert response.status_code == 201, response.text
        return response.json()

    return _make


@pytest.fixture()
def make_transaction(client: TestClient) -> Callable[..., dict]:
    def _make(headers: dict, account_id: str, **payload) -> dict:
        body = {"account_id": account_id, "amount": 100, "kind": "expense", **payload}
        response = client.post("/api/v1/transactions", json=body, headers=headers)
        assert response.status_code == 201, response.text
        return response.json()

    return _make
