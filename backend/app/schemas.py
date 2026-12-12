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


class ExclusionReason(BaseModel):
    """Details explaining why an expense record was excluded during cleaning."""

    index: int
    id: int | str | None = None
    reason: str


class DataQualitySummary(BaseModel):
    """Summary of records inspected, validated, and excluded by the cleaning layer."""

    total_records: int
    valid_records: int
    invalid_records: int
    duplicate_records: int
    excluded_records: int
    exclusion_reasons: list[ExclusionReason]


class CategoryShare(BaseModel):
    """Category-level spending breakdown and trend metrics."""

    category: str
    total: Decimal
    percentage: float
    transaction_count: int
    average_amount: Decimal
    highest_amount: Decimal
    trend: str


class AnomalyItem(BaseModel):
    """Statistical anomaly flagged above mean + 1.5 * pstdev."""

    id: int | str
    title: str
    amount: Decimal
    category: str
    expense_date: date
    threshold: Decimal
    explanation: str


class ExpenseHighlight(BaseModel):
    """Compact representation of a notable expense transaction."""

    id: int | str
    title: str
    amount: Decimal
    category: str
    expense_date: date


class HighestExpenses(BaseModel):
    """Highest individual expenses across time windows and categories."""

    today: ExpenseHighlight | None = None
    this_week: ExpenseHighlight | None = None
    this_month: ExpenseHighlight | None = None
    overall: ExpenseHighlight | None = None
    by_category: list[ExpenseHighlight]


class DailyBucket(BaseModel):
    """Aggregated spending for a single calendar date."""

    date: date
    total: Decimal
    count: int


class DailyAnalysis(BaseModel):
    """Daily expense metrics and today's actual spending highlights."""

    daily_totals: list[DailyBucket]
    average_daily_spending: Decimal
    highest_spending_day: DailyBucket | None = None
    lowest_spending_active_day: DailyBucket | None = None
    active_days_count: int
    daily_trend: str
    highest_expense_today: ExpenseHighlight | None = None
    highest_category_today: str | None = None


class WeeklyBucket(BaseModel):
    """Aggregated spending for a single ISO calendar week."""

    week: str
    week_start: date
    week_end: date
    total: Decimal
    count: int
    change_pct: float | None = None
    top_category: str | None = None
    categories: dict[str, Decimal]


class WeeklyAnalysis(BaseModel):
    """Weekly spending metrics and week-over-week comparisons."""

    weekly_totals: list[WeeklyBucket]
    average_weekly_spending: Decimal
    highest_spending_week: WeeklyBucket | None = None
    lowest_spending_week: WeeklyBucket | None = None
    current_week_total: Decimal
    previous_week_total: Decimal
    week_over_week_diff: Decimal
    week_over_week_pct: float | None = None
    week_over_week_direction: str


class MonthlyBucket(BaseModel):
    """Aggregated spending for a single calendar month."""

    month: str
    total: Decimal
    count: int
    top_category: str | None = None
    categories: dict[str, Decimal]


class MonthlyAnalysis(BaseModel):
    """Monthly spending metrics and month-over-month comparisons."""

    monthly_totals: list[MonthlyBucket]
    average_monthly_spending: Decimal
    highest_spending_month: MonthlyBucket | None = None
    lowest_spending_month: MonthlyBucket | None = None
    monthly_trend: str
    current_month_total: Decimal
    previous_month_total: Decimal
    month_over_month_diff: Decimal
    month_over_month_pct: float | None = None


class CategoryForecast(BaseModel):
    """Estimated 30-day and daily spending forecast for a single category."""

    category: str
    projected_30_day: Decimal
    projected_daily: Decimal


class ForecastResult(BaseModel):
    """Explainable statistical expense forecast and metadata."""

    daily_forecast: Decimal
    next_7_day_forecast: Decimal
    projected_30_day: Decimal
    next_month_forecast: Decimal
    next_3_months_forecast: Decimal | None = None
    category_forecasts: list[CategoryForecast]
    trend_direction: str
    sufficient_data: bool
    forecast_period_days: int
    status_message: str
    method: str
    assumptions: str


class FinancialSummary(BaseModel):
    """Core financial KPIs and month-over-month summary."""

    currency: str
    total_expenses: Decimal
    transaction_count: int
    daily_average: Decimal
    weekly_average: Decimal
    monthly_average: Decimal
    highest_individual_expense: Decimal
    lowest_individual_expense: Decimal
    average_transaction_amount: Decimal
    current_month_total: Decimal
    previous_month_total: Decimal
    month_over_month_diff: Decimal
    month_over_month_pct: float | None = None
    highest_category_overall: str | None = None
    lowest_category_overall: str | None = None
    highest_category_today: str | None = None
    highest_category_this_month: str | None = None


class AnalyticsResponse(BaseModel):
    """Complete analytics payload returned by GET /api/analytics."""

    daily_average: Decimal
    projected_30_day: Decimal
    category_shares: list[CategoryShare]
    anomalies: list[AnomalyItem]
    data_quality: DataQualitySummary
    summary: FinancialSummary
    daily_analysis: DailyAnalysis
    weekly_analysis: WeeklyAnalysis
    monthly_analysis: MonthlyAnalysis
    highest_expenses: HighestExpenses
    forecast: ForecastResult
    insights: list[str]
