export interface VideoMetadata {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
}

export interface SummaryResult {
  tldr: string;
  points: string[];
  markdown: string;
}

export interface CachedSummary {
  videoId: string;
  summary: SummaryResult;
  timestamp: number;
}

export type SummarizeProgress =
  | { status: "fetching_transcript" }
  | { status: "summarizing"; chunk: number; totalChunks: number }
  | { status: "merging" }
  | { status: "done"; summary: SummaryResult }
  | { status: "error"; message: string };
