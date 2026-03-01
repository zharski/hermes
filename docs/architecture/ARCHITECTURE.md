# Hermes — Architecture

## System Overview

```
┌─────────────────────────────┐
│   Chrome Extension          │
│   (Manifest V3)             │
│                             │
│  ┌────────────────────────┐ │
│  │ Content Script          │ │    Injected on youtube.com/watch*
│  │ (video detection)       │ │    Extracts videoId, title, channel, duration
│  └──────────┬─────────────┘ │
│             │ chrome.runtime │
│             │ .sendMessage() │
│  ┌──────────▼─────────────┐ │
│  │ Service Worker          │ │    Ephemeral — no persistent state
│  │ (message relay)         │ │    Opens side panel on icon click
│  └──────────┬─────────────┘ │
│             │ chrome.runtime │
│             │ .sendMessage() │
│  ┌──────────▼─────────────┐ │
│  │ Side Panel              │ │    React app — main UI
│  │ (React + Tailwind)      │ │    Manages cache, calls backend
│  └──────────┬─────────────┘ │
└─────────────┼───────────────┘
              │ HTTP + SSE
              │
┌─────────────▼───────────────┐
│   Docker Container          │
│   (Python / FastAPI)        │
│                             │
│  POST /api/transcript       │    Fetches YouTube transcript
│  POST /api/summarize (SSE)  │    OpenAI summarization + chunking
│  POST /api/save             │    Writes .md to Obsidian vault
│  GET  /api/health           │    Health check
│                             │
│  Volume: /vault → Obsidian  │
└─────────────────────────────┘
```

## Extension Components

### Content Script (`extension/src/content/index.ts`)

**Purpose:** Detect YouTube videos and extract metadata from the page DOM.

**Behavior:**
- Injected on pages matching `*://www.youtube.com/watch*`
- On load and on `yt-navigate-finish` event (YouTube SPA navigation):
  1. Extract video ID from URL (`?v=` parameter)
  2. Extract title from `h1.ytd-watch-metadata yt-formatted-string` or similar selector
  3. Extract channel name from channel link element
  4. Extract duration from video player or metadata
- Send `{ type: "VIDEO_DETECTED", payload: { videoId, title, channel, duration } }` to service worker
- When navigating away from a video page, send `{ type: "VIDEO_LEFT" }`

**Key constraint:** Content scripts cannot directly communicate with the side panel. All messages go through the service worker.

### Service Worker (`extension/src/background/index.ts`)

**Purpose:** Extension lifecycle management and message relay.

**Behavior:**
- `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` — opens side panel on icon click
- Listens for messages from content script, stores latest video metadata in `chrome.storage.session`
- Relays video detection messages to any connected side panel
- All event listeners registered at top level (Manifest V3 requirement)

**Key constraint:** Service workers are ephemeral — they shut down after ~30s of inactivity. Never store state in variables; use `chrome.storage`.

### Side Panel (`extension/src/sidepanel/`)

**Purpose:** Main user interface — displays video info, triggers summarization, shows results.

**React Components:**
- `App.tsx` — root component, state machine (no-video → video-detected → processing → summary-ready)
- `VideoInfo.tsx` — displays title, channel, duration
- `Summary.tsx` — renders TL;DR + bullet points from summary result
- `Progress.tsx` — progress bar + status text during processing
- `Actions.tsx` — Summarize, Save to Obsidian, Copy, Regenerate buttons

**React Hooks:**
- `useVideoDetection.ts` — listens for `VIDEO_DETECTED` / `VIDEO_LEFT` messages from service worker, returns current `VideoMetadata | null`
- `useSummarize.ts` — manages the full summarization pipeline:
  1. POST `/api/transcript` with videoId
  2. POST `/api/summarize` with transcript (SSE connection for progress)
  3. Parse SSE events, update progress state
  4. On completion, cache result in `chrome.storage.local`
  5. Returns `{ summary, progress, error, summarize(), regenerate() }`
- `useSettings.ts` — reads/writes backend URL from `chrome.storage.local`

**Cache layer:**
- Before calling backend, check `chrome.storage.local` for `summary:{videoId}`
- If found, display cached summary immediately
- "Regenerate" removes cache entry and re-runs pipeline

### Options Page (`extension/src/options/`)

**Purpose:** Minimal settings page.

**Fields:**
- Backend server URL (text input, default: `http://localhost:3000`)
- Saved to `chrome.storage.local` under key `settings:backendUrl`

### Shared Library (`extension/src/lib/`)

- `types.ts` — `VideoMetadata`, `SummaryResult`, `CachedSummary`, `SummarizeProgress` types
- `messages.ts` — discriminated union type for extension messages: `VIDEO_DETECTED`, `VIDEO_LEFT`, `GET_CURRENT_VIDEO`
- `api.ts` — backend API client functions (`fetchTranscript`, `summarize`, `saveToObsidian`) using `fetch` + `EventSource` for SSE
- `cache.ts` — typed wrappers around `chrome.storage.local` for get/set/clear operations

## Server Components

### Entry Point (`server/app/main.py`)

Creates and configures the FastAPI application:
- CORS middleware for extension requests
- Mounts all route modules
- Startup event validates config (fail fast)

### Configuration (`server/app/config.py`)

Centralized settings using Pydantic `BaseSettings`. Reads from environment variables (loaded via `.env`). Validates all required variables on startup — fails fast if config is invalid.

```python
class Settings(BaseSettings):
    # LLM provider selection
    llm_provider: str = "openai"              # LLM_PROVIDER ("openai" or "gemini")

    # OpenAI
    openai_api_key: str = ""                  # OPENAI_API_KEY (required if provider=openai)
    openai_model: str = "gpt-5"              # OPENAI_MODEL

    # Gemini
    gemini_api_key: str = ""                  # GEMINI_API_KEY (required if provider=gemini)
    gemini_model: str = "gemini-3.0-flash"   # GEMINI_MODEL

    # Chunking
    chunk_token_size: int = 100000            # CHUNK_TOKEN_SIZE
    chunk_overlap_tokens: int = 2000          # CHUNK_OVERLAP_TOKENS

    # Summarization
    summary_prompt: str = "..."               # SUMMARY_PROMPT
    summary_template: str = "..."             # SUMMARY_TEMPLATE

    # Obsidian vault
    vault_path: str = "/vault"                # VAULT_PATH
    vault_subfolder: str = "Hermes"           # VAULT_SUBFOLDER

    # Server
    port: int = 3000                          # PORT

    model_config = SettingsConfigDict(env_file=".env")
```

### Routes

#### `POST /api/transcript` (`server/app/routes/transcript.py`)
```
Request:  { videoId: string }
Response: { transcript: string, segments: [{ text: string, offset: number, duration: number }] }
Errors:   400 (invalid videoId), 404 (no captions found), 502 (YouTube fetch failed)
```

#### `POST /api/summarize` (`server/app/routes/summarize.py`)
```
Request:  { transcript: string, videoTitle: string, channelName: string }
Response: SSE stream (text/event-stream)
SSE events:
  data: { status: "summarizing" }
  data: { status: "summarizing", chunk: 1, totalChunks: 3 }
  data: { status: "merging" }
  data: { status: "done", summary: { tldr: string, points: string[], markdown: string } }
  data: { status: "error", message: string }
```

#### `POST /api/save` (`server/app/routes/save.py`)
```
Request:  { content: string, filename: string }
Response: { success: true, path: string }
Errors:   400 (invalid input), 500 (file write failed)
```

#### `GET /api/health` (`server/app/routes/health.py`)
```
Response: { status: "ok" }
```

### Services

#### YouTube Service (`server/app/services/youtube.py`)
- Wraps `youtube-transcript-api` Python package
- `get_transcript(video_id: str)` → fetches transcript, returns full text + segments list
- Handles errors: no captions available, video not found, rate limiting

#### LLM Provider Abstraction

The server supports multiple LLM providers behind a common interface. The active provider is selected via `LLM_PROVIDER` env var (`"openai"` or `"gemini"`). Each provider service implements the same async `summarize()` interface, making them interchangeable. Chunking and template logic is shared.

#### OpenAI Service (`server/app/services/openai_service.py`)
- Initializes OpenAI async client with API key from config
- `summarize(transcript, video_title, channel_name, on_progress)` → returns `SummaryResult`
- Token estimation: `math.ceil(len(text.split()) * 0.75)`
- If estimated tokens < `CHUNK_TOKEN_SIZE`: single API call
- If exceeds: chunk with overlap → summarize each → merge
- Chunking logic:
  1. Split transcript into chunks of `CHUNK_TOKEN_SIZE` estimated tokens
  2. Each chunk overlaps with the next by `CHUNK_OVERLAP_TOKENS` tokens
  3. Summarize each chunk with the configured `SUMMARY_PROMPT`
  4. Merge all chunk summaries with a dedicated merge prompt
- `on_progress` async callback fires for each step, used to yield SSE events
- Parses model output into `{ tldr, points }` structure
- Applies `SUMMARY_TEMPLATE` with `{{title}}`, `{{channel}}`, `{{tldr}}`, `{{points}}` placeholders

#### Gemini Service (`server/app/services/gemini_service.py`)
- Initializes Google GenAI client with API key from config
- Same interface as OpenAI service: `summarize(transcript, video_title, channel_name, on_progress)` → `SummaryResult`
- Uses `google-genai` SDK for Gemini API calls
- Shares token estimation, chunking, and template logic with OpenAI service

#### Vault Service (`server/app/services/vault.py`)
- `save_note(content, filename)` → writes `.md` file to vault
- Path: `{VAULT_PATH}/{VAULT_SUBFOLDER}/{sanitized_filename}.md`
- Filename sanitization: strip special characters, replace spaces with hyphens, truncate to 200 chars
- Creates subdirectory if it doesn't exist (`pathlib.Path.mkdir(parents=True, exist_ok=True)`)
- Returns the full path of the written file

### Models (`server/app/models.py`)

Pydantic models for request/response validation:
- `TranscriptRequest` — `{ video_id: str }`
- `TranscriptSegment` — `{ text: str, offset: float, duration: float }`
- `TranscriptResponse` — `{ transcript: str, segments: list[TranscriptSegment] }`
- `SummarizeRequest` — `{ transcript: str, video_title: str, channel_name: str }`
- `SummaryResult` — `{ tldr: str, points: list[str], markdown: str }`
- `SaveRequest` — `{ content: str, filename: str }`
- `SaveResponse` — `{ success: bool, path: str }`

## Data Flow (Detailed)

### Happy Path: Short Video
```
1. User navigates to youtube.com/watch?v=abc123
2. Content script fires on page load
   → Extracts: videoId="abc123", title="Video Title", channel="Channel", duration="10:30"
   → chrome.runtime.sendMessage({ type: "VIDEO_DETECTED", payload: {...} })
3. Service worker receives message
   → Stores in chrome.storage.session
   → Relays to side panel (if open)
4. User clicks extension icon → side panel opens
5. Side panel's useVideoDetection hook
   → Requests current video from service worker
   → Receives VideoMetadata, transitions to "video-detected" state
6. Side panel checks cache: chrome.storage.local.get("summary:abc123")
   → Cache miss
7. User clicks "Summarize"
8. Side panel calls POST /api/transcript { videoId: "abc123" }
   → Server uses youtube-transcript-api to fetch
   → Returns { transcript: "full text...", segments: [...] }
9. Side panel opens SSE connection: POST /api/summarize { transcript, videoTitle, channelName }
   → Server estimates tokens: 5000 (short video)
   → Server calls OpenAI with configured prompt
   → SSE: { status: "summarizing" }
   → SSE: { status: "done", summary: { tldr: "...", points: [...], markdown: "..." } }
10. Side panel receives summary
    → Caches in chrome.storage.local under "summary:abc123"
    → Transitions to "summary-ready" state
    → Displays TL;DR and bullet points
11. User clicks "Save to Obsidian"
    → POST /api/save { content: "# Video Title\n...", filename: "video-title" }
    → Server writes /vault/Hermes/video-title.md
    → Response: { success: true, path: "/vault/Hermes/video-title.md" }
```

### Happy Path: Long Video (Chunked)
```
Steps 1-8 same as above
9. Side panel opens SSE: POST /api/summarize { transcript, videoTitle, channelName }
   → Server estimates tokens: 150000 (2hr video)
   → Server splits into 2 chunks with overlap
   → SSE: { status: "summarizing", chunk: 1, totalChunks: 2 }
   → Server calls OpenAI for chunk 1 → receives chunk summary
   → SSE: { status: "summarizing", chunk: 2, totalChunks: 2 }
   → Server calls OpenAI for chunk 2 → receives chunk summary
   → SSE: { status: "merging" }
   → Server calls OpenAI to merge chunk summaries
   → SSE: { status: "done", summary: { tldr: "...", points: [...], markdown: "..." } }
Steps 10-11 same as above
```

### Cache Hit Path
```
Steps 1-6 same as above
6. Side panel checks cache: chrome.storage.local.get("summary:abc123")
   → Cache hit! Returns stored CachedSummary
7. Side panel transitions directly to "summary-ready" state
   → Displays cached TL;DR and bullet points
   → No API calls made
```

## Project Structure

```
hermes/
├── docs/
│   ├── requirements/
│   │   └── REQUIREMENTS.md
│   ├── architecture/
│   │   └── ARCHITECTURE.md
│   ├── conventions/
│   │   └── CONVENTIONS.md
│   └── tasks/
│       └── TASKS.md
│
├── extension/                    # Chrome Extension (Manifest V3)
│   ├── public/
│   │   ├── manifest.json        # Extension manifest
│   │   └── icons/               # Extension icons (16, 48, 128px)
│   ├── src/
│   │   ├── sidepanel/           # Side panel React app
│   │   │   ├── App.tsx
│   │   │   ├── components/
│   │   │   │   ├── VideoInfo.tsx
│   │   │   │   ├── Summary.tsx
│   │   │   │   ├── Progress.tsx
│   │   │   │   └── Actions.tsx
│   │   │   ├── hooks/
│   │   │   │   ├── useVideoDetection.ts
│   │   │   │   ├── useSummarize.ts
│   │   │   │   └── useSettings.ts
│   │   │   ├── index.html
│   │   │   └── index.tsx
│   │   ├── options/
│   │   │   ├── Options.tsx
│   │   │   ├── index.html
│   │   │   └── index.tsx
│   │   ├── background/
│   │   │   └── index.ts
│   │   ├── content/
│   │   │   └── index.ts
│   │   ├── lib/
│   │   │   ├── api.ts
│   │   │   ├── cache.ts
│   │   │   ├── messages.ts
│   │   │   └── types.ts
│   │   └── styles/
│   │       └── globals.css
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── package.json
│
├── server/                       # Python/FastAPI Backend
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py              # FastAPI app creation + CORS + startup
│   │   ├── config.py            # Pydantic BaseSettings (env validation)
│   │   ├── models.py            # Pydantic request/response models
│   │   ├── routes/
│   │   │   ├── __init__.py
│   │   │   ├── transcript.py    # POST /api/transcript
│   │   │   ├── summarize.py     # POST /api/summarize (SSE)
│   │   │   ├── save.py          # POST /api/save
│   │   │   └── health.py        # GET /api/health
│   │   └── services/
│   │       ├── __init__.py
│   │       ├── youtube.py       # youtube-transcript-api wrapper
│   │       ├── openai_service.py # OpenAI LLM service
│   │       ├── gemini_service.py # Gemini LLM service
│   │       └── vault.py         # File writing to Obsidian vault
│   ├── Dockerfile               # Multi-stage build
│   ├── .dockerignore
│   ├── .env.example
│   ├── pyproject.toml           # Project config + dependencies
│   └── requirements.txt         # Pinned dependencies for Docker
│
├── docker-compose.yml
├── .gitignore
├── CLAUDE.md
└── README.md
```

## Tech Stack

### Extension
| Technology | Purpose | Version |
|-----------|---------|---------|
| TypeScript | Language | ^5.7 |
| React | Side panel UI | ^18.3 |
| Tailwind CSS | Styling (v4, Vite plugin) | ^4.0 |
| Vite | Build tool | ^5.4 |
| @crxjs/vite-plugin | Chrome extension Vite integration | ^2.0.0-beta |
| @types/chrome | Chrome API types | latest |
| Chrome Manifest V3 | Extension platform | — |

### Server
| Technology | Purpose |
|-----------|---------|
| Python | Language (3.12+) |
| FastAPI | Async HTTP framework with auto-validation |
| Pydantic | Request/response validation + settings |
| uvicorn | ASGI server |
| openai | OpenAI Python SDK |
| google-genai | Google Gemini SDK |
| youtube-transcript-api | YouTube transcript fetching |
| sse-starlette | Server-Sent Events for FastAPI |
| python-dotenv | Environment variable loading (dev) |

### Infrastructure
| Technology | Purpose |
|-----------|---------|
| Docker | Server containerization |
| docker-compose | Orchestration + vault volume |
| Python 3.12 slim | Base image (multi-stage build) |
