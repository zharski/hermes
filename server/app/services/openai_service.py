import math
from collections.abc import AsyncGenerator, Awaitable, Callable

from openai import AsyncOpenAI

from app.config import Settings
from app.models import SummaryResult

ProgressCallback = Callable[[dict], Awaitable[None]]

MERGE_PROMPT = (
    "You are given multiple section summaries from a single YouTube video transcript. "
    "Combine them into one cohesive brief digest with a TL;DR (2-3 sentences) "
    "followed by bullet points of the main ideas. Remove redundancy."
)


def estimate_tokens(text: str) -> int:
    return math.ceil(len(text.split()) * 0.75)


def chunk_transcript(text: str, chunk_size: int, overlap: int) -> list[str]:
    """Split transcript into token-estimated chunks with overlap.

    Args:
        text: Full transcript text.
        chunk_size: Max estimated tokens per chunk.
        overlap: Overlap in estimated tokens between consecutive chunks.
    """
    words = text.split()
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


def _parse_summary(
    raw: str,
    title: str,
    channel: str,
    settings: Settings,
) -> SummaryResult:
    """Parse LLM output into structured SummaryResult."""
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
