import { useCallback, useEffect, useState } from "react";
import type { CachedSummary } from "../../lib/types";
import { getAllCachedSummaries, clearCachedSummary } from "../../lib/cache";

const CACHE_PREFIX = "summary:";

interface UseHistoryReturn {
  entries: CachedSummary[];
  isLoading: boolean;
  deleteEntry: (videoId: string) => Promise<void>;
}

export function useHistory(): UseHistoryReturn {
  const [entries, setEntries] = useState<CachedSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getAllCachedSummaries().then((items) => {
      setEntries(items);
      setIsLoading(false);
    });
  }, []);

  useEffect(() => {
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      const relevant = Object.keys(changes).some((k) => k.startsWith(CACHE_PREFIX));
      if (relevant) {
        getAllCachedSummaries().then(setEntries);
      }
    };
    chrome.storage.local.onChanged.addListener(listener);
    return () => chrome.storage.local.onChanged.removeListener(listener);
  }, []);

  const deleteEntry = useCallback(async (videoId: string) => {
    await clearCachedSummary(videoId);
    setEntries((prev) => prev.filter((e) => e.videoId !== videoId));
  }, []);

  return { entries, isLoading, deleteEntry };
}
