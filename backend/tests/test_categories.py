def test_create_category(client, auth_headers):
    response = client.post(
        "/api/v1/categories",
        json={"name": "Groceries", "kind": "expense", "color": "#16a34a"},
        headers=auth_headers,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Groceries"
    assert body["kind"] == "expense"
    assert body["color"] == "#16a34a"


def test_category_colour_is_validated(client, auth_headers):
    response = client.post(
        "/api/v1/categories", json={"name": "Bad", "color": "green"}, headers=auth_headers
    )
    assert response.status_code == 422


def test_same_name_allowed_for_different_kind(client, auth_headers):
    client.post(
        "/api/v1/categories", json={"name": "Bonus", "kind": "income"}, headers=auth_headers
    )
    duplicate = client.post(
        "/api/v1/categories", json={"name": "Bonus", "kind": "income"}, headers=auth_headers
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "duplicate_category"

    other_kind = client.post(
        "/api/v1/categories", json={"name": "Bonus", "kind": "expense"}, headers=auth_headers
    )
    assert other_kind.status_code == 201


def test_filter_categories_by_kind(client, auth_headers, make_category):
    make_category(auth_headers, name="Salary", kind="income")
    make_category(auth_headers, name="Food", kind="expense")

    expenses = client.get(
        "/api/v1/categories", params={"kind": "expense"}, headers=auth_headers
    ).json()
    assert expenses["total"] == 1
    assert expenses["items"][0]["name"] == "Food"


def test_update_and_delete_category(client, auth_headers, make_category):
    category = make_category(auth_headers, name="Transport")
    updated = client.patch(
        f"/api/v1/categories/{category['id']}",
        json={"name": "Transportation", "color": "#0ea5e9"},
        headers=auth_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Transportation"

    deleted = client.delete(f"/api/v1/categories/{category['id']}", headers=auth_headers)
    assert deleted.status_code == 204
    assert (
        client.get(f"/api/v1/categories/{category['id']}", headers=auth_headers).status_code == 404
    )


def test_categories_are_isolated_between_users(client, auth_headers, other_headers, make_category):
    mine = make_category(auth_headers, name="Mine")
    assert client.get("/api/v1/categories", headers=other_headers).json()["total"] == 0
    assert client.get(f"/api/v1/categories/{mine['id']}", headers=other_headers).status_code == 404
    assert (
        client.patch(
            f"/api/v1/categories/{mine['id']}", json={"name": "Nope"}, headers=other_headers
        ).status_code
        == 404
    )


def test_deleting_category_keeps_transactions(
    client, auth_headers, make_account, make_category, make_transaction
):
    account = make_account(auth_headers)
    category = make_category(auth_headers, name="Coffee")
    transaction = make_transaction(auth_headers, account["id"], category_id=category["id"])

    assert client.delete(f"/api/v1/categories/{category['id']}", headers=auth_headers).status_code == 204

    fetched = client.get(f"/api/v1/transactions/{transaction['id']}", headers=auth_headers)
    assert fetched.status_code == 200
    assert fetched.json()["category"] is None


def test_category_kind_cannot_change_while_transactions_use_it(
    client, auth_headers, make_account, make_category, make_transaction
):
    account = make_account(auth_headers)
    category = make_category(auth_headers, name="Food", kind="expense")
    make_transaction(auth_headers, account["id"], category_id=category["id"], amount=25)

    response = client.patch(
        f"/api/v1/categories/{category['id']}", json={"kind": "income"}, headers=auth_headers
    )

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "category_kind_locked"
    unchanged = client.get(f"/api/v1/categories/{category['id']}", headers=auth_headers)
    assert unchanged.json()["kind"] == "expense"


def test_category_kind_cannot_change_while_a_budget_uses_it(
    client, auth_headers, make_category
):
    category = make_category(auth_headers, name="Travel", kind="expense")
    budget = client.post(
        "/api/v1/budgets",
        json={"category_id": category["id"], "period": "2026-12", "amount": 100},
        headers=auth_headers,
    )
    assert budget.status_code == 201

    response = client.patch(
        f"/api/v1/categories/{category['id']}", json={"kind": "income"}, headers=auth_headers
    )

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "category_kind_locked"


def test_category_kind_can_change_when_nothing_uses_it(client, auth_headers, make_category):
    category = make_category(auth_headers, name="Gifts", kind="expense")

    response = client.patch(
        f"/api/v1/categories/{category['id']}", json={"kind": "income"}, headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["kind"] == "income"


def test_category_search_treats_wildcards_as_text(client, auth_headers, make_category):
    make_category(auth_headers, name="Food", kind="expense")
    make_category(auth_headers, name="Travel", kind="expense")

    wildcard = client.get("/api/v1/categories", params={"search": "%"}, headers=auth_headers)
    underscore = client.get("/api/v1/categories", params={"search": "_"}, headers=auth_headers)
    literal = client.get("/api/v1/categories", params={"search": "Foo"}, headers=auth_headers)

    assert wildcard.json()["total"] == 0
    assert underscore.json()["total"] == 0
    assert literal.json()["total"] == 1
