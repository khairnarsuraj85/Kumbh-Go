def test_openapi_docs(client):
    result = client.get("/api/v1/docs")
    assert result.status_code == 200
    assert result.json["openapi"] == "3.0.3"
    assert "/restaurants" in result.json["paths"]
