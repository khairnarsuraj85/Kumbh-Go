from app.extensions import db
from app.models import User


def test_development_admin_login_is_unavailable_in_testing(client):
    response = client.post("/api/v1/auth/development/admin-login")
    assert response.status_code == 404


def test_development_admin_login_issues_real_admin_session(app, client):
    app.config["APP_ENV"] = "development"
    app.config["DEV_ADMIN_LOGIN_BYPASS"] = True
    with app.app_context():
        user = User(name="Local Admin", phone="9000000000", role="admin")
        user.set_password("not-used-for-development-login")
        db.session.add(user)
        db.session.commit()

    response = client.post("/api/v1/auth/development/admin-login")
    assert response.status_code == 200
    assert response.get_json()["data"]["user"]["role"] == "admin"
    assert response.get_json()["data"]["access_token"]
    assert "refresh_token_cookie=" in response.headers.get("Set-Cookie", "")


def test_development_admin_login_requires_explicit_switch(app, client):
    app.config["APP_ENV"] = "development"
    app.config["DEV_ADMIN_LOGIN_BYPASS"] = False
    assert client.post("/api/v1/auth/development/admin-login").status_code == 404
