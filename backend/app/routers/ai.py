from fastapi import APIRouter, Depends, File, Request, UploadFile
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import client_ip, rate_limiter
from app.schemas.ai import AIChatRequest, AIChatResponse, AIStatusResponse, AITranscribeResponse
from app.services.ai_assistant import (
    MAX_AUDIO_BYTES,
    chat_with_assistant,
    is_ai_configured,
    transcribe_voice_query,
)

router = APIRouter(prefix="/AI", tags=["AI Assistant"])


@router.get("/status", response_model=AIStatusResponse)
def ai_status():
    return AIStatusResponse(
        configured=is_ai_configured(),
        model=settings.GEMINI_MODEL,
        transcribe_model=settings.GEMINI_TRANSCRIBE_MODEL,
    )


@router.post("/chat", response_model=AIChatResponse)
def ai_chat(data: AIChatRequest, request: Request, db: Session = Depends(get_db)):
    rate_limiter.hit(
        f"ai_chat:{client_ip(request)}",
        limit=settings.AI_RATE_LIMIT_ATTEMPTS,
        window_seconds=settings.AI_RATE_LIMIT_WINDOW_SECONDS,
    )
    return chat_with_assistant(data, db)


@router.post("/transcribe", response_model=AITranscribeResponse)
def ai_transcribe(
    request: Request,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    rate_limiter.hit(
        f"ai_transcribe:{client_ip(request)}",
        limit=settings.AI_RATE_LIMIT_ATTEMPTS,
        window_seconds=settings.AI_RATE_LIMIT_WINDOW_SECONDS,
    )
    audio_bytes = file.file.read(MAX_AUDIO_BYTES + 1)
    return transcribe_voice_query(audio_bytes, file.content_type or "", db)
