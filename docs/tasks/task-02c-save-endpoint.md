---
id: task-02c
title: "Build Obsidian save endpoint"
status: pending
priority: high
blocked_by: [task-02a]
blocks: [task-08]
packages_required:
  pip: []
  npm: []
files:
  create:
    - server/app/services/vault.py
    - server/app/routes/save.py
  modify:
    - server/app/main.py
---

# Task 02c: Obsidian Save Endpoint

## Objective

Build the `POST /api/save` endpoint that writes markdown files to the Docker-mounted Obsidian vault directory. Includes filename sanitization and directory creation.

## Prerequisites

- [ ] Task 02a (server foundation) is complete
- [ ] FastAPI app starts and health endpoint works

## Dependencies

None — uses only Python standard library (`pathlib`, `re`).

## Implementation Steps

### Step 1: Implement vault service

**What:** File writing service with filename sanitization and directory management.

**File:** `server/app/services/vault.py`

**Code pattern:**
```python
import re
from pathlib import Path

from app.config import Settings


def sanitize_filename(name: str) -> str:
    """Sanitize a string for use as a filename.

    - Strip leading/trailing whitespace
    - Replace special characters with hyphens
    - Collapse multiple hyphens
    - Truncate to 200 characters
    """
    name = name.strip()
    name = re.sub(r'[^\w\s-]', '-', name)
    name = re.sub(r'[-\s]+', '-', name)
    name = name.strip('-')
    return name[:200]


def save_note(content: str, filename: str, settings: Settings) -> str:
    """Write a markdown file to the Obsidian vault.

    Returns the full path of the written file.

    Raises:
        ValueError: If content or filename is empty.
        OSError: If file write fails.
    """
    if not content.strip():
        raise ValueError("Content cannot be empty")
    if not filename.strip():
        raise ValueError("Filename cannot be empty")

    safe_name = sanitize_filename(filename)
    if not safe_name:
        raise ValueError("Filename contains no valid characters")

    vault_dir = Path(settings.vault_path) / settings.vault_subfolder
    vault_dir.mkdir(parents=True, exist_ok=True)

    file_path = vault_dir / f"{safe_name}.md"
    file_path.write_text(content, encoding="utf-8")

    return str(file_path)
```

**Key points:**
- Uses `pathlib.Path` (not `os.path`) per project conventions
- `mkdir(parents=True, exist_ok=True)` creates the full directory tree if needed
- Filename sanitization: removes special chars, collapses whitespace/hyphens, truncates to 200 chars
- Settings passed as parameter (not imported directly) for testability

**Validation:** Call `save_note("# Test", "My Video Title!", settings)` → creates `/vault/Hermes/My-Video-Title.md`.

### Step 2: Implement save route

**What:** POST endpoint that accepts markdown content and filename, writes to vault.

**File:** `server/app/routes/save.py`

**Code pattern:**
```python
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
        path = save_note(request.content, request.filename, settings)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"Failed to write file: {exc}") from exc
    return SaveResponse(success=True, path=path)
```

**Key points:**
- Uses `Depends(get_settings)` for dependency injection (testable, consistent with conventions)
- Maps `ValueError` → 400, `OSError` → 500
- Returns the full file path so the extension can confirm the save location

**Validation:** POST with content and filename returns success + path.

### Step 3: Register router in main.py

**What:** Add the save router to the FastAPI app.

**File:** `server/app/main.py` — add import and `app.include_router()`:

```python
from app.routes import health, save  # add save

# ... existing code ...

app.include_router(save.router, prefix="/api")
```

**Validation:** Swagger docs show the new POST /api/save endpoint.

## Files Reference

| File | Action | Description |
|------|--------|-------------|
| `server/app/services/vault.py` | Create | Vault writing service with filename sanitization |
| `server/app/routes/save.py` | Create | POST /api/save endpoint |
| `server/app/main.py` | Modify | Register save router |

## Verification

```bash
# Start server
cd server && uvicorn app.main:app --port 3000 --reload

# Test save (create a temp vault directory first)
mkdir -p /tmp/test-vault
VAULT_PATH=/tmp/test-vault uvicorn app.main:app --port 3000 --reload

curl -X POST http://localhost:3000/api/save \
  -H 'Content-Type: application/json' \
  -d '{"content":"# Test Note\nThis is a test.","filename":"test-note"}'
# Expected: {"success":true,"path":"/tmp/test-vault/Hermes/test-note.md"}

# Verify file was created
cat /tmp/test-vault/Hermes/test-note.md
# Expected: # Test Note\nThis is a test.

# Test filename sanitization
curl -X POST http://localhost:3000/api/save \
  -H 'Content-Type: application/json' \
  -d '{"content":"# Test","filename":"My Video: The Best (2024) | Review!!!"}'
# Expected: filename sanitized to "My-Video-The-Best-2024-Review"

# Test empty content
curl -X POST http://localhost:3000/api/save \
  -H 'Content-Type: application/json' \
  -d '{"content":"","filename":"test"}'
# Expected: 400 error

# Test missing fields
curl -X POST http://localhost:3000/api/save \
  -H 'Content-Type: application/json' \
  -d '{}'
# Expected: 422 validation error
```

## Success Criteria

- [ ] `POST /api/save` writes `.md` file to `{VAULT_PATH}/{VAULT_SUBFOLDER}/`
- [ ] Filename is sanitized (special chars removed, hyphens, truncated)
- [ ] Directory is created if it doesn't exist
- [ ] 400 for empty content or filename
- [ ] 422 for missing required fields
- [ ] 500 for file system errors
- [ ] Response includes the full path of the written file

## Notes for Agent

- **No packages needed** — this task uses only Python stdlib (`pathlib`, `re`).
- Use `pathlib.Path` throughout, never `os.path` (project convention).
- The vault path in Docker will be `/vault` (mounted as a volume). For local development/testing, use a temp directory.
- Be careful with filename sanitization — it must handle Unicode, very long names, and names that are entirely special characters.
- The `Settings` object is injected via `Depends(get_settings)` — do not import `get_settings()` and call it directly inside the service function. Pass settings as a parameter instead.
