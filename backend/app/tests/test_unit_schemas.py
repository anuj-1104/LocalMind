import pytest
from pydantic import ValidationError
from schemas.auth_schema import RegisterRequest, LoginRequest
from schemas.workspace_schema import (
    WorkspaceAskRequest,
    WorkspaceCreateRequest,
    WorkspaceStudyRequest,
)


class TestSchemasUnit:
    """Unit tests for Pydantic schema validation and field normalization."""

    # -------------------------------------------------------------------------
    # Auth Schemas
    # -------------------------------------------------------------------------
    def test_register_request_valid(self):
        req = RegisterRequest(name="Anuj Dalvadi", email="anuj@example.com", password="SecretPassword123")
        assert req.name == "Anuj Dalvadi"
        assert req.email == "anuj@example.com"
        assert req.password == "SecretPassword123"

    def test_register_request_invalid_email(self):
        with pytest.raises(ValidationError):
            RegisterRequest(name="User", email="not-an-email", password="ValidPassword123")

    def test_register_request_short_password(self):
        with pytest.raises(ValidationError):
            RegisterRequest(name="User", email="user@example.com", password="123")  # min 6 chars

    def test_register_request_empty_name(self):
        with pytest.raises(ValidationError):
            RegisterRequest(name="", email="user@example.com", password="ValidPassword123")

    def test_login_request_validation(self):
        req = LoginRequest(email="valid@example.com", password="anypassword")
        assert req.email == "valid@example.com"

        with pytest.raises(ValidationError):
            LoginRequest(email="invalid_email", password="pwd")

    # -------------------------------------------------------------------------
    # Workspace Schemas
    # -------------------------------------------------------------------------
    def test_workspace_ask_request_normalizes_camelcase_doc_ids(self):
        # Frontend might send selectedDocIds
        data = {
            "question": "What is the architecture?",
            "selectedDocIds": ["doc1", "doc2"],
        }
        req = WorkspaceAskRequest(**data)
        assert req.question == "What is the architecture?"
        assert req.document_ids == ["doc1", "doc2"]

    def test_workspace_ask_request_normalizes_snake_case_doc_ids(self):
        data = {
            "question": "Explain RRF ranking",
            "selected_document_ids": ["doc_alpha"],
        }
        req = WorkspaceAskRequest(**data)
        assert req.document_ids == ["doc_alpha"]

    def test_workspace_ask_request_empty_question_fails(self):
        with pytest.raises(ValidationError):
            WorkspaceAskRequest(question="")

    def test_workspace_study_request_count_constraints(self):
        req_default = WorkspaceStudyRequest()
        assert req_default.count == 5
        assert req_default.difficulty == "all"

        # Count between 1 and 15 is valid
        req_custom = WorkspaceStudyRequest(count=12, difficulty="hard", topic="Transformers")
        assert req_custom.count == 12
        assert req_custom.difficulty == "hard"
        assert req_custom.topic == "Transformers"

        # Count < 1 or count > 15 must fail
        with pytest.raises(ValidationError):
            WorkspaceStudyRequest(count=0)

        with pytest.raises(ValidationError):
            WorkspaceStudyRequest(count=20)

    def test_workspace_create_request(self):
        req = WorkspaceCreateRequest(name="MCA Capstone Project", description="Privacy RAG Assistant")
        assert req.name == "MCA Capstone Project"
        assert req.description == "Privacy RAG Assistant"

        # Empty name should fail
        with pytest.raises(ValidationError):
            WorkspaceCreateRequest(name="")
