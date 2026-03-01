import { useEffect, useState } from "react";
import type { ExtensionMessage } from "../../lib/messages";
import type { VideoMetadata } from "../../lib/types";

export function useVideoDetection(): VideoMetadata | null {
  const [video, setVideo] = useState<VideoMetadata | null>(null);

  useEffect(() => {
    chrome.runtime.sendMessage(
      { type: "GET_CURRENT_VIDEO" } satisfies ExtensionMessage,
      (response: VideoMetadata | null) => {
        if (response) setVideo(response);
      },
    );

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
