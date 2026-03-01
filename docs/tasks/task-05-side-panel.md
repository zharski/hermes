---
id: task-05
title: "Build side panel React app"
status: pending
priority: high
blocked_by: [task-04]
blocks: [task-08]
packages_required:
  pip: []
  npm: []
files:
  create:
    - extension/src/sidepanel/components/VideoInfo.tsx
    - extension/src/sidepanel/components/Summary.tsx
    - extension/src/sidepanel/components/Progress.tsx
    - extension/src/sidepanel/components/Actions.tsx
    - extension/src/sidepanel/hooks/useVideoDetection.ts
    - extension/src/sidepanel/hooks/useSummarize.ts
    - extension/src/sidepanel/hooks/useSettings.ts
    - extension/src/lib/api.ts
    - extension/src/lib/cache.ts
  modify:
    - extension/src/sidepanel/App.tsx
    - extension/src/sidepanel/index.tsx
    - extension/src/styles/globals.css
---

# Task 05: Side Panel React App

## Objective

Build the main user interface — a React side panel that displays video metadata, triggers summarization, shows progress and results, and provides action buttons (Save to Obsidian, Copy, Regenerate). Implements the full state machine: no-video → video-detected → processing → summary-ready.

## Prerequisites

- [ ] Task 04 (extension messaging) is complete
- [ ] Content script and service worker are working
- [ ] Extension builds and loads in Chrome

## Dependencies

No new packages — uses React, Tailwind, and Chrome APIs from Task 04.

## Implementation Steps

### Step 1: Implement API client

**What:** Functions to call the backend server from the extension.

**File:** `extension/src/lib/api.ts`

**Code pattern:**
```typescript
import type { SummaryResult, SummarizeProgress } from "./types";

const DEFAULT_BACKEND_URL = "http://localhost:3000";

async function getBackendUrl(): Promise<string> {
  const result = await chrome.storage.local.get("settings:backendUrl");
  return (result["settings:backendUrl"] as string) || DEFAULT_BACKEND_URL;
}

export async function fetchTranscript(
  videoId: string
): Promise<{ transcript: string; segments: Array<{ text: string; offset: number; duration: number }> }> {
  const base = await getBackendUrl();
  const res = await fetch(`${base}/api/transcript`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ videoId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || `Transcript fetch failed: ${res.status}`);
  }
  return res.json();
}

export async function summarize(
  transcript: string,
  videoTitle: string,
  channelName: string,
  onProgress: (progress: SummarizeProgress) => void
): Promise<SummaryResult> {
  const base = await getBackendUrl();
  const res = await fetch(`${base}/api/summarize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transcript, videoTitle, channelName }),
  });
  if (!res.ok) {
    throw new Error(`Summarize request failed: ${res.status}`);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("No response body");

  const decoder = new TextDecoder();
  let result: SummaryResult | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const text = decoder.decode(value, { stream: true });
    // Parse SSE events (data: {...}\n\n)
    for (const line of text.split("\n")) {
      if (!line.startsWith("data: ")) continue;
      const data = JSON.parse(line.slice(6));

      onProgress({
        status: data.status,
        chunk: data.chunk,
        totalChunks: data.totalChunks,
        error: data.message,
      });

      if (data.status === "done" && data.summary) {
        result = data.summary;
      }
      if (data.status === "error") {
        throw new Error(data.message || "Summarization failed");
      }
    }
  }

  if (!result) throw new Error("No summary received");
  return result;
}

export async function saveToObsidian(
  content: string,
  filename: string
): Promise<{ success: boolean; path: string }> {
  const base = await getBackendUrl();
  const res = await fetch(`${base}/api/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, filename }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || `Save failed: ${res.status}`);
  }
  return res.json();
}
```

**Key points:**
- Backend URL read from `chrome.storage.local` (configurable in options page)
- SSE parsed manually from `ReadableStream` (not using `EventSource` since it doesn't support POST)
- Error handling: parse error detail from JSON response, fallback to status text

### Step 2: Implement cache utilities

**What:** Typed wrappers around `chrome.storage.local` for summary caching.

**File:** `extension/src/lib/cache.ts`

**Code pattern:**
```typescript
import type { CachedSummary, SummaryResult } from "./types";

const CACHE_PREFIX = "summary:";

export async function getCachedSummary(
  videoId: string
): Promise<SummaryResult | null> {
  const key = `${CACHE_PREFIX}${videoId}`;
  const result = await chrome.storage.local.get(key);
  const cached = result[key] as CachedSummary | undefined;
  return cached?.summary ?? null;
}

export async function cacheSummary(
  videoId: string,
  summary: SummaryResult
): Promise<void> {
  const key = `${CACHE_PREFIX}${videoId}`;
  const entry: CachedSummary = {
    videoId,
    summary,
    cachedAt: Date.now(),
  };
  await chrome.storage.local.set({ [key]: entry });
}

export async function clearCachedSummary(videoId: string): Promise<void> {
  const key = `${CACHE_PREFIX}${videoId}`;
  await chrome.storage.local.remove(key);
}
```

### Step 3: Implement useVideoDetection hook

**What:** Listens for VIDEO_DETECTED/VIDEO_LEFT messages from the service worker and requests current video on mount.

**File:** `extension/src/sidepanel/hooks/useVideoDetection.ts`

**Code pattern:**
```typescript
import { useEffect, useState } from "react";
import type { ExtensionMessage } from "../../lib/messages";
import type { VideoMetadata } from "../../lib/types";

export function useVideoDetection(): VideoMetadata | null {
  const [video, setVideo] = useState<VideoMetadata | null>(null);

  useEffect(() => {
    // Request current video on mount
    chrome.runtime.sendMessage(
      { type: "GET_CURRENT_VIDEO" } satisfies ExtensionMessage,
      (response: VideoMetadata | null) => {
        if (response) setVideo(response);
      }
    );

    // Listen for video changes
    const listener = (message: ExtensionMessage) => {
      if (message.type === "VIDEO_DETECTED") {
        setVideo(message.payload);
      } else if (message.type === "VIDEO_LEFT") {
        setVideo(null);
      }
    };

    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  return video;
}
```

### Step 4: Implement useSummarize hook

**What:** Manages the full summarization pipeline: transcript fetch → summarize → cache.

**File:** `extension/src/sidepanel/hooks/useSummarize.ts`

**Code pattern:**
```typescript
import { useCallback, useState } from "react";
import type { SummaryResult, SummarizeProgress } from "../../lib/types";
import { fetchTranscript, summarize as apiSummarize } from "../../lib/api";
import { getCachedSummary, cacheSummary, clearCachedSummary } from "../../lib/cache";

interface UseSummarizeReturn {
  summary: SummaryResult | null;
  progress: SummarizeProgress;
  error: string | null;
  isLoading: boolean;
  summarize: (videoId: string, title: string, channel: string) => Promise<void>;
  regenerate: (videoId: string, title: string, channel: string) => Promise<void>;
  loadCached: (videoId: string) => Promise<boolean>;
}

export function useSummarize(): UseSummarizeReturn {
  const [summary, setSummary] = useState<SummaryResult | null>(null);
  const [progress, setProgress] = useState<SummarizeProgress>({ status: "idle" });
  const [error, setError] = useState<string | null>(null);

  const isLoading = ["fetching_transcript", "summarizing", "merging"].includes(
    progress.status
  );

  const loadCached = useCallback(async (videoId: string): Promise<boolean> => {
    const cached = await getCachedSummary(videoId);
    if (cached) {
      setSummary(cached);
      setProgress({ status: "done" });
      setError(null);
      return true;
    }
    return false;
  }, []);

  const runPipeline = useCallback(
    async (videoId: string, title: string, channel: string) => {
      setSummary(null);
      setError(null);

      try {
        setProgress({ status: "fetching_transcript" });
        const { transcript } = await fetchTranscript(videoId);

        const result = await apiSummarize(transcript, title, channel, setProgress);

        setSummary(result);
        setProgress({ status: "done" });
        await cacheSummary(videoId, result);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        setError(message);
        setProgress({ status: "error", error: message });
      }
    },
    []
  );

  const summarizeVideo = useCallback(
    async (videoId: string, title: string, channel: string) => {
      const cached = await loadCached(videoId);
      if (!cached) {
        await runPipeline(videoId, title, channel);
      }
    },
    [loadCached, runPipeline]
  );

  const regenerate = useCallback(
    async (videoId: string, title: string, channel: string) => {
      await clearCachedSummary(videoId);
      await runPipeline(videoId, title, channel);
    },
    [runPipeline]
  );

  return {
    summary,
    progress,
    error,
    isLoading,
    summarize: summarizeVideo,
    regenerate,
    loadCached,
  };
}
```

### Step 5: Implement useSettings hook

**What:** Reads/writes backend URL from chrome.storage.local.

**File:** `extension/src/sidepanel/hooks/useSettings.ts`

**Code pattern:**
```typescript
import { useEffect, useState, useCallback } from "react";

const SETTINGS_KEY = "settings:backendUrl";
const DEFAULT_URL = "http://localhost:3000";

export function useSettings(): {
  backendUrl: string;
  setBackendUrl: (url: string) => Promise<void>;
} {
  const [backendUrl, setBackendUrlState] = useState(DEFAULT_URL);

  useEffect(() => {
    chrome.storage.local.get(SETTINGS_KEY, (result) => {
      const url = result[SETTINGS_KEY] as string | undefined;
      if (url) setBackendUrlState(url);
    });
  }, []);

  const setBackendUrl = useCallback(async (url: string) => {
    await chrome.storage.local.set({ [SETTINGS_KEY]: url });
    setBackendUrlState(url);
  }, []);

  return { backendUrl, setBackendUrl };
}
```

### Step 6: Implement React components

**File:** `extension/src/sidepanel/components/VideoInfo.tsx`
```typescript
import type { VideoMetadata } from "../../lib/types";

export function VideoInfo({ video }: { video: VideoMetadata }) {
  return (
    <div className="space-y-1">
      <h2 className="text-sm font-semibold leading-tight">{video.title}</h2>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {video.channel}
        {video.duration && ` · ${video.duration}`}
      </p>
    </div>
  );
}
```

**File:** `extension/src/sidepanel/components/Progress.tsx`
```typescript
import type { SummarizeProgress } from "../../lib/types";

const STATUS_LABELS: Record<string, string> = {
  fetching_transcript: "Fetching transcript…",
  summarizing: "Summarizing…",
  merging: "Merging summaries…",
};

export function Progress({ progress }: { progress: SummarizeProgress }) {
  const label = STATUS_LABELS[progress.status] || "Processing…";
  const detail =
    progress.chunk && progress.totalChunks
      ? `(part ${progress.chunk}/${progress.totalChunks})`
      : "";

  return (
    <div className="space-y-2">
      <div className="h-1.5 w-full rounded-full bg-gray-200 dark:bg-gray-700">
        <div className="h-full animate-pulse rounded-full bg-blue-500" />
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {label} {detail}
      </p>
    </div>
  );
}
```

**File:** `extension/src/sidepanel/components/Summary.tsx`
```typescript
import type { SummaryResult } from "../../lib/types";

export function Summary({ summary }: { summary: SummaryResult }) {
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          TL;DR
        </h3>
        <p className="mt-1 text-sm leading-relaxed">{summary.tldr}</p>
      </div>
      {summary.points.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Key Points
          </h3>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-sm">
            {summary.points.map((point, i) => (
              <li key={i}>{point}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
```

**File:** `extension/src/sidepanel/components/Actions.tsx`
```typescript
interface ActionsProps {
  onSummarize: () => void;
  onRegenerate: () => void;
  onSave: () => void;
  onCopy: () => void;
  isLoading: boolean;
  hasSummary: boolean;
  saveStatus?: "idle" | "saving" | "saved" | "error";
}

export function Actions({
  onSummarize,
  onRegenerate,
  onSave,
  onCopy,
  isLoading,
  hasSummary,
  saveStatus = "idle",
}: ActionsProps) {
  if (!hasSummary) {
    return (
      <button
        onClick={onSummarize}
        disabled={isLoading}
        className="w-full rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {isLoading ? "Summarizing…" : "Summarize"}
      </button>
    );
  }

  return (
    <div className="flex gap-2">
      <button
        onClick={onSave}
        disabled={saveStatus === "saving"}
        className="flex-1 rounded-md bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-50"
      >
        {saveStatus === "saved" ? "Saved!" : saveStatus === "saving" ? "Saving…" : "Save to Obsidian"}
      </button>
      <button
        onClick={onCopy}
        className="rounded-md bg-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
      >
        Copy
      </button>
      <button
        onClick={onRegenerate}
        disabled={isLoading}
        className="rounded-md bg-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-300 disabled:opacity-50 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
      >
        Regenerate
      </button>
    </div>
  );
}
```

### Step 7: Implement App.tsx (state machine)

**What:** Root component that orchestrates the state machine: no-video → video-detected → processing → summary-ready.

**File:** `extension/src/sidepanel/App.tsx`

**Code pattern:**
```typescript
import { useEffect, useState, useCallback } from "react";
import { useVideoDetection } from "./hooks/useVideoDetection";
import { useSummarize } from "./hooks/useSummarize";
import { VideoInfo } from "./components/VideoInfo";
import { Summary } from "./components/Summary";
import { Progress } from "./components/Progress";
import { Actions } from "./components/Actions";
import { saveToObsidian } from "../lib/api";

export function App() {
  const video = useVideoDetection();
  const { summary, progress, error, isLoading, summarize, regenerate, loadCached } =
    useSummarize();
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  // Check cache when video changes
  useEffect(() => {
    if (video) {
      loadCached(video.videoId);
    }
  }, [video?.videoId, loadCached]);

  const handleSummarize = useCallback(() => {
    if (video) summarize(video.videoId, video.title, video.channel);
  }, [video, summarize]);

  const handleRegenerate = useCallback(() => {
    if (video) regenerate(video.videoId, video.title, video.channel);
  }, [video, regenerate]);

  const handleSave = useCallback(async () => {
    if (!summary || !video) return;
    setSaveStatus("saving");
    try {
      await saveToObsidian(summary.markdown, video.title);
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch {
      setSaveStatus("error");
      setTimeout(() => setSaveStatus("idle"), 3000);
    }
  }, [summary, video]);

  const handleCopy = useCallback(async () => {
    if (!summary) return;
    await navigator.clipboard.writeText(summary.markdown);
  }, [summary]);

  // Reset save status when video changes
  useEffect(() => {
    setSaveStatus("idle");
  }, [video?.videoId]);

  if (!video) {
    return (
      <div className="flex h-full items-center justify-center p-4 text-center text-sm text-gray-500 dark:text-gray-400">
        Navigate to a YouTube video to get started
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <VideoInfo video={video} />

      {isLoading && <Progress progress={progress} />}

      {error && (
        <p className="rounded-md bg-red-50 p-2 text-xs text-red-600 dark:bg-red-900/20 dark:text-red-400">
          {error}
        </p>
      )}

      {summary && !isLoading && <Summary summary={summary} />}

      <div className="mt-auto">
        <Actions
          onSummarize={handleSummarize}
          onRegenerate={handleRegenerate}
          onSave={handleSave}
          onCopy={handleCopy}
          isLoading={isLoading}
          hasSummary={!!summary && !isLoading}
          saveStatus={saveStatus}
        />
      </div>
    </div>
  );
}
```

### Step 8: Set up Tailwind and entry points

**File:** `extension/src/styles/globals.css`
```css
@import "tailwindcss";
```

**File:** `extension/src/sidepanel/index.tsx`
```typescript
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "../styles/globals.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
```

## Files Reference

| File | Action | Description |
|------|--------|-------------|
| `extension/src/lib/api.ts` | Create | Backend API client (fetch, SSE, save) |
| `extension/src/lib/cache.ts` | Create | chrome.storage.local cache wrappers |
| `extension/src/sidepanel/hooks/useVideoDetection.ts` | Create | Video detection message listener |
| `extension/src/sidepanel/hooks/useSummarize.ts` | Create | Summarization pipeline + cache |
| `extension/src/sidepanel/hooks/useSettings.ts` | Create | Backend URL settings |
| `extension/src/sidepanel/components/VideoInfo.tsx` | Create | Video metadata display |
| `extension/src/sidepanel/components/Summary.tsx` | Create | TL;DR + bullet points |
| `extension/src/sidepanel/components/Progress.tsx` | Create | Progress bar + status |
| `extension/src/sidepanel/components/Actions.tsx` | Create | Action buttons |
| `extension/src/sidepanel/App.tsx` | Modify | Root state machine component |
| `extension/src/sidepanel/index.tsx` | Modify | React entry point |
| `extension/src/styles/globals.css` | Modify | Tailwind import |

## Verification

```bash
# Build extension
cd extension && npm run build

# Load in Chrome (chrome://extensions → Load unpacked → dist/)

# Full flow test:
# 1. Navigate to YouTube video
# 2. Click extension icon → side panel opens
# 3. Verify video title/channel/duration shown
# 4. Click "Summarize" → progress shown → summary displayed
# 5. Click "Copy" → check clipboard has markdown
# 6. Click "Save to Obsidian" → confirm save success
# 7. Navigate to another video → state resets
# 8. Navigate back → cached summary shown instantly

# Cache test:
# 1. Summarize a video
# 2. Close and reopen side panel
# 3. Navigate back to same video → summary shown immediately (no loading)

# Regenerate test:
# 1. Click "Regenerate" on a cached summary
# 2. Verify new summarization runs (progress shown)
# 3. Verify result replaces the cached version
```

## Success Criteria

- [ ] Side panel shows "Navigate to a YouTube video" when no video is detected
- [ ] Video metadata (title, channel, duration) displayed when on a video
- [ ] "Summarize" button triggers the full pipeline
- [ ] Progress bar and status text shown during processing
- [ ] Chunk progress (part X/Y) shown for long videos
- [ ] TL;DR and bullet points displayed when summary is ready
- [ ] "Copy" copies markdown to clipboard
- [ ] "Save to Obsidian" sends markdown to backend
- [ ] "Regenerate" clears cache and re-runs pipeline
- [ ] Cached summaries load instantly on revisit
- [ ] Error messages displayed for failures
- [ ] Dark/light mode works via system preference

## Notes for Agent

- **No new packages needed** — all dependencies were added in Task 04.
- The SSE parsing in `api.ts` uses `ReadableStream` instead of `EventSource` because `EventSource` doesn't support POST requests. The parsing is manual but straightforward.
- Tailwind v4 uses `@import "tailwindcss"` instead of the v3 `@tailwind base/components/utilities` directives.
- The `satisfies` keyword in TypeScript is used for type-checking without widening — useful for message objects.
- Dark mode: Tailwind's `dark:` variants work automatically with `prefers-color-scheme`. No manual toggle needed.
- Side panel minimum width is ~320px (Chrome enforced). Design for this width.
- The `App.tsx` state machine is implicit (based on `video`, `isLoading`, `summary`, `error` state combinations) rather than a formal state machine library. This is intentional — the state space is small enough.
