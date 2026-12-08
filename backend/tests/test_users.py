from tests.conftest import DEFAULT_PASSWORD


def test_update_profile(client, user):
    response = client.patch(
        "/api/v1/users/me",
        json={"full_name": "Youssef H. Mohamed", "currency": "USD", "locale": "en"},
        headers=user["headers"],
    )
    assert response.status_code == 200
    body = response.json()
    assert body["full_name"] == "Youssef H. Mohamed"
    assert body["currency"] == "USD"
    assert body["locale"] == "en"


def test_update_profile_rejects_bad_currency(client, user):
    response = client.patch("/api/v1/users/me", json={"currency": "usd"}, headers=user["headers"])
    assert response.status_code == 422


def test_change_password_requires_current_password(client, user):
    response = client.post(
        "/api/v1/users/me/password",
        json={"current_password": "nope", "new_password": "AnotherPass1!"},
        headers=user["headers"],
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_password"


def test_change_password_rejects_reuse(client, user):
    response = client.post(
        "/api/v1/users/me/password",
        json={"current_password": DEFAULT_PASSWORD, "new_password": DEFAULT_PASSWORD},
        headers=user["headers"],
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "password_reused"


def test_change_password_then_login(client, user):
    new_password = "BrandNewPass9!"
    changed = client.post(
        "/api/v1/users/me/password",
        json={"current_password": DEFAULT_PASSWORD, "new_password": new_password},
        headers=user["headers"],
    )
    assert changed.status_code == 204

    old_login = client.post(
        "/api/v1/auth/login", json={"email": "youssef@example.com", "password": DEFAULT_PASSWORD}
    )
    assert old_login.status_code == 401

    new_login = client.post(
        "/api/v1/auth/login", json={"email": "youssef@example.com", "password": new_password}
    )
    assert new_login.status_code == 200


def test_change_password_revokes_refresh_tokens(client, user):
    changed = client.post(
        "/api/v1/users/me/password",
        json={"current_password": DEFAULT_PASSWORD, "new_password": "BrandNewPass9!"},
        headers=user["headers"],
    )
    assert changed.status_code == 204
    assert (
        client.post("/api/v1/auth/refresh", json={"refresh_token": user["refresh_token"]}).status_code
        == 401
    )


def test_profile_is_private_per_user(client, user, other_user):
    me = client.get("/api/v1/users/me", headers=other_user["headers"])
    assert me.status_code == 200
    assert me.json()["email"] == "kerolos@example.com"
    assert me.json()["id"] != user["user"]["id"]
