import { useEffect, useState, useCallback } from "react";
import { useVideoDetection } from "./hooks/useVideoDetection";
import { useSummarize } from "./hooks/useSummarize";
import { useHistory } from "./hooks/useHistory";
import { VideoInfo } from "./components/VideoInfo";
import { Summary } from "./components/Summary";
import { Progress } from "./components/Progress";
import { Actions } from "./components/Actions";
import { TabBar } from "./components/TabBar";
import { HistoryList } from "./components/HistoryList";
import { saveToObsidian } from "../lib/api";
import type { TabId } from "./components/TabBar";
import type { CachedSummary } from "../lib/types";

export function App() {
  const video = useVideoDetection();
  const {
    summary,
    transcript,
    progress,
    error,
    isLoading,
    summarize,
    regenerate,
    loadCached,
  } = useSummarize();
  const { entries, isLoading: historyLoading, deleteEntry } = useHistory();
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [activeTab, setActiveTab] = useState<TabId>("summary");
  const [viewingEntry, setViewingEntry] = useState<CachedSummary | null>(null);

  // Check cache when video changes
  useEffect(() => {
    if (video) {
      loadCached(video.videoId, video.title, video.channel);
    }
  }, [video?.videoId, loadCached]);

  const handleSummarize = useCallback(() => {
    if (video) summarize(video.videoId, video.title, video.channel, video.chapters);
  }, [video, summarize]);

  const handleRegenerate = useCallback(() => {
    if (video) regenerate(video.videoId, video.title, video.channel, video.chapters);
  }, [video, regenerate]);

  const handleSave = useCallback(async () => {
    if (!summary || !video) return;
    setSaveStatus("saving");
    try {
      const filename = `${video.channel} --- ${video.title}`;
      await saveToObsidian(summary.markdown, filename);
      if (transcript) {
        await saveToObsidian(transcript, filename, "_transcripts");
      }
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch {
      setSaveStatus("error");
      setTimeout(() => setSaveStatus("idle"), 3000);
    }
  }, [summary, transcript, video]);

  const handleCopy = useCallback(async () => {
    const text = viewingEntry?.summary.markdown ?? summary?.markdown;
    if (!text) return;
    await navigator.clipboard.writeText(text);
  }, [summary, viewingEntry]);

  // Reset save status when video changes
  useEffect(() => {
    setSaveStatus("idle");
  }, [video?.videoId]);

  const handleViewSummary = useCallback((entry: CachedSummary) => {
    setViewingEntry(entry);
    setActiveTab("summary");
  }, []);

  const handleOpenVideo = useCallback((videoId: string) => {
    chrome.tabs.create({ url: `https://www.youtube.com/watch?v=${videoId}` });
  }, []);

  const handleTabChange = useCallback((tab: TabId) => {
    setActiveTab(tab);
    if (tab === "history") {
      setViewingEntry(null);
    }
  }, []);

  const handleBackToCurrent = useCallback(() => {
    setViewingEntry(null);
  }, []);

  const renderSummaryTab = () => {
    if (viewingEntry) {
      return (
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
          <button
            onClick={handleBackToCurrent}
            className="flex items-center gap-1 self-start text-xs text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5">
              <path fillRule="evenodd" d="M17 10a.75.75 0 01-.75.75H5.612l4.158 3.96a.75.75 0 11-1.04 1.08l-5.5-5.25a.75.75 0 010-1.08l5.5-5.25a.75.75 0 111.04 1.08L5.612 9.25H16.25A.75.75 0 0117 10z" clipRule="evenodd" />
            </svg>
            Back to current video
          </button>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold leading-tight">
              {viewingEntry.title || viewingEntry.videoId}
            </h2>
            {viewingEntry.channel && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {viewingEntry.channel}
              </p>
            )}
          </div>
          <Summary summary={viewingEntry.summary} />
          <div className="mt-auto">
            <button
              onClick={handleCopy}
              className="w-full rounded-md bg-gray-100 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            >
              Copy
            </button>
          </div>
        </div>
      );
    }

    if (!video) {
      return (
        <div className="flex flex-1 items-center justify-center p-4 text-center text-sm text-gray-500 dark:text-gray-400">
          Navigate to a YouTube video to get started
        </div>
      );
    }

    return (
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
        <VideoInfo video={video} />

        {isLoading && <Progress progress={progress} />}

        {error && (
          <p className="rounded-md bg-red-50 p-2 text-xs text-red-600 dark:bg-red-900/20 dark:text-red-400">
            {error}
          </p>
        )}

        {summary && !isLoading && <Summary summary={summary} />}

        <div className="mt-auto">
          <Actions
            onSummarize={handleSummarize}
            onRegenerate={handleRegenerate}
            onSave={handleSave}
            onCopy={handleCopy}
            isLoading={isLoading}
            hasSummary={!!summary && !isLoading}
            saveStatus={saveStatus}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <TabBar activeTab={activeTab} onTabChange={handleTabChange} />

      {activeTab === "summary" && renderSummaryTab()}

      {activeTab === "history" && (
        <HistoryList
          entries={entries}
          isLoading={historyLoading}
          onViewSummary={handleViewSummary}
          onOpenVideo={handleOpenVideo}
          onDelete={deleteEntry}
        />
      )}
    </div>
  );
}
