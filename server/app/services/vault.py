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


def save_note(content: str, filename: str, settings: Settings, subfolder: str | None = None) -> str:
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
    if subfolder:
        vault_dir = vault_dir / subfolder
    vault_dir.mkdir(parents=True, exist_ok=True)

    file_path = vault_dir / f"{safe_name}.md"
    file_path.write_text(content, encoding="utf-8")

    return str(file_path)
