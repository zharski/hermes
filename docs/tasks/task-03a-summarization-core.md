---
id: task-03a
title: "Build summarization core with LLM provider abstraction"
status: pending
priority: high
blocked_by: [task-02b]
blocks: [task-03b]
packages_required:
  pip: [openai, google-genai, sse-starlette]
  npm: []
files:
  create:
    - server/app/services/openai_service.py
    - server/app/services/gemini_service.py
    - server/app/routes/summarize.py
  modify:
    - server/app/main.py
    - server/requirements.txt
---

# Task 03a: Summarization Core — LLM Providers + SSE Endpoint

## Objective

Build the `POST /api/summarize` endpoint with LLM provider abstraction (OpenAI and Gemini), single-call summarization for short transcripts, and SSE streaming for progress updates. Chunking for long transcripts is handled in Task 03b.

## Prerequisites

- [ ] Task 02b (transcript endpoint) is complete
- [ ] Server starts, health and transcript endpoints work

## Dependencies

**Packages requiring user approval:**
- `openai` — OpenAI Python SDK (async client)
- `google-genai` — Google Gemini SDK
- `sse-starlette` — SSE support for FastAPI (EventSourceResponse)

Add to `server/requirements.txt`:
```
openai>=1.60,<2
google-genai>=1.0,<2
sse-starlette>=2.2,<3
```

## Implementation Steps

### Step 1: Implement OpenAI service

**What:** Async OpenAI client that summarizes transcript text using the configured model and prompt.

**File:** `server/app/services/openai_service.py`

**Code pattern:**
```python
import math
from collections.abc import AsyncGenerator

from openai import AsyncOpenAI

from app.config import Settings
from app.models import SummaryResult


def estimate_tokens(text: str) -> int:
    return math.ceil(len(text.split()) * 0.75)


async def summarize_single(
    transcript: str,
    video_title: str,
    channel_name: str,
    settings: Settings,
) -> SummaryResult:
    """Summarize a transcript in a single LLM call."""
    client = AsyncOpenAI(api_key=settings.openai_api_key)

    user_content = (
        f"Video: {video_title}\n"
        f"Channel: {channel_name}\n\n"
        f"Transcript:\n{transcript}"
    )

    response = await client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {"role": "system", "content": settings.summary_prompt},
            {"role": "user", "content": user_content},
        ],
    )

    raw_output = response.choices[0].message.content or ""
    return _parse_summary(raw_output, video_title, channel_name, settings)


def _parse_summary(
    raw: str,
    title: str,
    channel: str,
    settings: Settings,
) -> SummaryResult:
    """Parse LLM output into structured SummaryResult."""
    # Split on "Key Points", "Main Ideas", "Bullet Points", or similar headers
    lines = raw.strip().split("\n")
    tldr_lines: list[str] = []
    points: list[str] = []
    in_points = False

    for line in lines:
        stripped = line.strip()
        if stripped.lower().startswith(("##", "**key", "**main", "- ")):
            if stripped.startswith("- ") and not in_points:
                in_points = True
        if in_points and stripped.startswith("- "):
            points.append(stripped.removeprefix("- ").strip())
        elif not in_points and stripped and not stripped.startswith("#"):
            tldr_lines.append(stripped)

    tldr = " ".join(tldr_lines).strip()
    if not tldr and not points:
        # Fallback: use entire output as TL;DR
        tldr = raw.strip()

    points_md = "\n".join(f"- {p}" for p in points) if points else ""

    markdown = (
        settings.summary_template
        .replace("{{title}}", title)
        .replace("{{channel}}", channel)
        .replace("{{tldr}}", tldr)
        .replace("{{points}}", points_md)
    )

    return SummaryResult(tldr=tldr, points=points, markdown=markdown)
```

**Key points:**
- `AsyncOpenAI` for non-blocking API calls
- Token estimation: `word_count * 0.75` (no tiktoken)
- `_parse_summary` extracts TL;DR and bullet points from freeform LLM output
- Template substitution uses `{{placeholder}}` format from settings
- Client created per-call (stateless — no connection pooling needed for LLM APIs)

### Step 2: Implement Gemini service

**What:** Async Gemini client with the same interface as the OpenAI service.

**File:** `server/app/services/gemini_service.py`

**Code pattern:**
```python
from google import genai

from app.config import Settings
from app.models import SummaryResult
from app.services.openai_service import _parse_summary


async def summarize_single(
    transcript: str,
    video_title: str,
    channel_name: str,
    settings: Settings,
) -> SummaryResult:
    """Summarize a transcript in a single Gemini call."""
    client = genai.Client(api_key=settings.gemini_api_key)

    user_content = (
        f"Video: {video_title}\n"
        f"Channel: {channel_name}\n\n"
        f"Transcript:\n{transcript}"
    )

    response = await client.aio.models.generate_content(
        model=settings.gemini_model,
        contents=user_content,
        config=genai.types.GenerateContentConfig(
            system_instruction=settings.summary_prompt,
        ),
    )

    raw_output = response.text or ""
    return _parse_summary(raw_output, video_title, channel_name, settings)
```

**Key points:**
- Uses `google-genai` SDK (the newer unified SDK, not `google-generativeai`)
- Reuses `_parse_summary` from `openai_service` — same parsing logic for both providers
- `client.aio.models.generate_content` for async calls
- Same function signature as OpenAI service for interchangeability

### Step 3: Implement summarize route with SSE

**What:** POST endpoint that orchestrates LLM summarization with SSE progress streaming.

**File:** `server/app/routes/summarize.py`

**Code pattern:**
```python
import json
from collections.abc import AsyncGenerator

from fastapi import APIRouter, Depends, Request
from sse_starlette.sse import EventSourceResponse

from app.config import Settings, get_settings
from app.models import SummarizeRequest
from app.services import openai_service, gemini_service
from app.services.openai_service import estimate_tokens

router = APIRouter()


async def _summarize_stream(
    request: Request,
    data: SummarizeRequest,
    settings: Settings,
) -> AsyncGenerator[str, None]:
    """Async generator that yields SSE events during summarization."""
    try:
        yield json.dumps({"status": "summarizing"})

        if request.is_disconnected():
            return

        # Select provider
        if settings.llm_provider == "gemini":
            result = await gemini_service.summarize_single(
                data.transcript, data.video_title, data.channel_name, settings
            )
        else:
            result = await openai_service.summarize_single(
                data.transcript, data.video_title, data.channel_name, settings
            )

        yield json.dumps({
            "status": "done",
            "summary": result.model_dump(by_alias=True),
        })

    except Exception as exc:
        yield json.dumps({"status": "error", "message": str(exc)})


@router.post("/summarize")
async def summarize(
    request: Request,
    data: SummarizeRequest,
    settings: Settings = Depends(get_settings),
) -> EventSourceResponse:
    return EventSourceResponse(
        _summarize_stream(request, data, settings),
        media_type="text/event-stream",
    )
```

**Key points:**
- SSE via `sse-starlette.EventSourceResponse` wrapping an async generator
- Check `request.is_disconnected()` between operations to handle client disconnect
- Provider selection based on `settings.llm_provider`
- Error events include the exception message for debugging
- This version handles single-call only — chunking added in Task 03b

### Step 4: Register router in main.py

**What:** Add the summarize router to the FastAPI app.

**File:** `server/app/main.py` — add import and `app.include_router()`:

```python
from app.routes import health, transcript, save, summarize

# ... existing code ...

app.include_router(summarize.router, prefix="/api")
```

## Files Reference

| File | Action | Description |
|------|--------|-------------|
| `server/app/services/openai_service.py` | Create | OpenAI async summarization + parsing |
| `server/app/services/gemini_service.py` | Create | Gemini async summarization (reuses parsing) |
| `server/app/routes/summarize.py` | Create | POST /api/summarize with SSE streaming |
| `server/app/main.py` | Modify | Register summarize router |
| `server/requirements.txt` | Modify | Add openai, google-genai, sse-starlette |

## Verification

```bash
# Start server with OpenAI
cd server && uvicorn app.main:app --port 3000 --reload

# Test SSE summarization (short transcript)
curl -N -X POST http://localhost:3000/api/summarize \
  -H 'Content-Type: application/json' \
  -d '{"transcript":"This is a test transcript about cooking pasta. First boil water, add salt, cook for 8 minutes.","videoTitle":"How to Cook Pasta","channelName":"Cooking Channel"}'
# Expected: SSE events:
#   data: {"status":"summarizing"}
#   data: {"status":"done","summary":{"tldr":"...","points":[...],"markdown":"..."}}

# Test with missing fields
curl -N -X POST http://localhost:3000/api/summarize \
  -H 'Content-Type: application/json' \
  -d '{}'
# Expected: 422 validation error

# Test with invalid API key (set OPENAI_API_KEY to garbage)
# Expected: SSE event with status "error"

# Check Swagger docs
open http://localhost:3000/docs
```

## Success Criteria

- [ ] `POST /api/summarize` returns SSE stream with progress events
- [ ] OpenAI provider works with valid API key
- [ ] Gemini provider works with valid API key
- [ ] `LLM_PROVIDER` env var switches between providers
- [ ] Error events include descriptive error message
- [ ] Client disconnect is detected and stream stops
- [ ] Summary output contains `tldr`, `points`, and `markdown` fields
- [ ] Template placeholders are filled correctly

## Notes for Agent

- **Do NOT install packages** until user explicitly approves.
- The `google-genai` package is the newer unified Google AI SDK. Do NOT use `google-generativeai` (older, deprecated). Check the actual import path after installing.
- `_parse_summary` is intentionally shared between providers — extract it to a common module if the file gets too large, but for now keeping it in `openai_service.py` is fine.
- The SSE response does NOT use `response_model` — FastAPI can't validate streaming responses. The Swagger docs will show the endpoint but not the SSE event schema.
- This task implements single-call summarization only. Chunking logic (for long transcripts) is added in Task 03b on top of this foundation.
- Token estimation is a rough heuristic (`word_count * 0.75`). It doesn't need to be precise — it just needs to decide "fits in one call" vs "needs chunking".
