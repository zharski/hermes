---
id: task-04
title: "Build extension messaging (content script + service worker)"
status: pending
priority: high
blocked_by: []
blocks: [task-05, task-06]
packages_required:
  pip: []
  npm:
    - react
    - react-dom
    - typescript
    - vite
    - "@vitejs/plugin-react"
    - "@crxjs/vite-plugin"
    - "@tailwindcss/vite"
    - tailwindcss
    - "@types/chrome"
    - "@types/react"
    - "@types/react-dom"
files:
  create: []
  modify:
    - extension/src/content/index.ts
    - extension/src/background/index.ts
    - extension/src/lib/messages.ts
    - extension/src/lib/types.ts
    - extension/package.json
---

# Task 04: Extension Messaging — Content Script + Service Worker

## Objective

Implement the content script (video detection, SPA navigation handling, metadata extraction) and service worker (message relay, side panel opening, storage management). These form the communication backbone of the extension — the content script detects videos and the service worker relays information to the side panel.

## Prerequisites

- [ ] Extension scaffolding is verified (Task 01)
- [ ] Stub files exist for content script and service worker

**Note:** This task can run in parallel with server tasks (Task 02a onwards).

## Dependencies

**Packages requiring user approval (npm):**
- `react` — UI framework
- `react-dom` — React DOM renderer
- `typescript` — language
- `vite` — build tool
- `@vitejs/plugin-react` — React support for Vite
- `@crxjs/vite-plugin` — Chrome extension Vite integration
- `@tailwindcss/vite` — Tailwind CSS v4 Vite plugin
- `tailwindcss` — CSS framework
- `@types/chrome` — Chrome API type definitions
- `@types/react` — React type definitions
- `@types/react-dom` — ReactDOM type definitions

## Implementation Steps

### Step 1: Define message types

**What:** Set up the discriminated union type for all extension messages.

**File:** `extension/src/lib/messages.ts`

**Code pattern:**
```typescript
import type { VideoMetadata } from "./types";

export type ExtensionMessage =
  | { type: "VIDEO_DETECTED"; payload: VideoMetadata }
  | { type: "VIDEO_LEFT" }
  | { type: "GET_CURRENT_VIDEO" };
```

**Key points:**
- Discriminated union on `type` field for exhaustive pattern matching
- `GET_CURRENT_VIDEO` is used by the side panel to request current state on open

### Step 2: Define shared types

**What:** Core type definitions used across extension components.

**File:** `extension/src/lib/types.ts`

**Code pattern:**
```typescript
export interface VideoMetadata {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
}

export interface SummaryResult {
  tldr: string;
  points: string[];
  markdown: string;
}

export interface CachedSummary {
  videoId: string;
  summary: SummaryResult;
  cachedAt: number;
}

export type SummarizeStatus =
  | "idle"
  | "fetching_transcript"
  | "summarizing"
  | "merging"
  | "done"
  | "error";

export interface SummarizeProgress {
  status: SummarizeStatus;
  chunk?: number;
  totalChunks?: number;
  error?: string;
}
```

### Step 3: Implement content script

**What:** Injected on YouTube video pages. Detects video changes (including SPA navigation) and extracts metadata from the DOM.

**File:** `extension/src/content/index.ts`

**Code pattern:**
```typescript
import type { ExtensionMessage } from "../lib/messages";
import type { VideoMetadata } from "../lib/types";

let currentVideoId: string | null = null;

function getVideoId(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get("v");
}

function extractMetadata(videoId: string): VideoMetadata {
  const title =
    document.querySelector("h1.ytd-watch-metadata yt-formatted-string")
      ?.textContent?.trim() ??
    document.title.replace(" - YouTube", "").trim();

  const channel =
    document.querySelector(
      "#owner #channel-name yt-formatted-string a"
    )?.textContent?.trim() ?? "Unknown";

  const duration =
    document.querySelector(".ytp-time-duration")?.textContent?.trim() ?? "";

  return { videoId, title, channel, duration };
}

function handleNavigation(): void {
  const videoId = getVideoId();

  if (videoId && videoId !== currentVideoId) {
    currentVideoId = videoId;
    // Small delay to let YouTube populate DOM after SPA navigation
    setTimeout(() => {
      const metadata = extractMetadata(videoId);
      const message: ExtensionMessage = {
        type: "VIDEO_DETECTED",
        payload: metadata,
      };
      chrome.runtime.sendMessage(message);
    }, 1500);
  } else if (!videoId && currentVideoId) {
    currentVideoId = null;
    const message: ExtensionMessage = { type: "VIDEO_LEFT" };
    chrome.runtime.sendMessage(message);
  }
}

// Initial check on page load
handleNavigation();

// YouTube SPA navigation event
document.addEventListener("yt-navigate-finish", handleNavigation);
```

**Key points:**
- `yt-navigate-finish` is YouTube's custom event fired after SPA navigation completes
- `setTimeout` of 1500ms gives YouTube time to populate the DOM with video metadata after navigation
- `currentVideoId` tracks state to avoid duplicate `VIDEO_DETECTED` messages
- Selectors may change if YouTube updates their DOM — these are best-effort
- Fallback to `document.title` if specific selectors don't match

**Validation:** Load extension, navigate to YouTube video → check service worker console for `VIDEO_DETECTED` message.

### Step 4: Implement service worker

**What:** Extension lifecycle manager. Opens side panel on icon click, stores latest video metadata in `chrome.storage.session`, and relays messages.

**File:** `extension/src/background/index.ts`

**Code pattern:**
```typescript
import type { ExtensionMessage } from "../lib/messages";
import type { VideoMetadata } from "../lib/types";

// All event listeners MUST be registered at top level (MV3 requirement)

// Open side panel on extension icon click
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// Handle messages from content script
chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, _sender, sendResponse) => {
    if (message.type === "VIDEO_DETECTED") {
      // Store in session storage (ephemeral, survives SW restart)
      chrome.storage.session.set({ currentVideo: message.payload });
      // Relay to any open side panel
      chrome.runtime.sendMessage(message).catch(() => {
        // Side panel might not be open — that's fine
      });
    }

    if (message.type === "VIDEO_LEFT") {
      chrome.storage.session.remove("currentVideo");
      chrome.runtime.sendMessage(message).catch(() => {});
    }

    if (message.type === "GET_CURRENT_VIDEO") {
      chrome.storage.session.get("currentVideo", (result) => {
        sendResponse(result.currentVideo ?? null);
      });
      return true; // Keep message channel open for async response
    }
  }
);
```

**Key points:**
- `chrome.sidePanel.setPanelBehavior` registered at top level — this is required for MV3 service workers
- `chrome.storage.session` is ephemeral (cleared when browser closes) — used for current video state
- `chrome.storage.local` is persistent — used for cache and settings (handled in side panel)
- `sendMessage` to relay may fail if side panel isn't open — caught and ignored
- `return true` in `GET_CURRENT_VIDEO` handler keeps the message channel open for the async `sendResponse`

**Validation:** Load extension, navigate to YouTube → service worker stores video. Click icon → side panel opens.

### Step 5: Update manifest.json (if needed)

**What:** Verify the manifest has correct permissions and content script registration.

**File:** `extension/public/manifest.json`

**Expected fields:**
```json
{
  "manifest_version": 3,
  "name": "Hermes",
  "version": "0.1.0",
  "description": "YouTube video summarizer",
  "permissions": ["storage", "sidePanel", "activeTab"],
  "side_panel": {
    "default_path": "src/sidepanel/index.html"
  },
  "action": {
    "default_title": "Hermes"
  },
  "background": {
    "service_worker": "src/background/index.ts"
  },
  "content_scripts": [
    {
      "matches": ["*://www.youtube.com/watch*"],
      "js": ["src/content/index.ts"]
    }
  ]
}
```

**Note:** With `@crxjs/vite-plugin`, the manifest can reference `.ts` files directly — the build tool handles compilation.

## Files Reference

| File | Action | Description |
|------|--------|-------------|
| `extension/src/lib/messages.ts` | Modify | Discriminated union message types |
| `extension/src/lib/types.ts` | Modify | VideoMetadata, SummaryResult, etc. |
| `extension/src/content/index.ts` | Modify | Video detection + metadata extraction |
| `extension/src/background/index.ts` | Modify | Message relay + side panel opener |
| `extension/public/manifest.json` | Modify | Verify permissions and content scripts |
| `extension/package.json` | Modify | Add dependencies |

## Verification

```bash
# Install dependencies
cd extension && npm install

# Build extension
npm run build

# Load unpacked extension in Chrome:
# 1. Go to chrome://extensions
# 2. Enable Developer Mode
# 3. Click "Load unpacked"
# 4. Select extension/dist/

# Test video detection:
# 1. Navigate to any YouTube video
# 2. Open Chrome DevTools → Application → Service Workers
# 3. Check console for VIDEO_DETECTED message
# 4. Check Application → Session Storage for currentVideo

# Test SPA navigation:
# 1. While on a YouTube video, click another video link
# 2. Verify VIDEO_DETECTED fires again with new video ID

# Test video leave:
# 1. Navigate away from YouTube video (e.g., to YouTube homepage)
# 2. Verify VIDEO_LEFT fires and currentVideo is cleared

# Test side panel:
# 1. Click extension icon → side panel should open
```

## Success Criteria

- [ ] Content script injects on YouTube video pages
- [ ] Video metadata extracted (videoId, title, channel, duration)
- [ ] SPA navigation detected via `yt-navigate-finish`
- [ ] Service worker relays VIDEO_DETECTED to side panel
- [ ] VIDEO_LEFT sent when navigating away from a video
- [ ] `GET_CURRENT_VIDEO` returns stored metadata
- [ ] Side panel opens on extension icon click
- [ ] Extension builds without TypeScript errors

## Notes for Agent

- **Do NOT install packages** until user explicitly approves the list above.
- All event listeners in the service worker MUST be at the top level of the file. Do not wrap them in async functions or `addEventListener("load", ...)`. MV3 service workers are ephemeral and only register listeners from the initial execution.
- The `setTimeout(1500)` in the content script is a pragmatic workaround. YouTube's SPA navigation fires `yt-navigate-finish` before the DOM is fully updated. Without the delay, selectors may return stale data.
- Chrome's `sendMessage` throws if there's no listener on the other end. Always `.catch(() => {})` when relaying to the side panel, which may not be open.
- `chrome.storage.session` was added in Chrome 102. It's ephemeral (cleared on browser close) and has no quota warnings. Perfect for current video state.
- The `@crxjs/vite-plugin` is in beta (`^2.0.0-beta`). It may have quirks. If the build fails, check its GitHub issues.
