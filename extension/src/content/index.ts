import type { ExtensionMessage } from "../lib/messages";
import type { VideoMetadata, Chapter } from "../lib/types";

let currentVideoId: string | null = null;

function getVideoId(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get("v");
}

function extractChapters(): Chapter[] {
  const chapters: Chapter[] = [];

  // Try structured data from ytInitialPlayerResponse embedded in the page
  try {
    const scripts = document.querySelectorAll("script");
    for (const script of scripts) {
      const text = script.textContent ?? "";
      if (!text.includes("ytInitialPlayerResponse")) continue;

      const match = text.match(
        /ytInitialPlayerResponse\s*=\s*(\{.+?\});/s,
      );
      if (!match) continue;

      const data = JSON.parse(match[1]);
      const markers =
        data?.videoDetails?.shortDescription
          ? undefined
          : undefined;

      // Chapters live in engagementPanels → macroMarkersListRenderer
      const panels = data?.engagementPanels ?? [];
      for (const panel of panels) {
        const renderer =
          panel?.engagementPanelSectionListRenderer?.content
            ?.macroMarkersListRenderer;
        if (!renderer) continue;

        for (const item of renderer.contents ?? []) {
          const marker = item?.macroMarkersListItemRenderer;
          if (!marker) continue;

          const title =
            marker.title?.simpleText ??
            marker.title?.runs?.map((r: { text: string }) => r.text).join("") ??
            "";
          const startSeconds = marker.onTap?.watchEndpoint?.startTimeSeconds ?? 0;

          if (title) {
            chapters.push({ title, startSeconds });
          }
        }
      }

      if (chapters.length > 0) return chapters;
    }
  } catch {
    // Fall through to DOM extraction
  }

  // Fallback: extract from rendered DOM chapter elements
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

  return chapters;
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
