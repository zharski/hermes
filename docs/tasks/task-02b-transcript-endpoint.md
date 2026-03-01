---
id: task-02b
title: "Build transcript fetching endpoint"
status: pending
priority: high
blocked_by: [task-02a]
blocks: [task-03a]
packages_required:
  pip: [youtube-transcript-api]
  npm: []
files:
  create:
    - server/app/services/youtube.py
    - server/app/routes/transcript.py
  modify:
    - server/app/main.py
    - server/requirements.txt
---

# Task 02b: Transcript Fetching Endpoint

## Objective

Build the `POST /api/transcript` endpoint that fetches YouTube video transcripts using the `youtube-transcript-api` Python package. This endpoint accepts a video ID and returns the full transcript text plus timed segments.

## Prerequisites

- [ ] Task 02a (server foundation) is complete
- [ ] FastAPI app starts and health endpoint works

## Dependencies

**Packages requiring user approval:**
- `youtube-transcript-api` — fetches YouTube transcripts without Data API/OAuth

Add to `server/requirements.txt`:
```
youtube-transcript-api>=1.0,<2
```

## Implementation Steps

### Step 1: Implement YouTube service

**What:** Wrapper around `youtube-transcript-api` that handles fetching and error mapping.

**File:** `server/app/services/youtube.py`

**Code pattern:**
```python
from youtube_transcript_api import YouTubeTranscriptApi

from app.models import TranscriptResponse, TranscriptSegment


def get_transcript(video_id: str) -> TranscriptResponse:
    """Fetch transcript for a YouTube video.

    Raises:
        ValueError: If video_id is empty or invalid format.
        LookupError: If no captions are available for the video.
        ConnectionError: If YouTube fetch fails.
    """
    if not video_id or not video_id.strip():
        raise ValueError("video_id is required")

    try:
        segments_raw = YouTubeTranscriptApi.get_transcript(video_id)
    except Exception as exc:
        # Map youtube-transcript-api exceptions to our error types
        exc_name = type(exc).__name__
        if "NoTranscriptFound" in exc_name or "TranscriptsDisabled" in exc_name:
            raise LookupError(f"No captions available for video {video_id}") from exc
        if "VideoUnavailable" in exc_name:
            raise LookupError(f"Video {video_id} is unavailable") from exc
        raise ConnectionError(f"Failed to fetch transcript: {exc}") from exc

    segments = [
        TranscriptSegment(
            text=s["text"],
            offset=s["start"],
            duration=s["duration"],
        )
        for s in segments_raw
    ]
    full_text = " ".join(s.text for s in segments)

    return TranscriptResponse(transcript=full_text, segments=segments)
```

**Key points:**
- `youtube-transcript-api` returns a list of `{"text", "start", "duration"}` dicts
- Map library-specific exceptions to standard Python exception types for clean error handling in the route
- Join all segment texts with spaces for the full transcript string

**Validation:** Call `get_transcript("dQw4w9WgXcQ")` and verify it returns a TranscriptResponse.

### Step 2: Implement transcript route

**What:** POST endpoint that accepts `{ videoId }` and returns transcript data.

**File:** `server/app/routes/transcript.py`

**Code pattern:**
```python
from fastapi import APIRouter, HTTPException

from app.models import TranscriptRequest, TranscriptResponse
from app.services.youtube import get_transcript

router = APIRouter()


@router.post("/transcript", response_model=TranscriptResponse)
async def fetch_transcript(request: TranscriptRequest) -> TranscriptResponse:
    try:
        return get_transcript(request.video_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ConnectionError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
```

**Key points:**
- Pydantic handles input validation (videoId is required string)
- Map service exceptions to appropriate HTTP status codes
- `async def` even though the youtube service is sync — FastAPI runs sync functions in a thread pool automatically

**Validation:** POST with valid video ID returns transcript; POST with invalid ID returns 404.

### Step 3: Register router in main.py

**What:** Add the transcript router to the FastAPI app.

**File:** `server/app/main.py` — add import and `app.include_router()`:

```python
from app.routes import health, transcript

# ... existing code ...

app.include_router(transcript.router, prefix="/api")
```

**Validation:** Swagger docs at `/docs` show the new POST /api/transcript endpoint.

## Files Reference

| File | Action | Description |
|------|--------|-------------|
| `server/app/services/youtube.py` | Create | YouTube transcript fetching service |
| `server/app/routes/transcript.py` | Create | POST /api/transcript endpoint |
| `server/app/main.py` | Modify | Register transcript router |
| `server/requirements.txt` | Modify | Add youtube-transcript-api |

## Verification

```bash
# Start server
cd server && uvicorn app.main:app --port 3000 --reload

# Test with a known video (Rick Astley - Never Gonna Give You Up)
curl -X POST http://localhost:3000/api/transcript \
  -H 'Content-Type: application/json' \
  -d '{"videoId":"dQw4w9WgXcQ"}'
# Expected: {"transcript":"...","segments":[{"text":"...","offset":0.0,"duration":...},...]}

# Test with invalid video ID
curl -X POST http://localhost:3000/api/transcript \
  -H 'Content-Type: application/json' \
  -d '{"videoId":"INVALID_ID_123"}'
# Expected: 404 with error message

# Test with missing videoId
curl -X POST http://localhost:3000/api/transcript \
  -H 'Content-Type: application/json' \
  -d '{}'
# Expected: 422 (Pydantic validation error)

# Check Swagger docs
open http://localhost:3000/docs
```

## Success Criteria

- [ ] `POST /api/transcript` with valid video ID returns transcript + segments
- [ ] Response JSON uses camelCase keys (`videoId`, not `video_id`)
- [ ] 404 returned for videos without captions
- [ ] 400 returned for empty/invalid video ID
- [ ] 422 returned for missing required fields
- [ ] Swagger docs show the endpoint with request/response schemas

## Notes for Agent

- **Do NOT install packages** until user explicitly approves.
- The `youtube-transcript-api` package API may have changed since the docs were written. Check the actual import paths and method signatures after installing.
- The service function is synchronous (`def`, not `async def`). FastAPI handles this correctly by running it in a threadpool. Do not add `asyncio.to_thread()` manually.
- Error handling: the youtube-transcript-api raises its own exception classes. Since we don't want to couple our route to library-specific exceptions, the service maps them to standard Python types (`ValueError`, `LookupError`, `ConnectionError`).
- The request body uses `videoId` (camelCase) from the extension but `video_id` (snake_case) in Python — the `CamelModel` base handles this automatically.
