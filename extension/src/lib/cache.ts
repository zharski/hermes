import type { CachedSummary, SummaryResult } from "./types";

const CACHE_PREFIX = "summary:";

export async function getCachedSummary(
  videoId: string,
): Promise<SummaryResult | null> {
  const key = `${CACHE_PREFIX}${videoId}`;
  const result = await chrome.storage.local.get(key);
  const cached = result[key] as CachedSummary | undefined;
  return cached?.summary ?? null;
}

export async function cacheSummary(
  videoId: string,
  summary: SummaryResult,
): Promise<void> {
  const key = `${CACHE_PREFIX}${videoId}`;
  const entry: CachedSummary = {
    videoId,
    summary,
    cachedAt: Date.now(),
  };
  await chrome.storage.local.set({ [key]: entry });
}

export async function clearCachedSummary(videoId: string): Promise<void> {
  const key = `${CACHE_PREFIX}${videoId}`;
  await chrome.storage.local.remove(key);
}
