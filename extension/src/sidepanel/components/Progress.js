import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const STATUS_LABELS = {
    fetching_transcript: "Fetching transcript\u2026",
    summarizing: "Summarizing\u2026",
    merging: "Merging summaries\u2026",
};
export function Progress({ progress }) {
    const label = STATUS_LABELS[progress.status] || "Processing\u2026";
    const detail = progress.chunk && progress.totalChunks
        ? `(part ${progress.chunk}/${progress.totalChunks})`
        : "";
    return (_jsxs("div", { className: "space-y-2", children: [_jsx("div", { className: "h-1.5 w-full rounded-full bg-gray-200 dark:bg-gray-700", children: _jsx("div", { className: "h-full animate-pulse rounded-full bg-blue-500" }) }), _jsxs("p", { className: "text-xs text-gray-500 dark:text-gray-400", children: [label, " ", detail] })] }));
}
