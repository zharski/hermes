export interface Chapter {
  title: string;
  startSeconds: number;
}

export interface VideoMetadata {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  chapters: Chapter[];
}

export interface ChapterSummary {
  title: string;
  timestamp: string;
  points: string[];
}

export interface SummaryResult {
  tldr: string;
  points: string[];
  chapters?: ChapterSummary[];
  markdown: string;
}

export interface CachedSummary {
  videoId: string;
  title?: string;
  channel?: string;
  summary: SummaryResult;
  cachedAt: number;
}

export type SummarizeStatus =
  | "idle"
  | "fetching_transcript"
  | "summarizing"
  | "merging"
  | "done"
  | "error";

export interface SummarizeProgress {
  status: SummarizeStatus;
  chunk?: number;
  totalChunks?: number;
  error?: string;
}
