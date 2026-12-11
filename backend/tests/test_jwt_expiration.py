from datetime import timedelta

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token


def test_jwt_never_expires_when_expire_hours_is_zero(monkeypatch):
    monkeypatch.setattr(settings, "JWT_ACCESS_TOKEN_EXPIRE_HOURS", 0)
    token = create_access_token({"sub": "user-123"})
    payload = decode_access_token(token)
    assert payload is not None
    assert payload["sub"] == "user-123"
    assert "iat" in payload
    assert "exp" not in payload


def test_jwt_includes_exp_when_expire_hours_is_positive(monkeypatch):
    monkeypatch.setattr(settings, "JWT_ACCESS_TOKEN_EXPIRE_HOURS", 24)
    token = create_access_token({"sub": "user-456"})
    payload = decode_access_token(token)
    assert payload is not None
    assert payload["sub"] == "user-456"
    assert "exp" in payload


def test_jwt_explicit_expired_delta_returns_none():
    token = create_access_token({"sub": "user-789"}, expires_delta=timedelta(seconds=-5))
    assert decode_access_token(token) is None
