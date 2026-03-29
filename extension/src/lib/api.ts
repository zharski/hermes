import type { SummaryResult, SummarizeProgress, Chapter } from "./types";

const DEFAULT_BACKEND_URL = "http://localhost:3000";

async function getBackendUrl(): Promise<string> {
  const result = await chrome.storage.local.get("settings:backendUrl");
  return (result["settings:backendUrl"] as string) || DEFAULT_BACKEND_URL;
}

export async function fetchTranscript(
  videoId: string,
): Promise<{
  transcript: string;
  segments: Array<{ text: string; offset: number; duration: number }>;
}> {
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
  onProgress: (progress: SummarizeProgress) => void,
  chapters?: Chapter[],
): Promise<SummaryResult> {
  const base = await getBackendUrl();
  const body: Record<string, unknown> = { transcript, videoTitle, channelName };
  if (chapters && chapters.length > 0) {
    body.chapters = chapters;
  }
  const res = await fetch(`${base}/api/summarize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Summarize request failed: ${res.status}`);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("No response body");

  const decoder = new TextDecoder();
  let result: SummaryResult | null = null;
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    // Keep the last (possibly incomplete) line in the buffer
    buffer = lines.pop() ?? "";

    for (const line of lines) {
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
  filename: string,
  subfolder?: string,
): Promise<{ success: boolean; path: string }> {
  const base = await getBackendUrl();
  const body: Record<string, string> = { content, filename };
  if (subfolder) body.subfolder = subfolder;
  const res = await fetch(`${base}/api/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || `Save failed: ${res.status}`);
  }
  return res.json();
}
