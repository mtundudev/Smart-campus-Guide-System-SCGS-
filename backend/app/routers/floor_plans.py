from fastapi import APIRouter, Depends, File, UploadFile, status
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.schemas.floor_plan import (
    FloorPlanResponse,
    NavigationEdgeCreate,
    NavigationEdgeResponse,
    NavigationEdgeUpdate,
    NavigationNodeCreate,
    NavigationNodeResponse,
    NavigationNodeUpdate,
)
from app.services.floor_plans import (
    create_edge,
    create_floor_plan,
    create_node,
    delete_edge,
    delete_floor_plan,
    delete_node,
    floor_plan_media_type,
    get_floor_plan_or_404,
    list_edges,
    list_floor_plans,
    list_nodes,
    update_edge,
    update_node,
)

router = APIRouter(
    prefix="/api/v1/campuses/{campus_id}/buildings/{building_id}/floors/{floor_id}",
    tags=["Floor Plans v1"],
)
edges_router = APIRouter(prefix="/api/v1/campuses/{campus_id}/navigation/edges", tags=["Navigation Graph v1"])


# --- Floor plans ------------------------------------------------------------


@router.post("/floor-plans", response_model=FloorPlanResponse, status_code=status.HTTP_201_CREATED)
def upload_plan(campus_id: int, building_id: int, floor_id: int, file: UploadFile = File(...), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return create_floor_plan(db, current_user, campus_id, building_id, floor_id, file)


@router.get("/floor-plans", response_model=list[FloorPlanResponse])
def list_plans(campus_id: int, building_id: int, floor_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return list_floor_plans(db, current_user, campus_id, building_id, floor_id)


@router.get("/floor-plans/{plan_id}/image")
def plan_image(campus_id: int, building_id: int, floor_id: int, plan_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    plan = get_floor_plan_or_404(db, campus_id, building_id, floor_id, plan_id, current_user, manage=False)
    return FileResponse(plan.file_path, media_type=floor_plan_media_type(plan))


@router.delete("/floor-plans/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_plan(campus_id: int, building_id: int, floor_id: int, plan_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    delete_floor_plan(db, current_user, campus_id, building_id, floor_id, plan_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Navigation nodes --------------------------------------------------------


@router.post("/nodes", response_model=NavigationNodeResponse, status_code=status.HTTP_201_CREATED)
def create_n(campus_id: int, building_id: int, floor_id: int, data: NavigationNodeCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return create_node(db, current_user, campus_id, building_id, floor_id, data)


@router.get("/nodes", response_model=list[NavigationNodeResponse])
def list_n(campus_id: int, building_id: int, floor_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return list_nodes(db, current_user, campus_id, building_id, floor_id)


@router.put("/nodes/{node_id}", response_model=NavigationNodeResponse)
def update_n(campus_id: int, building_id: int, floor_id: int, node_id: int, data: NavigationNodeUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return update_node(db, current_user, campus_id, building_id, floor_id, node_id, data)


@router.delete("/nodes/{node_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_n(campus_id: int, building_id: int, floor_id: int, node_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    delete_node(db, current_user, campus_id, building_id, floor_id, node_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Navigation edges --------------------------------------------------------


@edges_router.post("", response_model=NavigationEdgeResponse, status_code=status.HTTP_201_CREATED)
def create_e(campus_id: int, data: NavigationEdgeCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return create_edge(db, current_user, campus_id, data)


@edges_router.get("", response_model=list[NavigationEdgeResponse])
def list_e(campus_id: int, floor_id: int | None = None, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return list_edges(db, current_user, campus_id, floor_id)


@edges_router.put("/{edge_id}", response_model=NavigationEdgeResponse)
def update_e(campus_id: int, edge_id: int, data: NavigationEdgeUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return update_edge(db, current_user, campus_id, edge_id, data)


@edges_router.delete("/{edge_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_e(campus_id: int, edge_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    delete_edge(db, current_user, campus_id, edge_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
