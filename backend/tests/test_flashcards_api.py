from copy import deepcopy
from datetime import datetime, timezone
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api import flashcards as flashcards_api
from services.clerk_auth import get_current_user


class FakeResponse:
    def __init__(self, data, count=None):
        self.data = data
        self.count = count


class FakeQuery:
    def __init__(self, database, table_name):
        self.database = database
        self.table_name = table_name
        self.action = "select"
        self.filters = []
        self.order_by = None
        self.limit_value = None
        self.single = False
        self.payload = None
        self.count_mode = None

    def select(self, columns="*", count=None):
        self.action = "select"
        self.count_mode = count
        return self

    def insert(self, payload):
        self.action = "insert"
        self.payload = payload
        return self

    def update(self, payload):
        self.action = "update"
        self.payload = payload
        return self

    def delete(self):
        self.action = "delete"
        return self

    def eq(self, column, value):
        self.filters.append(("eq", column, value))
        return self

    def in_(self, column, values):
        self.filters.append(("in", column, list(values)))
        return self

    def order(self, column, desc=False):
        self.order_by = (column, desc)
        return self

    def limit(self, value):
        self.limit_value = value
        return self

    def maybe_single(self):
        self.single = True
        return self

    def _matches(self, row):
        for operator, column, value in self.filters:
            if operator == "eq":
                if str(row.get(column)) != str(value):
                    return False
            elif operator == "in":
                if str(row.get(column)) not in {str(item) for item in value}:
                    return False
        return True

    def execute(self):
        rows = self.database.tables.setdefault(self.table_name, [])

        if self.action == "insert":
            items = (
                self.payload
                if isinstance(self.payload, list)
                else [self.payload]
            )
            inserted = []

            for item in items:
                row = deepcopy(item)
                row.setdefault("id", str(uuid4()))
                rows.append(row)
                inserted.append(deepcopy(row))

            return FakeResponse(inserted, len(inserted))

        matched = [row for row in rows if self._matches(row)]

        if self.action == "select":
            count = len(matched) if self.count_mode == "exact" else None
            result = list(matched)

            if self.order_by:
                column, desc = self.order_by
                values = [row.get(column) for row in result]
                numeric = all(
                    value is None
                    or (
                        isinstance(value, (int, float))
                        and not isinstance(value, bool)
                    )
                    for value in values
                )
                if numeric:
                    result.sort(
                        key=lambda row: row.get(column) or 0,
                        reverse=desc,
                    )
                else:
                    result.sort(
                        key=lambda row: str(row.get(column) or ""),
                        reverse=desc,
                    )

            if self.limit_value is not None:
                result = result[: self.limit_value]

            if self.single:
                if not result:
                    return None
                return FakeResponse(deepcopy(result[0]), count)

            return FakeResponse(deepcopy(result), count)

        if self.action == "update":
            updated = []
            for row in matched:
                row.update(deepcopy(self.payload))
                updated.append(deepcopy(row))
            return FakeResponse(updated, len(updated))

        if self.action == "delete":
            removed = [deepcopy(row) for row in matched]
            matched_ids = {id(row) for row in matched}
            self.database.tables[self.table_name] = [
                row for row in rows if id(row) not in matched_ids
            ]
            return FakeResponse(removed, len(removed))

        raise AssertionError(f"Unsupported action: {self.action}")


class FakeSupabase:
    def __init__(self, tables):
        self.tables = deepcopy(tables)

    def table(self, name):
        return FakeQuery(self, name)


USER_A = "user_flashcards_a"
USER_B = "user_flashcards_b"


@pytest.fixture
def flashcard_env(monkeypatch):
    doc_a_id = str(uuid4())
    doc_a_unprocessed_id = str(uuid4())
    doc_b_id = str(uuid4())
    deck_a_id = str(uuid4())
    deck_a_empty_id = str(uuid4())
    deck_b_id = str(uuid4())
    card_a1_id = str(uuid4())
    card_a2_id = str(uuid4())
    card_b_id = str(uuid4())

    database = FakeSupabase(
        {
            "documents": [
                {
                    "id": doc_a_id,
                    "user_id": USER_A,
                    "filename": "user-a-guide.pdf",
                    "status": "processed",
                },
                {
                    "id": doc_a_unprocessed_id,
                    "user_id": USER_A,
                    "filename": "processing.pdf",
                    "status": "processing",
                },
                {
                    "id": doc_b_id,
                    "user_id": USER_B,
                    "filename": "user-b-guide.pdf",
                    "status": "processed",
                },
            ],
            "document_chunks": [
                {
                    "document_id": doc_a_id,
                    "user_id": USER_A,
                    "chunk_index": 0,
                    "content": "User A source content for generation.",
                },
                {
                    "document_id": doc_b_id,
                    "user_id": USER_B,
                    "chunk_index": 0,
                    "content": "User B private source content.",
                },
            ],
            "flashcard_decks": [
                {
                    "id": deck_a_id,
                    "user_id": USER_A,
                    "document_id": doc_a_id,
                    "title": "Flashcards: user-a-guide.pdf",
                    "model_id": "llama3.1:8b",
                    "created_at": "2026-12-26T10:00:00+00:00",
                    "updated_at": "2026-12-26T12:00:00+00:00",
                },
                {
                    "id": deck_a_empty_id,
                    "user_id": USER_A,
                    "document_id": doc_a_id,
                    "title": "Empty deck",
                    "model_id": "qwen3:4b",
                    "created_at": "2026-12-26T09:00:00+00:00",
                    "updated_at": "2026-12-26T09:00:00+00:00",
                },
                {
                    "id": deck_b_id,
                    "user_id": USER_B,
                    "document_id": doc_b_id,
                    "title": "Flashcards: user-b-guide.pdf",
                    "model_id": "qwen3:4b",
                    "created_at": "2026-12-26T11:00:00+00:00",
                    "updated_at": "2026-12-26T11:00:00+00:00",
                },
            ],
            "flashcards": [
                {
                    "id": card_a2_id,
                    "deck_id": deck_a_id,
                    "user_id": USER_A,
                    "front": "A front 2",
                    "back": "A back 2",
                    "explanation": "A explanation 2",
                    "evidence": "A evidence 2",
                    "source_chunk_index": 0,
                    "position": 1,
                    "review_status": "new",
                    "reviewed_at": None,
                },
                {
                    "id": card_a1_id,
                    "deck_id": deck_a_id,
                    "user_id": USER_A,
                    "front": "A front 1",
                    "back": "A back 1",
                    "explanation": "A explanation 1",
                    "evidence": "A evidence 1",
                    "source_chunk_index": 0,
                    "position": 0,
                    "review_status": "new",
                    "reviewed_at": None,
                },
                {
                    "id": card_b_id,
                    "deck_id": deck_b_id,
                    "user_id": USER_B,
                    "front": "B front",
                    "back": "B back",
                    "explanation": "B explanation",
                    "evidence": "B evidence",
                    "source_chunk_index": 0,
                    "position": 0,
                    "review_status": "new",
                    "reviewed_at": None,
                },
            ],
        }
    )

    monkeypatch.setattr(flashcards_api, "supabase", database)
    monkeypatch.setattr(
        flashcards_api,
        "get_user_default_model",
        lambda user_id: "llama3.1:8b",
    )

    app = FastAPI()
    app.include_router(flashcards_api.router)
    client = TestClient(app)

    def authenticate(user_id):
        app.dependency_overrides[get_current_user] = (
            lambda: {"clerk_user_id": user_id}
        )

    return {
        "app": app,
        "client": client,
        "database": database,
        "authenticate": authenticate,
        "ids": {
            "doc_a": doc_a_id,
            "doc_a_unprocessed": doc_a_unprocessed_id,
            "doc_b": doc_b_id,
            "deck_a": deck_a_id,
            "deck_a_empty": deck_a_empty_id,
            "deck_b": deck_b_id,
            "card_a1": card_a1_id,
            "card_a2": card_a2_id,
            "card_b": card_b_id,
        },
    }


def test_list_decks_is_scoped_to_authenticated_user(flashcard_env):
    client = flashcard_env["client"]
    authenticate = flashcard_env["authenticate"]
    deck_a_id = flashcard_env["ids"]["deck_a"]
    deck_a_empty_id = flashcard_env["ids"]["deck_a_empty"]
    deck_b_id = flashcard_env["ids"]["deck_b"]

    authenticate(USER_A)
    response = client.get("/flashcards")
    assert response.status_code == 200
    payload = response.json()
    assert {deck["id"] for deck in payload["decks"]} == {
        deck_a_id,
        deck_a_empty_id,
    }
    counts = {deck["id"]: deck["card_count"] for deck in payload["decks"]}
    assert counts[deck_a_id] == 2
    assert counts[deck_a_empty_id] == 0

    authenticate(USER_B)
    response = client.get("/flashcards")
    assert response.status_code == 200
    payload = response.json()
    assert [deck["id"] for deck in payload["decks"]] == [deck_b_id]
    assert payload["decks"][0]["card_count"] == 1


def test_list_decks_document_filter_cannot_cross_user_boundary(
    flashcard_env,
):
    client = flashcard_env["client"]
    authenticate = flashcard_env["authenticate"]
    doc_b_id = flashcard_env["ids"]["doc_b"]

    authenticate(USER_A)
    response = client.get(
        "/flashcards",
        params={"document_id": doc_b_id},
    )
    assert response.status_code == 200
    assert response.json()["decks"] == []

    authenticate(USER_B)
    response = client.get(
        "/flashcards",
        params={"document_id": doc_b_id},
    )
    assert response.status_code == 200
    assert len(response.json()["decks"]) == 1


def test_get_deck_returns_ordered_cards_and_enforces_ownership(
    flashcard_env,
):
    client = flashcard_env["client"]
    authenticate = flashcard_env["authenticate"]
    ids = flashcard_env["ids"]

    authenticate(USER_A)
    response = client.get(f"/flashcards/{ids['deck_a']}")
    assert response.status_code == 200
    payload = response.json()
    assert [card["id"] for card in payload["cards"]] == [
        ids["card_a1"],
        ids["card_a2"],
    ]
    assert [card["position"] for card in payload["cards"]] == [0, 1]

    authenticate(USER_B)
    assert client.get(f"/flashcards/{ids['deck_a']}").status_code == 404
    assert client.get(f"/flashcards/{ids['deck_b']}").status_code == 200
    assert client.get(f"/flashcards/{uuid4()}").status_code == 404


def test_review_persists_valid_statuses_and_blocks_other_users(
    flashcard_env,
):
    client = flashcard_env["client"]
    authenticate = flashcard_env["authenticate"]
    ids = flashcard_env["ids"]

    authenticate(USER_A)

    for status in ("again", "good", "easy"):
        response = client.patch(
            f"/flashcards/cards/{ids['card_a1']}/review",
            json={"review_status": status},
        )
        assert response.status_code == 200
        card = response.json()["card"]
        assert card["review_status"] == status
        assert card["reviewed_at"]

        deck_response = client.get(f"/flashcards/{ids['deck_a']}")
        persisted = {
            card["id"]: card
            for card in deck_response.json()["cards"]
        }[ids["card_a1"]]
        assert persisted["review_status"] == status
        assert persisted["reviewed_at"] == card["reviewed_at"]
        datetime.fromisoformat(persisted["reviewed_at"])

    response = client.patch(
        f"/flashcards/cards/{ids['card_a1']}/review",
        json={"review_status": "hard"},
    )
    assert response.status_code == 422

    authenticate(USER_B)
    response = client.patch(
        f"/flashcards/cards/{ids['card_a1']}/review",
        json={"review_status": "easy"},
    )
    assert response.status_code == 404

    stored = next(
        card
        for card in flashcard_env["database"].tables["flashcards"]
        if card["id"] == ids["card_a1"]
    )
    assert stored["review_status"] == "easy"
    assert stored["user_id"] == USER_A

    response = client.patch(
        f"/flashcards/cards/{ids['card_b']}/review",
        json={"review_status": "good"},
    )
    assert response.status_code == 200
    assert response.json()["card"]["review_status"] == "good"


def test_delete_deck_enforces_ownership_and_removes_cards(flashcard_env):
    client = flashcard_env["client"]
    authenticate = flashcard_env["authenticate"]
    ids = flashcard_env["ids"]

    authenticate(USER_B)
    assert client.delete(f"/flashcards/{ids['deck_a']}").status_code == 404

    remaining_deck_ids = {
        deck["id"]
        for deck in flashcard_env["database"].tables["flashcard_decks"]
    }
    remaining_card_ids = {
        card["id"]
        for card in flashcard_env["database"].tables["flashcards"]
    }
    assert ids["deck_a"] in remaining_deck_ids
    assert ids["card_a1"] in remaining_card_ids
    assert ids["card_a2"] in remaining_card_ids

    authenticate(USER_A)
    assert client.delete(f"/flashcards/{ids['deck_a']}").status_code == 200
    assert client.delete(f"/flashcards/{ids['deck_a']}").status_code == 404

    remaining_deck_ids = {
        deck["id"]
        for deck in flashcard_env["database"].tables["flashcard_decks"]
    }
    remaining_card_ids = {
        card["id"]
        for card in flashcard_env["database"].tables["flashcards"]
    }
    assert ids["deck_a"] not in remaining_deck_ids
    assert ids["card_a1"] not in remaining_card_ids
    assert ids["card_a2"] not in remaining_card_ids
    assert ids["deck_b"] in remaining_deck_ids
    assert ids["card_b"] in remaining_card_ids


@pytest.mark.parametrize("model_id", ["llama3.1:8b", "qwen3:4b"])
def test_generate_flashcards_supports_both_models_and_persists_owner(
    flashcard_env,
    monkeypatch,
    model_id,
):
    client = flashcard_env["client"]
    authenticate = flashcard_env["authenticate"]
    ids = flashcard_env["ids"]
    calls = []

    def fake_generate(chunks, count, model_id, cancel_check=None):
        calls.append(
            {
                "chunks": chunks,
                "count": count,
                "model_id": model_id,
            }
        )
        return {
            "cards": [
                {
                    "front": f"Question {index}",
                    "back": f"Answer {index}",
                    "explanation": f"Explanation {index}",
                    "evidence": f"Evidence {index}",
                    "source_chunk_index": 0,
                    "position": index,
                }
                for index in range(count)
            ],
            "model": model_id,
        }

    monkeypatch.setattr(
        flashcards_api,
        "generate_flashcards",
        fake_generate,
    )

    authenticate(USER_A)
    response = client.post(
        "/flashcards/generate",
        json={
            "document_id": ids["doc_a"],
            "count": 2,
            "model_id": model_id,
        },
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["success"] is True
    assert payload["deck"]["user_id"] == USER_A
    assert payload["deck"]["document_id"] == ids["doc_a"]
    assert payload["deck"]["model_id"] == model_id
    assert len(payload["cards"]) == 2

    assert len(calls) == 1
    assert calls[0]["count"] == 2
    assert calls[0]["model_id"] == model_id
    assert calls[0]["chunks"][0]["content"] == (
        "User A source content for generation."
    )

    stored_deck = next(
        deck
        for deck in flashcard_env["database"].tables["flashcard_decks"]
        if deck["id"] == payload["deck"]["id"]
    )
    assert stored_deck["user_id"] == USER_A

    stored_cards = [
        card
        for card in flashcard_env["database"].tables["flashcards"]
        if card["deck_id"] == payload["deck"]["id"]
    ]
    assert len(stored_cards) == 2
    assert all(card["user_id"] == USER_A for card in stored_cards)
    assert all(card["review_status"] == "new" for card in stored_cards)


def test_generate_requires_owned_processed_document_and_valid_model(
    flashcard_env,
    monkeypatch,
):
    client = flashcard_env["client"]
    authenticate = flashcard_env["authenticate"]
    ids = flashcard_env["ids"]
    calls = []

    def fake_generate(chunks, count, model_id, cancel_check=None):
        calls.append(model_id)
        return {"cards": []}

    monkeypatch.setattr(
        flashcards_api,
        "generate_flashcards",
        fake_generate,
    )

    authenticate(USER_A)

    response = client.post(
        "/flashcards/generate",
        json={"document_id": ids["doc_b"], "count": 1},
    )
    assert response.status_code == 404

    response = client.post(
        "/flashcards/generate",
        json={"document_id": ids["doc_a_unprocessed"], "count": 1},
    )
    assert response.status_code == 400

    response = client.post(
        "/flashcards/generate",
        json={
            "document_id": ids["doc_a"],
            "count": 1,
            "model_id": "gpt-4o",
        },
    )
    assert response.status_code == 400

    assert calls == []


def test_generate_uses_user_default_model_when_omitted(
    flashcard_env,
    monkeypatch,
):
    client = flashcard_env["client"]
    authenticate = flashcard_env["authenticate"]
    ids = flashcard_env["ids"]
    seen = []

    monkeypatch.setattr(
        flashcards_api,
        "get_user_default_model",
        lambda user_id: "qwen3:4b",
    )

    def fake_generate(chunks, count, model_id, cancel_check=None):
        seen.append(model_id)
        return {
            "cards": [
                {
                    "front": "Q",
                    "back": "A",
                    "explanation": "E",
                    "evidence": "V",
                    "source_chunk_index": 0,
                }
            ]
        }

    monkeypatch.setattr(
        flashcards_api,
        "generate_flashcards",
        fake_generate,
    )

    authenticate(USER_A)
    response = client.post(
        "/flashcards/generate",
        json={"document_id": ids["doc_a"], "count": 1},
    )
    assert response.status_code == 200
    assert seen == ["qwen3:4b"]
    assert response.json()["deck"]["model_id"] == "qwen3:4b"
