# Hermes — Coding Conventions & Best Practices

## Chrome Extension Conventions

### Manifest V3
- Use `"manifest_version": 3`
- Declare `"permissions": ["sidePanel", "storage", "activeTab"]`
- Use `"host_permissions": ["*://www.youtube.com/*"]` — separate from permissions
- Service worker: `"background": { "service_worker": "src/background/index.ts" }`
- Content scripts declared in manifest: `"matches": ["*://www.youtube.com/watch*"]`

### Service Worker Rules
- Register ALL event listeners at the top level — never inside async callbacks or promises
- Never store state in variables — service workers are ephemeral (shut down after ~30s idle)
- Use `chrome.storage.session` for temporary state (cleared on browser restart)
- Use `chrome.storage.local` for persistent state
- Keep the service worker lean — delegate UI logic to the side panel

### Message Passing
- Define a discriminated union type for all messages:
  ```typescript
  type Message =
    | { type: "VIDEO_DETECTED"; payload: VideoMetadata }
    | { type: "VIDEO_LEFT" }
    | { type: "GET_CURRENT_VIDEO" };
  ```
- Content Script → Service Worker: `chrome.runtime.sendMessage()`
- Service Worker → Content Script: `chrome.tabs.sendMessage(tabId, msg)`
- Side Panel → Service Worker: `chrome.runtime.sendMessage()`
- **Side Panel cannot directly reach content scripts** — service worker must relay
- Always validate message `type` before processing

### Chrome Storage Patterns
- Use `chrome.storage.local` for caching (larger quota than `sync`)
- Key format: `summary:{videoId}` for summaries, `settings:backendUrl` for settings
- Always use typed wrapper functions — never raw `chrome.storage.local.get/set`

### Security
- No `eval()` or `unsafe-eval` — Manifest V3 prohibits it
- All code bundled with extension — no CDN loading
- Validate all messages from content scripts (they run in untrusted page context)
- No secrets in extension code — all API keys server-side in `.env`

---

## Server Conventions (Python / FastAPI)

### Project Structure
```
server/
├── app/
│   ├── __init__.py
│   ├── main.py          # FastAPI app, CORS, router includes, startup event
│   ├── config.py         # Pydantic BaseSettings — single source of env vars
│   ├── models.py         # All Pydantic request/response models
│   ├── routes/           # Route modules (one per endpoint group)
│   │   ├── __init__.py
│   │   ├── health.py
│   │   ├── transcript.py
│   │   ├── summarize.py
│   │   └── save.py
│   └── services/         # Business logic (one per external integration)
│       ├── __init__.py
│       ├── youtube.py
│       ├── openai_service.py
│       └── vault.py
├── pyproject.toml
├── requirements.txt
├── Dockerfile
├── .env.example
└── .dockerignore
```

### FastAPI Patterns

**App creation (`main.py`):**
```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Hermes API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Chrome extension origin
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api")
app.include_router(transcript.router, prefix="/api")
app.include_router(summarize.router, prefix="/api")
app.include_router(save.router, prefix="/api")
```

**Route modules:**
```python
from fastapi import APIRouter

router = APIRouter()

@router.post("/transcript")
async def fetch_transcript(request: TranscriptRequest) -> TranscriptResponse:
    ...
```

**Dependency injection for config:**
```python
from functools import lru_cache
from app.config import Settings

@lru_cache
def get_settings() -> Settings:
    return Settings()

# In routes:
@router.post("/transcript")
async def fetch_transcript(
    request: TranscriptRequest,
    settings: Settings = Depends(get_settings),
):
    ...
```

### Configuration with Pydantic BaseSettings

```python
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    llm_provider: str = "openai"
    openai_api_key: str = ""
    openai_model: str = "gpt-5"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.0-flash"
    chunk_token_size: int = 100000
    chunk_overlap_tokens: int = 2000
    summary_prompt: str = "..."
    summary_template: str = "..."
    vault_path: str = "/vault"
    vault_subfolder: str = "Hermes"
    port: int = 3000

    model_config = SettingsConfigDict(env_file=".env")
```

- All env vars validated on startup — fails fast if missing
- Use `Depends(get_settings)` in route handlers for testability

### Error Handling

```python
from fastapi import HTTPException

# In services — raise HTTPException directly:
raise HTTPException(status_code=404, detail="No captions found for this video")

# For OpenAI errors — map to HTTP status:
# 429 (rate limit) → 429
# 5xx (OpenAI server error) → 502
# Auth error → 401

# Global exception handler in main.py:
@app.exception_handler(Exception)
async def generic_exception_handler(request, exc):
    return JSONResponse(status_code=500, content={"error": {"message": "Internal server error"}})
```

### SSE Implementation

Using `sse-starlette` with FastAPI:
```python
from sse_starlette.sse import EventSourceResponse

@router.post("/summarize")
async def summarize(request: SummarizeRequest):
    async def event_generator():
        yield {"data": json.dumps({"status": "summarizing"})}
        # ... process chunks ...
        yield {"data": json.dumps({"status": "done", "summary": result})}

    return EventSourceResponse(event_generator())
```

- Use async generators for SSE streams
- Handle client disconnect via `request.is_disconnected()`
- Cancel in-flight OpenAI requests on disconnect

### Pydantic Models

- All request/response shapes defined in `models.py`
- Use `model_validator` for complex validation
- Use `Field(...)` for required fields with descriptions
- Snake_case in Python, camelCase in JSON (use `alias_generator`):
  ```python
  from pydantic import BaseModel, ConfigDict
  from pydantic.alias_generators import to_camel

  class BaseSchema(BaseModel):
      model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)
  ```

### Async Patterns

- All route handlers are `async def`
- Use `openai.AsyncOpenAI` client for non-blocking API calls
- Use `aiofiles` for async file writing (if needed) or `pathlib` with `run_in_executor` for simple writes
- Use `asyncio.CancelledError` to handle request cancellation gracefully

---

## TypeScript Conventions (Extension Only)

### tsconfig.json (Vite/React)
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "isolatedModules": true
  }
}
```

### General TypeScript Rules
- **Strict mode** — `strict: true`, no exceptions
- **No `any` types** — use `unknown` and narrow with type guards
- **Interfaces for object shapes**, types for unions
- **Named exports** only — no default exports
- **No barrel files** — import directly from source files
- **Relative imports** within the extension package

---

## React Conventions

### Component Patterns
- Functional components only — no class components
- Named exports — `export function App()`, not `export default`
- Co-locate component, types, and styles together
- Hooks for all stateful logic — components should be thin renders
- `useCallback`/`useMemo` only when there's a measured performance issue

### State Management
- React state for ephemeral UI state (loading, form inputs)
- `chrome.storage.local` for persistent data (cached summaries, settings)
- Custom hooks bridge chrome.storage and React state

### File Naming
- Components: PascalCase (`VideoInfo.tsx`)
- Hooks: camelCase with `use` prefix (`useVideoDetection.ts`)
- Utilities: camelCase (`cache.ts`, `api.ts`)

---

## Tailwind CSS Conventions

### Setup (Tailwind v4)
- Uses Vite plugin `@tailwindcss/vite` — no PostCSS config needed
- Entry: `@import "tailwindcss"` in `globals.css`
- Dark mode via `prefers-color-scheme` media query

### Style Rules
- Utility-first — minimize custom CSS
- Extract repeated patterns into React components, not CSS classes
- Scope styles to extension side panel to avoid leaking into YouTube

---

## Python Conventions

### Code Style
- Python 3.12+
- Type hints on all function signatures and return types
- Use `pathlib.Path` instead of `os.path`
- Use f-strings for string formatting
- snake_case for functions, variables, modules; PascalCase for classes
- Docstrings for public functions (Google style)

### Project Config
- `pyproject.toml` for project metadata and tool configuration
- `requirements.txt` (pinned versions) for Docker builds
- No `setup.py` — pyproject.toml is the standard

### Dependency Management
- **NEVER install new packages without explicit user approval**
- Prefer stdlib where possible
- Pin exact versions in `requirements.txt` for reproducible Docker builds
- Use version ranges in `pyproject.toml` for development

---

## Docker Conventions

### Dockerfile (Multi-Stage, Python)
```
Stage 1 "builder":  python:3.12-slim, install deps from requirements.txt
Stage 2 "runner":   python:3.12-slim, copy installed packages + app code, non-root user
```

- Base image: `python:3.12-slim`
- Non-root user for production
- Copy only necessary files in final stage
- Use `--no-cache-dir` with pip to reduce image size

### docker-compose.yml
- Mount Obsidian vault as volume: `${VAULT_HOST_PATH}:/vault`
- Load env from `env_file: ./server/.env`
- Health check on `/api/health`
- Port mapping: `${PORT:-3000}:${PORT:-3000}`

### .dockerignore
```
__pycache__
*.pyc
.git
.env
*.md
.vscode
.pytest_cache
.mypy_cache
```

### Environment
- Never commit `.env` — only `.env.example`
- Pydantic BaseSettings validates all env vars on startup (fail fast)

---

## Git Conventions

### .gitignore
```
node_modules/
dist/
__pycache__/
*.pyc
.env
.env.local
.DS_Store
coverage/
*.log
.pytest_cache/
.mypy_cache/
```

### Commit Messages
- Conventional commits: `feat:`, `fix:`, `refactor:`, `docs:`, `chore:`
- One logical change per commit where practical

---

## Dependency Management (Global Rule)

- **NEVER install new packages (npm or pip) without explicit user approval**
- Always propose the package name and explain why it's needed before installing
- Prefer built-in APIs and vanilla implementations over adding dependencies
- If a task can be accomplished with existing dependencies or plain code, do that instead
