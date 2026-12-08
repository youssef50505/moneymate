SHELL := /bin/bash
.DEFAULT_GOAL := help

.PHONY: help setup migrate seed api web test test-api test-web build up down logs psql

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

setup: ## Install backend and frontend dependencies
	cd backend && python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
	cd frontend && npm install

migrate: ## Apply database migrations (uses DATABASE_URL)
	cd backend && .venv/bin/alembic upgrade head

seed: ## Load the demo dataset (requires SEED_EMAIL and SEED_PASSWORD)
	cd backend && .venv/bin/python -m scripts.seed_demo

api: ## Run the API with autoreload on :8000
	cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

web: ## Run the Vite dev server on :5173
	cd frontend && npm run dev

test: test-api test-web ## Run every test suite

test-api: ## Backend tests (pytest)
	cd backend && .venv/bin/python -m pytest

test-web: ## Frontend tests (vitest)
	cd frontend && npm test

build: ## Production build of the frontend
	cd frontend && npm run build

up: ## Start PostgreSQL, the API and the web app with Docker Compose
	docker compose up --build -d
	docker compose ps

down: ## Stop the stack and keep the database volume
	docker compose down

logs: ## Follow the stack logs
	docker compose logs -f

psql: ## Open a psql shell inside the database container
	docker compose exec db psql -U $${POSTGRES_USER} -d $${POSTGRES_DB}
