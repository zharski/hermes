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
      "#owner #channel-name yt-formatted-string a",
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
