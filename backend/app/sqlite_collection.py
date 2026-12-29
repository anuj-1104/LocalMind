"""
SQLite Document Collection Adapter for LocalMind AI.
Provides a thread-safe, WAL-enabled MongoDB-compatible collection layer backed by SQLite.
Supports all common MongoDB operations: find, find_one, insert_one, insert_many,
update_one, update_many, delete_one, delete_many, count_documents, and index creation.
"""

import json
import sqlite3
import re
import os
import threading
import logging
from datetime import datetime, date, timezone
from typing import Any, Dict, List, Optional, Union, Tuple

try:
    from bson import ObjectId
    HAS_BSON = True
except ImportError:
    class ObjectId(str):
        @classmethod
        def is_valid(cls, oid):
            return isinstance(oid, str) and len(oid) == 24 and all(c in "0123456789abcdefABCDEF" for c in oid)
    HAS_BSON = False

try:
    from pymongo.errors import DuplicateKeyError
except ImportError:
    class DuplicateKeyError(Exception):
        pass

logger = logging.getLogger("localmind")


def _is_valid_object_id_str(val: Any) -> bool:
    s = str(val)
    return len(s) == 24 and all(c in "0123456789abcdefABCDEF" for c in s)


def _json_serializer(obj: Any) -> Any:
    if isinstance(obj, (datetime, date)):
        return obj.isoformat()
    if hasattr(obj, "__str__"):
        return str(obj)
    raise TypeError(f"Object of type {type(obj)} is not JSON serializable")


def _doc_to_storage(doc: Dict[str, Any]) -> Tuple[str, Optional[str], Optional[str], Optional[str], Optional[str], str]:
    """Extract primary and indexed fields for SQLite row, serialize rest to JSON."""
    doc_copy = dict(doc)
    
    # Ensure _id exists
    if "_id" not in doc_copy:
        doc_copy["_id"] = ObjectId() if HAS_BSON else str(ObjectId())

    raw_id = doc_copy["_id"]
    id_str = str(raw_id)
    doc_copy["_id"] = id_str

    user_id = str(doc_copy.get("user_id")) if doc_copy.get("user_id") is not None else None
    workspace_id = str(doc_copy.get("workspace_id")) if doc_copy.get("workspace_id") is not None else None
    session_id = str(doc_copy.get("session_id")) if doc_copy.get("session_id") is not None else None
    email = str(doc_copy.get("email")).lower() if doc_copy.get("email") is not None else None

    # Serialize to JSON string
    json_data = json.dumps(doc_copy, default=_json_serializer)
    return id_str, user_id, workspace_id, session_id, email, json_data


def _doc_from_storage(json_str: str) -> Dict[str, Any]:
    """Parse JSON string from SQLite and restore ObjectId types."""
    doc = json.loads(json_str)
    
    # Convert _id to ObjectId if valid
    if "_id" in doc and HAS_BSON and _is_valid_object_id_str(doc["_id"]):
        try:
            doc["_id"] = ObjectId(doc["_id"])
        except Exception:
            pass

    # Convert user_id / workspace_id / session_id if valid
    for key in ("user_id", "workspace_id", "session_id"):
        if key in doc and HAS_BSON and doc[key] and _is_valid_object_id_str(doc[key]):
            try:
                doc[key] = ObjectId(doc[key])
            except Exception:
                pass

    # Parse ISO dates if present
    for date_key in ("created_at", "updated_at", "uploaded_at", "last_referenced", "first_seen"):
        if date_key in doc and isinstance(doc[date_key], str):
            try:
                doc[date_key] = datetime.fromisoformat(doc[date_key])
            except Exception:
                pass

    return doc


class InsertOneResult:
    def __init__(self, inserted_id: Any):
        self.inserted_id = inserted_id


class InsertManyResult:
    def __init__(self, inserted_ids: List[Any]):
        self.inserted_ids = inserted_ids


class UpdateResult:
    def __init__(self, matched_count: int, modified_count: int, upserted_id: Any = None):
        self.matched_count = matched_count
        self.modified_count = modified_count
        self.upserted_id = upserted_id


class DeleteResult:
    def __init__(self, deleted_count: int):
        self.deleted_count = deleted_count


def _match_value(doc_val: Any, query_val: Any) -> bool:
    if query_val is None:
        return doc_val is None

    if doc_val is None:
        if isinstance(query_val, dict):
            if "$ne" in query_val:
                return query_val["$ne"] is not None
            if "$in" in query_val:
                return None in query_val["$in"]
            if "$nin" in query_val:
                return None not in query_val["$nin"]
            if "$exists" in query_val:
                return not bool(query_val["$exists"])
        return False

    # Handle $exists operator
    if isinstance(query_val, dict) and "$exists" in query_val:
        return bool(query_val["$exists"])

    # Handle $in operator
    if isinstance(query_val, dict) and "$in" in query_val:
        in_list = [str(x) for x in query_val["$in"]]
        if isinstance(doc_val, list):
            return any(str(x) in in_list for x in doc_val)
        return str(doc_val) in in_list

    # Handle $nin operator
    if isinstance(query_val, dict) and "$nin" in query_val:
        nin_list = [str(x) for x in query_val["$nin"]]
        if isinstance(doc_val, list):
            return not any(str(x) in nin_list for x in doc_val)
        return str(doc_val) not in nin_list

    # Handle $regex operator
    if isinstance(query_val, dict) and "$regex" in query_val:
        pattern = query_val["$regex"]
        ignore_case = "i" in query_val.get("$options", "")
        flags = re.IGNORECASE if ignore_case else 0
        try:
            return bool(re.search(pattern, str(doc_val or ""), flags=flags))
        except Exception:
            return False

    # Handle $ne operator
    if isinstance(query_val, dict) and "$ne" in query_val:
        return str(doc_val) != str(query_val["$ne"])

    # Handle numeric comparisons ($gt, $gte, $lt, $lte)
    if isinstance(query_val, dict) and any(k in query_val for k in ("$gt", "$gte", "$lt", "$lte")):
        try:
            d_num = float(doc_val)
            for op, target in query_val.items():
                t_num = float(target)
                if op == "$gt" and not (d_num > t_num): return False
                if op == "$gte" and not (d_num >= t_num): return False
                if op == "$lt" and not (d_num < t_num): return False
                if op == "$lte" and not (d_num <= t_num): return False
            return True
        except (ValueError, TypeError):
            return False

    # Handle list containment (e.g. document_ids contains doc_id)
    if isinstance(doc_val, list):
        return any(str(x) == str(query_val) for x in doc_val)

    return str(doc_val) == str(query_val)


def _matches_filter(doc: Dict[str, Any], filter_dict: Optional[Dict[str, Any]]) -> bool:
    if not filter_dict:
        return True

    for key, query_val in filter_dict.items():
        if key == "$or":
            if not isinstance(query_val, list):
                continue
            if not any(_matches_filter(doc, sub_filter) for sub_filter in query_val):
                return False
            continue

        if key == "$and":
            if not isinstance(query_val, list):
                continue
            if not all(_matches_filter(doc, sub_filter) for sub_filter in query_val):
                return False
            continue

        # Normal field match
        doc_val = doc.get(key)
        if not _match_value(doc_val, query_val):
            return False

    return True


def _apply_update(doc: Dict[str, Any], update_dict: Dict[str, Any], is_insert: bool = False) -> bool:
    modified = False
    
    # Handle $set
    if "$set" in update_dict:
        for k, v in update_dict["$set"].items():
            doc[k] = v
            modified = True

    # Handle $inc
    if "$inc" in update_dict:
        for k, v in update_dict["$inc"].items():
            doc[k] = doc.get(k, 0) + v
            modified = True

    # Handle $setOnInsert
    if is_insert and "$setOnInsert" in update_dict:
        for k, v in update_dict["$setOnInsert"].items():
            if k not in doc:
                doc[k] = v
                modified = True

    # Direct dictionary without operators
    if not any(k.startswith("$") for k in update_dict.keys()):
        for k, v in update_dict.items():
            doc[k] = v
            modified = True

    return modified


class SQLiteCursor:
    """Cursor wrapper that supports chaining .sort(), .skip(), .limit(), and iteration."""
    def __init__(self, collection: "SQLiteCollection", filter_dict: Optional[Dict[str, Any]] = None, projection: Optional[Dict[str, Any]] = None):
        self.collection = collection
        self.filter_dict = filter_dict
        self.projection = projection
        self._sort_key = None
        self._sort_dir = 1
        self._skip_count = 0
        self._limit_count = None
        self._cached_results = None

    def sort(self, key_or_list: Union[str, List[Tuple[str, int]]], direction: int = 1) -> "SQLiteCursor":
        if isinstance(key_or_list, list) and len(key_or_list) > 0:
            self._sort_key = key_or_list[0][0]
            self._sort_dir = key_or_list[0][1]
        elif isinstance(key_or_list, str):
            self._sort_key = key_or_list
            self._sort_dir = direction
        self._cached_results = None
        return self

    def skip(self, n: int) -> "SQLiteCursor":
        self._skip_count = max(0, n)
        self._cached_results = None
        return self

    def limit(self, n: int) -> "SQLiteCursor":
        self._limit_count = max(0, n)
        self._cached_results = None
        return self

    def _execute(self) -> List[Dict[str, Any]]:
        if self._cached_results is not None:
            return self._cached_results

        docs = self.collection._query_all(self.filter_dict)

        # Apply sorting
        if self._sort_key:
            def sort_val(d):
                v = d.get(self._sort_key)
                if v is None:
                    return (0, 0.0, "")
                if isinstance(v, (int, float)):
                    return (1, float(v), "")
                if isinstance(v, (datetime, date)):
                    return (2, 0.0, v.isoformat())
                return (2, 0.0, str(v))

            docs.sort(key=sort_val, reverse=(self._sort_dir < 0))

        # Apply skip & limit
        start = self._skip_count
        end = start + self._limit_count if self._limit_count is not None else None
        docs = docs[start:end]

        # Apply projection if specified
        if self.projection:
            filtered_docs = []
            for doc in docs:
                p_doc = {}
                for k, v in doc.items():
                    if self.projection.get(k, 0) == 1 or k == "_id":
                        p_doc[k] = v
                filtered_docs.append(p_doc)
            docs = filtered_docs

        self._cached_results = docs
        return docs

    def __iter__(self):
        return iter(self._execute())

    def __len__(self):
        return len(self._execute())

    def __getitem__(self, index):
        return self._execute()[index]

    def to_list(self, length: Optional[int] = None) -> List[Dict[str, Any]]:
        """Return list of matched documents, optionally sliced to length."""
        docs = self._execute()
        return docs[:length] if length is not None else list(docs)


class SQLiteCollection:
    """Thread-safe collection adapter storing JSON records in an SQLite table."""
    def __init__(self, db: "SQLiteDatabase", name: str):
        self.db = db
        self.name = name
        self._table_name = name
        self._ensure_table()

    def _ensure_table(self):
        with self.db.lock:
            cur = self.db.conn.cursor()
            cur.execute(f"""
                CREATE TABLE IF NOT EXISTS {self._table_name} (
                    _id TEXT PRIMARY KEY,
                    user_id TEXT,
                    workspace_id TEXT,
                    session_id TEXT,
                    email TEXT,
                    data JSON NOT NULL
                )
            """)
            # Create fast lookup indexes
            cur.execute(f"CREATE INDEX IF NOT EXISTS idx_{self._table_name}_user_id ON {self._table_name} (user_id);")
            cur.execute(f"CREATE INDEX IF NOT EXISTS idx_{self._table_name}_workspace_id ON {self._table_name} (workspace_id);")
            cur.execute(f"CREATE INDEX IF NOT EXISTS idx_{self._table_name}_session_id ON {self._table_name} (session_id);")
            cur.execute(f"CREATE INDEX IF NOT EXISTS idx_{self._table_name}_email ON {self._table_name} (email);")
            self.db.conn.commit()

    def _query_all(self, filter_dict: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        with self.db.lock:
            cur = self.db.conn.cursor()
            # Fast index-assisted retrieval
            if filter_dict and "_id" in filter_dict and not isinstance(filter_dict["_id"], dict):
                cur.execute(f"SELECT data FROM {self._table_name} WHERE _id = ?", (str(filter_dict["_id"]),))
                rows = cur.fetchall()
            elif filter_dict and "_id" in filter_dict and isinstance(filter_dict["_id"], dict) and "$in" in filter_dict["_id"]:
                ids = [str(x) for x in filter_dict["_id"]["$in"]]
                if not ids:
                    return []
                placeholders = ",".join("?" for _ in ids)
                cur.execute(f"SELECT data FROM {self._table_name} WHERE _id IN ({placeholders})", ids)
                rows = cur.fetchall()
            elif filter_dict and "session_id" in filter_dict and not isinstance(filter_dict["session_id"], dict):
                cur.execute(f"SELECT data FROM {self._table_name} WHERE session_id = ?", (str(filter_dict["session_id"]),))
                rows = cur.fetchall()
            elif filter_dict and "workspace_id" in filter_dict and not isinstance(filter_dict["workspace_id"], dict):
                cur.execute(f"SELECT data FROM {self._table_name} WHERE workspace_id = ?", (str(filter_dict["workspace_id"]),))
                rows = cur.fetchall()
            elif filter_dict and "user_id" in filter_dict and not isinstance(filter_dict["user_id"], dict):
                cur.execute(f"SELECT data FROM {self._table_name} WHERE user_id = ?", (str(filter_dict["user_id"]),))
                rows = cur.fetchall()
            elif filter_dict and "email" in filter_dict and not isinstance(filter_dict["email"], dict):
                cur.execute(f"SELECT data FROM {self._table_name} WHERE email = ?", (str(filter_dict["email"]).lower(),))
                rows = cur.fetchall()
            else:
                cur.execute(f"SELECT data FROM {self._table_name}")
                rows = cur.fetchall()

        matched = []
        for r in rows:
            doc = _doc_from_storage(r[0])
            if _matches_filter(doc, filter_dict):
                matched.append(doc)
        return matched

    def find_one(self, filter_dict: Optional[Dict[str, Any]] = None, projection: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
        docs = self._query_all(filter_dict)
        if not docs:
            return None
        doc = docs[0]
        if projection:
            p_doc = {}
            for k, v in doc.items():
                if projection.get(k, 0) == 1 or k == "_id":
                    p_doc[k] = v
            return p_doc
        return doc

    def find(self, filter_dict: Optional[Dict[str, Any]] = None, projection: Optional[Dict[str, Any]] = None) -> SQLiteCursor:
        return SQLiteCursor(self, filter_dict, projection)

    def insert_one(self, doc: Dict[str, Any]) -> InsertOneResult:
        id_str, user_id, workspace_id, session_id, email, json_data = _doc_to_storage(doc)
        with self.db.lock:
            cur = self.db.conn.cursor()
            try:
                cur.execute(
                    f"INSERT INTO {self._table_name} (_id, user_id, workspace_id, session_id, email, data) VALUES (?, ?, ?, ?, ?, ?)",
                    (id_str, user_id, workspace_id, session_id, email, json_data)
                )
                self.db.conn.commit()
            except sqlite3.IntegrityError as exc:
                self.db.conn.rollback()
                raise DuplicateKeyError(f"Duplicate key violation in {self._table_name}: {exc}") from exc

        # Update original dict with generated _id if needed
        if "_id" not in doc:
            doc["_id"] = ObjectId(id_str) if HAS_BSON else id_str
        return InsertOneResult(doc["_id"])

    def insert_many(self, docs: List[Dict[str, Any]]) -> InsertManyResult:
        inserted_ids = []
        rows = []
        for d in docs:
            id_str, user_id, workspace_id, session_id, email, json_data = _doc_to_storage(d)
            if "_id" not in d:
                d["_id"] = ObjectId(id_str) if HAS_BSON else id_str
            inserted_ids.append(d["_id"])
            rows.append((id_str, user_id, workspace_id, session_id, email, json_data))

        with self.db.lock:
            cur = self.db.conn.cursor()
            try:
                cur.executemany(
                    f"INSERT INTO {self._table_name} (_id, user_id, workspace_id, session_id, email, data) VALUES (?, ?, ?, ?, ?, ?)",
                    rows
                )
                self.db.conn.commit()
            except sqlite3.IntegrityError as exc:
                self.db.conn.rollback()
                raise DuplicateKeyError(f"Duplicate key violation in {self._table_name}: {exc}") from exc
        return InsertManyResult(inserted_ids)

    def update_one(self, filter_dict: Dict[str, Any], update_dict: Dict[str, Any], upsert: bool = False) -> UpdateResult:
        doc = self.find_one(filter_dict)
        if doc:
            modified = _apply_update(doc, update_dict, is_insert=False)
            if modified:
                id_str, user_id, workspace_id, session_id, email, json_data = _doc_to_storage(doc)
                with self.db.lock:
                    cur = self.db.conn.cursor()
                    cur.execute(
                        f"UPDATE {self._table_name} SET user_id = ?, workspace_id = ?, session_id = ?, email = ?, data = ? WHERE _id = ?",
                        (user_id, workspace_id, session_id, email, json_data, id_str)
                    )
                    self.db.conn.commit()
            return UpdateResult(matched_count=1, modified_count=1 if modified else 0)

        if upsert:
            # Create new doc from filter fields and update
            new_doc = {}
            for k, v in filter_dict.items():
                if not k.startswith("$"):
                    new_doc[k] = v
            _apply_update(new_doc, update_dict, is_insert=True)
            res = self.insert_one(new_doc)
            return UpdateResult(matched_count=0, modified_count=1, upserted_id=res.inserted_id)

        return UpdateResult(matched_count=0, modified_count=0)

    def update_many(self, filter_dict: Dict[str, Any], update_dict: Dict[str, Any]) -> UpdateResult:
        docs = self._query_all(filter_dict)
        modified_count = 0
        for doc in docs:
            modified = _apply_update(doc, update_dict, is_insert=False)
            if modified:
                id_str, user_id, workspace_id, session_id, email, json_data = _doc_to_storage(doc)
                with self.db.lock:
                    cur = self.db.conn.cursor()
                    cur.execute(
                        f"UPDATE {self._table_name} SET user_id = ?, workspace_id = ?, session_id = ?, email = ?, data = ? WHERE _id = ?",
                        (user_id, workspace_id, session_id, email, json_data, id_str)
                    )
                    self.db.conn.commit()
                modified_count += 1
        return UpdateResult(matched_count=len(docs), modified_count=modified_count)

    def delete_one(self, filter_dict: Dict[str, Any]) -> DeleteResult:
        doc = self.find_one(filter_dict)
        if not doc:
            return DeleteResult(deleted_count=0)

        id_str = str(doc["_id"])
        with self.db.lock:
            cur = self.db.conn.cursor()
            cur.execute(f"DELETE FROM {self._table_name} WHERE _id = ?", (id_str,))
            self.db.conn.commit()
        return DeleteResult(deleted_count=1)

    def delete_many(self, filter_dict: Dict[str, Any]) -> DeleteResult:
        docs = self._query_all(filter_dict)
        if not docs:
            return DeleteResult(deleted_count=0)

        ids = [(str(d["_id"]),) for d in docs]
        with self.db.lock:
            cur = self.db.conn.cursor()
            cur.executemany(f"DELETE FROM {self._table_name} WHERE _id = ?", ids)
            self.db.conn.commit()
        return DeleteResult(deleted_count=len(ids))

    def count_documents(self, filter_dict: Optional[Dict[str, Any]] = None) -> int:
        return len(self._query_all(filter_dict))

    def create_index(self, keys: Any, unique: bool = False):
        """Creates an index or unique constraint on the SQLite table."""
        col = None
        if isinstance(keys, str):
            col = keys
        elif isinstance(keys, list) and keys and isinstance(keys[0], tuple):
            col = keys[0][0]
        elif isinstance(keys, list) and keys and isinstance(keys[0], str):
            col = keys[0]

        valid_cols = {"user_id", "workspace_id", "session_id", "email"}
        if col in valid_cols:
            idx_name = f"uidx_{self._table_name}_{col}" if unique else f"idx_{self._table_name}_{col}"
            sql = (
                f"CREATE UNIQUE INDEX IF NOT EXISTS {idx_name} ON {self._table_name} ({col}) WHERE {col} IS NOT NULL;"
                if unique else
                f"CREATE INDEX IF NOT EXISTS {idx_name} ON {self._table_name} ({col});"
            )
            with self.db.lock:
                try:
                    cur = self.db.conn.cursor()
                    cur.execute(sql)
                    self.db.conn.commit()
                except Exception as exc:
                    logger.warning("Failed to create index %s on %s: %s", idx_name, self._table_name, exc)

    def distinct(self, key: str, filter_dict: Optional[Dict[str, Any]] = None) -> List[Any]:
        docs = self._query_all(filter_dict)
        seen = set()
        out = []
        for d in docs:
            val = d.get(key)
            if val is not None and str(val) not in seen:
                seen.add(str(val))
                out.append(val)
        return out


class SQLiteDatabase:
    """Thread-safe SQLite Database Manager replicating the PyMongo Database interface."""
    def __init__(self, db_path: str):
        self.db_path = db_path
        self.lock = threading.RLock()
        self.conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._collections: Dict[str, SQLiteCollection] = {}

        # Enable high-performance PRAGMAs
        with self.lock:
            self.conn.execute("PRAGMA journal_mode = WAL;")
            self.conn.execute("PRAGMA synchronous = NORMAL;")
            self.conn.execute("PRAGMA busy_timeout = 5000;")
            self.conn.commit()

    def is_connected(self) -> bool:
        try:
            with self.lock:
                cur = self.conn.cursor()
                cur.execute("SELECT 1;")
                return cur.fetchone() is not None
        except Exception:
            return False

    def get_collection(self, name: str) -> SQLiteCollection:
        return self[name]

    def list_collection_names(self) -> List[str]:
        with self.lock:
            cur = self.conn.cursor()
            cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';")
            return [r[0] for r in cur.fetchall()]

    def __getattr__(self, name: str) -> SQLiteCollection:
        if name not in self._collections:
            self._collections[name] = SQLiteCollection(self, name)
        return self._collections[name]

    def __getitem__(self, name: str) -> SQLiteCollection:
        return self.__getattr__(name)

    def backup_db(self) -> str:
        """Create a consistent online backup snapshot of the SQLite database."""
        with self.lock:
            backup_dir = os.path.join(os.path.dirname(self.db_path), "backups")
            os.makedirs(backup_dir, exist_ok=True)
            ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
            backup_path = os.path.join(backup_dir, f"localmind_{ts}.db.bak")
            backup_conn = sqlite3.connect(backup_path)
            try:
                self.conn.backup(backup_conn)
            finally:
                backup_conn.close()
            return backup_path

    def close(self):
        with self.lock:
            try:
                self.conn.close()
            except Exception:
                pass
