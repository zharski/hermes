import logging
import math
from collections.abc import AsyncGenerator, Awaitable, Callable

from openai import AsyncOpenAI

from app.config import Settings
from app.models import ChapterInput, ChapterSummary, SummaryResult

logger = logging.getLogger(__name__)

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


def _format_timestamp(seconds: int) -> str:
    """Format seconds into MM:SS or HH:MM:SS."""
    h, remainder = divmod(seconds, 3600)
    m, s = divmod(remainder, 60)
    if h:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m}:{s:02d}"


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


def _parse_chapter_summary(
    raw: str,
    title: str,
    channel: str,
    settings: Settings,
) -> SummaryResult:
    """Parse LLM output with chapter structure into SummaryResult."""
    lines = raw.strip().split("\n")
    tldr_lines: list[str] = []
    chapter_summaries: list[ChapterSummary] = []
    current_chapter: ChapterSummary | None = None
    found_chapter = False

    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue

        # Detect chapter heading: ## Chapter Title (timestamp)
        if stripped.startswith("##"):
            found_chapter = True
            heading = stripped.lstrip("#").strip()
            # Try to extract timestamp from parentheses
            ch_title = heading
            ch_timestamp = ""
            if "(" in heading and ")" in heading:
                paren_start = heading.rfind("(")
                paren_end = heading.rfind(")")
                ch_timestamp = heading[paren_start + 1 : paren_end].strip()
                ch_title = heading[:paren_start].strip()

            current_chapter = ChapterSummary(
                title=ch_title,
                timestamp=ch_timestamp,
                points=[],
            )
            chapter_summaries.append(current_chapter)
        elif stripped.startswith("- ") and current_chapter is not None:
            current_chapter.points.append(stripped.removeprefix("- ").strip())
        elif not found_chapter and not stripped.lower().startswith(("tl;dr", "**tl")):
            tldr_lines.append(stripped)
        elif not found_chapter:
            # Strip the TL;DR prefix and use the rest
            for prefix in ("TL;DR:", "**TL;DR:**", "**TL;DR**:", "TL;DR"):
                if stripped.startswith(prefix):
                    stripped = stripped[len(prefix):].strip()
                    break
            if stripped:
                tldr_lines.append(stripped)

    tldr = " ".join(tldr_lines).strip()
    all_points = [p for ch in chapter_summaries for p in ch.points]

    if not tldr and not chapter_summaries:
        tldr = raw.strip()

    # Build chapter markdown
    chapters_md_parts: list[str] = []
    for ch in chapter_summaries:
        header = f"### {ch.title}"
        if ch.timestamp:
            header += f" ({ch.timestamp})"
        points_str = "\n".join(f"- {p}" for p in ch.points)
        chapters_md_parts.append(f"{header}\n{points_str}")

    chapters_md = "\n\n".join(chapters_md_parts)

    markdown = (
        settings.summary_template_chapters
        .replace("{{title}}", title)
        .replace("{{channel}}", channel)
        .replace("{{tldr}}", tldr)
        .replace("{{chapters}}", chapters_md)
    )

    return SummaryResult(
        tldr=tldr,
        points=all_points,
        chapters=chapter_summaries if chapter_summaries else None,
        markdown=markdown,
    )


def _build_chapters_context(chapters: list[ChapterInput]) -> str:
    """Format chapters for inclusion in the LLM prompt."""
    lines = ["Video chapters:"]
    for ch in chapters:
        lines.append(f"- {_format_timestamp(ch.start_seconds)} {ch.title}")
    return "\n".join(lines)


async def summarize_single(
    transcript: str,
    video_title: str,
    channel_name: str,
    settings: Settings,
    chapters: list[ChapterInput] | None = None,
) -> SummaryResult:
    """Summarize a transcript in a single LLM call."""
    client = AsyncOpenAI(api_key=settings.openai_api_key)

    has_chapters = bool(chapters)
    system_prompt = settings.summary_prompt_chapters if has_chapters else settings.summary_prompt

    logger.info("[summarize_single] has_chapters=%s", has_chapters)
    logger.info("[summarize_single] system_prompt: %s", system_prompt[:200])

    user_content = (
        f"Video: {video_title}\n"
        f"Channel: {channel_name}\n"
    )
    if has_chapters:
        chapters_ctx = _build_chapters_context(chapters)
        logger.info("[summarize_single] chapters_context:\n%s", chapters_ctx)
        user_content += f"\n{chapters_ctx}\n"
    user_content += f"\nTranscript:\n{transcript}"

    response = await client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ],
    )

    raw_output = response.choices[0].message.content or ""
    logger.info("[summarize_single] raw LLM output (first 500 chars):\n%s", raw_output[:500])

    if has_chapters:
        result = _parse_chapter_summary(raw_output, video_title, channel_name, settings)
        logger.info(
            "[summarize_single] parsed chapters=%d, tldr_len=%d",
            len(result.chapters) if result.chapters else 0,
            len(result.tldr),
        )
        return result
    return _parse_summary(raw_output, video_title, channel_name, settings)


async def summarize_with_chunking(
    transcript: str,
    video_title: str,
    channel_name: str,
    settings: Settings,
    on_progress: ProgressCallback | None = None,
    chapters: list[ChapterInput] | None = None,
) -> SummaryResult:
    """Summarize with chunking for long transcripts."""
    estimated = estimate_tokens(transcript)

    if estimated <= settings.chunk_token_size:
        if on_progress:
            await on_progress({"status": "summarizing"})
        return await summarize_single(
            transcript, video_title, channel_name, settings, chapters
        )

    # For chunked transcripts, don't use chapter-aware prompts per chunk —
    # pass chapters only to the final merge step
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

    has_chapters = bool(chapters)
    merge_system = settings.summary_prompt_chapters if has_chapters else MERGE_PROMPT

    combined = "\n\n---\n\n".join(
        f"Section {i}:\n{s}" for i, s in enumerate(chunk_summaries, 1)
    )
    if has_chapters:
        combined = f"{_build_chapters_context(chapters)}\n\n{combined}"

    merge_response = await client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {"role": "system", "content": merge_system},
            {"role": "user", "content": combined},
        ],
    )

    merged_output = merge_response.choices[0].message.content or ""
    if has_chapters:
        return _parse_chapter_summary(merged_output, video_title, channel_name, settings)
    return _parse_summary(merged_output, video_title, channel_name, settings)
