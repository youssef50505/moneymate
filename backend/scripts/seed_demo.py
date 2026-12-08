"""Load a deterministic demo dataset.

Development helper only. Credentials come from the environment so no password
is ever stored in the repository:

    SEED_EMAIL=demo@example.com SEED_PASSWORD='...' python -m scripts.seed_demo
"""

from __future__ import annotations

import os
import random
import sys
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import delete, select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import Account, Budget, Category, Transaction, User

EXPENSE_CATEGORIES = [
    ("Food & Groceries", "#16a34a"),
    ("Transport", "#0ea5e9"),
    ("Rent", "#f59e0b"),
    ("Utilities", "#8b5cf6"),
    ("Health", "#ef4444"),
    ("Shopping", "#ec4899"),
]
INCOME_CATEGORIES = [("Salary", "#059669"), ("Freelance", "#2563eb")]

MONTHLY_BUDGETS = {
    "Food & Groceries": Decimal("4000"),
    "Transport": Decimal("1200"),
    "Rent": Decimal("7000"),
    "Utilities": Decimal("900"),
    "Shopping": Decimal("1500"),
}


def month_start(reference: datetime, months_back: int) -> datetime:
    year = reference.year
    month = reference.month - months_back
    while month <= 0:
        month += 12
        year -= 1
    return datetime(year, month, 1, tzinfo=timezone.utc)


def main() -> int:
    email = os.environ.get("SEED_EMAIL")
    password = os.environ.get("SEED_PASSWORD")
    full_name = os.environ.get("SEED_NAME", "Demo User")

    if not email or not password:
        print("SEED_EMAIL and SEED_PASSWORD must be set.", file=sys.stderr)
        return 2
    if len(password) < 8:
        print("SEED_PASSWORD must be at least 8 characters.", file=sys.stderr)
        return 2

    random.seed(20261208)
    db = SessionLocal()
    try:
        existing = db.scalar(select(User).where(User.email == email.lower()))
        if existing is not None:
            print(f"Removing the previous demo dataset for {email} ...")
            db.execute(delete(User).where(User.id == existing.id))
            db.commit()

        user = User(
            email=email.lower(),
            full_name=full_name,
            hashed_password=hash_password(password),
            currency=os.environ.get("SEED_CURRENCY", "EGP"),
            locale=os.environ.get("SEED_LOCALE", "ar"),
        )
        db.add(user)
        db.flush()

        accounts = {
            "Cash wallet": Account(
                user_id=user.id, name="Cash wallet", type="cash", currency=user.currency,
                opening_balance=Decimal("1500"),
            ),
            "CIB Bank": Account(
                user_id=user.id, name="CIB Bank", type="bank", currency=user.currency,
                opening_balance=Decimal("24000"),
            ),
            "Visa Card": Account(
                user_id=user.id, name="Visa Card", type="card", currency=user.currency,
                opening_balance=Decimal("0"),
            ),
        }
        db.add_all(accounts.values())

        categories: dict[str, Category] = {}
        for name, color in EXPENSE_CATEGORIES:
            categories[name] = Category(user_id=user.id, name=name, kind="expense", color=color)
        for name, color in INCOME_CATEGORIES:
            categories[name] = Category(user_id=user.id, name=name, kind="income", color=color)
        db.add_all(categories.values())
        db.flush()

        now = datetime.now(timezone.utc)
        transactions: list[Transaction] = []

        def add(kind: str, amount: Decimal, category: str, account: str, when: datetime, note: str):
            transactions.append(
                Transaction(
                    user_id=user.id,
                    account_id=accounts[account].id,
                    category_id=categories[category].id,
                    kind=kind,
                    amount=amount,
                    occurred_at=when,
                    note=note,
                )
            )

        for months_back in range(5, -1, -1):
            start = month_start(now, months_back)
            add("income", Decimal("18500"), "Salary", "CIB Bank",
                start + timedelta(days=1, hours=9), "Monthly salary")
            add("expense", Decimal("6500"), "Rent", "CIB Bank",
                start + timedelta(days=2, hours=11), "Apartment rent")

            for week in range(4):
                groceries = Decimal(random.randrange(380, 900)) + Decimal("0.50")
                add("expense", groceries, "Food & Groceries", "Visa Card",
                    start + timedelta(days=3 + week * 7, hours=19), "Weekly groceries")
                transport = Decimal(random.randrange(90, 260))
                add("expense", transport, "Transport", "Cash wallet",
                    start + timedelta(days=5 + week * 7, hours=8), "Fuel and rides")

            add("expense", Decimal(random.randrange(420, 780)), "Utilities", "CIB Bank",
                start + timedelta(days=8, hours=10), "Electricity and internet")
            if months_back % 2 == 0:
                add("expense", Decimal(random.randrange(300, 1200)), "Shopping", "Visa Card",
                    start + timedelta(days=17, hours=20), "Household shopping")
            if months_back in (1, 4):
                add("income", Decimal(random.randrange(2500, 6000)), "Freelance", "CIB Bank",
                    start + timedelta(days=21, hours=15), "Freelance project")
            if months_back == 0:
                add("expense", Decimal("260"), "Health", "Cash wallet",
                    start + timedelta(days=4, hours=13), "Pharmacy")

        db.add_all(transactions)

        for name, amount in MONTHLY_BUDGETS.items():
            db.add(
                Budget(
                    user_id=user.id,
                    category_id=categories[name].id,
                    period=now.strftime("%Y-%m"),
                    amount=amount,
                )
            )

        db.commit()
        print(
            f"Seeded {len(transactions)} transactions, {len(categories)} categories, "
            f"{len(accounts)} accounts and {len(MONTHLY_BUDGETS)} budgets for {user.email}."
        )
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
