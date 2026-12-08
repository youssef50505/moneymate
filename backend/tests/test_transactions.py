from datetime import date, timedelta


def test_create_transaction(client, auth_headers, make_account, make_category):
    account = make_account(auth_headers)
    category = make_category(auth_headers, name="Food")

    response = client.post(
        "/api/v1/transactions",
        json={
            "account_id": account["id"],
            "category_id": category["id"],
            "kind": "expense",
            "amount": 249.99,
            "note": "Weekly groceries",
        },
        headers=auth_headers,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["amount"] == 249.99
    assert body["account"]["name"] == "Cash"
    assert body["category"]["name"] == "Food"
    assert body["occurred_at"]


def test_amount_must_be_positive(client, auth_headers, make_account):
    account = make_account(auth_headers)
    response = client.post(
        "/api/v1/transactions",
        json={"account_id": account["id"], "amount": -5, "kind": "expense"},
        headers=auth_headers,
    )
    assert response.status_code == 422

    zero = client.post(
        "/api/v1/transactions",
        json={"account_id": account["id"], "amount": 0, "kind": "expense"},
        headers=auth_headers,
    )
    assert zero.status_code == 422


def test_amount_precision_is_limited(client, auth_headers, make_account):
    account = make_account(auth_headers)
    response = client.post(
        "/api/v1/transactions",
        json={"account_id": account["id"], "amount": 10.999, "kind": "expense"},
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_category_kind_must_match_transaction(
    client, auth_headers, make_account, make_category
):
    account = make_account(auth_headers)
    income_category = make_category(auth_headers, name="Salary", kind="income")

    response = client.post(
        "/api/v1/transactions",
        json={
            "account_id": account["id"],
            "category_id": income_category["id"],
            "kind": "expense",
            "amount": 50,
        },
        headers=auth_headers,
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "category_kind_mismatch"


def test_cannot_use_another_users_account(client, auth_headers, other_headers, make_account):
    theirs = make_account(other_headers, name="Theirs")
    response = client.post(
        "/api/v1/transactions",
        json={"account_id": theirs["id"], "amount": 10, "kind": "expense"},
        headers=auth_headers,
    )
    assert response.status_code == 404


def test_archived_account_rejects_transactions(client, auth_headers, make_account):
    account = make_account(auth_headers, name="Closed")
    client.patch(
        f"/api/v1/accounts/{account['id']}", json={"is_archived": True}, headers=auth_headers
    )
    response = client.post(
        "/api/v1/transactions",
        json={"account_id": account["id"], "amount": 10, "kind": "expense"},
        headers=auth_headers,
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "account_archived"


def test_list_filters(client, auth_headers, make_account, make_category, make_transaction):
    account = make_account(auth_headers)
    food = make_category(auth_headers, name="Food")
    salary = make_category(auth_headers, name="Salary", kind="income")
    today = date.today().isoformat()
    old = (date.today() - timedelta(days=40)).isoformat()

    make_transaction(auth_headers, account["id"], category_id=food["id"], amount=100, occurred_at=f"{today}T09:00:00+00:00", note="lunch")
    make_transaction(auth_headers, account["id"], category_id=salary["id"], amount=9000, kind="income", occurred_at=f"{today}T10:00:00+00:00", note="payday")
    make_transaction(auth_headers, account["id"], category_id=food["id"], amount=70, occurred_at=f"{old}T09:00:00+00:00", note="old lunch")

    everything = client.get("/api/v1/transactions", headers=auth_headers).json()
    assert everything["total"] == 3

    expenses = client.get(
        "/api/v1/transactions", params={"kind": "expense"}, headers=auth_headers
    ).json()
    assert expenses["total"] == 2

    by_category = client.get(
        "/api/v1/transactions", params={"category_id": food["id"]}, headers=auth_headers
    ).json()
    assert by_category["total"] == 2

    recent = client.get(
        "/api/v1/transactions",
        params={"date_from": (date.today() - timedelta(days=7)).isoformat()},
        headers=auth_headers,
    ).json()
    assert recent["total"] == 2

    searched = client.get(
        "/api/v1/transactions", params={"search": "payday"}, headers=auth_headers
    ).json()
    assert searched["total"] == 1

    newest_first = client.get("/api/v1/transactions", headers=auth_headers).json()["items"]
    assert newest_first[0]["amount"] == 9000.0


def test_transaction_pagination(client, auth_headers, make_account, make_transaction):
    account = make_account(auth_headers)
    for index in range(5):
        make_transaction(auth_headers, account["id"], amount=10 + index)

    page = client.get(
        "/api/v1/transactions", params={"page": 1, "page_size": 2}, headers=auth_headers
    ).json()
    assert page["total"] == 5
    assert page["pages"] == 3
    assert len(page["items"]) == 2


def test_update_transaction(client, auth_headers, make_account, make_category, make_transaction):
    account = make_account(auth_headers)
    food = make_category(auth_headers, name="Food")
    transaction = make_transaction(auth_headers, account["id"], category_id=food["id"], amount=50)

    response = client.patch(
        f"/api/v1/transactions/{transaction['id']}",
        json={"amount": 75.5, "note": "corrected"},
        headers=auth_headers,
    )
    assert response.status_code == 200
    assert response.json()["amount"] == 75.5
    assert response.json()["note"] == "corrected"


def test_update_transaction_rejects_kind_mismatch(
    client, auth_headers, make_account, make_category, make_transaction
):
    account = make_account(auth_headers)
    food = make_category(auth_headers, name="Food")
    transaction = make_transaction(auth_headers, account["id"], category_id=food["id"])

    response = client.patch(
        f"/api/v1/transactions/{transaction['id']}",
        json={"kind": "income"},
        headers=auth_headers,
    )
    assert response.status_code == 400


def test_delete_transaction(client, auth_headers, make_account, make_transaction):
    account = make_account(auth_headers)
    transaction = make_transaction(auth_headers, account["id"])
    assert (
        client.delete(f"/api/v1/transactions/{transaction['id']}", headers=auth_headers).status_code
        == 204
    )
    assert (
        client.get(f"/api/v1/transactions/{transaction['id']}", headers=auth_headers).status_code
        == 404
    )


def test_transactions_are_isolated_between_users(
    client, auth_headers, other_headers, make_account, make_transaction
):
    account = make_account(auth_headers)
    transaction = make_transaction(auth_headers, account["id"])

    assert client.get("/api/v1/transactions", headers=other_headers).json()["total"] == 0
    assert (
        client.get(f"/api/v1/transactions/{transaction['id']}", headers=other_headers).status_code
        == 404
    )
    assert (
        client.delete(f"/api/v1/transactions/{transaction['id']}", headers=other_headers).status_code
        == 404
    )


def test_search_treats_like_wildcards_as_text(
    client, auth_headers, make_account, make_category, make_transaction
):
    account = make_account(auth_headers)
    category = make_category(auth_headers, name="Food", kind="expense")
    make_transaction(auth_headers, account["id"], category_id=category["id"], note="abc")
    make_transaction(auth_headers, account["id"], category_id=category["id"], note="xyz")

    for term in ("%", "a%", "_"):
        response = client.get("/api/v1/transactions", params={"search": term}, headers=auth_headers)
        assert response.status_code == 200
        assert response.json()["total"] == 0, term

    exact = client.get("/api/v1/transactions", params={"search": "abc"}, headers=auth_headers)
    assert exact.json()["total"] == 1


def test_inverted_date_range_is_rejected(client, auth_headers):
    response = client.get(
        "/api/v1/transactions",
        params={"date_from": "2026-05-01", "date_to": "2026-01-01"},
        headers=auth_headers,
    )

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_range"


def test_category_kind_mismatch_message_reads_as_a_sentence(
    client, auth_headers, make_account, make_category, make_transaction
):
    account = make_account(auth_headers)
    expense = make_category(auth_headers, name="Food", kind="expense")
    make_transaction(auth_headers, account["id"], category_id=expense["id"], amount=10)

    response = client.post(
        "/api/v1/transactions",
        json={
            "account_id": account["id"],
            "category_id": expense["id"],
            "kind": "income",
            "amount": 10,
            "occurred_at": "2026-12-05T10:00:00Z",
        },
        headers=auth_headers,
    )

    assert response.status_code == 400
    message = response.json()["error"]["message"]
    assert "is an expense category and cannot be used for an income transaction" in message
