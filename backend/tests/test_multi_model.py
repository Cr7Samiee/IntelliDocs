from uuid import UUID, uuid4

import httpx
import pytest
from fastapi import HTTPException

from rag import generator, llm as llm_module, pipeline
from rag.models import (
    DEFAULT_MODEL_ID,
    InvalidModelError,
    ModelGenerationError,
    ModelNotInstalledError,
    OllamaUnavailableError,
    list_model_definitions,
    validate_model_id,
)


# ==============================
# HELPERS
# ==============================

class FakeResponse:
    def __init__(self, data):
        self.data = data


class FakeHttpResponse:
    def __init__(self, payload, status_code=200):
        self.payload = payload
        self.status_code = status_code

    def raise_for_status(self):
        if self.status_code >= 400:
            raise httpx.HTTPStatusError(
                "error",
                request=httpx.Request("GET", "http://localhost"),
                response=httpx.Response(self.status_code),
            )

    def json(self):
        return self.payload


class FakeLLM:
    def __init__(self, content="ok", error=None):
        self.content = content
        self.error = error
        self.prompts = []

    def invoke(self, prompt):
        self.prompts.append(prompt)

        if self.error:
            raise self.error

        return type("Response", (), {"content": self.content})()


@pytest.fixture(autouse=True)
def clear_llm_cache():
    llm_module.clear_llm_cache()
    yield
    llm_module.clear_llm_cache()


# ==============================
# MODEL REGISTRY
# ==============================

def test_registry_contains_required_models():
    definitions = {item.id: item for item in list_model_definitions()}

    assert set(definitions) == {"llama3.1:8b", "qwen3:4b"}
    assert definitions["llama3.1:8b"].display_name == "Llama 3.1 8B"
    assert definitions["qwen3:4b"].display_name == "Qwen3 4B"
    assert definitions[DEFAULT_MODEL_ID].is_default is True


def test_validate_model_id_accepts_only_registry_models():
    assert validate_model_id("llama3.1:8b") == "llama3.1:8b"
    assert validate_model_id("qwen3:4b") == "qwen3:4b"

    for invalid in ["", None, "deepseek-r1:7b", "llama3.1", "gpt-4o"]:
        with pytest.raises(InvalidModelError):
            validate_model_id(invalid)


# ==============================
# OLLAMA DISCOVERY & LLM
# ==============================

def test_list_installed_models_reads_ollama_tags(monkeypatch):
    calls = []

    def fake_get(url, timeout):
        calls.append((url, timeout))
        return FakeHttpResponse({
            "models": [
                {"name": "llama3.1:8b"},
                {"model": "qwen3:4b"},
            ]
        })

    monkeypatch.setattr(llm_module.httpx, "get", fake_get)

    installed = llm_module.list_installed_models()

    assert installed == {"llama3.1:8b", "qwen3:4b"}
    assert calls[0][0].endswith("/api/tags")


def test_list_installed_models_raises_when_ollama_unavailable(monkeypatch):
    def fake_get(url, timeout):
        raise httpx.ConnectError("connection refused")

    monkeypatch.setattr(llm_module.httpx, "get", fake_get)

    with pytest.raises(OllamaUnavailableError):
        llm_module.list_installed_models()


def test_ensure_model_available_handles_missing_model(monkeypatch):
    monkeypatch.setattr(
        llm_module,
        "list_installed_models",
        lambda: {"llama3.1:8b"},
    )

    assert llm_module.ensure_model_available("llama3.1:8b") == "llama3.1:8b"

    with pytest.raises(ModelNotInstalledError):
        llm_module.ensure_model_available("qwen3:4b")


def test_get_llm_initializes_both_models_with_temperature_zero(monkeypatch):
    monkeypatch.setattr(
        llm_module,
        "ensure_model_available",
        lambda model_id: model_id,
    )

    llama_a = llm_module.get_llm("llama3.1:8b")
    llama_b = llm_module.get_llm("llama3.1:8b")
    qwen = llm_module.get_llm("qwen3:4b")

    assert llama_a is llama_b
    assert qwen is not llama_a
    assert llama_a.model == "llama3.1:8b"
    assert qwen.model == "qwen3:4b"
    assert llama_a.temperature == 0
    assert qwen.temperature == 0


def test_get_llm_rejects_unknown_model_before_ollama(monkeypatch):
    called = []

    def fake_ensure(model_id):
        called.append(model_id)
        return model_id

    monkeypatch.setattr(llm_module, "ensure_model_available", fake_ensure)

    with pytest.raises(InvalidModelError):
        llm_module.get_llm("attacker/model")

    assert called == []


# ==============================
# GENERATOR & PIPELINE
# ==============================

def test_generate_answer_uses_selected_model(monkeypatch):
    fake_llm = FakeLLM(content="Generated answer")
    requested_models = []

    def fake_get_llm(model_id):
        requested_models.append(model_id)
        return fake_llm

    monkeypatch.setattr(generator, "get_llm", fake_get_llm)

    answer = generator.generate_answer(
        question="Question",
        context="Context",
        model_id="qwen3:4b",
    )

    assert answer == "Generated answer"
    assert requested_models == ["qwen3:4b"]


def test_generate_answer_rejects_invalid_model():
    with pytest.raises(InvalidModelError):
        generator.generate_answer(
            question="Question",
            context="Context",
            model_id="evil-model",
        )


def test_generate_answer_wraps_generation_failures(monkeypatch):
    monkeypatch.setattr(
        generator,
        "get_llm",
        lambda model_id: FakeLLM(error=RuntimeError("secret stack")),
    )

    with pytest.raises(ModelGenerationError) as exc_info:
        generator.generate_answer(
            question="Question",
            context="Context",
            model_id="llama3.1:8b",
        )

    assert "secret stack" not in str(exc_info.value)


@pytest.mark.parametrize("model_id", ["llama3.1:8b", "qwen3:4b"])
def test_pipeline_passes_selected_model_to_generator(monkeypatch, model_id):
    calls = []

    monkeypatch.setattr(pipeline, "embed_query", lambda question: [0.1] * 768)
    monkeypatch.setattr(
        pipeline,
        "search_similar_chunks",
        lambda **kwargs: [
            {
                "document_id": "doc-1",
                "chunk_index": 0,
                "similarity": 0.9,
                "content": "Relevant document text.",
            }
        ],
    )

    def fake_generate_answer(question, context, model_id):
        calls.append({
            "question": question,
            "context": context,
            "model_id": model_id,
        })
        return "Pipeline answer"

    monkeypatch.setattr(pipeline, "generate_answer", fake_generate_answer)

    result = pipeline.ask_question(
        question="What is in the document?",
        user_id="user_1",
        document_id="doc-1",
        match_count=5,
        model_id=model_id,
    )

    assert result["answer"] == "Pipeline answer"
    assert result["model"] == model_id
    assert len(result["sources"]) == 1
    assert calls == [{
        "question": "What is in the document?",
        "context": "Relevant document text.",
        "model_id": model_id,
    }]


# ==============================
# MODEL DISCOVERY API
# ==============================

@pytest.fixture
def ai_api_client():
    from fastapi.testclient import TestClient
    from main import app
    from services.clerk_auth import get_current_user

    def override_user():
        return {"clerk_user_id": "user_a", "claims": {}}

    app.dependency_overrides[get_current_user] = override_user
    client = TestClient(app)

    try:
        yield client
    finally:
        app.dependency_overrides.pop(get_current_user, None)


def test_get_ai_models_reports_installed_and_defaults(
    ai_api_client, monkeypatch
):
    import api.ai_models as ai_models_api

    monkeypatch.setattr(
        ai_models_api,
        "list_installed_models",
        lambda: {"llama3.1:8b"},
    )
    monkeypatch.setattr(
        ai_models_api,
        "get_user_default_model",
        lambda user_id: "qwen3:4b",
    )

    response = ai_api_client.get("/ai/models")

    assert response.status_code == 200
    data = response.json()
    assert data["default_model"] == "llama3.1:8b"
    assert data["user_default_model"] == "qwen3:4b"
    assert data["ollama_available"] is True

    models = {item["id"]: item for item in data["models"]}
    assert models["llama3.1:8b"]["installed"] is True
    assert models["llama3.1:8b"]["is_default"] is True
    assert models["llama3.1:8b"]["is_user_default"] is False
    assert models["qwen3:4b"]["installed"] is False
    assert models["qwen3:4b"]["is_default"] is False
    assert models["qwen3:4b"]["is_user_default"] is True


def test_get_ai_models_handles_ollama_unavailable(
    ai_api_client, monkeypatch
):
    import api.ai_models as ai_models_api

    def unavailable():
        raise OllamaUnavailableError("Ollama server is unavailable.")

    monkeypatch.setattr(ai_models_api, "list_installed_models", unavailable)
    monkeypatch.setattr(
        ai_models_api,
        "get_user_default_model",
        lambda user_id: "llama3.1:8b",
    )

    response = ai_api_client.get("/ai/models")

    assert response.status_code == 200
    data = response.json()
    assert data["ollama_available"] is False
    assert data["ollama_error"] == "Ollama server is unavailable."
    assert all(
        item["installed"] is False for item in data["models"]
    )


def test_update_ai_preferences_validates_and_saves(
    ai_api_client, monkeypatch
):
    import api.ai_models as ai_models_api

    saved = {}

    monkeypatch.setattr(
        ai_models_api,
        "list_installed_models",
        lambda: {"llama3.1:8b", "qwen3:4b"},
    )
    monkeypatch.setattr(
        ai_models_api,
        "get_user_default_model",
        lambda user_id: "llama3.1:8b",
    )
    monkeypatch.setattr(
        ai_models_api,
        "ensure_model_available",
        lambda model_id: model_id,
    )

    def fake_set(user_id, model_id):
        saved[user_id] = model_id
        return model_id

    monkeypatch.setattr(ai_models_api, "set_user_default_model", fake_set)

    response = ai_api_client.put(
        "/ai/preferences",
        json={"default_model": "qwen3:4b"},
    )

    assert response.status_code == 200
    data = response.json()
    assert saved == {"user_a": "qwen3:4b"}
    assert data["user_default_model"] == "qwen3:4b"


def test_update_ai_preferences_rejects_invalid_model(
    ai_api_client, monkeypatch
):
    import api.ai_models as ai_models_api

    called = []
    monkeypatch.setattr(
        ai_models_api,
        "set_user_default_model",
        lambda *args: called.append(args),
    )

    response = ai_api_client.put(
        "/ai/preferences",
        json={"default_model": "not-a-real-model"},
    )

    assert response.status_code == 400
    assert called == []


def test_update_ai_preferences_rejects_uninstalled_model(
    ai_api_client, monkeypatch
):
    import api.ai_models as ai_models_api

    def not_installed(model_id):
        raise ModelNotInstalledError("Model is not installed.")

    monkeypatch.setattr(
        ai_models_api,
        "ensure_model_available",
        not_installed,
    )

    response = ai_api_client.put(
        "/ai/preferences",
        json={"default_model": "qwen3:4b"},
    )

    assert response.status_code == 400


def test_ai_models_endpoint_requires_authentication(ai_api_client):
    from main import app
    from services.clerk_auth import get_current_user

    app.dependency_overrides.pop(get_current_user, None)

    response = ai_api_client.get("/ai/models")

    assert response.status_code in (401, 403)


# ==============================
# PREFERENCE PERSISTENCE & ISOLATION
# ==============================

class FakeUsersSupabase:
    """In-memory Supabase stand-in supporting only the users preference API."""

    def __init__(self, users):
        self.users = users
        self.updates = []

    def table(self, name):
        assert name == "users"
        return FakeUsersQuery(self)


class FakeUsersQuery:
    def __init__(self, db):
        self.db = db
        self.action = None
        self.payload = None
        self.user_id = None
        self.maybe_single_mode = False

    def select(self, columns):
        self.action = "select"
        return self

    def update(self, payload):
        self.action = "update"
        self.payload = payload
        return self

    def eq(self, column, value):
        assert column == "id"
        self.user_id = value
        return self

    def maybe_single(self):
        self.maybe_single_mode = True
        return self

    def execute(self):
        if self.action == "select":
            user = self.db.users.get(self.user_id)
            return FakeResponse(dict(user) if user else None)

        if self.action == "update":
            user = self.db.users.get(self.user_id)

            if not user:
                return FakeResponse([])

            self.db.updates.append((self.user_id, dict(self.payload)))
            user.update(self.payload)
            return FakeResponse([dict(user)])

        raise AssertionError("Unsupported query action")


def test_user_default_model_falls_back_when_missing_or_invalid(monkeypatch):
    from services import model_preferences

    db = FakeUsersSupabase({
        "missing_pref": {"id": "missing_pref"},
        "invalid_pref": {
            "id": "invalid_pref",
            "ai_model_preference": "arbitrary-model",
        },
        "valid_pref": {
            "id": "valid_pref",
            "ai_model_preference": "qwen3:4b",
        },
    })
    monkeypatch.setattr(model_preferences, "supabase", db)

    assert model_preferences.get_user_default_model("missing_pref") == DEFAULT_MODEL_ID
    assert model_preferences.get_user_default_model("invalid_pref") == DEFAULT_MODEL_ID
    assert model_preferences.get_user_default_model("unknown_user") == DEFAULT_MODEL_ID
    assert model_preferences.get_user_default_model("valid_pref") == "qwen3:4b"


def test_set_user_default_model_updates_only_own_preference(monkeypatch):
    from services import model_preferences

    db = FakeUsersSupabase({
        "user_a": {
            "id": "user_a",
            "email": "a@example.com",
            "ai_model_preference": "llama3.1:8b",
        },
        "user_b": {
            "id": "user_b",
            "email": "b@example.com",
            "ai_model_preference": "llama3.1:8b",
        },
    })
    monkeypatch.setattr(model_preferences, "supabase", db)

    saved = model_preferences.set_user_default_model("user_a", "qwen3:4b")

    assert saved == "qwen3:4b"
    assert db.updates == [("user_a", {"ai_model_preference": "qwen3:4b"})]
    assert db.users["user_a"]["ai_model_preference"] == "qwen3:4b"
    assert db.users["user_a"]["email"] == "a@example.com"
    assert db.users["user_b"]["ai_model_preference"] == "llama3.1:8b"
    assert db.users["user_b"]["email"] == "b@example.com"


def test_set_user_default_model_rejects_invalid_model(monkeypatch):
    from services import model_preferences

    db = FakeUsersSupabase({
        "user_a": {"id": "user_a", "ai_model_preference": "llama3.1:8b"},
    })
    monkeypatch.setattr(model_preferences, "supabase", db)

    with pytest.raises(InvalidModelError):
        model_preferences.set_user_default_model("user_a", "custom:model")

    assert db.updates == []


def test_set_user_default_model_handles_storage_failure(monkeypatch):
    from services import model_preferences

    class BrokenQuery(FakeUsersQuery):
        def execute(self):
            raise RuntimeError("database down")

    class BrokenSupabase:
        def table(self, name):
            return BrokenQuery(self, name)

    monkeypatch.setattr(model_preferences, "supabase", BrokenSupabase())

    with pytest.raises(model_preferences.PreferenceStorageError):
        model_preferences.set_user_default_model("user_a", "qwen3:4b")


# ==============================
# CHAT MODEL SELECTION & OWNERSHIP
# ==============================

class FakeChatSupabase:
    def __init__(
        self,
        conversation,
        documents=None,
        stored_messages=None,
    ):
        self.conversation = conversation
        self.documents = documents or {}
        self.stored_messages = stored_messages or []
        self.inserted_messages = []
        self.updated_conversation = None

    def table(self, name):
        return FakeChatQuery(self, name)


class FakeChatQuery:
    def __init__(self, db, table_name):
        self.db = db
        self.table_name = table_name
        self.action = None
        self.payload = None
        self.filters = []

    def select(self, columns="*"):
        self.action = "select"
        return self

    def insert(self, payload):
        self.action = "insert"
        self.payload = payload
        return self

    def update(self, payload):
        self.action = "update"
        self.payload = payload
        return self

    def eq(self, column, value):
        self.filters.append((column, value))
        return self

    def order(self, *args, **kwargs):
        return self

    def maybe_single(self):
        return self

    def _matches(self, record):
        for column, value in self.filters:
            actual = record.get(column)

            if isinstance(actual, UUID):
                actual = str(actual)

            if str(actual) != str(value):
                return False

        return True

    def execute(self):
        if self.table_name == "chat_conversations":
            if self.action == "select":
                conversation = self.db.conversation

                if not conversation or not self._matches(conversation):
                    return FakeResponse(None)

                return FakeResponse(dict(conversation))

            if self.action == "update":
                conversation = self.db.conversation

                if not conversation or not self._matches(conversation):
                    return FakeResponse([])

                self.db.updated_conversation = dict(self.payload)
                conversation.update(self.payload)
                return FakeResponse([dict(conversation)])

        if self.table_name == "documents" and self.action == "select":
            doc_id = next(
                (
                    str(value)
                    for column, value in self.filters
                    if column == "id"
                ),
                None,
            )
            doc = self.db.documents.get(doc_id)

            if not doc or not self._matches(doc):
                return FakeResponse(None)

            return FakeResponse(dict(doc))

        if self.table_name == "chat_messages":
            if self.action == "insert":
                self.db.inserted_messages.append(dict(self.payload))
                return FakeResponse([{
                    "id": f"message-{len(self.db.inserted_messages)}",
                    **self.payload,
                }])

            if self.action == "select":
                return FakeResponse(list(self.db.stored_messages))

        raise AssertionError(
            f"Unsupported fake query: {self.table_name} {self.action}"
        )


DOC_A_ID = "11111111-1111-1111-1111-111111111111"
DOC_B_ID = "22222222-2222-2222-2222-222222222222"


def _setup_chat(monkeypatch, conversation=None):
    from api import chat

    conversation = conversation or {
        "id": str(uuid4()),
        "user_id": "user_a",
        "title": "New Conversation",
        "pinned": False,
    }
    db = FakeChatSupabase(
        conversation=conversation,
        documents={
            DOC_A_ID: {"id": DOC_A_ID, "user_id": "user_a"},
            DOC_B_ID: {"id": DOC_B_ID, "user_id": "user_b"},
        },
        stored_messages=[
            {
                "id": "old-message",
                "role": "assistant",
                "content": "Old answer without model",
                "sources": [],
            },
            {
                "id": "new-message",
                "role": "assistant",
                "content": "New answer",
                "sources": [],
                "model": "qwen3:4b",
            },
        ],
    )
    monkeypatch.setattr(chat, "supabase", db)
    return chat, db, conversation


def test_chat_uses_requested_model_and_records_it(monkeypatch):
    chat, db, conversation = _setup_chat(monkeypatch)
    calls = []

    monkeypatch.setattr(
        chat,
        "get_user_default_model",
        lambda user_id: "llama3.1:8b",
    )
    monkeypatch.setattr(
        chat,
        "ensure_model_available",
        lambda model_id: model_id,
    )

    def fake_ask_question(**kwargs):
        calls.append(kwargs)
        return {"answer": "Qwen answer", "sources": []}

    monkeypatch.setattr(chat, "ask_question", fake_ask_question)

    result = chat.send_message(
        UUID(conversation["id"]),
        chat.SendMessageRequest(
            question="Summarize my document",
            model="qwen3:4b",
        ),
        current_user={"clerk_user_id": "user_a"},
    )

    assert result["success"] is True
    assert calls[0]["model_id"] == "qwen3:4b"
    assert calls[0]["user_id"] == "user_a"

    user_insert, assistant_insert = db.inserted_messages
    assert "model" not in user_insert
    assert assistant_insert["role"] == "assistant"
    assert assistant_insert["model"] == "qwen3:4b"
    assert assistant_insert["content"] == "Qwen answer"


def test_chat_uses_user_default_model_when_model_omitted(monkeypatch):
    chat, db, conversation = _setup_chat(monkeypatch)
    calls = []

    monkeypatch.setattr(
        chat,
        "get_user_default_model",
        lambda user_id: "qwen3:4b",
    )
    monkeypatch.setattr(
        chat,
        "ensure_model_available",
        lambda model_id: model_id,
    )

    def fake_ask_question(**kwargs):
        calls.append(kwargs)
        return {"answer": "Default-model answer", "sources": []}

    monkeypatch.setattr(chat, "ask_question", fake_ask_question)

    chat.send_message(
        UUID(conversation["id"]),
        chat.SendMessageRequest(question="Question"),
        current_user={"clerk_user_id": "user_a"},
    )

    assert calls[0]["model_id"] == "qwen3:4b"
    assert db.inserted_messages[1]["model"] == "qwen3:4b"


def test_chat_rejects_invalid_model_id(monkeypatch):
    chat, db, conversation = _setup_chat(monkeypatch)
    called = []

    monkeypatch.setattr(
        chat,
        "ask_question",
        lambda **kwargs: called.append(kwargs),
    )

    with pytest.raises(HTTPException) as exc_info:
        chat.send_message(
            UUID(conversation["id"]),
            chat.SendMessageRequest(
                question="Question",
                model="arbitrary:model",
            ),
            current_user={"clerk_user_id": "user_a"},
        )

    assert exc_info.value.status_code == 400
    assert called == []
    assert db.inserted_messages == []


def test_chat_rejects_uninstalled_model(monkeypatch):
    chat, db, conversation = _setup_chat(monkeypatch)

    monkeypatch.setattr(
        chat,
        "get_user_default_model",
        lambda user_id: "llama3.1:8b",
    )

    def not_installed(model_id):
        raise ModelNotInstalledError("Model is not installed.")

    monkeypatch.setattr(chat, "ensure_model_available", not_installed)
    monkeypatch.setattr(
        chat,
        "ask_question",
        lambda **kwargs: pytest.fail("RAG should not run"),
    )

    with pytest.raises(HTTPException) as exc_info:
        chat.send_message(
            UUID(conversation["id"]),
            chat.SendMessageRequest(
                question="Question",
                model="qwen3:4b",
            ),
            current_user={"clerk_user_id": "user_a"},
        )

    assert exc_info.value.status_code == 400
    assert db.inserted_messages == []


def test_chat_handles_ollama_unavailable(monkeypatch):
    chat, db, conversation = _setup_chat(monkeypatch)

    monkeypatch.setattr(
        chat,
        "get_user_default_model",
        lambda user_id: "llama3.1:8b",
    )

    def unavailable(model_id):
        raise OllamaUnavailableError("Ollama server is unavailable.")

    monkeypatch.setattr(chat, "ensure_model_available", unavailable)

    with pytest.raises(HTTPException) as exc_info:
        chat.send_message(
            UUID(conversation["id"]),
            chat.SendMessageRequest(question="Question"),
            current_user={"clerk_user_id": "user_a"},
        )

    assert exc_info.value.status_code == 503
    assert db.inserted_messages == []


def test_chat_rejects_another_users_document(monkeypatch):
    chat, db, conversation = _setup_chat(monkeypatch)

    monkeypatch.setattr(
        chat,
        "ask_question",
        lambda **kwargs: pytest.fail("RAG should not run"),
    )

    with pytest.raises(HTTPException) as exc_info:
        chat.send_message(
            UUID(conversation["id"]),
            chat.SendMessageRequest(
                question="Question",
                document_id=UUID(DOC_B_ID),
            ),
            current_user={"clerk_user_id": "user_a"},
        )

    assert exc_info.value.status_code == 404
    assert db.inserted_messages == []


def test_chat_generation_failure_returns_safe_error(monkeypatch):
    chat, db, conversation = _setup_chat(monkeypatch)

    monkeypatch.setattr(
        chat,
        "get_user_default_model",
        lambda user_id: "llama3.1:8b",
    )
    monkeypatch.setattr(
        chat,
        "ensure_model_available",
        lambda model_id: model_id,
    )

    def fail_generation(**kwargs):
        raise ModelGenerationError(
            "The selected AI model failed to generate a response."
        )

    monkeypatch.setattr(chat, "ask_question", fail_generation)

    with pytest.raises(HTTPException) as exc_info:
        chat.send_message(
            UUID(conversation["id"]),
            chat.SendMessageRequest(
                question="Question",
                model="llama3.1:8b",
            ),
            current_user={"clerk_user_id": "user_a"},
        )

    assert exc_info.value.status_code == 502
    assert exc_info.value.detail == (
        "The selected AI model failed to generate a response."
    )
    assert db.inserted_messages == []


def test_chat_unexpected_error_hides_internal_details(monkeypatch):
    chat, db, conversation = _setup_chat(monkeypatch)

    monkeypatch.setattr(
        chat,
        "get_user_default_model",
        lambda user_id: "llama3.1:8b",
    )
    monkeypatch.setattr(
        chat,
        "ensure_model_available",
        lambda model_id: model_id,
    )

    def crash(**kwargs):
        raise RuntimeError("supabase-secret-internal-error")

    monkeypatch.setattr(chat, "ask_question", crash)

    with pytest.raises(HTTPException) as exc_info:
        chat.send_message(
            UUID(conversation["id"]),
            chat.SendMessageRequest(question="Question"),
            current_user={"clerk_user_id": "user_a"},
        )

    assert exc_info.value.status_code == 500
    assert exc_info.value.detail == "Unable to generate an AI response."
    assert "supabase-secret" not in exc_info.value.detail


def test_existing_chat_history_with_and_without_model_is_readable(monkeypatch):
    chat, db, conversation = _setup_chat(monkeypatch)

    result = chat.get_conversation(
        UUID(conversation["id"]),
        current_user={"clerk_user_id": "user_a"},
    )

    assert result["success"] is True
    assert len(result["messages"]) == 2
    assert result["messages"][0]["content"] == "Old answer without model"
    assert "model" not in result["messages"][0]
    assert result["messages"][1]["model"] == "qwen3:4b"
