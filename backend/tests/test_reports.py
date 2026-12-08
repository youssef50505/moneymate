from datetime import date, datetime, timezone


def current_period() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m")


def seed_ledger(client, headers, make_account, make_category, make_transaction):
    account = make_account(headers, name="Bank", opening_balance=1000)
    food = make_category(headers, name="Food")
    rent = make_category(headers, name="Rent")
    salary = make_category(headers, name="Salary", kind="income")
    now = datetime.now(timezone.utc).isoformat()

    make_transaction(headers, account["id"], category_id=salary["id"], amount=5000, kind="income", occurred_at=now)
    make_transaction(headers, account["id"], category_id=food["id"], amount=500, occurred_at=now)
    make_transaction(headers, account["id"], category_id=rent["id"], amount=1000, occurred_at=now)
    return {"account": account, "food": food, "rent": rent, "salary": salary}


def test_summary(client, auth_headers, make_account, make_category, make_transaction):
    seed_ledger(client, auth_headers, make_account, make_category, make_transaction)

    response = client.get("/api/v1/reports/summary", headers=auth_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["income"] == 5000.0
    assert body["expense"] == 1500.0
    assert body["net"] == 3500.0
    assert body["transaction_count"] == 3
    assert body["accounts_balance"] == 4500.0
    assert body["currency"] == "EGP"


def test_summary_respects_date_range(
    client, auth_headers, make_account, make_category, make_transaction
):
    account = make_account(auth_headers)
    now = datetime.now(timezone.utc)
    make_transaction(
        auth_headers,
        account["id"],
        amount=100,
        occurred_at=now.replace(month=1, day=5).isoformat() if now.month != 1 else now.isoformat(),
    )
    make_transaction(auth_headers, account["id"], amount=200, occurred_at=now.isoformat())

    response = client.get(
        "/api/v1/reports/summary",
        params={"date_from": date.today().replace(day=1).isoformat()},
        headers=auth_headers,
    ).json()
    assert response["transaction_count"] >= 1
    assert response["expense"] >= 200.0


def test_summary_rejects_reversed_range(client, auth_headers):
    response = client.get(
        "/api/v1/reports/summary",
        params={"date_from": "2026-05-10", "date_to": "2026-05-01"},
        headers=auth_headers,
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_range"


def test_by_category_shares(client, auth_headers, make_account, make_category, make_transaction):
    seed_ledger(client, auth_headers, make_account, make_category, make_transaction)

    body = client.get("/api/v1/reports/by-category", headers=auth_headers).json()
    assert body["kind"] == "expense"
    assert body["total"] == 1500.0
    names = [item["category_name"] for item in body["items"]]
    assert names[0] == "Rent"
    assert sum(item["share"] for item in body["items"]) == 100.0
    rent = next(item for item in body["items"] if item["category_name"] == "Rent")
    assert round(rent["share"], 2) == round(1000 / 1500 * 100, 2)


def test_by_category_income(client, auth_headers, make_account, make_category, make_transaction):
    seed_ledger(client, auth_headers, make_account, make_category, make_transaction)
    body = client.get(
        "/api/v1/reports/by-category", params={"kind": "income"}, headers=auth_headers
    ).json()
    assert body["total"] == 5000.0
    assert body["items"][0]["category_name"] == "Salary"


def test_monthly_series(client, auth_headers, make_account, make_category, make_transaction):
    seed_ledger(client, auth_headers, make_account, make_category, make_transaction)

    body = client.get(
        "/api/v1/reports/monthly", params={"months": 6}, headers=auth_headers
    ).json()
    assert len(body["months"]) == 6
    assert body["months"][-1]["period"] == current_period()
    assert body["months"][-1]["income"] == 5000.0
    assert body["months"][-1]["expense"] == 1500.0
    assert body["months"][-1]["net"] == 3500.0
    assert body["months"][0]["income"] == 0.0


def test_monthly_months_is_bounded(client, auth_headers):
    assert (
        client.get("/api/v1/reports/monthly", params={"months": 0}, headers=auth_headers).status_code
        == 422
    )
    assert (
        client.get("/api/v1/reports/monthly", params={"months": 50}, headers=auth_headers).status_code
        == 422
    )


def test_budget_report(client, auth_headers, make_account, make_category, make_transaction):
    seeded = seed_ledger(client, auth_headers, make_account, make_category, make_transaction)
    client.post(
        "/api/v1/budgets",
        json={"category_id": seeded["food"]["id"], "period": current_period(), "amount": 800},
        headers=auth_headers,
    )

    body = client.get(
        "/api/v1/reports/budgets", params={"period": current_period()}, headers=auth_headers
    ).json()
    assert body["total_budget"] == 800.0
    assert body["total_spent"] == 500.0
    assert len(body["items"]) == 1
    item = body["items"][0]
    assert item["category_name"] == "Food"
    assert item["remaining"] == 300.0
    assert item["usage_percent"] == 62.5


def test_reports_are_per_user(client, auth_headers, other_headers):
    body = client.get("/api/v1/reports/summary", headers=other_headers).json()
    assert body["income"] == 0.0
    assert body["expense"] == 0.0
    assert body["transaction_count"] == 0


def test_reports_require_authentication(client):
    assert client.get("/api/v1/reports/summary").status_code == 401
    assert client.get("/api/v1/reports/monthly").status_code == 401
