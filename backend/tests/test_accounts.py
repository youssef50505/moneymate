def test_create_and_list_accounts(client, auth_headers):
    created = client.post(
        "/api/v1/accounts",
        json={"name": "CIB Bank", "type": "bank", "opening_balance": 5000, "currency": "EGP"},
        headers=auth_headers,
    )
    assert created.status_code == 201
    body = created.json()
    assert body["name"] == "CIB Bank"
    assert body["type"] == "bank"
    assert body["opening_balance"] == 5000.0
    assert body["balance"] == 5000.0

    listed = client.get("/api/v1/accounts", headers=auth_headers)
    assert listed.status_code == 200
    payload = listed.json()
    assert payload["total"] == 1
    assert payload["items"][0]["id"] == body["id"]


def test_account_balance_follows_transactions(client, auth_headers, make_account, make_transaction):
    account = make_account(auth_headers, name="Cash", opening_balance=1000)
    make_transaction(auth_headers, account["id"], amount=250, kind="income")
    make_transaction(auth_headers, account["id"], amount=100.5, kind="expense")

    detail = client.get(f"/api/v1/accounts/{account['id']}", headers=auth_headers)
    assert detail.status_code == 200
    assert detail.json()["balance"] == 1149.5


def test_duplicate_account_name_conflicts(client, auth_headers, make_account):
    make_account(auth_headers, name="Cash")
    response = client.post("/api/v1/accounts", json={"name": "Cash"}, headers=auth_headers)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "duplicate_account"


def test_account_validation(client, auth_headers):
    bad_type = client.post(
        "/api/v1/accounts", json={"name": "Crypto", "type": "bitcoin"}, headers=auth_headers
    )
    assert bad_type.status_code == 422

    blank = client.post("/api/v1/accounts", json={"name": "   "}, headers=auth_headers)
    assert blank.status_code == 422


def test_update_account(client, auth_headers, make_account):
    account = make_account(auth_headers, name="Wallet")
    response = client.patch(
        f"/api/v1/accounts/{account['id']}",
        json={"name": "Pocket", "is_archived": True},
        headers=auth_headers,
    )
    assert response.status_code == 200
    assert response.json()["name"] == "Pocket"
    assert response.json()["is_archived"] is True


def test_archived_accounts_are_hidden_by_default(client, auth_headers, make_account):
    make_account(auth_headers, name="Old")
    active = make_account(auth_headers, name="New")
    client.patch(
        f"/api/v1/accounts/{active['id']}", json={"is_archived": True}, headers=auth_headers
    )

    default = client.get("/api/v1/accounts", headers=auth_headers).json()
    assert default["total"] == 1

    everything = client.get(
        "/api/v1/accounts", params={"include_archived": True}, headers=auth_headers
    ).json()
    assert everything["total"] == 2


def test_delete_account_removes_it(client, auth_headers, make_account):
    account = make_account(auth_headers, name="Temp")
    response = client.delete(f"/api/v1/accounts/{account['id']}", headers=auth_headers)
    assert response.status_code == 204
    assert client.get(f"/api/v1/accounts/{account['id']}", headers=auth_headers).status_code == 404


def test_accounts_are_isolated_between_users(client, auth_headers, other_headers, make_account):
    mine = make_account(auth_headers, name="Private")

    listed = client.get("/api/v1/accounts", headers=other_headers).json()
    assert listed["total"] == 0

    assert client.get(f"/api/v1/accounts/{mine['id']}", headers=other_headers).status_code == 404
    assert (
        client.patch(
            f"/api/v1/accounts/{mine['id']}", json={"name": "Stolen"}, headers=other_headers
        ).status_code
        == 404
    )
    assert client.delete(f"/api/v1/accounts/{mine['id']}", headers=other_headers).status_code == 404


def test_account_pagination(client, auth_headers):
    for index in range(7):
        client.post("/api/v1/accounts", json={"name": f"Account {index}"}, headers=auth_headers)

    page = client.get(
        "/api/v1/accounts", params={"page": 2, "page_size": 3}, headers=auth_headers
    ).json()
    assert page["total"] == 7
    assert page["page"] == 2
    assert page["pages"] == 3
    assert len(page["items"]) == 3


def test_account_search(client, auth_headers, make_account):
    make_account(auth_headers, name="CIB Savings")
    make_account(auth_headers, name="Cash")
    result = client.get("/api/v1/accounts", params={"search": "cib"}, headers=auth_headers).json()
    assert result["total"] == 1


def test_account_search_treats_wildcards_as_text(client, auth_headers, make_account):
    make_account(auth_headers, name="Cash")
    make_account(auth_headers, name="Bank")

    wildcard = client.get("/api/v1/accounts", params={"search": "%"}, headers=auth_headers)
    underscore = client.get("/api/v1/accounts", params={"search": "_"}, headers=auth_headers)

    assert wildcard.json()["total"] == 0
    assert underscore.json()["total"] == 0
