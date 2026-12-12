import re
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _validate_and_normalize_email(value: str) -> str:
    """Trim, lowercase, and validate basic email structure."""
    normalized = value.strip().lower()
    if len(normalized) > 255 or not _EMAIL_RE.match(normalized):
        raise ValueError("Invalid email address")
    return normalized


class UserRegister(BaseModel):
    """Request schema for registering a new user account."""

    email: str
    full_name: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return _validate_and_normalize_email(value)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Full name cannot be blank")
        return stripped


class UserLogin(BaseModel):
    """Request schema for logging in with email and password."""

    email: str
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return _validate_and_normalize_email(value)


class UserResponse(BaseModel):
    """Response schema for user profile details."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    created_at: datetime


class TokenResponse(BaseModel):
    """Response schema returned on successful registration or login."""

    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class ExpenseCreate(BaseModel):
    """Request schema for creating a new expense."""

    title: str = Field(min_length=1, max_length=255)
    amount: Decimal = Field(gt=0)
    category: str = Field(min_length=1, max_length=100)
    expense_date: date


class ExpenseUpdate(BaseModel):
    """Request schema for partially updating an expense."""

    title: str | None = Field(default=None, min_length=1, max_length=255)
    amount: Decimal | None = Field(default=None, gt=0)
    category: str | None = Field(default=None, min_length=1, max_length=100)
    expense_date: date | None = None


class ExpenseResponse(BaseModel):
    """Response schema for an expense record."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    title: str
    amount: Decimal
    category: str
    expense_date: date
    created_at: datetime


class CategoryTotal(BaseModel):
    """Aggregated expense total and count for a single category."""

    category: str
    total: Decimal
    count: int


class ExpenseSummary(BaseModel):
    """Response schema for aggregated expense statistics."""

    total_amount: Decimal
    count: int
    by_category: list[CategoryTotal]
