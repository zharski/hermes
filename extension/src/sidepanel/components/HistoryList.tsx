import type { CachedSummary } from "../../lib/types";
import { groupByDate } from "../../lib/dateGroup";

interface HistoryListProps {
  entries: CachedSummary[];
  isLoading: boolean;
  onViewSummary: (entry: CachedSummary) => void;
  onOpenVideo: (videoId: string) => void;
  onDelete: (videoId: string) => void;
}

function EyeIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
      <path d="M10 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" />
      <path fillRule="evenodd" d="M.664 10.59a1.651 1.651 0 010-1.186A10.004 10.004 0 0110 3c4.257 0 7.893 2.66 9.336 6.41.147.381.146.804 0 1.186A10.004 10.004 0 0110 17c-4.257 0-7.893-2.66-9.336-6.41zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd" />
    </svg>
  );
}

function ExternalLinkIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
      <path fillRule="evenodd" d="M4.25 5.5a.75.75 0 00-.75.75v8.5c0 .414.336.75.75.75h8.5a.75.75 0 00.75-.75v-4a.75.75 0 011.5 0v4A2.25 2.25 0 0112.75 17h-8.5A2.25 2.25 0 012 14.75v-8.5A2.25 2.25 0 014.25 4h5a.75.75 0 010 1.5h-5zm7.25-.75a.75.75 0 01.75-.75h3.5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0V6.31l-5.47 5.47a.75.75 0 01-1.06-1.06l5.47-5.47H12.25a.75.75 0 01-.75-.75z" clipRule="evenodd" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
      <path fillRule="evenodd" d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 01.78.72l.5 6a.75.75 0 01-1.498.126l-.5-6a.75.75 0 01.718-.846zm3.62.72a.75.75 0 01.718.846l-.5 6a.75.75 0 11-1.498-.126l.5-6a.75.75 0 01.78-.72z" clipRule="evenodd" />
    </svg>
  );
}

function ActionButton({
  title,
  onClick,
  danger,
  children,
}: {
  title: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`rounded p-1 transition-colors ${
        danger
          ? "text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400"
          : "text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
      }`}
    >
      {children}
    </button>
  );
}

export function HistoryList({
  entries,
  isLoading,
  onViewSummary,
  onOpenVideo,
  onDelete,
}: HistoryListProps) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8 text-sm text-gray-500 dark:text-gray-400">
        Loading...
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="flex items-center justify-center p-8 text-center text-sm text-gray-500 dark:text-gray-400">
        No summaries yet. Summarize a video to see it here.
      </div>
    );
  }

  const groups = groupByDate(entries, (e) => e.cachedAt);

  return (
    <div className="flex-1 overflow-y-auto">
      {groups.map((group) => (
        <div key={group.label}>
          <div className="sticky top-0 bg-white px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:bg-gray-900 dark:text-gray-400">
            {group.label}
          </div>
          <ul>
            {group.items.map((entry) => (
              <li
                key={entry.videoId}
                className="flex items-center gap-2 px-4 py-2 hover:bg-gray-50 dark:hover:bg-gray-800/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {entry.title || entry.videoId}
                  </p>
                  {entry.channel && (
                    <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                      {entry.channel}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-0.5">
                  <ActionButton title="View summary" onClick={() => onViewSummary(entry)}>
                    <EyeIcon />
                  </ActionButton>
                  <ActionButton title="Open video" onClick={() => onOpenVideo(entry.videoId)}>
                    <ExternalLinkIcon />
                  </ActionButton>
                  <ActionButton title="Delete" onClick={() => onDelete(entry.videoId)} danger>
                    <TrashIcon />
                  </ActionButton>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
