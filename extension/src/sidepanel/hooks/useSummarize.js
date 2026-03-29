import { useCallback, useState } from "react";
import { fetchTranscript, summarize as apiSummarize, } from "../../lib/api";
import { getCachedSummary, cacheSummary, clearCachedSummary, } from "../../lib/cache";
export function useSummarize() {
    const [summary, setSummary] = useState(null);
    const [progress, setProgress] = useState({
        status: "idle",
    });
    const [error, setError] = useState(null);
    const isLoading = ["fetching_transcript", "summarizing", "merging"].includes(progress.status);
    const loadCached = useCallback(async (videoId) => {
        const cached = await getCachedSummary(videoId);
        if (cached) {
            setSummary(cached);
            setProgress({ status: "done" });
            setError(null);
            return true;
        }
        return false;
    }, []);
    const runPipeline = useCallback(async (videoId, title, channel) => {
        setSummary(null);
        setError(null);
        try {
            setProgress({ status: "fetching_transcript" });
            const { transcript } = await fetchTranscript(videoId);
            const result = await apiSummarize(transcript, title, channel, setProgress);
            setSummary(result);
            setProgress({ status: "done" });
            await cacheSummary(videoId, result);
        }
        catch (err) {
            const message = err instanceof Error ? err.message : "Unknown error";
            setError(message);
            setProgress({ status: "error", error: message });
        }
    }, []);
    const summarizeVideo = useCallback(async (videoId, title, channel) => {
        const cached = await loadCached(videoId);
        if (!cached) {
            await runPipeline(videoId, title, channel);
        }
    }, [loadCached, runPipeline]);
    const regenerate = useCallback(async (videoId, title, channel) => {
        await clearCachedSummary(videoId);
        await runPipeline(videoId, title, channel);
    }, [runPipeline]);
    return {
        summary,
        progress,
        error,
        isLoading,
        summarize: summarizeVideo,
        regenerate,
        loadCached,
    };
}
