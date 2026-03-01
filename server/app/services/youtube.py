from youtube_transcript_api import YouTubeTranscriptApi

from app.models import TranscriptResponse, TranscriptSegment

_api = YouTubeTranscriptApi()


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
        result = _api.fetch(video_id)
    except Exception as exc:
        exc_name = type(exc).__name__
        if "NoTranscriptFound" in exc_name or "TranscriptsDisabled" in exc_name:
            raise LookupError(f"No captions available for video {video_id}") from exc
        if "VideoUnavailable" in exc_name:
            raise LookupError(f"Video {video_id} is unavailable") from exc
        raise ConnectionError(f"Failed to fetch transcript: {exc}") from exc

    segments = [
        TranscriptSegment(
            text=snippet.text,
            offset=snippet.start,
            duration=snippet.duration,
        )
        for snippet in result
    ]
    full_text = " ".join(s.text for s in segments)

    return TranscriptResponse(transcript=full_text, segments=segments)
