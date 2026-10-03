def test_health(client):
    result = client.get("/api/v1/health")
    assert result.status_code == 200
    assert result.json == {
        "success": True,
        "data": {"status": "healthy", "service": "kumbh-mitra-api", "version": "1.0.0"},
        "message": "Success",
    }


def test_ready(client):
    result = client.get("/api/v1/ready")
    assert result.status_code == 200
    assert result.json["data"]["status"] == "ready"
