from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import client_ip, rate_limiter
from app.core.security import get_current_user
from app.models.user import User
from app.schemas.indoor import (
    IndoorRouteRequest,
    IndoorRouteResponse,
    QRCheckpointResponse,
    QRResolveRequest,
    QRResolveResponse,
    QRTokenResponse,
)
from app.services.indoor import (
    calculate_indoor_route,
    create_checkpoint,
    get_checkpoint,
    list_checkpoints,
    regenerate_checkpoint,
    resolve_qr,
    revoke_checkpoint,
)

qr_router = APIRouter(
    prefix="/api/v1/campuses/{campus_id}/buildings/{building_id}/floors/{floor_id}/nodes/{node_id}/qr-checkpoints",
    tags=["QR Checkpoints v1"],
)
checkpoint_router = APIRouter(
    prefix="/api/v1/campuses/{campus_id}/buildings/{building_id}/floors/{floor_id}/qr-checkpoints",
    tags=["QR Checkpoints v1"],
)
navigation_router = APIRouter(prefix="/api/v1/campuses/{campus_id}/navigation", tags=["Indoor Navigation v1"])


def _with_payload(checkpoint, raw: str) -> dict:
    data = QRCheckpointResponse.model_validate(checkpoint).model_dump()
    data["qr_payload"] = raw
    return data


@qr_router.post("", response_model=QRTokenResponse, status_code=status.HTTP_201_CREATED)
def create(campus_id: int, building_id: int, floor_id: int, node_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    checkpoint, raw = create_checkpoint(db, current_user, campus_id, building_id, floor_id, node_id)
    return _with_payload(checkpoint, raw)


@checkpoint_router.get("", response_model=list[QRCheckpointResponse])
def list_all(campus_id: int, building_id: int, floor_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return list_checkpoints(db, current_user, campus_id, building_id, floor_id)


@checkpoint_router.get("/{checkpoint_id}", response_model=QRCheckpointResponse)
def show(campus_id: int, building_id: int, floor_id: int, checkpoint_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_checkpoint(db, current_user, campus_id, building_id, floor_id, checkpoint_id)


@checkpoint_router.post("/{checkpoint_id}/regenerate", response_model=QRTokenResponse)
def regenerate(campus_id: int, building_id: int, floor_id: int, checkpoint_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    checkpoint, raw = regenerate_checkpoint(db, current_user, campus_id, building_id, floor_id, checkpoint_id)
    return _with_payload(checkpoint, raw)


@checkpoint_router.post("/{checkpoint_id}/revoke", response_model=QRCheckpointResponse)
def revoke(campus_id: int, building_id: int, floor_id: int, checkpoint_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return revoke_checkpoint(db, current_user, campus_id, building_id, floor_id, checkpoint_id)


@navigation_router.post("/qr/resolve", response_model=QRResolveResponse)
def resolve(campus_id: int, data: QRResolveRequest, request: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rate_limiter.hit(
        f"qr-resolve:{client_ip(request)}:{current_user.id}",
        limit=settings.LOGIN_RATE_LIMIT_ATTEMPTS,
        window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
    )
    checkpoint, node_ref = resolve_qr(db, current_user, campus_id, data.token)
    return {"checkpoint_id": checkpoint.id, "node": node_ref}


@navigation_router.post("/indoor-route", response_model=IndoorRouteResponse)
def route(campus_id: int, data: IndoorRouteRequest, request: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rate_limiter.hit(
        f"indoor-route:{client_ip(request)}:{current_user.id}",
        limit=settings.LOGIN_RATE_LIMIT_ATTEMPTS * 2,
        window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
    )
    return calculate_indoor_route(db, current_user, campus_id, data)
