from google import genai

from app.config import Settings
from app.models import SummaryResult
from app.services.openai_service import (
    MERGE_PROMPT,
    ProgressCallback,
    _parse_summary,
    chunk_transcript,
    estimate_tokens,
)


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
