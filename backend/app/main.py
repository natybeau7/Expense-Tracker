from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import date, timedelta
from decimal import Decimal
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .analytics import compute_insights
from .auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from .database import Base, engine, get_db
from .models import Expense, User
from .schemas import (
    AnalyticsResponse,
    CategoryTotal,
    ExpenseCreate,
    ExpenseResponse,
    ExpenseSummary,
    ExpenseUpdate,
    TokenResponse,
    UserLogin,
    UserRegister,
    UserResponse,
)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Create database tables on application startup."""
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="Expense Tracker API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _get_user_expense(db: Session, expense_id: int, user_id: int) -> Expense:
    """Fetch an expense belonging to the given user or raise 404."""
    db_expense = (
        db.query(Expense)
        .filter(Expense.id == expense_id, Expense.user_id == user_id)
        .first()
    )
    if db_expense is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Expense not found",
        )
    return db_expense


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Return service health status."""
    return {"status": "ok"}


@app.post(
    "/api/auth/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(
    payload: UserRegister,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Register a new user and return an access token."""
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )

    user = User(
        email=payload.email,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        ) from exc
    db.refresh(user)

    token = create_access_token(user.id)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@app.post("/api/auth/login", response_model=TokenResponse)
def login(
    payload: UserLogin,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Authenticate a user by email and password and return an access token."""
    user = db.query(User).filter(User.email == payload.email).first()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(user.id)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@app.get("/api/auth/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)) -> User:
    """Return the currently authenticated user's profile."""
    return current_user


@app.get("/api/expenses", response_model=list[ExpenseResponse])
def list_expenses(
    category: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[Expense]:
    """List expenses for the current user, ordered by date and ID descending."""
    query = db.query(Expense).filter(Expense.user_id == current_user.id)
    if category is not None:
        query = query.filter(Expense.category == category)
    return query.order_by(Expense.expense_date.desc(), Expense.id.desc()).all()


@app.get("/api/expenses/summary", response_model=ExpenseSummary)
def get_expense_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExpenseSummary:
    """Return overall and per-category expense totals and counts for the current user."""
    rows = (
        db.query(
            Expense.category,
            func.coalesce(func.sum(Expense.amount), 0).label("total"),
            func.count(Expense.id).label("count"),
        )
        .filter(Expense.user_id == current_user.id)
        .group_by(Expense.category)
        .order_by(Expense.category)
        .all()
    )

    by_category = [
        CategoryTotal(
            category=row.category,
            total=Decimal(str(row.total)),
            count=int(row.count),
        )
        for row in rows
    ]
    total_amount = sum((item.total for item in by_category), Decimal("0"))
    count = sum(item.count for item in by_category)

    return ExpenseSummary(
        total_amount=total_amount,
        count=count,
        by_category=by_category,
    )


@app.get("/api/analytics", response_model=AnalyticsResponse)
def get_analytics(
    period: Literal["today", "week", "month", "year", "all"] = Query(default="all"),
    currency: str = Query(default="ETB", min_length=1, max_length=10),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AnalyticsResponse:
    """Compute spending analytics for the currently authenticated user."""
    today = date.today()
    query = db.query(Expense).filter(Expense.user_id == current_user.id)

    if period == "today":
        query = query.filter(Expense.expense_date == today)
    elif period == "week":
        week_start = today - timedelta(days=today.weekday())
        query = query.filter(Expense.expense_date >= week_start, Expense.expense_date <= today)
    elif period == "month":
        month_start = today.replace(day=1)
        query = query.filter(Expense.expense_date >= month_start, Expense.expense_date <= today)
    elif period == "year":
        year_start = today.replace(month=1, day=1)
        query = query.filter(Expense.expense_date >= year_start, Expense.expense_date <= today)

    expenses = query.order_by(Expense.expense_date.asc(), Expense.id.asc()).all()
    insights = compute_insights(expenses, reference_date=today, currency=currency.upper())
    return AnalyticsResponse(**insights)


@app.post(
    "/api/expenses",
    response_model=ExpenseResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_expense(
    expense: ExpenseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Expense:
    """Create and persist a new expense owned by the current user."""
    db_expense = Expense(**expense.model_dump(), user_id=current_user.id)
    db.add(db_expense)
    db.commit()
    db.refresh(db_expense)
    return db_expense


@app.patch("/api/expenses/{expense_id}", response_model=ExpenseResponse)
def update_expense(
    expense_id: int,
    expense: ExpenseUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Expense:
    """Partially update one of the current user's expenses by ID."""
    db_expense = _get_user_expense(db, expense_id, current_user.id)

    updates = expense.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if value is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"{field} cannot be null",
            )
        setattr(db_expense, field, value)

    db.commit()
    db.refresh(db_expense)
    return db_expense


@app.delete("/api/expenses/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_expense(
    expense_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Delete one of the current user's expenses by ID."""
    db_expense = _get_user_expense(db, expense_id, current_user.id)

    db.delete(db_expense)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
