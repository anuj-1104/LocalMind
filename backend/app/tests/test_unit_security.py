import pytest
import jwt
from datetime import datetime, timezone, timedelta
from core.security import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_access_token,
    TokenError,
)
from config import settings


class TestSecurityUnit:
    """Unit tests for cryptographic security, hashing, and JWT tokens."""

    def test_hash_password_generates_valid_bcrypt_hash(self):
        plain = "SuperSecret123!"
        hashed = hash_password(plain)
        assert hashed is not None
        assert isinstance(hashed, str)
        assert hashed.startswith("$2b$") or hashed.startswith("$2a$")
        assert hashed != plain

    def test_verify_password_success(self):
        plain = "MyAcc0untPass#$"
        hashed = hash_password(plain)
        assert verify_password(plain, hashed) is True

    def test_verify_password_wrong_password_fails(self):
        plain = "CorrectPassword123"
        wrong = "WrongPassword456"
        hashed = hash_password(plain)
        assert verify_password(wrong, hashed) is False

    def test_verify_password_malformed_hash(self):
        assert verify_password("Password", "not_a_valid_bcrypt_hash") is False
        assert verify_password("Password", "") is False

    def test_create_and_decode_access_token(self):
        payload = {"sub": "user_12345", "email": "test@localmind.ai", "role": "user"}
        token = create_access_token(payload, expires_minutes=15)
        assert isinstance(token, str)

        decoded = decode_access_token(token)
        assert decoded["sub"] == "user_12345"
        assert decoded["email"] == "test@localmind.ai"
        assert decoded["role"] == "user"
        assert "exp" in decoded
        assert "iat" in decoded

    def test_create_refresh_token_has_expected_claims(self):
        payload = {"sub": "user_67890"}
        token = create_refresh_token(payload)
        assert isinstance(token, str)

        decoded = decode_access_token(token)
        assert decoded["sub"] == "user_67890"
        assert decoded["type"] == "refresh"
        # Refresh token expiration should be approximately 30 days in the future
        exp_dt = datetime.fromtimestamp(decoded["exp"], timezone.utc)
        now_dt = datetime.now(timezone.utc)
        days_ahead = (exp_dt - now_dt).total_seconds() / 86400
        assert 28 <= days_ahead <= 31

    def test_expired_token_raises_token_error(self):
        # Create token that expired 10 minutes ago
        past_time = datetime.now(timezone.utc) - timedelta(minutes=10)
        expired_payload = {
            "sub": "user_expired",
            "exp": past_time,
            "iat": past_time - timedelta(minutes=5),
        }
        expired_token = jwt.encode(
            expired_payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM
        )

        with pytest.raises(TokenError) as exc_info:
            decode_access_token(expired_token)
        assert "expired" in str(exc_info.value).lower()

    def test_invalid_signature_raises_token_error(self):
        valid_payload = {"sub": "user_tamper", "exp": datetime.now(timezone.utc) + timedelta(hours=1)}
        tampered_token = jwt.encode(
            valid_payload, "completely_wrong_secret_key_32_bytes_long", algorithm=settings.JWT_ALGORITHM
        )

        with pytest.raises(TokenError) as exc_info:
            decode_access_token(tampered_token)
        assert "invalid" in str(exc_info.value).lower()

    def test_garbage_token_raises_token_error(self):
        with pytest.raises(TokenError) as exc_info:
            decode_access_token("this.is.not.a.valid.jwt.token")
        assert "invalid" in str(exc_info.value).lower()
