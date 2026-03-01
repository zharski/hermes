import type { SummarizeProgress } from "../../lib/types";

const STATUS_LABELS: Record<string, string> = {
  fetching_transcript: "Fetching transcript\u2026",
  summarizing: "Summarizing\u2026",
  merging: "Merging summaries\u2026",
};

export function Progress({ progress }: { progress: SummarizeProgress }) {
  const label = STATUS_LABELS[progress.status] || "Processing\u2026";
  const detail =
    progress.chunk && progress.totalChunks
      ? `(part ${progress.chunk}/${progress.totalChunks})`
      : "";

  return (
    <div className="space-y-2">
      <div className="h-1.5 w-full rounded-full bg-gray-200 dark:bg-gray-700">
        <div className="h-full animate-pulse rounded-full bg-blue-500" />
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {label} {detail}
      </p>
    </div>
  );
}
