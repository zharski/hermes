import { useEffect, useState } from "react";
export function useVideoDetection() {
    const [video, setVideo] = useState(null);
    useEffect(() => {
        chrome.runtime.sendMessage({ type: "GET_CURRENT_VIDEO" }, (response) => {
            if (response)
                setVideo(response);
        });
        const listener = (message) => {
            if (message.type === "VIDEO_DETECTED") {
                setVideo(message.payload);
            }
            else if (message.type === "VIDEO_LEFT") {
                setVideo(null);
            }
        };
        chrome.runtime.onMessage.addListener(listener);
        return () => chrome.runtime.onMessage.removeListener(listener);
    }, []);
    return video;
}
