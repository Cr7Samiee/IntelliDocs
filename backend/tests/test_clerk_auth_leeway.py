from fastapi.security import HTTPAuthorizationCredentials

from services import clerk_auth


def test_get_current_user_allows_small_clock_skew(monkeypatch):
    class FakeSigningKey:
        key = "test-signing-key"

    class FakeJWKSClient:
        def get_signing_key_from_jwt(self, token):
            return FakeSigningKey()

    captured = {}

    def fake_decode(token, key, **kwargs):
        captured.update(kwargs)
        return {
            "sub": "user_123",
            "azp": (
                clerk_auth.AUTHORIZED_PARTIES[0]
                if clerk_auth.AUTHORIZED_PARTIES
                else "http://localhost:5173"
            ),
            "iss": clerk_auth.CLERK_ISSUER,
            "iat": 2_000_000_001,
            "exp": 2_000_003_601,
        }

    monkeypatch.setattr(
        clerk_auth,
        "get_jwks_client",
        lambda: FakeJWKSClient(),
    )
    monkeypatch.setattr(clerk_auth.jwt, "decode", fake_decode)

    result = clerk_auth.get_current_user(
        HTTPAuthorizationCredentials(
            scheme="Bearer",
            credentials="header.payload.signature",
        )
    )

    assert result["clerk_user_id"] == "user_123"
    assert captured["algorithms"] == ["RS256"]
    assert captured["issuer"] == clerk_auth.CLERK_ISSUER
    assert captured["leeway"] == clerk_auth.CLERK_JWT_LEEWAY_SECONDS
    assert captured["leeway"] >= 5
