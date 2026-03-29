import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState, useCallback } from "react";
import { useVideoDetection } from "./hooks/useVideoDetection";
import { useSummarize } from "./hooks/useSummarize";
import { VideoInfo } from "./components/VideoInfo";
import { Summary } from "./components/Summary";
import { Progress } from "./components/Progress";
import { Actions } from "./components/Actions";
import { saveToObsidian } from "../lib/api";
export function App() {
    const video = useVideoDetection();
    const { summary, progress, error, isLoading, summarize, regenerate, loadCached, } = useSummarize();
    const [saveStatus, setSaveStatus] = useState("idle");
    // Check cache when video changes
    useEffect(() => {
        if (video) {
            loadCached(video.videoId);
        }
    }, [video?.videoId, loadCached]);
    const handleSummarize = useCallback(() => {
        if (video)
            summarize(video.videoId, video.title, video.channel);
    }, [video, summarize]);
    const handleRegenerate = useCallback(() => {
        if (video)
            regenerate(video.videoId, video.title, video.channel);
    }, [video, regenerate]);
    const handleSave = useCallback(async () => {
        if (!summary || !video)
            return;
        setSaveStatus("saving");
        try {
            await saveToObsidian(summary.markdown, video.title);
            setSaveStatus("saved");
            setTimeout(() => setSaveStatus("idle"), 2000);
        }
        catch {
            setSaveStatus("error");
            setTimeout(() => setSaveStatus("idle"), 3000);
        }
    }, [summary, video]);
    const handleCopy = useCallback(async () => {
        if (!summary)
            return;
        await navigator.clipboard.writeText(summary.markdown);
    }, [summary]);
    // Reset save status when video changes
    useEffect(() => {
        setSaveStatus("idle");
    }, [video?.videoId]);
    if (!video) {
        return (_jsx("div", { className: "flex h-full items-center justify-center p-4 text-center text-sm text-gray-500 dark:text-gray-400", children: "Navigate to a YouTube video to get started" }));
    }
    return (_jsxs("div", { className: "flex h-full flex-col gap-4 p-4", children: [_jsx(VideoInfo, { video: video }), isLoading && _jsx(Progress, { progress: progress }), error && (_jsx("p", { className: "rounded-md bg-red-50 p-2 text-xs text-red-600 dark:bg-red-900/20 dark:text-red-400", children: error })), summary && !isLoading && _jsx(Summary, { summary: summary }), _jsx("div", { className: "mt-auto", children: _jsx(Actions, { onSummarize: handleSummarize, onRegenerate: handleRegenerate, onSave: handleSave, onCopy: handleCopy, isLoading: isLoading, hasSummary: !!summary && !isLoading, saveStatus: saveStatus }) })] }));
}
