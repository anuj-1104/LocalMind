import os
import shutil
import glob
from datetime import datetime
import logging
from config import settings
from sqlite_collection import SQLiteDatabase

logger = logging.getLogger("localmind")


class Database:
    client = None
    db = None


database = Database()


def _backup_sqlite_db():
    try:
        import sqlite3
        db_path = settings.SQLITE_DB_PATH
        if os.path.exists(db_path) and os.path.getsize(db_path) > 0:
            backup_dir = os.path.join(os.path.dirname(db_path), "backups")
            os.makedirs(backup_dir, exist_ok=True)
            ts = datetime.now().strftime("%Y%m%d_%H%M%S")
            backup_path = os.path.join(backup_dir, f"localmind_{ts}.db.bak")
            with sqlite3.connect(db_path) as src:
                with sqlite3.connect(backup_path) as dst:
                    src.backup(dst)
            logger.info("Automatic transactional database backup created at %s", backup_path)
            # Retain last 7 backups
            backups = sorted(glob.glob(os.path.join(backup_dir, "localmind_*.db.bak")), key=os.path.getmtime)
            while len(backups) > 7:
                os.remove(backups.pop(0))
    except Exception as e:
        logger.warning("Failed to create database startup backup: %s", e)


def connect_to_db():
    try:
        _backup_sqlite_db()
        database.db = SQLiteDatabase(settings.SQLITE_DB_PATH)
        database.client = database.db
        logger.info("Connected to SQLite database at %s (WAL mode enabled)", settings.SQLITE_DB_PATH)

        database.db.users.create_index("email", unique=True)
        database.db.chat_sessions.create_index("user_id")
        database.db.chat_sessions.create_index([("user_id", 1), ("updated_at", -1)])
        database.db.chat_sessions.create_index([("client_id", 1), ("user_id", 1)])
        database.db.chat_messages.create_index("session_id")
        database.db.chat_messages.create_index([("session_id", 1), ("created_at", 1)])
        database.db.documents.create_index("user_id")
        database.db.documents.create_index([("user_id", 1), ("workspace_id", 1)])
        database.db.workspaces.create_index("user_id")
        database.db.memories.create_index("user_id")
        database.db.memories.create_index([("user_id", 1), ("created_at", -1)])
        database.db.revoked_tokens.create_index("jti")
        database.db.revoked_tokens.create_index("user_id")
    except Exception as exc:
        logger.error("SQLite database connection failed: %s", exc)
        database.db = None
        database.client = None


def close_db_connection():
    if database.db:
        database.db.close()
        database.db = None
        database.client = None
        logger.info("SQLite database connection closed")


def get_db():
    if database.db is None:
        connect_to_db()
    if database.db is None:
        raise RuntimeError("Database is not connected")
    return database.db


def is_db_connected() -> bool:
    try:
        if database.db is None:
            return False
        return database.db.is_connected()
    except Exception:
        return False


# Aliases for backwards compatibility with legacy imports
connect_to_mongo = connect_to_db
close_mongo_connection = close_db_connection
is_mongo_connected = is_db_connected

