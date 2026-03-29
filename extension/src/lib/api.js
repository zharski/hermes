const DEFAULT_BACKEND_URL = "http://localhost:3000";
async function getBackendUrl() {
    const result = await chrome.storage.local.get("settings:backendUrl");
    return result["settings:backendUrl"] || DEFAULT_BACKEND_URL;
}
export async function fetchTranscript(videoId) {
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
export async function summarize(transcript, videoTitle, channelName, onProgress) {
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
    if (!reader)
        throw new Error("No response body");
    const decoder = new TextDecoder();
    let result = null;
    while (true) {
        const { done, value } = await reader.read();
        if (done)
            break;
        const text = decoder.decode(value, { stream: true });
        for (const line of text.split("\n")) {
            if (!line.startsWith("data: "))
                continue;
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
    if (!result)
        throw new Error("No summary received");
    return result;
}
export async function saveToObsidian(content, filename) {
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
