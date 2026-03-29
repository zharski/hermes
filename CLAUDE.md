# Hermes — Chrome Extension for YouTube Video Digestion

## What Is This Project?

A Chrome extension with a side panel that generates AI summaries of YouTube videos using a Dockerized Python/FastAPI backend. Users can quickly digest videos and save notes to their Obsidian vault.

**Key documents — read these before working:**
- `docs/requirements/REQUIREMENTS.md` — full functional and non-functional requirements
- `docs/architecture/ARCHITECTURE.md` — system design, data flow, component details, API contracts
- `docs/conventions/CONVENTIONS.md` — coding standards for all technologies used

## Current State

- **Dependencies: EMPTY** — extension `package.json` has empty deps; server has no Python deps yet
- **LLM providers:** OpenAI + Gemini supported (configurable via `LLM_PROVIDER` env var)

## Dependency Management

- NEVER install new packages (npm or pip) without explicit user approval first
- Always propose the package name and explain why it's needed before installing
- Prefer built-in APIs and simple implementations over adding dependencies
- If a task can be accomplished with existing dependencies or plain code, do that instead

## Architecture Summary

```
Chrome Extension (React + Tailwind sidebar)
    ↓ HTTP + SSE
Docker Container (Python / FastAPI)
    ├── POST /api/transcript  → youtube-transcript-api
    ├── POST /api/summarize   → OpenAI/Gemini + chunking + SSE progress
    ├── POST /api/save        → write .md to Obsidian vault
    └── GET  /api/health
```

- **Extension**: TypeScript + React 18 + Tailwind v4 + Vite + @crxjs/vite-plugin
- **Server**: Python 3.12 + FastAPI + Pydantic + uvicorn
- All config (API keys, prompts, templates) lives server-side in `.env`
- Extension is a pure UI client — no secrets, no LLM config
- Long transcripts handled by chunked summarize + merge
- Summaries cached in `chrome.storage.local` by video ID

## Key Conventions (Quick Reference)

**Extension (TypeScript):**
- Strict mode, no `any`, named exports only, no barrel files
- Service worker: top-level listeners only, no persistent state in variables
- Conventional commits: `feat:`, `fix:`, `refactor:`, `docs:`, `chore:`

**Server (Python):**
- Type hints on all functions, `pathlib.Path` not `os.path`
- Pydantic BaseSettings for config, Pydantic models for request/response validation
- FastAPI dependency injection (`Depends()`) for config and services
- SSE via `sse-starlette` with async generators
- snake_case Python, camelCase JSON (Pydantic alias_generator)

See `docs/conventions/CONVENTIONS.md` for full details.
