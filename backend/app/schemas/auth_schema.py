from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    created_at: Optional[str] = None


class TokenResponse(BaseModel):
    success: bool = True
    message: str = "Success"
    data: Optional[dict] = None


class ApiResponse(BaseModel):
    success: bool
    message: str
    data: Optional[dict] = None


class RefreshRequest(BaseModel):
    refresh_token: str
