from datetime import datetime, timezone


def current_period() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m")


def test_create_budget(client, auth_headers, make_category):
    category = make_category(auth_headers, name="Food")
    response = client.post(
        "/api/v1/budgets",
        json={"category_id": category["id"], "period": current_period(), "amount": 3000},
        headers=auth_headers,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["amount"] == 3000.0
    assert body["spent"] == 0.0
    assert body["remaining"] == 3000.0
    assert body["usage_percent"] == 0.0
    assert body["category"]["name"] == "Food"


def test_budget_only_for_expense_categories(client, auth_headers, make_category):
    income = make_category(auth_headers, name="Salary", kind="income")
    response = client.post(
        "/api/v1/budgets",
        json={"category_id": income["id"], "period": current_period(), "amount": 100},
        headers=auth_headers,
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "category_kind_mismatch"


def test_budget_period_format_is_validated(client, auth_headers, make_category):
    category = make_category(auth_headers)
    response = client.post(
        "/api/v1/budgets",
        json={"category_id": category["id"], "period": "2026-13", "amount": 100},
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_duplicate_budget_conflicts(client, auth_headers, make_category):
    category = make_category(auth_headers)
    payload = {"category_id": category["id"], "period": current_period(), "amount": 100}
    assert client.post("/api/v1/budgets", json=payload, headers=auth_headers).status_code == 201
    duplicate = client.post("/api/v1/budgets", json=payload, headers=auth_headers)
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "duplicate_budget"


def test_budget_tracks_spending(
    client, auth_headers, make_account, make_category, make_transaction
):
    account = make_account(auth_headers)
    food = make_category(auth_headers, name="Food")
    budget = client.post(
        "/api/v1/budgets",
        json={"category_id": food["id"], "period": current_period(), "amount": 1000},
        headers=auth_headers,
    ).json()

    now = datetime.now(timezone.utc).isoformat()
    make_transaction(auth_headers, account["id"], category_id=food["id"], amount=250, occurred_at=now)
    make_transaction(auth_headers, account["id"], category_id=food["id"], amount=150, occurred_at=now)

    listed = client.get(
        "/api/v1/budgets", params={"period": current_period()}, headers=auth_headers
    ).json()
    assert len(listed) == 1
    assert listed[0]["spent"] == 400.0
    assert listed[0]["remaining"] == 600.0
    assert listed[0]["usage_percent"] == 40.0
    assert listed[0]["is_over"] is False

    detail = client.get(f"/api/v1/budgets/{budget['id']}", headers=auth_headers).json()
    assert detail["spent"] == 400.0


def test_budget_flags_overspending(
    client, auth_headers, make_account, make_category, make_transaction
):
    account = make_account(auth_headers)
    food = make_category(auth_headers, name="Food")
    client.post(
        "/api/v1/budgets",
        json={"category_id": food["id"], "period": current_period(), "amount": 100},
        headers=auth_headers,
    )
    make_transaction(
        auth_headers,
        account["id"],
        category_id=food["id"],
        amount=180,
        occurred_at=datetime.now(timezone.utc).isoformat(),
    )

    listed = client.get(
        "/api/v1/budgets", params={"period": current_period()}, headers=auth_headers
    ).json()
    assert listed[0]["is_over"] is True
    assert listed[0]["remaining"] == -80.0
    assert listed[0]["usage_percent"] == 180.0


def test_update_and_delete_budget(client, auth_headers, make_category):
    category = make_category(auth_headers)
    budget = client.post(
        "/api/v1/budgets",
        json={"category_id": category["id"], "period": current_period(), "amount": 500},
        headers=auth_headers,
    ).json()

    updated = client.patch(
        f"/api/v1/budgets/{budget['id']}", json={"amount": 800}, headers=auth_headers
    )
    assert updated.status_code == 200
    assert updated.json()["amount"] == 800.0

    assert client.delete(f"/api/v1/budgets/{budget['id']}", headers=auth_headers).status_code == 204
    assert client.get(
        "/api/v1/budgets", params={"period": current_period()}, headers=auth_headers
    ).json() == []


def test_budgets_are_isolated_between_users(client, auth_headers, other_headers, make_category):
    category = make_category(auth_headers)
    budget = client.post(
        "/api/v1/budgets",
        json={"category_id": category["id"], "period": current_period(), "amount": 500},
        headers=auth_headers,
    ).json()

    assert client.get(
        "/api/v1/budgets", params={"period": current_period()}, headers=other_headers
    ).json() == []
    assert client.get(f"/api/v1/budgets/{budget['id']}", headers=other_headers).status_code == 404
