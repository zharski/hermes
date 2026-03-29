import type { ExtensionMessage } from "../lib/messages";
import type { VideoMetadata, Chapter } from "../lib/types";

let currentVideoId: string | null = null;

function getVideoId(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get("v");
}

function extractChaptersFromScript(): Chapter[] {
  const chapters: Chapter[] = [];

  try {
    const scripts = document.querySelectorAll("script");
    for (const script of scripts) {
      const text = script.textContent ?? "";

      // Try ytInitialData (most reliable source for chapters)
      for (const varName of ["ytInitialData", "ytInitialPlayerResponse"]) {
        if (!text.includes(varName)) continue;

        const match = text.match(
          new RegExp(`${varName}\\s*=\\s*(\\{.+\\});`, "s"),
        );
        if (!match) continue;

        let data: Record<string, unknown>;
        try {
          data = JSON.parse(match[1]);
        } catch {
          continue;
        }

        // Walk the object tree to find macroMarkersListRenderer
        const found = findChapterMarkers(data);
        if (found.length > 0) return found;
      }
    }
  } catch {
    // Silent fail — DOM fallback will handle it
  }

  return chapters;
}

function findChapterMarkers(obj: unknown): Chapter[] {
  if (obj === null || typeof obj !== "object") return [];

  const record = obj as Record<string, unknown>;

  // Check if this is the macroMarkersListRenderer
  if (record.macroMarkersListRenderer) {
    const renderer = record.macroMarkersListRenderer as Record<string, unknown>;
    const contents = renderer.contents as Array<Record<string, unknown>> | undefined;
    if (!contents) return [];

    const chapters: Chapter[] = [];
    for (const item of contents) {
      const marker = item.macroMarkersListItemRenderer as Record<string, unknown> | undefined;
      if (!marker) continue;

      const titleObj = marker.title as Record<string, unknown> | undefined;
      const title =
        (titleObj?.simpleText as string) ??
        (titleObj?.runs as Array<{ text: string }> | undefined)
          ?.map((r) => r.text)
          .join("") ??
        "";

      const onTap = marker.onTap as Record<string, unknown> | undefined;
      const endpoint = onTap?.watchEndpoint as Record<string, unknown> | undefined;
      const startSeconds = (endpoint?.startTimeSeconds as number) ?? 0;

      if (title) {
        chapters.push({ title, startSeconds });
      }
    }
    return chapters;
  }

  // Recurse into arrays and objects
  if (Array.isArray(record)) {
    for (const item of record) {
      const result = findChapterMarkers(item);
      if (result.length > 0) return result;
    }
  } else {
    for (const value of Object.values(record)) {
      const result = findChapterMarkers(value);
      if (result.length > 0) return result;
    }
  }

  return [];
}

function extractChaptersFromDOM(): Chapter[] {
  const chapters: Chapter[] = [];

  // Try the chapter panel elements
  const items = document.querySelectorAll(
    "ytd-macro-markers-list-item-renderer",
  );
  for (const item of items) {
    const title = item.querySelector("#details h4")?.textContent?.trim() ?? "";
    const timeText =
      item.querySelector("#details #time")?.textContent?.trim() ?? "";

    if (title && timeText) {
      chapters.push({ title, startSeconds: parseTimestamp(timeText) });
    }
  }

  // Also try the chapter markers in the progress bar
  if (chapters.length === 0) {
    const descriptionEl = document.querySelector(
      "ytd-watch-metadata #description-inner",
    );
    if (descriptionEl) {
      const descText = descriptionEl.textContent ?? "";
      const timePattern = /(?:^|\n)\s*((?:\d{1,2}:)?\d{1,2}:\d{2})\s+(.+)/g;
      let match: RegExpExecArray | null;
      while ((match = timePattern.exec(descText)) !== null) {
        chapters.push({
          title: match[2].trim(),
          startSeconds: parseTimestamp(match[1]),
        });
      }
    }
  }

  return chapters;
}

function extractChapters(): Chapter[] {
  // Try script data first (works on initial page load)
  const fromScript = extractChaptersFromScript();
  if (fromScript.length > 0) return fromScript;

  // Fall back to DOM (works after SPA navigation)
  return extractChaptersFromDOM();
}

function parseTimestamp(ts: string): number {
  const parts = ts.split(":").map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] ?? 0;
}

function extractMetadata(videoId: string): VideoMetadata {
  const title =
    document.querySelector("h1.ytd-watch-metadata yt-formatted-string")
      ?.textContent?.trim() ??
    document.title.replace(" - YouTube", "").trim();

  const channel =
    document.querySelector(
      "#owner #channel-name yt-formatted-string a",
    )?.textContent?.trim() ?? "Unknown";

  const duration =
    document.querySelector(".ytp-time-duration")?.textContent?.trim() ?? "";

  const chapters = extractChapters();

  return { videoId, title, channel, duration, chapters };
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
