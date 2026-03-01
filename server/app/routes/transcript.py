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
