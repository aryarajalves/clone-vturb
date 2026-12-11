from typing import Optional
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field

class LoginRequest(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    email: str
    name: Optional[str] = None
    phone: Optional[str] = None
    role: str = "user"
    is_super_admin: bool
    created_at: Optional[datetime] = None

class CreateUserRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    email: str = Field(..., min_length=3, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=50)
    password: str = Field(..., max_length=128)
    role: str = Field(default="user", max_length=50)

class PaginatedUsersResponse(BaseModel):
    items: list[UserResponse]
    total: int
    selectable_total: int = 0
    page: int
    limit: int
    total_pages: int

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class CreateInviteRequest(BaseModel):
    role: str  # "admin" ou "user"
    duration_hours: int = 24

class InviteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    token: str
    role: str
    expires_at: datetime
    is_used: bool
    used_by_email: Optional[str] = None
    created_at: Optional[datetime] = None
    invite_url: Optional[str] = None

class PaginatedInvitesResponse(BaseModel):
    items: list[InviteResponse]
    total: int
    page: int
    limit: int
    total_pages: int

class InviteValidateResponse(BaseModel):
    valid: bool
    role: str
    expires_at: datetime

class RegisterInviteRequest(BaseModel):
    token: str
    email: str
    password: str
    code: str
    name: Optional[str] = None

class SendVerificationCodeRequest(BaseModel):
    token: str
    email: str
    name: Optional[str] = None

class SendVerificationCodeResponse(BaseModel):
    success: bool
    message: str

class BulkDeleteRequest(BaseModel):
    ids: list[str] = Field(default_factory=list)
    select_all: bool = False
    excluded_ids: list[str] = Field(default_factory=list)
    role: Optional[str] = Field(default=None, max_length=50)

class BulkDeleteResponse(BaseModel):
    deleted_count: int
    deleted_ids: list[str]

class UpdateUserRequest(BaseModel):
    name: Optional[str] = Field(default=None, max_length=255)
    email: Optional[str] = Field(default=None, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=50)
    role: Optional[str] = Field(default=None, max_length=50)  # "admin" ou "user"
    password: Optional[str] = Field(default=None, max_length=128)

class ResetPasswordTriggerResponse(BaseModel):
    success: bool
    message: str
    token: str
    reset_url: str

class ValidateResetTokenResponse(BaseModel):
    valid: bool
    email: str
    name: Optional[str] = None

class ResetPasswordRequest(BaseModel):
    token: str
    password: str

