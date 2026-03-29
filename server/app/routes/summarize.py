import asyncio
import json
import logging
from collections.abc import AsyncGenerator

from fastapi import APIRouter, Depends, Request
from sse_starlette.sse import EventSourceResponse

from app.config import Settings, get_settings
from app.models import SummarizeRequest
from app.services import gemini_service, openai_service

logger = logging.getLogger(__name__)

router = APIRouter()


async def _summarize_stream(
    request: Request,
    data: SummarizeRequest,
    settings: Settings,
) -> AsyncGenerator[str, None]:
    progress_queue: asyncio.Queue[dict | None] = asyncio.Queue()

    async def on_progress(event: dict) -> None:
        await progress_queue.put(event)

    async def run_summarization() -> None:
        try:
            logger.info(
                "[summarize] provider=%s chapters=%s chapter_titles=%s",
                settings.llm_provider,
                len(data.chapters) if data.chapters else 0,
                [ch.title for ch in data.chapters] if data.chapters else [],
            )
            if settings.llm_provider == "gemini":
                result = await gemini_service.summarize_with_chunking(
                    data.transcript, data.video_title, data.channel_name,
                    settings, on_progress, data.chapters,
                )
            else:
                result = await openai_service.summarize_with_chunking(
                    data.transcript, data.video_title, data.channel_name,
                    settings, on_progress, data.chapters,
                )
            logger.info(
                "[summarize] result chapters=%s tldr_len=%d points=%d",
                len(result.chapters) if result.chapters else 0,
                len(result.tldr),
                len(result.points),
            )
            await progress_queue.put({
                "status": "done",
                "summary": result.model_dump(by_alias=True),
            })
        except Exception as exc:
            logger.exception("[summarize] error: %s", exc)
            await progress_queue.put({"status": "error", "message": str(exc)})
        finally:
            await progress_queue.put(None)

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
