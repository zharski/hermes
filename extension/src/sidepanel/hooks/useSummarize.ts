import { useCallback, useState } from "react";
import type { SummaryResult, SummarizeProgress, Chapter } from "../../lib/types";
import {
  fetchTranscript,
  summarize as apiSummarize,
} from "../../lib/api";
import {
  getCachedSummary,
  cacheSummary,
  clearCachedSummary,
} from "../../lib/cache";

interface UseSummarizeReturn {
  summary: SummaryResult | null;
  transcript: string | null;
  progress: SummarizeProgress;
  error: string | null;
  isLoading: boolean;
  summarize: (videoId: string, title: string, channel: string, chapters?: Chapter[]) => Promise<void>;
  regenerate: (videoId: string, title: string, channel: string, chapters?: Chapter[]) => Promise<void>;
  loadCached: (videoId: string, title?: string, channel?: string) => Promise<boolean>;
}

export function useSummarize(): UseSummarizeReturn {
  const [summary, setSummary] = useState<SummaryResult | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [progress, setProgress] = useState<SummarizeProgress>({
    status: "idle",
  });
  const [error, setError] = useState<string | null>(null);

  const isLoading = ["fetching_transcript", "summarizing", "merging"].includes(
    progress.status,
  );

  const loadCached = useCallback(
    async (videoId: string, title?: string, channel?: string): Promise<boolean> => {
      const cached = await getCachedSummary(videoId);
      if (cached) {
        setSummary(cached);
        setProgress({ status: "done" });
        setError(null);
        // Backfill metadata for legacy cache entries
        if (title) {
          await cacheSummary(videoId, cached, title, channel);
        }
        return true;
      }
      setSummary(null);
      setTranscript(null);
      setProgress({ status: "idle" });
      setError(null);
      return false;
    },
    [],
  );

  const runPipeline = useCallback(
    async (videoId: string, title: string, channel: string, chapters?: Chapter[]) => {
      setSummary(null);
      setError(null);

      try {
        setProgress({ status: "fetching_transcript" });
        const { transcript } = await fetchTranscript(videoId);
        setTranscript(transcript);

        const result = await apiSummarize(
          transcript,
          title,
          channel,
          setProgress,
          chapters,
        );

        setSummary(result);
        setProgress({ status: "done" });
        await cacheSummary(videoId, result, title, channel);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        setError(message);
        setProgress({ status: "error", error: message });
      }
    },
    [],
  );

  const summarizeVideo = useCallback(
    async (videoId: string, title: string, channel: string, chapters?: Chapter[]) => {
      const cached = await loadCached(videoId);
      if (!cached) {
        await runPipeline(videoId, title, channel, chapters);
      }
    },
    [loadCached, runPipeline],
  );

  const regenerate = useCallback(
    async (videoId: string, title: string, channel: string, chapters?: Chapter[]) => {
      await clearCachedSummary(videoId);
      await runPipeline(videoId, title, channel, chapters);
    },
    [runPipeline],
  );

  return {
    summary,
    transcript,
    progress,
    error,
    isLoading,
    summarize: summarizeVideo,
    regenerate,
    loadCached,
  };
}
