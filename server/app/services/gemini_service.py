from google import genai

from app.config import Settings
from app.models import ChapterInput, SummaryResult
from app.services.openai_service import (
    MERGE_PROMPT,
    ProgressCallback,
    _build_chapters_context,
    _parse_chapter_summary,
    _parse_summary,
    chunk_transcript,
    estimate_tokens,
)


async def summarize_single(
    transcript: str,
    video_title: str,
    channel_name: str,
    settings: Settings,
    chapters: list[ChapterInput] | None = None,
) -> SummaryResult:
    """Summarize a transcript in a single Gemini call."""
    client = genai.Client(api_key=settings.gemini_api_key)

    has_chapters = bool(chapters)
    system_prompt = settings.summary_prompt_chapters if has_chapters else settings.summary_prompt

    user_content = (
        f"Video: {video_title}\n"
        f"Channel: {channel_name}\n"
    )
    if has_chapters:
        user_content += f"\n{_build_chapters_context(chapters)}\n"
    user_content += f"\nTranscript:\n{transcript}"

    response = await client.aio.models.generate_content(
        model=settings.gemini_model,
        contents=user_content,
        config=genai.types.GenerateContentConfig(
            system_instruction=system_prompt,
        ),
    )

    raw_output = response.text or ""
    if has_chapters:
        return _parse_chapter_summary(raw_output, video_title, channel_name, settings)
    return _parse_summary(raw_output, video_title, channel_name, settings)


async def summarize_with_chunking(
    transcript: str,
    video_title: str,
    channel_name: str,
    settings: Settings,
    on_progress: ProgressCallback | None = None,
    chapters: list[ChapterInput] | None = None,
) -> SummaryResult:
    """Summarize with chunking for long transcripts (Gemini)."""
    estimated = estimate_tokens(transcript)

    if estimated <= settings.chunk_token_size:
        if on_progress:
            await on_progress({"status": "summarizing"})
        return await summarize_single(
            transcript, video_title, channel_name, settings, chapters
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

    has_chapters = bool(chapters)
    merge_system = settings.summary_prompt_chapters if has_chapters else MERGE_PROMPT

    combined = "\n\n---\n\n".join(
        f"Section {i}:\n{s}" for i, s in enumerate(chunk_summaries, 1)
    )
    if has_chapters:
        combined = f"{_build_chapters_context(chapters)}\n\n{combined}"

    merge_response = await client.aio.models.generate_content(
        model=settings.gemini_model,
        contents=combined,
        config=genai.types.GenerateContentConfig(
            system_instruction=merge_system,
        ),
    )

    merged_output = merge_response.text or ""
    if has_chapters:
        return _parse_chapter_summary(merged_output, video_title, channel_name, settings)
    return _parse_summary(merged_output, video_title, channel_name, settings)
