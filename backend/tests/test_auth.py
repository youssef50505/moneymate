from tests.conftest import DEFAULT_PASSWORD, register_user


def test_register_returns_tokens_and_user(client):
    body = register_user(client)
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["refresh_token"]
    assert body["user"]["email"] == "youssef@example.com"
    assert body["user"]["currency"] == "EGP"
    assert body["user"]["locale"] == "ar"
    assert body["expires_in"] > 0


def test_register_rejects_duplicate_email(client):
    register_user(client)
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "YOUSSEF@example.com", "password": DEFAULT_PASSWORD, "full_name": "Someone"},
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "email_taken"


def test_register_validates_payload(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "not-an-email", "password": "short", "full_name": "A"},
    )
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    fields = {detail["field"] for detail in error["details"]}
    assert {"email", "password", "full_name"} <= fields


def test_password_is_hashed_in_database(client, db):
    from app.models import User

    register_user(client)
    user = db.query(User).filter_by(email="youssef@example.com").one()
    assert user.hashed_password != DEFAULT_PASSWORD
    assert user.hashed_password.startswith("$2b$")


def test_login_success_and_failure(client):
    register_user(client)

    ok = client.post(
        "/api/v1/auth/login", json={"email": "youssef@example.com", "password": DEFAULT_PASSWORD}
    )
    assert ok.status_code == 200
    assert ok.json()["access_token"]

    bad = client.post(
        "/api/v1/auth/login", json={"email": "youssef@example.com", "password": "wrong-pass"}
    )
    assert bad.status_code == 401
    assert bad.json()["error"]["code"] == "invalid_credentials"


def test_login_unknown_email_returns_same_error(client):
    response = client.post(
        "/api/v1/auth/login", json={"email": "ghost@example.com", "password": DEFAULT_PASSWORD}
    )
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_credentials"


def test_me_requires_a_token(client):
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "not_authenticated"


def test_me_rejects_garbage_token(client):
    response = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer nonsense"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_token"


def test_me_returns_current_user(client, user):
    response = client.get("/api/v1/auth/me", headers=user["headers"])
    assert response.status_code == 200
    assert response.json()["email"] == "youssef@example.com"


def test_access_token_cannot_be_used_as_refresh(client, user):
    response = client.post("/api/v1/auth/refresh", json={"refresh_token": user["access_token"]})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_token"


def test_refresh_rotates_and_revokes_old_token(client, user):
    first = client.post("/api/v1/auth/refresh", json={"refresh_token": user["refresh_token"]})
    assert first.status_code == 200
    rotated = first.json()
    assert rotated["refresh_token"] != user["refresh_token"]

    replay = client.post("/api/v1/auth/refresh", json={"refresh_token": user["refresh_token"]})
    assert replay.status_code == 401

    fresh_me = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {rotated['access_token']}"}
    )
    assert fresh_me.status_code == 200


def test_logout_revokes_refresh_token(client, user):
    response = client.post("/api/v1/auth/logout", json={"refresh_token": user["refresh_token"]})
    assert response.status_code == 204

    retry = client.post("/api/v1/auth/refresh", json={"refresh_token": user["refresh_token"]})
    assert retry.status_code == 401


def test_logout_is_idempotent_for_unknown_tokens(client):
    response = client.post("/api/v1/auth/logout", json={"refresh_token": "not-a-real-token"})
    assert response.status_code == 204


def test_logout_all_revokes_every_session(client, user):
    second = client.post(
        "/api/v1/auth/login", json={"email": "youssef@example.com", "password": DEFAULT_PASSWORD}
    ).json()

    response = client.post("/api/v1/auth/logout-all", headers=user["headers"])
    assert response.status_code == 204

    for token in (user["refresh_token"], second["refresh_token"]):
        assert client.post("/api/v1/auth/refresh", json={"refresh_token": token}).status_code == 401
