---
id: task-01
title: "Verify project scaffolding"
status: pending
priority: critical
blocked_by: []
blocks: [task-02a]
packages_required:
  pip: []
  npm: []
files:
  create: []
  modify: []
---

# Task 01: Scaffolding Verification

## Objective

Verify the existing Python/FastAPI server scaffolding is correct and complete. Confirm all stub files exist, the directory structure matches the architecture document, and no Node.js artifacts remain from the earlier tech stack switch.

## Prerequisites

- [ ] Git repo is initialized
- [ ] `docs/architecture/ARCHITECTURE.md` is up to date (reference for expected structure)

## Dependencies

None — no packages required.

## Implementation Steps

### Step 1: Verify extension scaffolding

**What:** Confirm all extension stub files exist and match the architecture doc.

**Files to check:**
- `extension/package.json` — exists, deps empty
- `extension/tsconfig.json` — exists
- `extension/vite.config.ts` — exists
- `extension/public/manifest.json` — Manifest V3 with correct permissions
- `extension/src/background/index.ts` — stub
- `extension/src/content/index.ts` — stub
- `extension/src/sidepanel/App.tsx` — stub
- `extension/src/sidepanel/index.html` — entry point
- `extension/src/sidepanel/index.tsx` — React mount point
- `extension/src/options/Options.tsx` — stub
- `extension/src/options/index.html` — entry point
- `extension/src/options/index.tsx` — React mount point
- `extension/src/lib/types.ts` — type definitions
- `extension/src/lib/messages.ts` — message types
- `extension/src/styles/globals.css` — Tailwind entry

**Validation:** All files exist. No extra files that don't belong.

### Step 2: Verify server scaffolding

**What:** Confirm all Python server stub files exist and match the architecture doc.

**Files to check:**
- `server/pyproject.toml` — exists with project metadata
- `server/requirements.txt` — exists (empty is fine)
- `server/Dockerfile` — Python multi-stage build
- `server/.dockerignore` — Python patterns
- `server/.env.example` — all env vars listed
- `server/app/__init__.py` — empty or minimal
- `server/app/main.py` — FastAPI app stub
- `server/app/config.py` — Pydantic BaseSettings stub
- `server/app/models.py` — Pydantic models stub
- `server/app/routes/__init__.py` — empty
- `server/app/services/__init__.py` — empty

**Validation:** All files exist. Stubs contain minimal placeholder code (not full implementations).

### Step 3: Verify no Node.js artifacts remain

**What:** The server was originally scaffolded as Node.js/Express. Ensure all Node artifacts are gone.

**Check for and remove if found:**
- `server/package.json`
- `server/tsconfig.json`
- `server/src/` directory (any `.ts` or `.js` files)
- `server/node_modules/`
- Any `server/*.js` or `server/*.ts` files

**Validation:** No Node.js files remain in `server/`.

### Step 4: Verify supporting files

**What:** Check project-root files are correct.

**Files to check:**
- `docker-compose.yml` — references Python server, volume mounts
- `.gitignore` — includes Python patterns (`__pycache__`, `*.pyc`, `.env`, `venv/`)
- `CLAUDE.md` — up to date

**Validation:** All root files are consistent with Python/FastAPI architecture.

## Verification

```bash
# Check extension files exist
ls extension/package.json extension/tsconfig.json extension/vite.config.ts
ls extension/public/manifest.json
ls extension/src/background/index.ts extension/src/content/index.ts
ls extension/src/sidepanel/App.tsx extension/src/sidepanel/index.html extension/src/sidepanel/index.tsx
ls extension/src/options/Options.tsx extension/src/options/index.html extension/src/options/index.tsx
ls extension/src/lib/types.ts extension/src/lib/messages.ts
ls extension/src/styles/globals.css

# Check server files exist
ls server/pyproject.toml server/requirements.txt server/Dockerfile server/.dockerignore server/.env.example
ls server/app/__init__.py server/app/main.py server/app/config.py server/app/models.py
ls server/app/routes/__init__.py server/app/services/__init__.py

# Verify no Node.js artifacts
test ! -f server/package.json && echo "OK: no package.json"
test ! -f server/tsconfig.json && echo "OK: no tsconfig.json"
test ! -d server/src && echo "OK: no src/ dir"
test ! -d server/node_modules && echo "OK: no node_modules/"

# Verify Python patterns in .gitignore
grep -q "__pycache__" .gitignore && echo "OK: __pycache__ in .gitignore"
grep -q ".env" .gitignore && echo "OK: .env in .gitignore"
```

## Success Criteria

- [ ] All extension stub files exist per architecture doc
- [ ] All server stub files exist per architecture doc
- [ ] No Node.js artifacts in `server/`
- [ ] `.gitignore` includes Python patterns
- [ ] `docker-compose.yml` references Python server
- [ ] `server/.env.example` has all expected env vars

## Notes for Agent

- This is a verification task, not an implementation task. If files are missing, create minimal stubs. If wrong files exist, remove them.
- The extension side was scaffolded correctly in a previous session — focus validation energy on the server side.
- Check `server/Dockerfile` uses `python:3.12-slim` as base image, not a Node.js image.
- Check `server/.dockerignore` has Python patterns (`.env`, `__pycache__`, `*.pyc`, `.venv`), not Node patterns.
