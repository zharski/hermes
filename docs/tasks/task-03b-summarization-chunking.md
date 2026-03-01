---
id: task-03b
title: "Add chunking pipeline for long transcripts"
status: pending
priority: high
blocked_by: [task-03a]
blocks: [task-07]
packages_required:
  pip: []
  npm: []
files:
  create: []
  modify:
    - server/app/services/openai_service.py
    - server/app/services/gemini_service.py
    - server/app/routes/summarize.py
---

# Task 03b: Summarization Chunking Pipeline

## Objective

Add token estimation, transcript chunking with overlap, per-chunk summarization, and merge pipeline to handle long videos (1hr+) that exceed the LLM context window. Builds on the single-call foundation from Task 03a.

## Prerequisites

- [ ] Task 03a (summarization core) is complete
- [ ] Single-call summarization works for both OpenAI and Gemini

## Dependencies

None — uses only existing packages (openai, google-genai) from Task 03a.

## Implementation Steps

### Step 1: Implement chunking utility

**What:** Split transcript text into chunks based on estimated token count, with overlap between chunks to maintain context continuity.

**File:** `server/app/services/openai_service.py` (add to existing file)

**Code pattern:**
```python
def chunk_transcript(text: str, chunk_size: int, overlap: int) -> list[str]:
    """Split transcript into token-estimated chunks with overlap.

    Args:
        text: Full transcript text.
        chunk_size: Max estimated tokens per chunk.
        overlap: Overlap in estimated tokens between consecutive chunks.
    """
    words = text.split()
    # Convert token targets to word counts (inverse of estimation)
    words_per_chunk = int(chunk_size / 0.75)
    overlap_words = int(overlap / 0.75)

    chunks: list[str] = []
    start = 0
    while start < len(words):
        end = start + words_per_chunk
        chunk = " ".join(words[start:end])
        chunks.append(chunk)
        start = end - overlap_words
        if start >= len(words):
            break

    return chunks
```

**Key points:**
- Token estimation is `words * 0.75`, so inverse is `tokens / 0.75` to get word count
- Overlap ensures context isn't lost at chunk boundaries
- Chunks are plain text strings — no special markers

### Step 2: Add chunked summarization to OpenAI service

**What:** If transcript exceeds `chunk_token_size`, split into chunks, summarize each, then merge.

**File:** `server/app/services/openai_service.py` (add to existing file)

**Code pattern:**
```python
from collections.abc import Callable, Awaitable

ProgressCallback = Callable[[dict], Awaitable[None]]

MERGE_PROMPT = (
    "You are given multiple section summaries from a single YouTube video transcript. "
    "Combine them into one cohesive brief digest with a TL;DR (2-3 sentences) "
    "followed by bullet points of the main ideas. Remove redundancy."
)


async def summarize_with_chunking(
    transcript: str,
    video_title: str,
    channel_name: str,
    settings: Settings,
    on_progress: ProgressCallback | None = None,
) -> SummaryResult:
    """Summarize with chunking for long transcripts."""
    estimated = estimate_tokens(transcript)

    if estimated <= settings.chunk_token_size:
        # Short transcript — single call
        if on_progress:
            await on_progress({"status": "summarizing"})
        return await summarize_single(
            transcript, video_title, channel_name, settings
        )

    # Long transcript — chunk, summarize each, merge
    chunks = chunk_transcript(
        transcript, settings.chunk_token_size, settings.chunk_overlap_tokens
    )
    total = len(chunks)
    chunk_summaries: list[str] = []

    client = AsyncOpenAI(api_key=settings.openai_api_key)

    for i, chunk in enumerate(chunks, 1):
        if on_progress:
            await on_progress({
                "status": "summarizing",
                "chunk": i,
                "totalChunks": total,
            })

        user_content = (
            f"Video: {video_title}\n"
            f"Channel: {channel_name}\n"
            f"(Part {i}/{total})\n\n"
            f"Transcript:\n{chunk}"
        )

        response = await client.chat.completions.create(
            model=settings.openai_model,
            messages=[
                {"role": "system", "content": settings.summary_prompt},
                {"role": "user", "content": user_content},
            ],
        )
        chunk_summaries.append(response.choices[0].message.content or "")

    # Merge step
    if on_progress:
        await on_progress({"status": "merging"})

    combined = "\n\n---\n\n".join(
        f"Section {i}:\n{s}" for i, s in enumerate(chunk_summaries, 1)
    )

    merge_response = await client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {"role": "system", "content": MERGE_PROMPT},
            {"role": "user", "content": combined},
        ],
    )

    merged_output = merge_response.choices[0].message.content or ""
    return _parse_summary(merged_output, video_title, channel_name, settings)
```

**Key points:**
- `on_progress` callback fires for each chunk and merge step — used by the route to yield SSE events
- Chunk summaries are concatenated with section labels before merging
- `MERGE_PROMPT` instructs the LLM to unify the summaries and remove redundancy
- Falls through to `summarize_single` if transcript fits in one call

### Step 3: Add chunked summarization to Gemini service

**What:** Same chunking logic for Gemini provider.

**File:** `server/app/services/gemini_service.py` (add to existing file)

**Code pattern:**
```python
from collections.abc import Callable, Awaitable

from app.services.openai_service import (
    estimate_tokens,
    chunk_transcript,
    _parse_summary,
    MERGE_PROMPT,
    ProgressCallback,
)


async def summarize_with_chunking(
    transcript: str,
    video_title: str,
    channel_name: str,
    settings: Settings,
    on_progress: ProgressCallback | None = None,
) -> SummaryResult:
    """Summarize with chunking for long transcripts (Gemini)."""
    estimated = estimate_tokens(transcript)

    if estimated <= settings.chunk_token_size:
        if on_progress:
            await on_progress({"status": "summarizing"})
        return await summarize_single(
            transcript, video_title, channel_name, settings
        )

    chunks = chunk_transcript(
        transcript, settings.chunk_token_size, settings.chunk_overlap_tokens
    )
    total = len(chunks)
    chunk_summaries: list[str] = []

    client = genai.Client(api_key=settings.gemini_api_key)

    for i, chunk in enumerate(chunks, 1):
        if on_progress:
            await on_progress({
                "status": "summarizing",
                "chunk": i,
                "totalChunks": total,
            })

        user_content = (
            f"Video: {video_title}\n"
            f"Channel: {channel_name}\n"
            f"(Part {i}/{total})\n\n"
            f"Transcript:\n{chunk}"
        )

        response = await client.aio.models.generate_content(
            model=settings.gemini_model,
            contents=user_content,
            config=genai.types.GenerateContentConfig(
                system_instruction=settings.summary_prompt,
            ),
        )
        chunk_summaries.append(response.text or "")

    if on_progress:
        await on_progress({"status": "merging"})

    combined = "\n\n---\n\n".join(
        f"Section {i}:\n{s}" for i, s in enumerate(chunk_summaries, 1)
    )

    merge_response = await client.aio.models.generate_content(
        model=settings.gemini_model,
        contents=combined,
        config=genai.types.GenerateContentConfig(
            system_instruction=MERGE_PROMPT,
        ),
    )

    merged_output = merge_response.text or ""
    return _parse_summary(merged_output, video_title, channel_name, settings)
```

### Step 4: Update summarize route for chunking + progress

**What:** Update the SSE stream generator to use `summarize_with_chunking` and relay progress events.

**File:** `server/app/routes/summarize.py` (modify existing)

**Code pattern:**
```python
import asyncio
import json
from collections.abc import AsyncGenerator

from fastapi import APIRouter, Depends, Request
from sse_starlette.sse import EventSourceResponse

from app.config import Settings, get_settings
from app.models import SummarizeRequest
from app.services import openai_service, gemini_service

router = APIRouter()


async def _summarize_stream(
    request: Request,
    data: SummarizeRequest,
    settings: Settings,
) -> AsyncGenerator[str, None]:
    progress_queue: asyncio.Queue[dict] = asyncio.Queue()

    async def on_progress(event: dict) -> None:
        await progress_queue.put(event)

    async def run_summarization() -> None:
        try:
            if settings.llm_provider == "gemini":
                result = await gemini_service.summarize_with_chunking(
                    data.transcript, data.video_title, data.channel_name,
                    settings, on_progress,
                )
            else:
                result = await openai_service.summarize_with_chunking(
                    data.transcript, data.video_title, data.channel_name,
                    settings, on_progress,
                )
            await progress_queue.put({
                "status": "done",
                "summary": result.model_dump(by_alias=True),
            })
        except Exception as exc:
            await progress_queue.put({"status": "error", "message": str(exc)})
        finally:
            await progress_queue.put(None)  # Sentinel

    task = asyncio.create_task(run_summarization())

    try:
        while True:
            if await request.is_disconnected():
                task.cancel()
                return
            event = await progress_queue.get()
            if event is None:
                return
            yield json.dumps(event)
    except asyncio.CancelledError:
        task.cancel()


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
- Uses `asyncio.Queue` to decouple summarization from SSE streaming
- Progress callback pushes events to the queue, generator yields them as SSE
- `None` sentinel signals completion
- Client disconnect detection cancels the summarization task
- `asyncio.create_task` runs summarization concurrently with SSE yielding

## Files Reference

| File | Action | Description |
|------|--------|-------------|
| `server/app/services/openai_service.py` | Modify | Add chunking, merge, progress callback |
| `server/app/services/gemini_service.py` | Modify | Add chunking with Gemini API |
| `server/app/routes/summarize.py` | Modify | Queue-based SSE with chunking progress |

## Verification

```bash
# Start server
cd server && uvicorn app.main:app --port 3000 --reload

# Test with short transcript (should use single call)
curl -N -X POST http://localhost:3000/api/summarize \
  -H 'Content-Type: application/json' \
  -d '{"transcript":"Short test transcript.","videoTitle":"Test","channelName":"Test"}'
# Expected: summarizing → done

# Test with very long transcript (simulate by generating long text)
python3 -c "print('{\"transcript\":\"' + 'word ' * 200000 + '\",\"videoTitle\":\"Long Video\",\"channelName\":\"Test\"}')" | \
  curl -N -X POST http://localhost:3000/api/summarize \
    -H 'Content-Type: application/json' \
    -d @-
# Expected: summarizing chunk 1/N → ... → merging → done

# Test client disconnect (Ctrl+C during streaming)
# Expected: server log shows cancellation, no error
```

## Success Criteria

- [ ] Short transcripts: single LLM call (no chunking)
- [ ] Long transcripts: chunked summarization with progress events per chunk
- [ ] Merge step combines chunk summaries into cohesive output
- [ ] SSE events include `chunk` and `totalChunks` for chunked summarization
- [ ] `merging` status event sent before merge step
- [ ] Client disconnect cancels in-flight LLM calls
- [ ] Both OpenAI and Gemini providers support chunking

## Notes for Agent

- **No new packages needed** — this task builds on packages from Task 03a.
- The chunking threshold is `CHUNK_TOKEN_SIZE` from settings (default 100000 tokens). The chunk size is the same value — we split at that boundary. The overlap is `CHUNK_OVERLAP_TOKENS` (default 2000).
- Token estimation is approximate. Off by 20% is fine — the goal is to avoid exceeding context windows, not to be precise.
- The merge prompt is hardcoded (not configurable). This is intentional — the merge step has a specific job (combine summaries) that shouldn't be user-configurable.
- When testing chunking, you need a transcript that exceeds ~133k words (100k tokens / 0.75). Real-world 2hr+ videos can hit this.
- The `asyncio.Queue` pattern is used instead of directly yielding from the callback because `sse-starlette` consumes the async generator on its own schedule, and we need to decouple the LLM calls from the SSE output.
