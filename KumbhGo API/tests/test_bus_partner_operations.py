from datetime import datetime, timedelta, timezone

from test_partners_journeys import admin, documents, setup


def test_bus_operator_manages_owned_services_routes_vehicles_and_trips(client):
    owner_headers, profile = setup(
        client, "BUS", phone="+919123456101"
    )
    service_response = client.post(
        "/api/v1/partners/me/bus/services",
        headers=owner_headers,
        json={
            "name": "City shuttle",
            "category": "local_shuttle",
            "operating_area": "Nashik",
            "pickup_locations": ["Central stop"],
            "dropoff_locations": ["Temple gate"],
            "operating_days": ["monday", "saturday"],
            "is_kumbh_service": True,
            "is_active": True,
        },
    )
    assert service_response.status_code == 201, service_response.json
    service_id = service_response.json["data"]["id"]

    route_response = client.post(
        "/api/v1/partners/me/bus/routes",
        headers=owner_headers,
        json={
            "service_id": service_id,
            "route_name": "Central shuttle",
            "route_code": "CS-1",
            "start_location": "Central stop",
            "destination": "Temple gate",
            "stops": ["Market"],
            "departure_time": "06:30",
            "estimated_arrival_time": "07:00",
            "operating_days": ["monday", "saturday"],
            "capacity": 40,
            "status": "active",
        },
    )
    assert route_response.status_code == 201, route_response.json
    route_id = route_response.json["data"]["id"]

    vehicle_response = client.post(
        "/api/v1/partners/me/bus/vehicles",
        headers=owner_headers,
        json={
            "display_name": "Shuttle one",
            "vehicle_type": "city_bus",
            "registration_number": "MH12AB1234",
            "seating_capacity": 40,
            "amenities": ["low_floor"],
            "status": "active",
        },
    )
    assert vehicle_response.status_code == 201, vehicle_response.json
    vehicle_id = vehicle_response.json["data"]["id"]

    unauthenticated_photo = client.post(
        "/api/v1/partners/me/bus/vehicles",
        headers=owner_headers,
        json={
            "display_name": "Untrusted vehicle",
            "vehicle_type": "city_bus",
            "registration_number": "MH12ZZ9999",
            "seating_capacity": 30,
            "photos": ["another-users-upload"],
        },
    )
    assert unauthenticated_photo.status_code == 400

    departure = datetime.now(timezone.utc) + timedelta(days=3)
    arrival = departure + timedelta(hours=1)
    trip_data = {
        "route_id": route_id,
        "vehicle_id": vehicle_id,
        "departure_at": departure.isoformat(),
        "arrival_at": arrival.isoformat(),
        "passenger_capacity": 35,
    }
    trip_response = client.post(
        "/api/v1/partners/me/bus/trips", headers=owner_headers, json=trip_data
    )
    assert trip_response.status_code == 201, trip_response.json
    assert trip_response.json["data"]["status"] == "scheduled"
    assert client.patch(
        f"/api/v1/partners/me/bus/trips/{trip_response.json['data']['id']}",
        headers=owner_headers,
        json={"status": "completed"},
    ).status_code == 400

    overlapping = {
        **trip_data,
        "departure_at": (departure + timedelta(minutes=30)).isoformat(),
        "arrival_at": (arrival + timedelta(minutes=30)).isoformat(),
    }
    assert client.post(
        "/api/v1/partners/me/bus/trips", headers=owner_headers, json=overlapping
    ).status_code == 409
    over_capacity = {**trip_data, "passenger_capacity": 41}
    assert client.post(
        "/api/v1/partners/me/bus/trips", headers=owner_headers, json=over_capacity
    ).status_code == 400
    second_trip = {
        **trip_data,
        "departure_at": (departure + timedelta(days=2)).isoformat(),
        "arrival_at": (arrival + timedelta(days=2)).isoformat(),
    }
    second_trip_response = client.post(
        "/api/v1/partners/me/bus/trips", headers=owner_headers, json=second_trip
    )
    assert second_trip_response.status_code == 201, second_trip_response.json

    other_headers, _ = setup(client, "BUS", phone="+919123456102")
    assert client.patch(
        f"/api/v1/partners/me/bus/routes/{route_id}",
        headers=other_headers,
        json={"route_name": "Hijack"},
    ).status_code == 404
    assert client.get("/api/v1/bus-partner-routes").json["data"] == []

    documents(client, owner_headers, "BUS")
    submitted = client.post("/api/v1/partners/me/submit", headers=owner_headers)
    assert submitted.status_code == 200, submitted.json
    approved = client.post(
        f"/api/v1/admin/partners/{profile['id']}/verification",
        headers=admin(client),
        json={"status": "APPROVED"},
    )
    assert approved.status_code == 200, approved.json

    public_routes = client.get("/api/v1/bus-partner-routes").json["data"]
    assert len(public_routes) == 1
    assert public_routes[0]["operator_name"] == "Example"
    assert public_routes[0]["verification_status"] == "APPROVED"
    assert "registration_number" not in public_routes[0]
    route_detail = client.get(f"/api/v1/bus/partner-routes/{route_id}")
    assert route_detail.status_code == 200
    assert route_detail.json["data"]["operator_name"] == "Example"
    assert "registration_number" not in route_detail.json["data"]
    public_trips = client.get("/api/v1/bus-partner-trips").json["data"]
    assert len(public_trips) == 2
    assert "registration_number" not in public_trips[0]
    assert public_trips[0]["vehicle_amenities"] == ["low_floor"]
    assert public_trips[0]["vehicle_capacity"] == 40

    second_trip_id = second_trip_response.json["data"]["id"]
    for status in ("boarding", "departed", "completed"):
        updated = client.patch(
            f"/api/v1/partners/me/bus/trips/{second_trip_id}",
            headers=owner_headers,
            json={"status": status},
        )
        assert updated.status_code == 200, updated.json
    assert client.patch(
        f"/api/v1/partners/me/bus/trips/{second_trip_id}",
        headers=owner_headers,
        json={"passenger_capacity": 30},
    ).status_code == 409
    assert len(client.get("/api/v1/bus-partner-trips").json["data"]) == 1


def test_bus_operator_validates_route_stops_service_categories_and_trip_states(client):
    owner_headers, _ = setup(client, "BUS", phone="+919123456103")
    invalid_service = client.post(
        "/api/v1/partners/me/bus/services",
        headers=owner_headers,
        json={
            "name": "Unsupported",
            "category": "invented_service",
            "operating_area": "Nashik",
        },
    )
    assert invalid_service.status_code == 400

    invalid_route = client.post(
        "/api/v1/partners/me/bus/routes",
        headers=owner_headers,
        json={
            "route_name": "Invalid",
            "start_location": "Same stop",
            "destination": "Same stop",
            "departure_time": "25:90",
        },
    )
    assert invalid_route.status_code == 400
