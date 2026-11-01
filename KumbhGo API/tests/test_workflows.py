from datetime import date, datetime, timezone, timedelta
from app.extensions import db
from app.models import User, Business, Booking, Parking
from app.models.catalog import DriverProfile, Room, HotelAvailability
from app.models.security import PushDelivery
from app.models.entities import utc_now
from app.services.notifications import notify
from test_security_integrations import register, headers


def account(client, phone, role):
    data = register(client, phone)
    User.query.filter_by(phone=phone).one().role = role
    db.session.commit()
    return headers(data)


def test_business_approval_inventory_and_booking_lifecycle(client):
    owner = account(client, "+919111111111", "business_owner")
    admin = account(client, "+919111111112", "admin")
    pilgrim = account(client, "+919111111113", "user")
    created = client.post(
        "/api/v1/businesses",
        headers=owner,
        json={
            "business_name": "Test stay",
            "owner_name": "Test owner",
            "phone": "+919111111111",
            "category": "hotel",
            "address": "Test address",
            "latitude": 20,
            "longitude": 73,
        },
    )
    assert created.status_code == 201, created.json
    bid = created.json["data"]["id"]
    listing = {"name": "Test hotel", "address": "Test", "latitude": 20, "longitude": 73}
    assert (
        client.put(
            f"/api/v1/businesses/{bid}/listing", headers=owner, json=listing
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/admin/businesses/{bid}/approve", headers=admin
        ).status_code
        == 200
    )
    hotel = client.put(
        f"/api/v1/businesses/{bid}/listing", headers=owner, json=listing
    ).json["data"]
    invalid_room = client.post(
        f"/api/v1/businesses/{bid}/rooms",
        headers=owner,
        json={
            "name": "Twin",
            "capacity": 2,
            "quantity": 1,
            "price": 500,
            "amenities": ["invented amenity"],
        },
    )
    assert invalid_room.status_code == 400
    room = client.post(
        f"/api/v1/businesses/{bid}/rooms",
        headers=owner,
        json={
            "name": "Twin",
            "capacity": 2,
            "quantity": 1,
            "price": 500,
        },
    ).json["data"]
    path = f"/api/v1/businesses/{bid}/rooms/{room['id']}/availability"
    assert (
        client.put(
            path, headers=owner, json={"date": "2027-08-01", "available": 1}
        ).status_code
        == 200
    )
    body = {
        "service_type": "hotel",
        "service_id": room["id"],
        "start_time": "2027-08-01T00:00:00Z",
        "end_time": "2027-08-02T00:00:00Z",
    }
    created = client.post("/api/v1/bookings", headers=pilgrim, json=body)
    assert created.status_code == 201, created.json
    booking_id = created.json["data"]["id"]
    assert (
        client.post("/api/v1/bookings", headers=pilgrim, json=body).status_code == 409
    )
    assert (
        client.put(
            path, headers=owner, json={"date": "2027-08-01", "available": 0}
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/api/v1/businesses/{bid}/bookings/{booking_id}/status",
            headers=pilgrim,
            json={"status": "confirmed"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/businesses/{bid}/bookings/{booking_id}/status",
            headers=owner,
            json={"status": "confirmed"},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/bookings/{booking_id}/cancel", headers=pilgrim
        ).status_code
        == 200
    )
    availability = client.get(
        f"/api/v1/hotels/{hotel['id']}/availability?check_in=2027-08-01T00:00:00Z&check_out=2027-08-02T00:00:00Z"
    ).json["data"]
    assert availability[0]["available"] == 1


def test_restaurant_menu_category_and_item_management(client):
    owner = account(client, "+919111111121", "business_owner")
    admin = account(client, "+919111111122", "admin")
    business = client.post(
        "/api/v1/businesses",
        headers=owner,
        json={
            "business_name": "Test restaurant",
            "owner_name": "Test owner",
            "phone": "+919111111121",
            "category": "restaurant",
            "address": "Test address",
            "latitude": 20,
            "longitude": 73,
        },
    )
    assert business.status_code == 201
    business_id = business.json["data"]["id"]
    assert client.post(
        f"/api/v1/admin/businesses/{business_id}/approve", headers=admin
    ).status_code == 200
    listing = client.put(
        f"/api/v1/businesses/{business_id}/listing",
        headers=owner,
        json={
            "name": "Test restaurant",
            "address": "Test address",
            "latitude": 20,
            "longitude": 73,
            "cuisines": ["indian"],
        },
    )
    assert listing.status_code == 200, listing.json

    category_path = f"/api/v1/businesses/{business_id}/menu/categories"
    category = client.post(
        category_path, headers=owner, json={"name": "Breakfast", "position": 0}
    )
    assert category.status_code == 201, category.json
    category_id = category.json["data"]["id"]
    assert client.post(
        category_path, headers=owner, json={"name": "breakfast", "position": 1}
    ).status_code == 409

    menu_path = f"/api/v1/businesses/{business_id}/menu"
    item = client.post(
        menu_path,
        headers=owner,
        json={
            "category_id": category_id,
            "name": "Poha",
            "price": 50,
            "food_type": "VEG",
        },
    )
    assert item.status_code == 201, item.json
    item_id = item.json["data"]["id"]
    assert client.delete(f"{category_path}/{category_id}", headers=owner).status_code == 409
    assert client.patch(
        f"{category_path}/{category_id}",
        headers=owner,
        json={"is_active": False},
    ).status_code == 200
    assert client.get(f"/api/v1/restaurants/{listing.json['data']['id']}/menu").json["data"] == []
    assert client.patch(
        f"{menu_path}/{item_id}", headers=owner, json={"is_available": False}
    ).status_code == 200
    assert client.delete(f"{menu_path}/{item_id}", headers=owner).status_code == 200
    assert client.delete(f"{category_path}/{category_id}", headers=owner).status_code == 200


def test_parking_partner_profile_capacity_pricing_and_live_availability(client):
    owner = account(client, "+919111111131", "business_owner")
    admin = account(client, "+919111111132", "admin")
    business = client.post(
        "/api/v1/businesses",
        headers=owner,
        json={
            "business_name": "Kumbh parking",
            "owner_name": "Parking owner",
            "phone": "+919111111131",
            "category": "parking",
            "address": "Nashik",
            "latitude": 20,
            "longitude": 73,
        },
    )
    assert business.status_code == 201, business.json
    business_id = business.json["data"]["id"]
    assert client.post(
        f"/api/v1/admin/businesses/{business_id}/approve", headers=admin
    ).status_code == 200
    path = f"/api/v1/businesses/{business_id}/listing"
    payload = {
        "name": "Kumbh parking",
        "description": "Open parking close to the city centre",
        "facility_type": "OPEN_AIR",
        "address": "Nashik Road",
        "area": "Panchavati",
        "city": "Nashik",
        "pincode": "422003",
        "phone": "+919111111131",
        "contact_person": "Parking owner",
        "latitude": 20,
        "longitude": 73,
        "vehicle_capacities": {"car": 10, "auto_rickshaw": 3},
        "pricing": {
            "car": {"model": "hourly", "amount": 25},
            "auto_rickshaw": {"model": "other", "amount": 50, "description": "Per entry"},
        },
        "opening_hours": {"0": [["06:00", "22:00"]]},
        "photos": [],
        "status": "open",
        "available_by_vehicle": {"car": 7, "auto_rickshaw": 2},
    }
    saved = client.put(path, headers=owner, json=payload)
    assert saved.status_code == 200, saved.json
    item = saved.json["data"]
    assert item["vehicle_capacities"] == {"car": 10, "auto_rickshaw": 3}
    assert item["pricing"]["car"] == {"model": "hourly", "amount": 25}
    assert item["pricing"]["auto_rickshaw"]["description"] == "Per entry"
    assert item["available_by_vehicle"] == {"car": 7, "auto_rickshaw": 2}
    assert item["car_capacity"] == 10
    assert item["bike_capacity"] == 0

    public = client.get(f"/api/v1/parking/{item['id']}")
    assert public.status_code == 200
    assert public.json["data"]["status"] == "open"
    assert public.json["data"]["available_by_vehicle"] == {"car": 7, "auto_rickshaw": 2}
    availability = client.get(f"/api/v1/parking/{item['id']}/availability")
    assert availability.json["data"]["available_by_vehicle"] == {"car": 7, "auto_rickshaw": 2}

    invalid = {**payload, "vehicle_capacities": {"car": 5, "auto_rickshaw": 3}}
    assert client.put(path, headers=owner, json=invalid).status_code == 400
    invalid = {**payload, "pricing": {"bus": {"model": "daily", "amount": 100}}}
    assert client.put(path, headers=owner, json=invalid).status_code == 400

    status_only = {
        key: payload[key]
        for key in ("name", "address", "latitude", "longitude")
    }
    status_only["status"] = "closed"
    closed = client.put(path, headers=owner, json=status_only)
    assert closed.status_code == 200, closed.json
    assert closed.json["data"]["available_by_vehicle"] == {}
    availability = client.get(f"/api/v1/parking/{item['id']}/availability")
    assert availability.json["data"]["status"] == "closed"
    assert availability.json["data"]["available_by_vehicle"] == {}

    listing = Parking.query.filter_by(id=item["id"]).one()
    listing.status = "open"
    listing.available_by_vehicle = {"car": 4}
    listing.available_car_spaces = 4
    listing.availability_at = utc_now() - timedelta(minutes=16)
    db.session.commit()
    stale = client.get(f"/api/v1/parking/{item['id']}").json["data"]
    assert stale["status"] == "unknown"
    assert stale["available_by_vehicle"] is None
    availability = client.get(f"/api/v1/parking/{item['id']}/availability").json["data"]
    assert availability["status"] == "unknown"
    assert availability["available_by_vehicle"] is None


def test_parking_reservations_use_owner_checked_business_booking_routes(client):
    owner = account(client, "+919111111141", "business_owner")
    other_owner = account(client, "+919111111142", "business_owner")
    admin = account(client, "+919111111143", "admin")
    customer = account(client, "+919111111144", "user")
    created = client.post(
        "/api/v1/businesses",
        headers=owner,
        json={
            "business_name": "Reservation test parking",
            "owner_name": "Parking owner",
            "phone": "+919111111141",
            "category": "parking",
            "address": "Nashik",
            "latitude": 20,
            "longitude": 73,
        },
    )
    assert created.status_code == 201, created.json
    business_id = created.json["data"]["id"]
    assert client.post(
        f"/api/v1/admin/businesses/{business_id}/approve", headers=admin
    ).status_code == 200
    listing = client.put(
        f"/api/v1/businesses/{business_id}/listing",
        headers=owner,
        json={
            "name": "Reservation test parking",
            "facility_type": "OPEN_AIR",
            "address": "Nashik",
            "latitude": 20,
            "longitude": 73,
            "vehicle_capacities": {"car": 5},
            "pricing": {"car": {"model": "hourly", "amount": 20}},
            "opening_hours": {},
            "photos": [],
        },
    )
    assert listing.status_code == 200, listing.json
    parking_id = listing.json["data"]["id"]
    reservation = client.post(
        "/api/v1/bookings",
        headers=customer,
        json={
            "service_type": "parking",
            "service_id": parking_id,
            "start_time": "2027-01-10T08:00:00Z",
            "end_time": "2027-01-10T10:00:00Z",
            "metadata": {"vehicle_type": "car"},
        },
    )
    assert reservation.status_code == 201, reservation.json
    reservation_id = reservation.json["data"]["id"]

    partner_bookings = client.get(
        f"/api/v1/businesses/{business_id}/bookings", headers=owner
    )
    assert partner_bookings.status_code == 200
    assert [item["id"] for item in partner_bookings.json["data"]] == [reservation_id]
    assert partner_bookings.json["data"][0]["service_type"] == "parking"
    assert partner_bookings.json["data"][0]["metadata"]["vehicle_type"] == "car"
    assert client.get(
        f"/api/v1/businesses/{business_id}/bookings", headers=other_owner
    ).status_code == 403

    updated = client.post(
        f"/api/v1/businesses/{business_id}/bookings/{reservation_id}/status",
        headers=owner,
        json={"status": "confirmed"},
    )
    assert updated.status_code == 200, updated.json
    assert updated.json["data"]["status"] == "confirmed"


def test_suspended_parking_hidden_and_cannot_be_booked(client):
    auth = account(client, "+919111111111", "business_owner")
    owner = User.query.one()
    business = Business(
        owner_id=owner.id,
        business_name="Parking",
        owner_name="Owner",
        phone=owner.phone,
        category="parking",
        address="Test",
        latitude=20,
        longitude=73,
        status="suspended",
    )
    db.session.add(business)
    db.session.flush()
    parking = Parking(
        business_id=business.id,
        name="Test",
        address="Test",
        latitude=20,
        longitude=73,
        car_capacity=2,
    )
    db.session.add(parking)
    db.session.commit()
    assert client.get("/api/v1/parking").json["data"] == []
    assert client.get("/api/v1/parking/" + parking.id).status_code == 404
    assert (
        client.post(
            "/api/v1/bookings",
            headers=auth,
            json={
                "service_type": "parking",
                "service_id": parking.id,
                "start_time": "2027-08-01T10:00:00Z",
                "end_time": "2027-08-01T12:00:00Z",
            },
        ).status_code
        == 404
    )


def test_driver_accept_cancel_and_complete(client):
    rider = account(client, "+919111111111", "user")
    driver = account(client, "+919111111112", "driver")
    admin = account(client, "+919111111113", "admin")
    point = {"latitude": 20, "longitude": 73}
    profile = client.put(
        "/api/v1/driver/profile",
        headers=driver,
        json={**point, "vehicle_number": "TEST-001", "available": True},
    ).json["data"]
    assert (
        client.post(
            f"/api/v1/admin/drivers/{profile['id']}/approve", headers=admin
        ).status_code
        == 200
    )

    def request_ride():
        return client.post(
            "/api/v1/rickshaw/requests",
            headers=rider,
            json={"pickup": point, "destination": {"latitude": 20.01, "longitude": 73}},
        ).json["data"]["id"]

    ride = request_ride()
    path = f"/api/v1/driver/requests/{ride}/status"
    assert (
        client.post(path, headers=driver, json={"status": "accepted"}).status_code
        == 200
    )
    status = client.get(f"/api/v1/rickshaw/requests/{ride}", headers=rider).json["data"]
    assert status["driver"]["vehicle_number"] == "TEST-001"
    assert (
        client.post(f"/api/v1/bookings/{ride}/cancel", headers=rider).status_code == 200
    )
    assert db.session.get(DriverProfile, profile["id"]).available
    assert (
        client.post(path, headers=driver, json={"status": "arriving"}).status_code
        == 409
    )
    ride = request_ride()
    path = f"/api/v1/driver/requests/{ride}/status"
    for status in ("accepted", "arriving", "trip_started"):
        assert (
            client.post(path, headers=driver, json={"status": status}).status_code
            == 200
        )
    assert (
        client.post(f"/api/v1/bookings/{ride}/cancel", headers=rider).status_code == 409
    )
    assert (
        client.post(path, headers=driver, json={"status": "completed"}).status_code
        == 200
    )
    assert db.session.get(Booking, ride).status == "completed"


def test_inventory_counts_each_night_instead_of_whole_stay(client):
    from app.models import Hotel
    from app.services.inventory import room_remaining

    account(client, "+919111111111", "user")
    user = User.query.one()
    hotel = Hotel(name="Test", address="Test", latitude=20, longitude=73)
    db.session.add(hotel)
    db.session.flush()
    room = Room(hotel_id=hotel.id, name="Twin", quantity=2, capacity=2, price=100)
    db.session.add(room)
    db.session.flush()
    for day in (1, 2):
        db.session.add(
            HotelAvailability(room_id=room.id, date=date(2027, 8, day), available=2)
        )
        db.session.add(
            Booking(
                user_id=user.id,
                service_type="hotel",
                service_id=room.id,
                start_time=datetime(2027, 8, day, 14, tzinfo=timezone.utc),
                end_time=datetime(2027, 8, day + 1, 10, tzinfo=timezone.utc),
                status="confirmed",
            )
        )
    db.session.commit()
    assert (
        room_remaining(
            room,
            datetime(2027, 8, 1, tzinfo=timezone.utc),
            datetime(2027, 8, 3, tzinfo=timezone.utc),
        )
        == 1
    )


def test_push_unregister_removes_queued_delivery(client):
    auth = headers(register(client))
    token = "ExponentPushToken[test-device]"
    assert (
        client.put(
            "/api/v1/notifications/device", headers=auth, json={"token": token}
        ).status_code
        == 200
    )
    notify(User.query.one().id, "Booking", "Test")
    db.session.commit()
    assert PushDelivery.query.count() == 1
    assert (
        client.delete(
            "/api/v1/notifications/device", headers=auth, json={"token": token}
        ).status_code
        == 200
    )
    assert PushDelivery.query.count() == 0


def test_web_csrf_bootstrap_supports_separate_api_host(client):
    client.post(
        "/api/v1/auth/register",
        headers={"X-Client-Platform": "web"},
        json={
            "name": "Test",
            "phone": "+919111111111",
            "password": "testing-passphrase-2026",
        },
    )
    csrf = client.get("/api/v1/auth/csrf")
    assert csrf.status_code == 200
    assert (
        csrf.json["data"]["csrf_token"] == client.get_cookie("csrf_refresh_token").value
    )
