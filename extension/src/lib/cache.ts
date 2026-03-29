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
  title?: string,
  channel?: string,
): Promise<void> {
  const key = `${CACHE_PREFIX}${videoId}`;
  const entry: CachedSummary = {
    videoId,
    title,
    channel,
    summary,
    cachedAt: Date.now(),
  };
  await chrome.storage.local.set({ [key]: entry });
}

export async function getAllCachedSummaries(): Promise<CachedSummary[]> {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([key]) => key.startsWith(CACHE_PREFIX))
    .map(([, value]) => value as CachedSummary)
    .sort((a, b) => b.cachedAt - a.cachedAt);
}

export async function clearCachedSummary(videoId: string): Promise<void> {
  const key = `${CACHE_PREFIX}${videoId}`;
  await chrome.storage.local.remove(key);
}
