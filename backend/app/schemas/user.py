from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.user import RoleEnum


class UserBase(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    role: RoleEnum = RoleEnum.student


class UserRegister(UserBase):
    # Public self-registration must never create privileged accounts.
    role: Literal[RoleEnum.student, RoleEnum.visitor] = RoleEnum.student


class UserResponse(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    role: RoleEnum
    is_active: bool
    is_super_admin: bool = False
    email_verified_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    profile_picture: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    email: Optional[EmailStr] = None


class PasswordUpdate(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=72)


class ProfilePictureResponse(BaseModel):
    message: str
    path: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "Bearer"
