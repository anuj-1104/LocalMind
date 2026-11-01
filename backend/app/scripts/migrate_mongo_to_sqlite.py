"""
Migration Script: MongoDB -> SQLite for LocalMind AI.
Transfers all collections, documents, indices, and relationships from MongoDB into localmind.db.
Safe and idempotent: uses INSERT OR REPLACE to prevent duplicate records.
"""

import os
import sys
import logging
from pymongo import MongoClient

# Ensure app directory is on sys.path
APP_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

from config import settings
from sqlite_collection import SQLiteDatabase

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
logger = logging.getLogger("migration")

COLLECTIONS_TO_MIGRATE = [
    "users",
    "workspaces",
    "documents",
    "chat_sessions",
    "chat_messages",
    "memories",
    "voice_notes",
    "notification_logs",
    "user_interests",
    "user_interest_edges",
]

def run_migration():
    logger.info("================================================================")
    logger.info("  STARTING MONGODB -> SQLITE DATA MIGRATION")
    logger.info("================================================================")

    # 1. Connect to MongoDB
    try:
        mongo_client = MongoClient(settings.MONGODB_URL, serverSelectionTimeoutMS=5000)
        mongo_client.admin.command("ping")
        mongo_db = mongo_client[settings.DATABASE_NAME]
        logger.info("Connected to MongoDB at %s, database: %s", settings.MONGODB_URL, settings.DATABASE_NAME)
    except Exception as exc:
        logger.error("Could not connect to MongoDB: %s", exc)
        logger.info("If MongoDB is already offline, migration will initialize an empty SQLite database.")
        mongo_db = None

    # 2. Connect to SQLite
    sqlite_path = getattr(settings, "SQLITE_DB_PATH", os.path.join(APP_DIR, "localmind.db"))
    logger.info("Target SQLite database path: %s", sqlite_path)
    sqlite_db = SQLiteDatabase(sqlite_path)

    if mongo_db is not None:
        total_records_migrated = 0
        for col_name in COLLECTIONS_TO_MIGRATE:
            try:
                mongo_col = mongo_db[col_name]
                docs = list(mongo_col.find({}))
                count = len(docs)
                if count > 0:
                    sqlite_col = getattr(sqlite_db, col_name)
                    for doc in docs:
                        sqlite_col.insert_one(doc)
                    total_records_migrated += count
                    logger.info("  [+] Migrated collection '%s': %d records", col_name, count)
                else:
                    logger.info("  [.] Collection '%s': empty (0 records)", col_name)
            except Exception as e:
                logger.error("  [!] Error migrating collection '%s': %s", col_name, e)

        logger.info("================================================================")
        logger.info("  MIGRATION COMPLETE! Total records migrated: %d", total_records_migrated)
        logger.info("================================================================")

        # Verification check
        for col_name in COLLECTIONS_TO_MIGRATE:
            sqlite_col = getattr(sqlite_db, col_name)
            s_count = sqlite_col.count_documents()
            logger.info("Verified '%s' count in SQLite: %d", col_name, s_count)
    else:
        logger.info("Initialized clean SQLite database at %s", sqlite_path)

    sqlite_db.close()

if __name__ == "__main__":
    run_migration()
