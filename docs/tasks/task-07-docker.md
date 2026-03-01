---
id: task-07
title: "Verify and finalize Docker setup"
status: pending
priority: medium
blocked_by: [task-03b]
blocks: [task-08]
packages_required:
  pip: []
  npm: []
files:
  create: []
  modify:
    - server/Dockerfile
    - docker-compose.yml
---

# Task 07: Docker Setup Verification

## Objective

Verify the Dockerfile builds correctly with the actual server code (not just stubs), docker-compose works end-to-end, the health check passes, and the Obsidian vault volume mounts correctly.

## Prerequisites

- [ ] Task 03b (summarization chunking) is complete
- [ ] All server endpoints are implemented and working locally
- [ ] `server/requirements.txt` has all dependencies

## Dependencies

None — Docker and docker-compose are assumed to be installed on the host.

## Implementation Steps

### Step 1: Verify/update Dockerfile

**What:** Ensure the Python multi-stage Dockerfile works with the actual app code.

**File:** `server/Dockerfile`

**Expected structure:**
```dockerfile
# Build stage (optional — mainly for installing deps)
FROM python:3.12-slim AS builder

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# Runtime stage
FROM python:3.12-slim

WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /install /usr/local

# Copy app code
COPY app/ app/

# Create vault directory
RUN mkdir -p /vault

EXPOSE 3000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "3000"]
```

**Key points:**
- Multi-stage build keeps the final image small
- `requirements.txt` installed in builder, copied to runtime
- App code copied directly (no build step for Python)
- Port 3000 exposed (matching server config)
- Vault directory created inside container

### Step 2: Verify/update docker-compose.yml

**What:** Ensure compose file orchestrates the server with correct volumes, env file, health check, and port mapping.

**File:** `docker-compose.yml`

**Expected structure:**
```yaml
services:
  server:
    build: ./server
    ports:
      - "${PORT:-3000}:3000"
    env_file:
      - ./server/.env
    volumes:
      - ${VAULT_PATH:-./vault}:/vault
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 10s
    restart: unless-stopped
```

**Key points:**
- Port configurable via `PORT` env var (default 3000)
- `.env` file loaded from `server/.env`
- Vault directory mounted as a volume (host path configurable)
- Health check hits `/api/health` endpoint
- `curl` must be available in the Docker image (or use Python alternative)

### Step 3: Ensure curl is available in Docker image

**What:** The healthcheck uses `curl`. Verify it's installed in the Python slim image (it's not by default).

**Options:**
1. Install `curl` in the Dockerfile: `RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*`
2. Use Python for healthcheck: `test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:3000/api/health')"]`

**Recommendation:** Use the Python approach — avoids adding apt packages to the image.

### Step 4: Test build and run

**What:** Build the Docker image and run the full stack.

```bash
# Build
docker-compose build

# Run (with .env configured)
docker-compose up

# Test endpoints (in another terminal)
curl http://localhost:3000/api/health
curl -X POST http://localhost:3000/api/transcript \
  -H 'Content-Type: application/json' \
  -d '{"videoId":"dQw4w9WgXcQ"}'

# Test vault mount
docker-compose exec server ls /vault
```

### Step 5: Test vault volume mount

**What:** Verify that files written by the server appear on the host.

```bash
# Create a local vault directory
mkdir -p ./vault

# Start server with vault mount
VAULT_PATH=./vault docker-compose up -d

# Save a note via API
curl -X POST http://localhost:3000/api/save \
  -H 'Content-Type: application/json' \
  -d '{"content":"# Test\nSaved via Docker","filename":"docker-test"}'

# Verify file on host
cat ./vault/Hermes/docker-test.md
```

## Files Reference

| File | Action | Description |
|------|--------|-------------|
| `server/Dockerfile` | Modify | Python multi-stage build with actual app |
| `docker-compose.yml` | Modify | Volumes, healthcheck, env_file |

## Verification

```bash
# Full verification sequence:
docker-compose build
docker-compose up -d

# Wait for healthy
docker-compose ps  # Should show "healthy"

# Test health
curl http://localhost:3000/api/health
# Expected: {"status":"ok"}

# Test transcript (requires network)
curl -X POST http://localhost:3000/api/transcript \
  -H 'Content-Type: application/json' \
  -d '{"videoId":"dQw4w9WgXcQ"}'
# Expected: transcript response

# Test save (requires vault mount)
curl -X POST http://localhost:3000/api/save \
  -H 'Content-Type: application/json' \
  -d '{"content":"# Docker Test","filename":"docker-test"}'
# Expected: {"success":true,"path":"/vault/Hermes/docker-test.md"}

# Verify file exists on host
ls -la ./vault/Hermes/docker-test.md

# Test summarize (requires valid API key in .env)
curl -N -X POST http://localhost:3000/api/summarize \
  -H 'Content-Type: application/json' \
  -d '{"transcript":"Test transcript","videoTitle":"Test","channelName":"Test"}'
# Expected: SSE stream with summarizing → done

# Clean up
docker-compose down
rm -rf ./vault/Hermes/docker-test.md
```

## Success Criteria

- [ ] `docker-compose build` succeeds without errors
- [ ] `docker-compose up` starts the server
- [ ] Container becomes healthy (healthcheck passes)
- [ ] All 4 endpoints work through Docker (health, transcript, summarize, save)
- [ ] Vault volume mount works (files written by server visible on host)
- [ ] `.env` file is loaded correctly inside the container
- [ ] Container restarts automatically after crashes

## Notes for Agent

- **No packages needed** — Docker/docker-compose are host tools.
- The Python slim image doesn't include `curl`. Either install it or use the Python-based healthcheck. The Python approach is cleaner.
- Make sure `.env` is NOT copied into the Docker image (it's loaded via `env_file` in compose). Check `.dockerignore` includes `.env`.
- The vault mount path on the host defaults to `./vault` but real users will point it to their Obsidian vault directory (e.g., `~/Documents/Obsidian/MyVault`).
- If the build fails, check that `requirements.txt` is up to date with all packages from Tasks 02a, 02b, 03a.
- The `--host 0.0.0.0` in the CMD is critical — without it, uvicorn only listens on localhost inside the container, which is unreachable from the host.
