from pydantic import BaseModel, ConfigDict


def _to_camel(name: str) -> str:
    parts = name.split("_")
    return parts[0] + "".join(word.capitalize() for word in parts[1:])


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)


# --- Transcript ---


class TranscriptRequest(CamelModel):
    video_id: str


class TranscriptSegment(CamelModel):
    text: str
    offset: float
    duration: float


class TranscriptResponse(CamelModel):
    transcript: str
    segments: list[TranscriptSegment]


# --- Summarize ---


class ChapterInput(CamelModel):
    title: str
    start_seconds: int


class ChapterSummary(CamelModel):
    title: str
    timestamp: str
    points: list[str]


class SummarizeRequest(CamelModel):
    transcript: str
    video_title: str
    channel_name: str
    chapters: list[ChapterInput] | None = None


class SummaryResult(CamelModel):
    tldr: str
    points: list[str]
    chapters: list[ChapterSummary] | None = None
    markdown: str


# --- Save ---


class SaveRequest(CamelModel):
    content: str
    filename: str
    subfolder: str | None = None


class SaveResponse(CamelModel):
    success: bool
    path: str


# --- Health ---


class HealthResponse(BaseModel):
    status: str
