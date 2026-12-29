import pytest
from sqlite_collection import SQLiteDatabase


class TestSQLiteCollectionUnit:
    """Unit tests for the thread-safe, SQLite-backed MongoDB-compatible DAL."""

    @pytest.fixture
    def db(self):
        # Create an in-memory SQLite database instance
        db_instance = SQLiteDatabase(":memory:")
        yield db_instance
        db_instance.close()

    def test_database_connection_and_table_creation(self, db):
        assert db.is_connected() is True
        users = db.users
        assert users.name == "users"

    def test_insert_one_and_find_one(self, db):
        col = db.test_col
        doc = {"name": "Alice", "age": 28, "role": "developer"}
        res = col.insert_one(doc)

        assert res.inserted_id is not None
        found = col.find_one({"name": "Alice"})
        assert found is not None
        assert found["name"] == "Alice"
        assert found["age"] == 28
        assert found["role"] == "developer"
        assert str(found["_id"]) == str(res.inserted_id)

    def test_find_one_not_found_returns_none(self, db):
        col = db.test_col
        found = col.find_one({"non_existent_key": "some_value"})
        assert found is None

    def test_insert_many_and_cursor_query(self, db):
        col = db.students
        items = [
            {"name": "Bob", "grade": 85, "city": "London"},
            {"name": "Charlie", "grade": 92, "city": "London"},
            {"name": "Diana", "grade": 78, "city": "Paris"},
            {"name": "Eve", "grade": 95, "city": "Berlin"},
        ]
        res = col.insert_many(items)
        assert len(res.inserted_ids) == 4

        # Query with filter and sort
        cursor = col.find({"city": "London"}).sort("grade", -1)
        results = cursor.to_list()
        assert len(results) == 2
        assert results[0]["name"] == "Charlie"  # 92 > 85
        assert results[1]["name"] == "Bob"

    def test_query_comparison_operators(self, db):
        col = db.numbers
        col.insert_many([{"val": 10}, {"val": 20}, {"val": 30}, {"val": 40}, {"val": 50}])

        # $gt and $lt
        gt_25 = col.find({"val": {"$gt": 25}}).to_list()
        assert len(gt_25) == 3

        lte_20 = col.find({"val": {"$lte": 20}}).to_list()
        assert len(lte_20) == 2

        # $in and $nin
        in_res = col.find({"val": {"$in": [10, 50]}}).to_list()
        assert len(in_res) == 2

        nin_res = col.find({"val": {"$nin": [10, 20, 30]}}).to_list()
        assert len(nin_res) == 2

    def test_query_exists_and_regex_operators(self, db):
        col = db.records
        col.insert_many([
            {"title": "Report 2026", "has_tag": True},
            {"title": "Summary Notes", "has_tag": False},
            {"title": "Financial Audit"},
        ])

        exists = col.find({"has_tag": {"$exists": True}}).to_list()
        assert len(exists) == 2

        regex_res = col.find({"title": {"$regex": r"Report|Audit"}}).to_list()
        assert len(regex_res) == 2

    def test_update_one_set_and_inc(self, db):
        col = db.accounts
        doc = {"username": "john_doe", "points": 100, "level": 1}
        col.insert_one(doc)

        update_res = col.update_one(
            {"username": "john_doe"},
            {"$set": {"level": 2}, "$inc": {"points": 50}},
        )
        assert update_res.modified_count == 1

        updated = col.find_one({"username": "john_doe"})
        assert updated["level"] == 2
        assert updated["points"] == 150

    def test_delete_one_and_delete_many(self, db):
        col = db.items
        col.insert_many([
            {"category": "temp", "num": 1},
            {"category": "temp", "num": 2},
            {"category": "perm", "num": 3},
        ])

        del_one = col.delete_one({"category": "temp"})
        assert del_one.deleted_count == 1
        assert col.count_documents({"category": "temp"}) == 1

        del_many = col.delete_many({"category": "temp"})
        assert del_many.deleted_count == 1
        assert col.count_documents({"category": "temp"}) == 0
        assert col.count_documents({"category": "perm"}) == 1

    def test_distinct_values(self, db):
        col = db.fruits
        col.insert_many([
            {"type": "apple", "color": "red"},
            {"type": "banana", "color": "yellow"},
            {"type": "cherry", "color": "red"},
        ])

        distinct_colors = col.distinct("color")
        assert set(distinct_colors) == {"red", "yellow"}
