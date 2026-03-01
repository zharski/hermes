---
id: task-06
title: "Build options/settings page"
status: pending
priority: medium
blocked_by: [task-04]
blocks: [task-08]
packages_required:
  pip: []
  npm: []
files:
  create: []
  modify:
    - extension/src/options/Options.tsx
    - extension/src/options/index.tsx
---

# Task 06: Options/Settings Page

## Objective

Build a minimal settings page where users can configure the backend server URL. The URL is stored in `chrome.storage.local` and used by the side panel's API client.

## Prerequisites

- [ ] Task 04 (extension messaging) is complete
- [ ] Extension builds and loads in Chrome

## Dependencies

None — uses existing React + Tailwind from Task 04.

## Implementation Steps

### Step 1: Implement Options component

**What:** Simple form with a text input for the backend URL, save button, and status feedback.

**File:** `extension/src/options/Options.tsx`

**Code pattern:**
```typescript
import { useEffect, useState } from "react";

const SETTINGS_KEY = "settings:backendUrl";
const DEFAULT_URL = "http://localhost:3000";

export function Options() {
  const [url, setUrl] = useState(DEFAULT_URL);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    chrome.storage.local.get(SETTINGS_KEY, (result) => {
      const stored = result[SETTINGS_KEY] as string | undefined;
      if (stored) setUrl(stored);
    });
  }, []);

  const handleSave = async () => {
    await chrome.storage.local.set({ [SETTINGS_KEY]: url });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="mx-auto max-w-md p-6">
      <h1 className="mb-4 text-lg font-semibold">Hermes Settings</h1>

      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
        Backend Server URL
      </label>
      <input
        type="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="http://localhost:3000"
        className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
      />
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
        URL of your Hermes backend server (including port)
      </p>

      <button
        onClick={handleSave}
        className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
      >
        {saved ? "Saved!" : "Save"}
      </button>
    </div>
  );
}
```

**Key points:**
- Uses the same `settings:backendUrl` storage key as `api.ts` and `useSettings` hook
- `type="url"` input provides basic browser validation
- Feedback: button text changes to "Saved!" for 2 seconds

### Step 2: Set up entry point

**File:** `extension/src/options/index.tsx`

**Code pattern:**
```typescript
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Options } from "./Options";
import "../styles/globals.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Options />
    </StrictMode>
  );
}
```

### Step 3: Verify manifest references

**What:** Ensure `manifest.json` has the options page configured.

**File:** `extension/public/manifest.json` — should include:
```json
{
  "options_page": "src/options/index.html"
}
```

## Files Reference

| File | Action | Description |
|------|--------|-------------|
| `extension/src/options/Options.tsx` | Modify | Settings form (backend URL) |
| `extension/src/options/index.tsx` | Modify | React entry point |
| `extension/public/manifest.json` | Modify | Add options_page field (if missing) |

## Verification

```bash
# Build and load extension
cd extension && npm run build
# Load in Chrome

# Test options page:
# 1. Right-click extension icon → "Options" (or go to chrome://extensions → Details → Extension options)
# 2. Verify default URL is http://localhost:3000
# 3. Change URL to http://localhost:8080
# 4. Click Save → "Saved!" feedback
# 5. Reload options page → URL persists as http://localhost:8080
# 6. Reset to http://localhost:3000

# Test integration with side panel:
# 1. Set backend URL in options
# 2. Open side panel, trigger summarize
# 3. Verify API calls go to the configured URL (check Network tab)
```

## Success Criteria

- [ ] Options page opens from extension settings
- [ ] Default URL is `http://localhost:3000`
- [ ] URL input accepts and saves new values
- [ ] Saved URL persists across browser restarts
- [ ] Side panel API client uses the configured URL
- [ ] "Saved!" feedback shown after saving
- [ ] Dark/light mode styling works

## Notes for Agent

- **No new packages needed.**
- This is intentionally minimal — just one setting. Do not over-engineer with multiple tabs, sections, or complex validation.
- The storage key `settings:backendUrl` must match exactly what `api.ts` reads. If you change it here, update it there too.
- The `index.html` for options should already exist from scaffolding. If not, create it with a standard HTML boilerplate and a `<div id="root"></div>`.
