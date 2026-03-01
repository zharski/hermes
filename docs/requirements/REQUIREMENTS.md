# Hermes — Requirements

## Product Vision

Chrome extension with a side panel for quickly digesting YouTube videos. Generates AI summaries from video transcripts, letting users decide whether to watch, save to Obsidian, or skip. Backed by a Dockerized Python/FastAPI server.

## Functional Requirements

### FR-1: Side Panel UI
- Chrome extension side panel, ~320px minimum width (Chrome's minimum)
- Toggle open/close via extension icon click in Chrome toolbar
- Four UI states:
  1. **No video** — "Navigate to a YouTube video to get started"
  2. **Video detected** — Shows video metadata + "Summarize" button
  3. **Processing** — Inline progress bar with status text
  4. **Summary ready** — TL;DR, bullet points, action buttons

### FR-2: Video Detection
- Content script injected on YouTube video pages (`youtube.com/watch*`)
- Detects video ID changes including YouTube's SPA navigation (`yt-navigate-finish` event)
- Extracts video metadata from DOM: title, channel name, duration
- Sends metadata to service worker → relayed to side panel

### FR-3: Transcript Fetching
- Server-side via `youtube-transcript-api` Python package
- Works with both auto-generated and manually uploaded captions
- No YouTube Data API / OAuth required
- Extension sends `{ videoId }` to backend, receives full transcript text + timed segments

### FR-4: AI Summarization
- OpenAI GPT-5, Google Gemini 3 (model configurable via server `.env`)
- **Short videos** (transcript fits in context window): single API call
- **Long videos** (1hr+, transcript exceeds context window): chunked summarize + merge
  - Split transcript into chunks of `CHUNK_TOKEN_SIZE` tokens with `CHUNK_OVERLAP_TOKENS` overlap
  - Summarize each chunk independently using the configured prompt
  - Merge all chunk summaries into a final cohesive output
- Token estimation: `Math.ceil(wordCount * 0.75)` — no tiktoken dependency needed
- Output format: brief digest — TL;DR (2-3 sentences) + bullet points of main ideas

### FR-5: Configuration (All Server-Side)
All configuration lives in the server's `.env` file. Nothing in the browser except backend URL.

| Variable | Description | Default |
|----------|-------------|---------|
| `OPENAI_API_KEY` | OpenAI API key | (required if using OpenAI) |
| `OPENAI_MODEL` | OpenAI model name | `gpt-5` |
| `GEMINI_API_KEY` | Google AI (Gemini) API key | (required if using Gemini) |
| `GEMINI_MODEL` | Gemini model name | `gemini-3.0-flash` |
| `CHUNK_TOKEN_SIZE` | Max tokens per chunk for long-video summarization | `100000` |
| `CHUNK_OVERLAP_TOKENS` | Overlap between consecutive chunks | `2000` |
| `SUMMARY_PROMPT` | System prompt for summarization | (see .env.example) |
| `SUMMARY_TEMPLATE` | Markdown output template with placeholders | (see .env.example) |
| `VAULT_PATH` | Obsidian vault mount point inside Docker | `/vault` |
| `VAULT_SUBFOLDER` | Subfolder within vault for Hermes notes | `Hermes` |
| `PORT` | Server port | `3000` |

Extension settings (stored in `chrome.storage.local`):
- Backend server URL (default: `http://localhost:3000`)

### FR-6: Summary Caching
- Summaries cached in `chrome.storage.local` keyed by video ID
- Cache key format: `summary:{videoId}`
- Cached summary shown instantly when revisiting a previously summarized video
- "Regenerate" button clears the cache entry for that video and re-runs the full pipeline
- No cache expiry — personal tool, stale data is acceptable

### FR-7: Obsidian Integration
- Server writes `.md` files directly to Docker-mounted Obsidian vault directory
- File path: `{VAULT_PATH}/{VAULT_SUBFOLDER}/{sanitized-title}.md`
- Filename sanitization: remove special chars, truncate to reasonable length
- User clicks "Save to Obsidian" in sidebar → extension POSTs markdown + filename to backend

### FR-8: Progress Feedback
- Server streams progress via Server-Sent Events (SSE) during summarization
- Progress states sent to extension:
  - `fetching_transcript` — transcript is being fetched
  - `summarizing` (with `chunk` and `totalChunks` for long videos)
  - `merging` — chunk summaries being merged
  - `done` — final summary included in event
  - `error` — error message included in event
- Extension displays inline progress bar + status text in the sidebar

### FR-9: User Actions
After summary is generated, user can:
- **Save to Obsidian** — sends markdown to backend, writes .md file to vault
- **Copy** — copies formatted markdown to clipboard
- **Regenerate** — clears cache for this video, re-runs full summarization pipeline

## Non-Functional Requirements

### NFR-1: Security
- API keys never stored in browser — all secrets server-side in `.env`
- Extension is a pure UI client — no LLM config, no credentials
- No `eval()` or `unsafe-eval` (Manifest V3 prohibits it)
- All code bundled with extension — no CDN loading
- Validate all messages from content scripts (untrusted page context)

### NFR-2: Performance
- Side panel must be lightweight — runs alongside YouTube
- Cached summaries load instantly (no API call)
- SSE streaming provides real-time progress (no polling)

### NFR-3: UI
- Dark/light mode following system preference (`prefers-color-scheme`)
- Clean, minimal design sized for 320px width
- Extension icons: 16px, 48px, 128px

### NFR-4: Deployment
- Server runs in Docker container
- Single `docker-compose up` to start
- Obsidian vault mounted as Docker volume
- Extension loaded as unpacked from `extension/dist/` during development
