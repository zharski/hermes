import type { ExtensionMessage } from "../lib/messages";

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
  },
);
