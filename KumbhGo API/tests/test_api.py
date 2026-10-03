def register(
    client, phone="+919876543210", password="test-password-12345", account_type="user"
):
    result = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Test User",
            "phone": phone,
            "password": password,
            "account_type": account_type,
        },
    )
    return result


def test_register_login_and_me(client):
    registered = register(client)
    assert registered.status_code == 201
    assert registered.json["data"]["user"]["role"] == "user"
    login = client.post(
        "/api/v1/auth/login",
        json={"phone": "+919876543210", "password": "test-password-12345"},
    )
    assert login.status_code == 200
    token = login.json["data"]["access_token"]
    me = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json["data"]["phone"] == "+919876543210"


def test_validation_and_not_found(client):
    assert client.post("/api/v1/auth/register", json={}).status_code == 400
    assert client.get("/api/v1/restaurants/unknown").status_code == 404
    assert client.get("/api/v1/search").status_code == 400


def test_protected_and_public_resources(client):
    assert client.get("/api/v1/bookings").status_code == 401
    assert client.get("/api/v1/restaurants").status_code == 200
    estimate = client.post(
        "/api/v1/rickshaw/estimate",
        json={
            "pickup": {"latitude": 19.9975, "longitude": 73.7898},
            "destination": {"latitude": 20.006, "longitude": 73.770},
        },
    )
    assert estimate.status_code == 200
    assert estimate.json["data"]["fare_type"] == "estimated"


def test_business_owner_boundaries(client):
    user = register(client, phone="+919876543211")
    user_token = user.json["data"]["access_token"]
    owner = register(client, phone="+919876543212", account_type="business_owner")
    owner_token = owner.json["data"]["access_token"]

    assert (
        client.get(
            "/api/v1/businesses/dashboard",
            headers={"Authorization": f"Bearer {user_token}"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/businesses",
            headers={"Authorization": f"Bearer {user_token}"},
            json={},
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/businesses/dashboard",
            headers={"Authorization": f"Bearer {owner_token}"},
        ).status_code
        == 200
    )

    created = client.post(
        "/api/v1/businesses",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={
            "business_name": "Demo Owner Restaurant",
            "owner_name": "Test User",
            "phone": "+919876543212",
            "category": "restaurant",
            "address": "Demo address",
            "latitude": 19.9975,
            "longitude": 73.7898,
        },
    )
    assert created.status_code == 201
    assert client.get(
        "/api/v1/businesses/mine", headers={"Authorization": f"Bearer {owner_token}"}
    ).json["data"]
