def test_openapi_docs(client):
    result = client.get("/api/v1/docs")
    assert result.status_code == 200
    assert result.json["openapi"] == "3.0.3"
    assert "/restaurants" in result.json["paths"]


def test_upload_download_documents_optional_auth_for_public_and_private_files(client):
    result = client.get("/api/v1/openapi.json")
    assert result.status_code == 200
    security = result.json["paths"]["/uploads/{upload_id}"]["get"]["security"]
    assert {"bearerAuth": []} in security
    assert {} in security


def test_public_bus_partner_discovery_is_documented_as_public(client):
    result = client.get("/api/v1/openapi.json")
    assert result.status_code == 200
    paths = result.json["paths"]
    assert paths["/bus/partner-routes"]["get"]["security"] == []
    assert paths["/bus-partner-services"]["get"]["security"] == []
