# Hermes

A Chrome extension that generates AI summaries of YouTube videos and saves them to your Obsidian vault.

Click the extension icon on any YouTube video to open a side panel with a TL;DR and key points, powered by OpenAI or Gemini.

## How It Works

```
Chrome Extension (side panel)
    |  HTTP + SSE
    v
Docker Container (FastAPI)
    ├── /api/transcript  -> fetches YouTube transcript
    ├── /api/summarize   -> LLM summarization with streaming progress
    ├── /api/save        -> writes markdown to Obsidian vault
    └── /api/health
```

The extension is a thin UI client. All configuration, API keys, and processing live server-side in a Docker container.

## Setup

### 1. Start the server

```bash
cp server/.env.example server/.env
# Edit server/.env with your API key (OpenAI or Gemini)

docker compose up -d
```

The server runs on `http://localhost:3000` by default.

To mount your Obsidian vault for saving notes:

```bash
VAULT_HOST_PATH=/path/to/your/vault docker compose up -d
```

### 2. Load the extension

```bash
cd extension
npm install
npm run build
```

Then in Chrome:
1. Go to `chrome://extensions`
2. Enable Developer Mode
3. Click "Load unpacked" and select `extension/dist/`

### 3. Use it

1. Navigate to any YouTube video
2. Click the Hermes extension icon to open the side panel
3. Click "Summarize" to generate a summary
4. Optionally save the summary to your Obsidian vault

## Configuration

All configuration is in `server/.env`:

| Variable | Default | Description |
|----------|---------|-------------|
| `LLM_PROVIDER` | `openai` | `openai` or `gemini` |
| `OPENAI_API_KEY` | — | Your OpenAI API key |
| `OPENAI_MODEL` | `gpt-5` | OpenAI model to use |
| `GEMINI_API_KEY` | — | Your Gemini API key |
| `GEMINI_MODEL` | `gemini-3.0-flash` | Gemini model to use |
| `VAULT_PATH` | `/vault` | Mount path inside container |
| `VAULT_SUBFOLDER` | `Hermes` | Subfolder for saved notes |
| `PORT` | `3000` | Server port |

The extension has a settings page (right-click icon > Options) to configure the backend URL.

## Tech Stack

- **Extension:** TypeScript, React 19, Tailwind v4, Vite, @crxjs/vite-plugin
- **Server:** Python 3.12, FastAPI, Pydantic, uvicorn
- **LLM:** OpenAI (GPT-5) or Gemini (gemini-3.0-flash)
- **Infrastructure:** Docker, Docker Compose

## Development

```bash
# Extension (hot reload)
cd extension && npm run dev

# Server (Docker rebuild)
docker compose up -d --build
```

## License

MIT
