"""Smart Campus Compass v1 tenancy schemas (Phase 3)."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.tenancy import MembershipRole, MembershipStatus, UniversityStatus


class UniversityCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    short_name: str = Field(min_length=1, max_length=64)
    country: str = Field(min_length=1, max_length=128)
    region: Optional[str] = Field(default=None, max_length=128)
    website: Optional[str] = Field(default=None, max_length=255)
    status: UniversityStatus = UniversityStatus.active


class UniversityUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    short_name: Optional[str] = Field(default=None, min_length=1, max_length=64)
    country: Optional[str] = Field(default=None, min_length=1, max_length=128)
    region: Optional[str] = Field(default=None, max_length=128)
    website: Optional[str] = Field(default=None, max_length=255)
    status: Optional[UniversityStatus] = None


class UniversityResponse(BaseModel):
    id: int
    name: str
    short_name: str
    country: str
    region: Optional[str] = None
    website: Optional[str] = None
    status: UniversityStatus
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CampusCreate(BaseModel):
    university_id: int
    name: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None
    address: Optional[str] = Field(default=None, max_length=255)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class CampusUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    description: Optional[str] = None
    address: Optional[str] = Field(default=None, max_length=255)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class CampusResponse(BaseModel):
    id: int
    university_id: int
    name: str
    description: Optional[str] = None
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MembershipRequestCreate(BaseModel):
    # Self-service requests can never ask for CAMPUS_ADMIN (Spec §5: privileges
    # come from administrator-granted memberships, not self-selection).
    role: Literal[MembershipRole.student, MembershipRole.staff, MembershipRole.visitor] = MembershipRole.visitor


class MembershipCreate(BaseModel):
    """Admin-created membership for an existing user."""

    user_id: int
    role: MembershipRole
    status: MembershipStatus = MembershipStatus.approved


class MembershipUpdate(BaseModel):
    role: Optional[MembershipRole] = None
    status: Optional[MembershipStatus] = None


class MembershipResponse(BaseModel):
    id: int
    user_id: int
    campus_id: int
    role: MembershipRole
    status: MembershipStatus
    user_email: Optional[str] = None
    user_full_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CampusAdminCreate(BaseModel):
    """Super-admin creates a campus administrator account (Spec §4A)."""

    campus_id: int
    full_name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
