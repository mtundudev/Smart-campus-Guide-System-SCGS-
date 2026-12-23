import base64
import json
import logging
from typing import Any, Callable, Optional

from fastapi import HTTPException, status
from sqlalchemy import String, cast, or_
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.models.building import Building
from app.models.floor import Floor
from app.models.location import Location
from app.models.room import Room
from app.routers.map import (
    _distance_meters,
    _estimate_walk_time_seconds,
    _location_name,
    _location_query,
    _navigate_from_start,
)
from app.schemas.ai import AIChatRequest, AIChatResponse, AITranscribeResponse
from app.schemas.map import MapResponse
from app.schemas.route import NavigationResponse

logger = logging.getLogger("scgs.ai")

MAX_TOOL_ROUNDS = 5
MAX_AUDIO_BYTES = 5 * 1024 * 1024
ALLOWED_AUDIO_MIME_TYPES = {
    "audio/webm",
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/ogg",
    "audio/aac",
    "audio/flac",
}

_BASE_CAMPUS_VOCAB = [
    "MUST",
    "M-SNAP",
    "Mbeya",
    "campus",
    "maabara",
    "maktaba",
    "madarasa",
    "darasa",
    "ofisi",
    "hostel",
    "cafeteria",
    "chakula",
    "ATM",
    "huduma",
    "health centre",
    "administration",
    "library",
    "ICT",
    "accessible",
    "wheelchair",
]

SYSTEM_INSTRUCTION = (
    "You are M-SNAP AI, the official Smart Campus Guide assistant for Mbeya University "
    "of Science and Technology (MUST) in Tanzania.\n"
    "- Always reply in the SAME language the user uses (Swahili if they write Swahili, "
    "English if they write English; handle mixed Swahili/English naturally).\n"
    "- Keep answers concise, warm, practical, and easy to scan on mobile.\n"
    "- ALWAYS use the provided campus tools to look up buildings, rooms, locations, "
    "nearest points, and walking routes. NEVER invent building names, room numbers, "
    "coordinates, distances, or walking times.\n"
    "- Mention indoor/outdoor and wheelchair accessibility (`is_accessible`) when helpful.\n"
    "- When a tool returns no locations or no route, clearly say so and suggest an alternative "
    "(e.g. searching a broader keyword or asking the user to share their GPS location).\n"
    "- Distances are in meters and route times are in seconds; convert times nicely to "
    "minutes/seconds when speaking to the user.\n"
    "- If the user asks for directions without providing a start point and no GPS coordinates "
    "are available in context, ask them to tap 'Tumia Location Yangu' / 'Use my location' "
    "or name their starting building."
)

CAMPUS_TOOLS: list[dict[str, Any]] = [
    {
        "type": "function",
        "name": "list_campus_buildings",
        "description": "Lists all buildings registered in the MUST campus database.",
        "parameters": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "type": "function",
        "name": "search_campus_locations",
        "description": (
            "Search campus rooms/locations by building name, building code, floor name, "
            "room name, room type, or room number. Supports indoor and accessibility filters."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Search keyword (e.g. 'library', 'ICT', 'lab', 'Block A', '101'). Optional.",
                },
                "indoor": {
                    "type": "boolean",
                    "description": "Filter by indoor (true) or outdoor (false) locations.",
                },
                "is_accessible": {
                    "type": "boolean",
                    "description": "Filter by wheelchair-accessible locations.",
                },
                "limit": {
                    "type": "integer",
                    "description": "Maximum number of results to return (1-20, default 10).",
                },
            },
        },
    },
    {
        "type": "function",
        "name": "find_nearest_location",
        "description": (
            "Find the nearest campus location to the given GPS coordinates (or the user's "
            "browser GPS coordinates from context if omitted)."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "latitude": {"type": "number", "description": "Optional latitude override."},
                "longitude": {"type": "number", "description": "Optional longitude override."},
                "indoor": {"type": "boolean", "description": "Optional indoor filter."},
                "is_accessible": {"type": "boolean", "description": "Optional accessibility filter."},
            },
        },
    },
    {
        "type": "function",
        "name": "calculate_walking_route",
        "description": (
            "Calculate the shortest walking route to a destination location ID using the "
            "campus route graph. Uses start_location_id if provided, otherwise uses "
            "latitude/longitude or the user's browser GPS coordinates from context."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "end_location_id": {
                    "type": "integer",
                    "description": "Destination Location ID (obtained from search_campus_locations or context).",
                },
                "start_location_id": {
                    "type": "integer",
                    "description": "Optional starting Location ID.",
                },
                "latitude": {"type": "number", "description": "Optional starting latitude."},
                "longitude": {"type": "number", "description": "Optional starting longitude."},
            },
            "required": ["end_location_id"],
        },
    },
]


def is_ai_configured() -> bool:
    return bool(settings.GEMINI_API_KEY and settings.GEMINI_API_KEY.strip())


def build_genai_client(api_version: Optional[str] = None):
    if not is_ai_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI assistant is not configured; set GEMINI_API_KEY in backend/.env",
        )
    try:
        from google import genai
    except ImportError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="google-genai SDK is not installed on the server",
        ) from exc

    http_options: dict[str, Any] = {"timeout": settings.AI_TIMEOUT_MS}
    if api_version:
        http_options["api_version"] = api_version
    return genai.Client(api_key=settings.GEMINI_API_KEY.strip(), http_options=http_options)


def _serialize_location(loc: Location) -> dict[str, Any]:
    room = loc.room
    floor = room.floor if room else None
    building = floor.building if floor else None
    return {
        "location_id": loc.id,
        "display_name": _location_name(loc),
        "room_name": room.room_name if room else None,
        "room_number": room.room_number if room else None,
        "room_type": room.room_type if room else None,
        "capacity": room.capacity if room else None,
        "floor_name": floor.floor_name if floor else None,
        "building_name": building.building_name if building else None,
        "building_code": building.building_code if building else None,
        "description": building.description if building else None,
        "latitude": loc.latitude,
        "longitude": loc.longitude,
        "indoor": loc.indoor,
        "is_accessible": loc.is_accessible,
    }


def _load_location(db: Session, location_id: int) -> Optional[Location]:
    return (
        db.query(Location)
        .options(selectinload(Location.room).selectinload(Room.floor).selectinload(Floor.building))
        .filter(Location.id == location_id)
        .first()
    )


def _build_prompt_with_context(req: AIChatRequest, db: Session) -> str:
    context_parts: list[str] = []
    if req.latitude is not None and req.longitude is not None:
        context_parts.append(f"user_gps=({req.latitude:.6f}, {req.longitude:.6f})")
    else:
        context_parts.append("user_gps=unavailable")

    if req.selected_location_id is not None:
        loc = _load_location(db, req.selected_location_id)
        if loc:
            context_parts.append(f"selected_location_id={loc.id} ({_location_name(loc)})")

    if not context_parts:
        return req.message
    return f"[Context: {'; '.join(context_parts)}]\n{req.message}"


def _make_tool_handlers(
    db: Session,
    req: AIChatRequest,
    collected_locations: dict[int, Location],
    route_holder: dict[str, Optional[NavigationResponse]],
) -> dict[str, Callable[..., dict[str, Any]]]:
    def list_campus_buildings() -> dict[str, Any]:
        buildings = db.query(Building).options(selectinload(Building.floor)).order_by(Building.id).limit(100).all()
        return {
            "count": len(buildings),
            "buildings": [
                {
                    "id": b.id,
                    "building_name": b.building_name,
                    "building_code": b.building_code,
                    "description": b.description,
                    "floor_count": len(b.floor or []),
                }
                for b in buildings
            ],
        }

    def search_campus_locations(
        query: Optional[str] = None,
        indoor: Optional[bool] = None,
        is_accessible: Optional[bool] = None,
        limit: int = 10,
    ) -> dict[str, Any]:
        clamped_limit = max(1, min(int(limit or 10), 20))
        q_obj = _location_query(db)
        if query and str(query).strip():
            term = f"%{str(query).strip()}%"
            q_obj = q_obj.filter(
                or_(
                    Building.building_name.ilike(term),
                    Building.building_code.ilike(term),
                    Floor.floor_name.ilike(term),
                    Room.room_name.ilike(term),
                    Room.room_type.ilike(term),
                    cast(Room.room_number, String).ilike(term),
                )
            )
        if indoor is not None:
            q_obj = q_obj.filter(Location.indoor == bool(indoor))
        if is_accessible is not None:
            q_obj = q_obj.filter(Location.is_accessible == bool(is_accessible))

        rows = q_obj.order_by(Location.id).limit(clamped_limit).all()
        for loc in rows:
            collected_locations[loc.id] = loc
        return {
            "count": len(rows),
            "locations": [_serialize_location(loc) for loc in rows],
        }

    def find_nearest_location(
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
        indoor: Optional[bool] = None,
        is_accessible: Optional[bool] = None,
    ) -> dict[str, Any]:
        lat = latitude if latitude is not None else req.latitude
        lon = longitude if longitude is not None else req.longitude
        if lat is None or lon is None:
            return {"error": "No GPS coordinates available. Ask the user to enable location access."}

        q_obj = _location_query(db)
        if indoor is not None:
            q_obj = q_obj.filter(Location.indoor == bool(indoor))
        if is_accessible is not None:
            q_obj = q_obj.filter(Location.is_accessible == bool(is_accessible))
        rows = q_obj.all()
        if not rows:
            return {"error": "No matching campus locations are registered in the database."}

        nearest = min(rows, key=lambda loc: _distance_meters(lat, lon, loc.latitude, loc.longitude))
        dist = _distance_meters(lat, lon, nearest.latitude, nearest.longitude)
        collected_locations[nearest.id] = nearest
        return {
            "location": _serialize_location(nearest),
            "distance_meters": round(dist, 1),
            "estimated_walk_time_seconds": _estimate_walk_time_seconds(dist),
        }

    def calculate_walking_route(
        end_location_id: int,
        start_location_id: Optional[int] = None,
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
    ) -> dict[str, Any]:
        end = _load_location(db, int(end_location_id))
        if not end:
            return {"error": f"Destination location {end_location_id} was not found."}
        collected_locations[end.id] = end

        start: Optional[Location] = None
        if start_location_id is not None:
            start = _load_location(db, int(start_location_id))
            if not start:
                return {"error": f"Start location {start_location_id} was not found."}
        else:
            lat = latitude if latitude is not None else req.latitude
            lon = longitude if longitude is not None else req.longitude
            if lat is None or lon is None:
                return {
                    "error": (
                        "No starting location or GPS coordinates provided. Ask the user "
                        "to enable 'Tumia Location Yangu' / 'Use my location' or specify where they are."
                    )
                }
            all_locs = _location_query(db).all()
            if not all_locs:
                return {"error": "No campus locations are registered yet."}
            start = min(all_locs, key=lambda loc: _distance_meters(lat, lon, loc.latitude, loc.longitude))

        collected_locations[start.id] = start
        try:
            nav = _navigate_from_start(start, end, db)
        except HTTPException as exc:
            return {"error": str(exc.detail)}

        route_holder["route"] = nav
        return nav.model_dump()

    return {
        "list_campus_buildings": list_campus_buildings,
        "search_campus_locations": search_campus_locations,
        "find_nearest_location": find_nearest_location,
        "calculate_walking_route": calculate_walking_route,
    }


def chat_with_assistant(req: AIChatRequest, db: Session, client: Any = None) -> AIChatResponse:
    ai_client = client if client is not None else build_genai_client()

    collected_locations: dict[int, Location] = {}
    route_holder: dict[str, Optional[NavigationResponse]] = {"route": None}
    tools_used: list[str] = []
    handlers = _make_tool_handlers(db, req, collected_locations, route_holder)

    current_input: Any = _build_prompt_with_context(req, db)
    previous_id: Optional[str] = req.previous_interaction_id
    interaction = None

    try:
        for _ in range(MAX_TOOL_ROUNDS):
            kwargs: dict[str, Any] = {
                "model": settings.GEMINI_MODEL,
                "input": current_input,
                "system_instruction": SYSTEM_INSTRUCTION,
                "tools": CAMPUS_TOOLS,
            }
            if previous_id:
                kwargs["previous_interaction_id"] = previous_id

            interaction = ai_client.interactions.create(**kwargs)

            function_results: list[dict[str, Any]] = []
            for step in getattr(interaction, "steps", None) or []:
                if getattr(step, "type", None) != "function_call":
                    continue
                name = getattr(step, "name", "")
                call_id = getattr(step, "id", "")
                raw_args = getattr(step, "arguments", None) or {}
                tools_used.append(name)

                handler = handlers.get(name)
                if not handler:
                    result_payload: dict[str, Any] = {"error": f"Unknown tool: {name}"}
                else:
                    try:
                        result_payload = handler(**raw_args)
                    except TypeError as exc:
                        result_payload = {"error": f"Invalid arguments for {name}: {exc}"}
                    except Exception:
                        logger.exception("Error executing AI tool %s", name)
                        result_payload = {"error": f"Tool {name} failed unexpectedly"}

                function_results.append(
                    {
                        "type": "function_result",
                        "name": name,
                        "call_id": call_id,
                        "result": [{"type": "text", "text": json.dumps(result_payload)}],
                    }
                )

            if not function_results:
                break

            current_input = function_results
            previous_id = getattr(interaction, "id", None)
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Gemini Interactions API error")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI service temporarily unavailable; please try again.",
        ) from exc

    reply = (getattr(interaction, "output_text", None) or "").strip()
    if not reply:
        reply = "Samahani, sikuweza kutengeneza jibu kwa sasa. Tafadhali jaribu kuuliza tena."

    suggested = [MapResponse.model_validate(loc) for loc in list(collected_locations.values())[:8]]
    return AIChatResponse(
        reply=reply,
        interaction_id=getattr(interaction, "id", None),
        model=settings.GEMINI_MODEL,
        suggested_locations=suggested,
        route=route_holder["route"],
        tools_used=tools_used,
    )


def build_campus_vocabulary(db: Session, max_terms: int = 1000) -> list[str]:
    terms: list[str] = []
    seen: set[str] = set()

    def _add(value: Optional[str]) -> None:
        if not value:
            return
        cleaned = str(value).strip()
        if not cleaned or len(cleaned) > 80:
            return
        key = cleaned.lower()
        if key in seen or len(terms) >= max_terms:
            return
        seen.add(key)
        terms.append(cleaned)

    for base in _BASE_CAMPUS_VOCAB:
        _add(base)

    for b in db.query(Building).order_by(Building.id).limit(200).all():
        _add(b.building_name)
        _add(b.building_code)

    for r in db.query(Room).order_by(Room.id).limit(500).all():
        _add(r.room_name)
        _add(r.room_type)

    return terms


def normalize_audio_mime_type(raw_mime: Optional[str]) -> str:
    if not raw_mime:
        return ""
    return raw_mime.split(";", 1)[0].strip().lower()


def transcribe_voice_query(
    audio_bytes: bytes,
    mime_type: str,
    db: Session,
    client: Any = None,
) -> AITranscribeResponse:
    base_mime = normalize_audio_mime_type(mime_type)
    if base_mime not in ALLOWED_AUDIO_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported audio format '{base_mime or 'unknown'}'. Use WebM, MP4, MP3, WAV, OGG, AAC, or FLAC.",
        )
    if not audio_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Audio file is empty.")
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Audio clip exceeds 5 MB limit.",
        )

    ai_client = client if client is not None else build_genai_client(api_version="v1beta")
    vocab = build_campus_vocabulary(db)
    audio_b64 = base64.b64encode(audio_bytes).decode("utf-8")

    try:
        interaction = ai_client.interactions.create(
            model=settings.GEMINI_TRANSCRIBE_MODEL,
            input=[{"type": "audio", "data": audio_b64, "mime_type": base_mime}],
            generation_config={
                "transcription_config": {
                    "mode": "smart",
                    "custom_vocabulary": vocab,
                }
            },
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Gemini Transcribe API error")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Voice transcription service temporarily unavailable.",
        ) from exc

    text = (getattr(interaction, "output_text", None) or "").strip()
    return AITranscribeResponse(
        text=text,
        model=settings.GEMINI_TRANSCRIBE_MODEL,
        vocabulary_count=len(vocab),
    )
