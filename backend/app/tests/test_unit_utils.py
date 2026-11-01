import os
import tempfile
import pytest
from datetime import datetime
from bson import ObjectId
from utils.object_id import (
    is_valid_object_id,
    to_object_id,
    serialize_doc,
    serialize_list,
)
from utils.file_utils import (
    get_extension,
    generate_unique_filename,
    is_allowed_document,
    is_allowed_image,
    delete_file_if_exists,
)


class TestUtilsUnit:
    """Unit tests for ObjectId serialization and file utilities."""

    # -------------------------------------------------------------------------
    # ObjectId Utilities
    # -------------------------------------------------------------------------
    def test_is_valid_object_id(self):
        valid_oid_str = "6a9bedd742119d143a939987"
        assert is_valid_object_id(valid_oid_str) is True

        # Invalid lengths, characters, or types
        assert is_valid_object_id("12345") is False
        assert is_valid_object_id("not_a_valid_hex_id_123456") is False
        assert is_valid_object_id("") is False
        assert is_valid_object_id(None) is False

    def test_to_object_id_conversion(self):
        valid_oid_str = "6a9bedd742119d143a939987"
        oid = to_object_id(valid_oid_str)
        assert isinstance(oid, ObjectId)
        assert str(oid) == valid_oid_str

        with pytest.raises(ValueError):
            to_object_id("invalid_oid")

    def test_serialize_doc_converts_objectid_and_datetimes(self):
        oid = ObjectId()
        now = datetime(2026, 10, 12, 10, 30, 0)
        doc = {
            "_id": oid,
            "user_id": oid,
            "name": "LocalMind Document",
            "created_at": now,
            "nested": {
                "sub_id": oid,
                "timestamp": now,
            },
            "id_list": [oid, "plain_string", now],
        }

        serialized = serialize_doc(doc)
        assert serialized["_id"] == str(oid)
        assert serialized["id"] == str(oid)
        assert serialized["document_id"] == str(oid)
        assert serialized["user_id"] == str(oid)
        assert serialized["created_at"] == now.isoformat()
        assert serialized["nested"]["sub_id"] == str(oid)
        assert serialized["nested"]["timestamp"] == now.isoformat()
        assert serialized["id_list"][0] == str(oid)
        assert serialized["id_list"][1] == "plain_string"
        assert serialized["id_list"][2] == now.isoformat()

    def test_serialize_doc_none_input(self):
        assert serialize_doc(None) is None

    def test_serialize_list(self):
        oid1 = ObjectId()
        oid2 = ObjectId()
        docs = [{"_id": oid1, "val": 1}, {"_id": oid2, "val": 2}]
        res = serialize_list(docs)
        assert len(res) == 2
        assert res[0]["_id"] == str(oid1)
        assert res[1]["_id"] == str(oid2)

    # -------------------------------------------------------------------------
    # File Utilities
    # -------------------------------------------------------------------------
    def test_get_extension(self):
        assert get_extension("document.PDF") == ".pdf"
        assert get_extension("archive.tar.gz") == ".gz"
        assert get_extension("notes.txt") == ".txt"
        assert get_extension("no_ext") == ""

    def test_generate_unique_filename(self):
        filename = "My Report 2026.pdf"
        unique = generate_unique_filename(filename)
        assert unique.endswith(".pdf")
        # UUID hex is 32 characters + 4 char extension (.pdf) = 36 characters
        assert len(unique) == 36
        assert "My Report" not in unique

    def test_is_allowed_document(self):
        assert is_allowed_document("notes.pdf") is True
        assert is_allowed_document("report.docx") is True
        assert is_allowed_document("data.txt") is True
        assert is_allowed_document("script.exe") is False
        assert is_allowed_document("archive.zip") is False

    def test_is_allowed_image(self):
        assert is_allowed_image("photo.png") is True
        assert is_allowed_image("avatar.jpg") is True
        assert is_allowed_image("icon.jpeg") is True
        assert is_allowed_image("document.pdf") is False

    def test_delete_file_if_exists(self):
        with tempfile.NamedTemporaryFile(delete=False) as f:
            temp_path = f.name
        assert os.path.exists(temp_path) is True

        delete_file_if_exists(temp_path)
        assert os.path.exists(temp_path) is False

        # Calling again when file does not exist should not raise exception
        delete_file_if_exists(temp_path)
