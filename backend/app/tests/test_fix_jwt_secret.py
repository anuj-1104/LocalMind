import os
import tempfile
from unittest.mock import patch


def test_jwt_secret_auto_generation_and_persistence():
    """
    Test 1a: If JWT_SECRET_KEY is unset or under 32 bytes,
    generate a strong secret (>= 32 bytes), persist it to .jwt_secret,
    and reuse it across restarts.
    """
    with tempfile.TemporaryDirectory() as temp_dir:
        secret_file = os.path.join(temp_dir, ".jwt_secret")
        
        # Ensure env is empty or short
        with patch.dict(os.environ, {"JWT_SECRET_KEY": ""}, clear=False):
            from config import Settings
            
            # Instantiate with BASE_DIR pointed to temp_dir
            settings_1 = Settings()
            # If BASE_DIR is patched:
            settings_1.BASE_DIR = temp_dir
            # Trigger resolution
            key_1 = settings_1._resolve_jwt_secret(secret_file_path=secret_file)
            
            assert len(key_1) >= 32, f"Secret is too short: {len(key_1)} chars"
            assert os.path.exists(secret_file), "Secret was not persisted to file"
            
            with open(secret_file, "r", encoding="utf-8") as f:
                persisted = f.read().strip()
            assert persisted == key_1
            
            # Second restart must read the exact same persisted secret
            settings_2 = Settings()
            settings_2.BASE_DIR = temp_dir
            key_2 = settings_2._resolve_jwt_secret(secret_file_path=secret_file)
            assert key_2 == key_1, "Secret changed across restarts!"


def test_jwt_secret_env_override():
    """
    Test 1a: If a proper JWT_SECRET_KEY >= 32 bytes is provided in env,
    it must be respected and used directly.
    """
    strong_env_secret = "super_secure_enterprise_random_jwt_secret_key_1234567890"
    with patch.dict(os.environ, {"JWT_SECRET_KEY": strong_env_secret}, clear=False):
        from config import Settings
        settings = Settings()
        assert settings.JWT_SECRET_KEY == strong_env_secret
