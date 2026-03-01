---
id: task-02a
title: "Build server foundation (config, models, health)"
status: pending
priority: critical
blocked_by: [task-01]
blocks: [task-02b, task-02c]
packages_required:
  pip: [fastapi, uvicorn, pydantic-settings, python-dotenv]
  npm: []
files:
  create:
    - server/app/routes/health.py
  modify:
    - server/app/config.py
    - server/app/models.py
    - server/app/main.py
    - server/app/routes/__init__.py
    - server/requirements.txt
---

# Task 02a: Server Foundation — Config, Models, Health Endpoint

## Objective

Set up the core FastAPI server with Pydantic BaseSettings configuration (including OpenAI, Gemini, and chunking vars), all Pydantic request/response models, CORS middleware, and a health check endpoint. This is the foundation that all other server tasks build on.

## Prerequisites

- [ ] Task 01 (scaffolding verification) is complete
- [ ] All server stub files exist

## Dependencies

**Packages requiring user approval:**
- `fastapi` — async HTTP framework with auto-validation
- `uvicorn` — ASGI server to run FastAPI
- `pydantic-settings` — `BaseSettings` for env var loading/validation
- `python-dotenv` — loads `.env` file in development

Add to `server/requirements.txt`:
```
fastapi>=0.115,<1
uvicorn[standard]>=0.34,<1
pydantic-settings>=2.7,<3
python-dotenv>=1.0,<2
```

## Implementation Steps

### Step 1: Implement config.py

**What:** Pydantic BaseSettings class that reads all env vars, validates on startup.

**File:** `server/app/config.py`

**Code pattern:**
```python
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # LLM provider
    llm_provider: str = "openai"

    # OpenAI
    openai_api_key: str = ""
    openai_model: str = "gpt-5"

    # Gemini
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.0-flash"

    # Chunking
    chunk_token_size: int = 100000
    chunk_overlap_tokens: int = 2000

    # Summarization
    summary_prompt: str = (
        "You are a helpful assistant that summarizes YouTube video transcripts. "
        "Provide a concise TL;DR (2-3 sentences) followed by bullet points of the main ideas."
    )
    summary_template: str = (
        "# {{title}}\n"
        "**Channel:** {{channel}}\n\n"
        "## TL;DR\n{{tldr}}\n\n"
        "## Key Points\n{{points}}"
    )

    # Obsidian vault
    vault_path: str = "/vault"
    vault_subfolder: str = "Hermes"

    # Server
    port: int = 3000

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")


@lru_cache
def get_settings() -> Settings:
    return Settings()
```

**Key points:**
- `openai_api_key` and `gemini_api_key` default to `""` (not required) — only the active provider's key is needed
- `@lru_cache` on `get_settings()` so the settings object is created once
- Used via `Depends(get_settings)` in route handlers

**Validation:** Import `Settings` and verify it loads from env vars without error.

### Step 2: Implement models.py

**What:** All Pydantic request/response models used across endpoints.

**File:** `server/app/models.py`

**Code pattern:**
```python
from pydantic import BaseModel, ConfigDict


def _to_camel(name: str) -> str:
    parts = name.split("_")
    return parts[0] + "".join(word.capitalize() for word in parts[1:])


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)


# --- Transcript ---

class TranscriptRequest(CamelModel):
    video_id: str


class TranscriptSegment(CamelModel):
    text: str
    offset: float
    duration: float


class TranscriptResponse(CamelModel):
    transcript: str
    segments: list[TranscriptSegment]


# --- Summarize ---

class SummarizeRequest(CamelModel):
    transcript: str
    video_title: str
    channel_name: str


class SummaryResult(CamelModel):
    tldr: str
    points: list[str]
    markdown: str


# --- Save ---

class SaveRequest(CamelModel):
    content: str
    filename: str


class SaveResponse(CamelModel):
    success: bool
    path: str


# --- Health ---

class HealthResponse(BaseModel):
    status: str
```

**Key points:**
- `CamelModel` base class converts snake_case Python to camelCase JSON via `alias_generator`
- `populate_by_name=True` allows using either Python or JSON field names
- All models are defined in one file for simplicity (< 10 models)

**Validation:** Import each model and verify round-trip serialization (snake → camel → snake).

### Step 3: Implement main.py

**What:** FastAPI app factory with CORS, router includes, startup validation.

**File:** `server/app/main.py`

**Code pattern:**
```python
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routes import health


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: validate config (fail fast)
    settings = get_settings()
    if settings.llm_provider == "openai" and not settings.openai_api_key:
        raise RuntimeError("OPENAI_API_KEY is required when LLM_PROVIDER=openai")
    if settings.llm_provider == "gemini" and not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is required when LLM_PROVIDER=gemini")
    yield


app = FastAPI(title="Hermes API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api")
```

**Key points:**
- Use `lifespan` context manager (not deprecated `@app.on_event`)
- CORS allows all origins — extension runs from `chrome-extension://` origin
- Routers added incrementally as endpoints are built
- Startup validates that the active provider has its API key set

**Validation:** `uvicorn app.main:app --reload` starts without error.

### Step 4: Implement health endpoint

**What:** Simple health check for Docker healthcheck and quick connectivity tests.

**File:** `server/app/routes/health.py`

**Code pattern:**
```python
from fastapi import APIRouter

from app.models import HealthResponse

router = APIRouter()


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    return HealthResponse(status="ok")
```

**Validation:** `curl http://localhost:3000/api/health` → `{"status":"ok"}`

### Step 5: Update routes __init__.py

**What:** Keep routes package importable (can remain empty — routers are imported directly in main.py).

**File:** `server/app/routes/__init__.py` — keep empty.

## Files Reference

| File | Action | Description |
|------|--------|-------------|
| `server/app/config.py` | Modify | Pydantic BaseSettings with all env vars |
| `server/app/models.py` | Modify | All Pydantic request/response models |
| `server/app/main.py` | Modify | FastAPI app with CORS + lifespan + health router |
| `server/app/routes/health.py` | Create | GET /api/health endpoint |
| `server/app/routes/__init__.py` | Modify | Keep empty (routers imported directly) |
| `server/requirements.txt` | Modify | Add fastapi, uvicorn, pydantic-settings, python-dotenv |

## Verification

```bash
# From server/ directory
cd server

# Install dependencies
pip install -r requirements.txt

# Copy env file
cp .env.example .env
# Edit .env with real OPENAI_API_KEY (or set LLM_PROVIDER=gemini with GEMINI_API_KEY)

# Start server
uvicorn app.main:app --port 3000 --reload

# Test health endpoint (in another terminal)
curl http://localhost:3000/api/health
# Expected: {"status":"ok"}

# Test auto-docs
curl http://localhost:3000/docs
# Expected: HTML page (Swagger UI)

# Test invalid config (no API key)
LLM_PROVIDER=openai OPENAI_API_KEY= uvicorn app.main:app --port 3001
# Expected: RuntimeError on startup
```

## Success Criteria

- [ ] `config.py` loads all env vars with correct defaults
- [ ] All Pydantic models serialize to camelCase JSON
- [ ] FastAPI app starts without error
- [ ] CORS middleware is configured
- [ ] `GET /api/health` returns `{"status":"ok"}`
- [ ] `/docs` shows Swagger UI
- [ ] Server fails fast if active provider's API key is missing
- [ ] `requirements.txt` has all 4 packages pinned

## Notes for Agent

- **Do NOT install packages** until user explicitly approves the list above.
- Use `@lru_cache` on `get_settings()` — this is the standard FastAPI pattern for singleton settings.
- The `CamelModel` base with `alias_generator` is critical — the extension sends/expects camelCase JSON while Python code uses snake_case. Test both directions.
- CORS `allow_origins=["*"]` is intentional for development. In production, this could be narrowed to the extension's origin.
- The lifespan handler replaces `@app.on_event("startup")` which is deprecated in modern FastAPI.
