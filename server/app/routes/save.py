from fastapi import APIRouter, Depends, HTTPException

from app.config import Settings, get_settings
from app.models import SaveRequest, SaveResponse
from app.services.vault import save_note

router = APIRouter()


@router.post("/save", response_model=SaveResponse)
async def save_to_vault(
    request: SaveRequest,
    settings: Settings = Depends(get_settings),
) -> SaveResponse:
    try:
        path = save_note(request.content, request.filename, settings, request.subfolder)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"Failed to write file: {exc}") from exc
    return SaveResponse(success=True, path=path)
