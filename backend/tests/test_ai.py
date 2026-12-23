import json
import uuid
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.core.config import settings
from app.models.building import Building
from app.models.floor import Floor
from app.models.location import Location
from app.models.room import Room
from app.models.route import Route
from app.routers.map import _location_name
from app.schemas.ai import AIChatRequest
from app.services.ai_assistant import (
    build_campus_vocabulary,
    chat_with_assistant,
    normalize_audio_mime_type,
    transcribe_voice_query,
)


def _seed_campus(SessionLocal):
    db = SessionLocal()
    try:
        suffix = uuid.uuid4().hex[:6].upper()
        building = Building(
            building_name=f"ICT BLOCK {suffix}",
            building_code=f"ICT{suffix[:2]}",
            description="Main computing and networking block",
        )
        db.add(building)
        db.flush()

        floor = Floor(building_id=building.id, floor_number=0, floor_name="GROUND")
        db.add(floor)
        db.flush()

        lab = Room(
            floor_id=floor.id,
            room_name=f"COMPUTER LAB {suffix}",
            room_number=101,
            room_type="LAB",
            capacity=40,
        )
        lib = Room(
            floor_id=floor.id,
            room_name=f"LIBRARY {suffix}",
            room_number=102,
            room_type="LIBRARY",
            capacity=120,
        )
        db.add_all([lab, lib])
        db.flush()

        loc_lab = Location(room_id=lab.id, latitude=-8.9408, longitude=33.4182, is_accessible=True, indoor=True)
        loc_lib = Location(room_id=lib.id, latitude=-8.9420, longitude=33.4176, is_accessible=True, indoor=True)
        db.add_all([loc_lab, loc_lib])
        db.flush()

        route = Route(
            start_location_id=loc_lib.id,
            end_location_id=loc_lab.id,
            distance=150.0,
            estimated_time=110,
        )
        db.add(route)
        db.commit()
        return {
            "building_code": building.building_code,
            "lab_name": lab.room_name,
            "lab_id": loc_lab.id,
            "lib_id": loc_lib.id,
        }
    finally:
        db.close()


class _FakeInteractions:
    def __init__(self, responses):
        self._responses = list(responses)
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return self._responses.pop(0)


class _FakeGenAIClient:
    def __init__(self, responses):
        self.interactions = _FakeInteractions(responses)


def test_ai_status_endpoint(client):
    c, _ = client
    res = c.get("/AI/status")
    assert res.status_code == 200
    body = res.json()
    assert "configured" in body
    assert body["model"] == settings.GEMINI_MODEL
    assert body["transcribe_model"] == settings.GEMINI_TRANSCRIBE_MODEL


def test_ai_chat_returns_503_when_key_missing(client, monkeypatch):
    c, _ = client
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    res = c.post("/AI/chat", json={"message": "Library iko wapi?"})
    assert res.status_code == 503
    assert "GEMINI_API_KEY" in res.json()["detail"]


def test_ai_chat_executes_search_and_route_tools(client):
    _, SessionLocal = client
    seeded = _seed_campus(SessionLocal)

    fake_client = _FakeGenAIClient(
        [
            SimpleNamespace(
                id="int_1",
                steps=[
                    SimpleNamespace(
                        type="function_call",
                        id="fc_search",
                        name="search_campus_locations",
                        arguments={"query": "LAB", "is_accessible": True},
                    ),
                    SimpleNamespace(
                        type="function_call",
                        id="fc_route",
                        name="calculate_walking_route",
                        arguments={
                            "start_location_id": seeded["lib_id"],
                            "end_location_id": seeded["lab_id"],
                        },
                    ),
                ],
                output_text=None,
            ),
            SimpleNamespace(
                id="int_2",
                steps=[SimpleNamespace(type="model_output")],
                output_text="Maabara ya kompyuta iko mita 150 kutoka Maktaba (takribani dakika 2).",
            ),
        ]
    )

    db = SessionLocal()
    try:
        req = AIChatRequest(
            message="Nipe njia kwenda maabara ya kompyuta",
            previous_interaction_id="int_prev",
            latitude=-8.9420,
            longitude=33.4176,
        )
        res = chat_with_assistant(req, db, client=fake_client)
    finally:
        db.close()

    assert res.interaction_id == "int_2"
    assert "mita 150" in res.reply
    assert res.tools_used == ["search_campus_locations", "calculate_walking_route"]
    assert res.route is not None
    assert res.route.total_distance == 150.0
    assert len(res.suggested_locations) >= 1

    # Verify interaction-scoped fields are re-sent on every turn
    assert len(fake_client.interactions.calls) == 2
    assert fake_client.interactions.calls[0]["previous_interaction_id"] == "int_prev"
    assert fake_client.interactions.calls[1]["previous_interaction_id"] == "int_1"
    assert fake_client.interactions.calls[1]["tools"]
    assert fake_client.interactions.calls[1]["system_instruction"]

    # Verify function_result payload matches Interactions API schema
    second_input = fake_client.interactions.calls[1]["input"]
    assert len(second_input) == 2
    assert second_input[0]["type"] == "function_result"
    assert second_input[0]["call_id"] == "fc_search"
    parsed_search = json.loads(second_input[0]["result"][0]["text"])
    assert parsed_search["count"] == 1


def test_ai_transcribe_with_campus_vocabulary(client):
    _, SessionLocal = client
    seeded = _seed_campus(SessionLocal)

    fake_client = _FakeGenAIClient(
        [SimpleNamespace(id="int_tr_1", output_text="Nipe njia kwenda Computer Lab")]
    )

    db = SessionLocal()
    try:
        vocab = build_campus_vocabulary(db)
        assert seeded["building_code"] in vocab
        assert seeded["lab_name"] in vocab

        res = transcribe_voice_query(
            b"fake-webm-bytes",
            "audio/webm;codecs=opus",
            db,
            client=fake_client,
        )
    finally:
        db.close()

    assert res.text == "Nipe njia kwenda Computer Lab"
    assert res.vocabulary_count == len(vocab)
    call_kwargs = fake_client.interactions.calls[0]
    assert call_kwargs["model"] == settings.GEMINI_TRANSCRIBE_MODEL
    assert call_kwargs["input"][0]["mime_type"] == "audio/webm"
    assert call_kwargs["generation_config"]["transcription_config"]["mode"] == "smart"


def test_transcribe_rejects_unsupported_mime_and_normalizes():
    assert normalize_audio_mime_type("audio/webm;codecs=opus") == "audio/webm"
    with pytest.raises(HTTPException) as exc:
        transcribe_voice_query(b"123", "application/pdf", None, client=_FakeGenAIClient([]))
    assert exc.value.status_code == 400


def test_location_name_handles_null_building_name():
    building = SimpleNamespace(building_name=None)
    floor = SimpleNamespace(building=building)
    room = SimpleNamespace(room_name="LAB 1", floor=floor)
    loc = SimpleNamespace(id=7, room=room)
    assert _location_name(loc) == "LAB 1"
