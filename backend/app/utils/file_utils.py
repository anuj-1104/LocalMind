import os
import uuid
from pathlib import Path
from config import settings


def get_extension(filename: str) -> str:
    return Path(filename).suffix.lower()


def generate_unique_filename(original_filename: str) -> str:
    ext = get_extension(original_filename)
    return f"{uuid.uuid4().hex}{ext}"


def is_allowed_document(filename: str) -> bool:
    return get_extension(filename) in settings.ALLOWED_DOCUMENT_EXTENSIONS


def is_allowed_image(filename: str) -> bool:
    return get_extension(filename) in settings.ALLOWED_IMAGE_EXTENSIONS


def get_upload_path(subfolder: str, filename: str) -> str:
    base = os.path.join(settings.UPLOAD_DIRECTORY, subfolder)
    os.makedirs(base, exist_ok=True)
    return os.path.join(base, filename)


def file_size_mb(path: str) -> float:
    return os.path.getsize(path) / (1024 * 1024)


def delete_file_if_exists(path: str):
    if path and os.path.exists(path):
        os.remove(path)


def is_path_within_directory(base_dir: str, target_path: str) -> bool:
    """Return True only when target resolves inside base (path-traversal guard)."""
    try:
        base = os.path.abspath(os.path.normpath(str(base_dir or "")))
        target = os.path.abspath(os.path.normpath(str(target_path or "")))
        return bool(base) and (target == base or target.startswith(base + os.sep))
    except Exception:
        return False
