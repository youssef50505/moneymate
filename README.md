# MoneyMate

A full-stack personal finance manager: accounts, categories, transactions, monthly budgets and reports.
FastAPI + PostgreSQL on the back, React + TypeScript on the front, one `docker compose up` away.

[![CI](https://github.com/youssef50505/moneymate/actions/workflows/ci.yml/badge.svg)](https://github.com/youssef50505/moneymate/actions/workflows/ci.yml)

![Dashboard](screenshots/dashboard.png)

## Contents

- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Data model](#data-model)
- [Tech stack](#tech-stack)
- [API reference](#api-reference)
- [Run it with Docker](#run-it-with-docker)
- [Run it locally](#run-it-locally)
- [Environment variables](#environment-variables)
- [Testing](#testing)
- [Project layout](#project-layout)
- [Design notes](#design-notes)
- [نبذة بالعربية](#نبذة-بالعربية)

## What it does

- **Accounts** - cash, bank, card, savings and wallet accounts with an opening balance and a live balance that follows the ledger.
- **Categories** - separate income and expense categories, each with its own colour.
- **Transactions** - income and expense entries with amount, date, note, account and category. Filter by type, category, account, date range or note text.
- **Budgets** - a monthly ceiling per expense category, with spent, remaining and usage computed from the transactions of that month.
- **Reports** - income/expense/net summary for any date range, spending split by category, a six-to-twenty-four month trend, and budget utilisation.
- **Auth** - email and password, bcrypt hashes, short-lived access tokens, rotating refresh tokens that can be revoked server-side.
- **Bilingual UI** - Arabic (RTL, default) and English (LTR), switchable at any time; no emoji anywhere in the interface.
- **Responsive** - usable from a phone; the sidebar collapses into a horizontal nav.

## Screenshots

Every screenshot below was captured from the running application (`npm run screenshots`, headless Chrome, a seeded demo account).

| Dashboard (Arabic, RTL) | Dashboard (English, LTR) |
| --- | --- |
| ![Dashboard AR](screenshots/dashboard.png) | ![Dashboard EN](screenshots/dashboard-en.png) |

| Transactions | Budgets |
| --- | --- |
| ![Transactions](screenshots/transactions.png) | ![Budgets](screenshots/budgets.png) |

| Categories | Profile |
| --- | --- |
| ![Categories](screenshots/categories.png) | ![Profile](screenshots/profile.png) |

| Sign in | Create account |
| --- | --- |
| ![Sign in](screenshots/login.png) | ![Register](screenshots/register.png) |

## Architecture

```
                        +-----------------------------+
   Browser  ----------> |  nginx (web, :5173 -> :80)  |
   (React SPA)          |  static assets + /api proxy |
                        +--------------+--------------+
                                       | /api/v1/*
                                       v
                        +-----------------------------+
                        |  FastAPI (api, :8000)       |
                        |  routers -> services -> ORM |
                        |  JWT auth, Pydantic schemas |
                        +--------------+--------------+
                                       | SQLAlchemy 2.0
                                       v
                        +-----------------------------+
                        |  PostgreSQL 16 (db, :5432)  |
                        |  schema owned by Alembic    |
                        +-----------------------------+
```

- The SPA talks to the API on the same origin: Vite proxies `/api` in development, nginx proxies it in the container stack. No CORS surprises in production.
- Every request carries a bearer access token; the client refreshes it transparently once on `401` and retries the original call.
- Money is stored as `NUMERIC(14, 2)` and only converted to `float` at the JSON boundary.
- Aggregations (summary, by-category, monthly, budget status) run in SQL, not in Python loops over rows.

## Data model

```mermaid
erDiagram
    USERS ||--o{ ACCOUNTS : owns
    USERS ||--o{ CATEGORIES : owns
    USERS ||--o{ TRANSACTIONS : records
    USERS ||--o{ BUDGETS : plans
    USERS ||--o{ REFRESH_TOKENS : holds
    ACCOUNTS ||--o{ TRANSACTIONS : contains
    CATEGORIES ||--o{ TRANSACTIONS : classifies
    CATEGORIES ||--o{ BUDGETS : limits

    USERS {
        uuid id PK
        string email UK
        string full_name
        string hashed_password
        string currency
        string locale
        boolean is_active
    }
    ACCOUNTS {
        uuid id PK
        uuid user_id FK
        string name
        string type
        numeric opening_balance
        boolean is_archived
    }
    CATEGORIES {
        uuid id PK
        uuid user_id FK
        string name
        string kind
        string color
    }
    TRANSACTIONS {
        uuid id PK
        uuid user_id FK
        uuid account_id FK
        uuid category_id FK
        string kind
        numeric amount
        timestamptz occurred_at
        string note
    }
    BUDGETS {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        string period
        numeric amount
    }
    REFRESH_TOKENS {
        uuid id PK
        uuid user_id FK
        string jti UK
        string token_hash
        timestamptz expires_at
        timestamptz revoked_at
    }
```

Rules enforced by the schema and the API:

| Rule | Where |
| --- | --- |
| An account name is unique per user | `uq_accounts_user_name` |
| A category name is unique per user and kind | `uq_categories_user_name_kind` |
| One budget per category per month | `uq_budgets_user_category_period` |
| A transaction category must match the transaction kind | `POST/PATCH /transactions` |
| Deleting a category keeps its transactions and clears the link | `ON DELETE SET NULL` |
| Deleting a user or account removes their rows | `ON DELETE CASCADE` |
| Archived accounts cannot receive new transactions | `POST/PATCH /transactions` |
| A category used by a transaction or a budget cannot change kind | `PATCH /categories` |
| `search` treats `%` and `_` as text, not wildcards | every list endpoint |

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| API | FastAPI 0.115+, Python 3.10+ | Typed request/response models, generated OpenAPI, fast |
| ORM | SQLAlchemy 2.0 (typed `Mapped[...]`) | Explicit models, portable SQL |
| Migrations | Alembic | Versioned schema, no `create_all` in production |
| Database | PostgreSQL 16 (SQLite for local runs/tests) | `NUMERIC` money, `timestamptz`, real constraints |
| Auth | PyJWT + bcrypt | Stateless access tokens, hashed passwords, revocable refresh tokens |
| Validation | Pydantic v2 + pydantic-settings | Field-level errors, env-driven configuration |
| UI | React 18 + TypeScript + Vite | Fast dev loop, typed API client |
| Charts | Recharts | Declarative, responsive, no canvas hacks |
| Routing/state | React Router 6, Context + hooks | Small surface, no global store needed |
| Backend tests | pytest + httpx TestClient | Real requests through the ASGI app |
| Frontend tests | Vitest + Testing Library | Component behaviour in jsdom |

## API reference

Base path: `/api/v1`. Full interactive documentation at `/docs` (Swagger UI) and `/redoc`.
Every list endpoint is paginated with `page` and `page_size` (max 100) and answers with
`{ items, total, page, page_size, pages }`. Every error uses one envelope:

```json
{ "error": { "code": "duplicate_account", "message": "An account with this name already exists.", "details": null } }
```

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/register` | Create an account, returns tokens and the user |
| POST | `/auth/login` | Email + password login |
| POST | `/auth/refresh` | Rotate a refresh token (the old one is revoked) |
| POST | `/auth/logout` | Revoke one refresh token |
| POST | `/auth/logout-all` | Revoke every refresh token of the account |
| GET | `/auth/me` | Current user |
| GET | `/users/me` | Current profile |
| PATCH | `/users/me` | Update name, currency, locale |
| POST | `/users/me/password` | Change password (revokes every refresh token; access tokens already issued stay valid until they expire) |
| GET | `/accounts` | List accounts with live balances |
| POST | `/accounts` | Create an account |
| GET | `/accounts/{id}` | Account detail |
| PATCH | `/accounts/{id}` | Rename, retype, archive |
| DELETE | `/accounts/{id}` | Delete an account and its transactions |
| GET | `/categories` | List categories, filter by `kind` or `search` |
| POST | `/categories` | Create a category |
| GET | `/categories/{id}` | Category detail |
| PATCH | `/categories/{id}` | Rename, recolour, change kind |
| DELETE | `/categories/{id}` | Delete a category (transactions are kept) |
| GET | `/transactions` | List with filters: `kind`, `account_id`, `category_id`, `date_from`, `date_to`, `search` |
| POST | `/transactions` | Record a transaction |
| GET | `/transactions/{id}` | Transaction detail |
| PATCH | `/transactions/{id}` | Update a transaction |
| DELETE | `/transactions/{id}` | Delete a transaction |
| GET | `/budgets?period=YYYY-MM` | Budgets of a month with spent/remaining/usage |
| POST | `/budgets` | Set a monthly budget |
| GET | `/budgets/{id}` | Budget detail |
| PATCH | `/budgets/{id}` | Change the limit |
| DELETE | `/budgets/{id}` | Remove a budget |
| GET | `/reports/summary` | Income, expense, net, balance, count for a range |
| GET | `/reports/by-category` | Totals and share per category |
| GET | `/reports/monthly` | Month-by-month income/expense/net |
| GET | `/reports/budgets` | Budget utilisation for a month |

That is **34 operations across 21 paths** (plus `GET /health`), all documented in the generated OpenAPI schema.

## Run it with Docker

```bash
cp .env.example .env      # fill in the values, see the table below
make up                   # docker compose up --build -d
```

| Service | URL | Container port |
| --- | --- | --- |
| Web (nginx + built SPA) | http://localhost:5173 | 80 |
| API (FastAPI) | http://localhost:8000/docs | 8000 |
| PostgreSQL | internal only | 5432 |

The API container runs `alembic upgrade head` before starting uvicorn, so a fresh volume gets the schema automatically.
`make down` stops the stack and keeps the database volume; `make logs` follows the logs.

> The compose file was written and reviewed here but **not executed in this environment** - Docker is not available in the sandbox that built the project. See [Verification](#verification) for exactly what was run.

## Run it locally

Backend (SQLite is enough for local work; any PostgreSQL URL works too):

```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
export DATABASE_URL="sqlite:///./moneymate.db"
export JWT_SECRET_KEY="$(python3 -c 'import secrets;print(secrets.token_urlsafe(48))')"
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload --port 8000
```

Frontend (second terminal):

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173, proxies /api to :8000
```

Optional demo data (no credentials live in the repository):

```bash
cd backend
SEED_EMAIL=you@example.com SEED_PASSWORD='choose-a-password' .venv/bin/python -m scripts.seed_demo
```

## Environment variables

| Variable | Used by | Required | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | API | yes | e.g. `postgresql+psycopg2://user:pass@db:5432/moneymate` |
| `JWT_SECRET_KEY` | API | yes | 32+ characters, no default value |
| `JWT_ALGORITHM` | API | no | default `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | API | no | default `30` |
| `REFRESH_TOKEN_EXPIRE_DAYS` | API | no | default `14` |
| `CORS_ORIGINS` | API | no | comma-separated origins |
| `DEFAULT_CURRENCY` | API | no | default `EGP` |
| `BCRYPT_ROUNDS` | API | no | default `12`; tests lower it for speed |
| `ENVIRONMENT` | API | no | `development` / `production` |
| `VITE_API_BASE_URL` | Web | no | defaults to `/api/v1` (same origin) |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | db container | yes (compose) | compose refuses to start without them |
| `SEED_EMAIL`, `SEED_PASSWORD`, `SEED_NAME` | seed script | seed only | never stored in the repo |

No secret, key or password has a default in the code: the API fails at startup when `DATABASE_URL` or `JWT_SECRET_KEY` is missing.

## Testing

```bash
make test-api     # pytest, real requests through the ASGI app
make test-web     # vitest + Testing Library
```

Real numbers from the last run of this repository:

| Suite | Tests | Result |
| --- | --- | --- |
| Backend (`pytest`) | 79 | all passing, **96%** line coverage of `app/` |
| Frontend (`vitest`) | 32 | all passing |
| Frontend type check (`tsc --noEmit`) | - | clean |
| Production build (`vite build`) | - | clean |

What the backend suite covers: registration and duplicate emails, payload validation, password hashing, login success/failure, access vs refresh token separation, refresh rotation and replay rejection, logout and logout-all, password change revoking sessions, profile updates, CRUD for accounts/categories/transactions/budgets, account balance from the ledger, category-kind matching, archived-account rules, filters, pagination, every report, and cross-user isolation (user B gets `404` for user A's rows).

The suite runs against a **real migrated database**: `conftest.py` runs `alembic upgrade head` once, so a broken migration fails the tests immediately.

## Project layout

```
moneymate/
├── backend/
│   ├── app/
│   │   ├── api/v1/          # routers: auth, users, accounts, categories, transactions, budgets, reports
│   │   ├── core/            # settings, security (bcrypt + JWT), error envelope
│   │   ├── db/              # declarative base, engine/session
│   │   ├── models/          # SQLAlchemy models
│   │   ├── schemas/         # Pydantic request/response models
│   │   ├── services/        # ownership lookups, report aggregations
│   │   └── main.py          # app factory, CORS, handlers
│   ├── alembic/versions/    # 0001_initial_schema.py
│   ├── scripts/seed_demo.py
│   ├── tests/               # pytest suite
│   ├── Dockerfile
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── api/             # typed client + types
│   │   ├── auth/            # AuthContext (login, register, refresh)
│   │   ├── components/      # Layout, charts, modal, pagination, feedback
│   │   ├── i18n/            # Arabic/English dictionaries + provider
│   │   ├── pages/           # Login, Register, Dashboard, Transactions, Categories, Budgets, Profile
│   │   ├── styles/          # design tokens and layout CSS
│   │   ├── utils/           # formatting, error messages
│   │   └── test/            # vitest suite
│   ├── scripts/screenshots.mjs
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── screenshots/             # captured from the running app
├── docker-compose.yml
├── Makefile
├── .env.example
└── LICENSE
```

## Design notes

- **Refresh tokens are stateful.** Each one is stored as a SHA-256 digest with a `jti`, an expiry and a revocation timestamp. Refreshing revokes the old token, so a stolen token cannot be replayed twice, and "log out everywhere" really ends every session.
- **404 instead of 403 for other people's rows.** A user probing an identifier learns nothing about whether it exists.
- **Portable migrations.** Defaults are written as portable SQL (`CURRENT_TIMESTAMP`, `true`/`false`) so the same revision runs on PostgreSQL and SQLite. Local runs and the test suite use SQLite; the compose stack uses PostgreSQL 16.
- **Aggregation in SQL.** `extract('year'|'month')` groups monthly totals without dialect-specific functions, so the report queries work on both databases.
- **The UI has no emoji.** Icons are inline SVG strokes; colour is used for category identity and for budget states (ok / near limit / over).
- **Arabic first.** The document direction, number formatting and month names follow the selected language; Latin digits are used with Arabic labels so amounts stay easy to scan.
- **CI on the free allowance only.** `.github/workflows/ci.yml` runs two jobs on `ubuntu-latest`: the backend suite against a real PostgreSQL 16 service container (including `alembic upgrade` -> `downgrade` -> `upgrade`), and the frontend type check, tests and production build. It uses only the standard hosted runners and the official setup actions, with no paid runners, no extra services and a concurrency group that cancels superseded runs.

## Verification

What was actually executed while building this repository:

1. `alembic upgrade head`, `downgrade base` and `upgrade head` again against SQLite - schema applies, reverts and reapplies.
2. `pytest` - 79 tests passing on a database created by the migration.
3. `tsc --noEmit`, `vitest run` (32 tests) and `vite build` - all clean.
4. The API and the Vite dev server were started together, a demo account was seeded, and the eight screenshots in this README were captured from the live app by logging in through the UI.
5. CI (`.github/workflows/ci.yml`) runs the migration cycle and the full backend suite against a PostgreSQL 16 service container, plus the frontend type check, tests and build on every push.

Not executed here: `docker compose up` (no Docker daemon in the build environment). The PostgreSQL path itself is covered by CI, which runs the migrations and the whole test suite against a PostgreSQL 16 container; the compose stack has not been booted end to end.

## Changelog

### 1.0.1

An independent audit of this repository (run after it was built) found five
defects, each fixed with a test that failed first:

- **A category's kind could change while transactions and budgets pointed at it.**
  `PATCH /categories/{id}` accepted `{"kind": "income"}` on an expense category
  that had expense transactions, which left those transactions on a category of
  the wrong kind and broke the rule the API documents. It now answers
  `400 category_kind_locked` and says to create a new category instead.
- **`search` passed SQL wildcards straight through.** `?search=%` returned every
  row and `?search=_` matched any single character, on transactions, accounts and
  categories. `%`, `_` and `\` are escaped now, so the term is matched literally.
- **An inverted date range was silently empty on the transaction list** while the
  reports endpoints answered `400 invalid_range` for the same input. The list
  endpoint now answers `400 invalid_range` too.
- **A category-kind error message read "is a expense category ... for a income
  transaction".** Both articles are `an` now.
- **The dialogs had no focus handling.** Opening one left focus on the page
  behind it, Tab walked out of the dialog, and closing it dropped focus on the
  body. Focus now moves to the first control, Tab and Shift+Tab stay inside, and
  closing returns focus to the control that opened the dialog.

The README also overstated one thing: changing a password revokes every refresh
token, but access tokens already issued stay valid until they expire, and the API
reference says so now.

## Roadmap

- Recurring transactions and scheduled entries.
- CSV/Excel import and export.
- Multi-currency conversion with stored rates.
- Per-account sharing between household members.
- Email verification and password reset by email.

## License

MIT - see [LICENSE](LICENSE). Copyright (c) 2026 Youssef Hassan.

---

## نبذة بالعربية

**MoneyMate** تطبيق ويب كامل لإدارة المصاريف: حسابات، تصنيفات، معاملات، ميزانيات شهرية وتقارير.

- **الخلفية:** FastAPI + PostgreSQL + SQLAlchemy + Alembic (ترحيلات حقيقية، لا `create_all`)، تسجيل ودخول بـ JWT، كلمات مرور بـ bcrypt، وتحديث توكن آمن قابل للإلغاء.
- **الواجهة:** React + TypeScript + Vite، صفحات: تسجيل الدخول، إنشاء حساب، لوحة التحكم، المعاملات، التصنيفات، الميزانيات، الملف الشخصي، مع رسوم بيانية حقيقية (Recharts) وواجهة عربية RTL وإنجليزية LTR بدون أي إيموجي.
- **التشغيل:** `cp .env.example .env` ثم `make up` لتشغيل قاعدة البيانات والـAPI والواجهة عبر Docker Compose، أو التشغيل المحلي عبر `make api` و`make web`.
- **الاختبارات:** 79 اختبار للخلفية و32 للواجهة، كلها ناجحة، وتغطية 96% للخلفية.
- **الأمان:** لا توجد أي أسرار أو كلمات مرور داخل المستودع؛ كل القيم الحساسة من متغيرات البيئة.

كل اللقطات في هذا الملف مأخوذة من التطبيق وهو يعمل فعلاً.
