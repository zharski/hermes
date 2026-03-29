const CACHE_PREFIX = "summary:";
export async function getCachedSummary(videoId) {
    const key = `${CACHE_PREFIX}${videoId}`;
    const result = await chrome.storage.local.get(key);
    const cached = result[key];
    return cached?.summary ?? null;
}
export async function cacheSummary(videoId, summary) {
    const key = `${CACHE_PREFIX}${videoId}`;
    const entry = {
        videoId,
        summary,
        cachedAt: Date.now(),
    };
    await chrome.storage.local.set({ [key]: entry });
}
export async function clearCachedSummary(videoId) {
    const key = `${CACHE_PREFIX}${videoId}`;
    await chrome.storage.local.remove(key);
}
