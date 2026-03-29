import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function Actions({ onSummarize, onRegenerate, onSave, onCopy, isLoading, hasSummary, saveStatus = "idle", }) {
    if (!hasSummary) {
        return (_jsx("button", { onClick: onSummarize, disabled: isLoading, className: "w-full rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50", children: isLoading ? "Summarizing\u2026" : "Summarize" }));
    }
    return (_jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: onSave, disabled: saveStatus === "saving", className: "flex-1 rounded-md bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-50", children: saveStatus === "saved"
                    ? "Saved!"
                    : saveStatus === "saving"
                        ? "Saving\u2026"
                        : "Save to Obsidian" }), _jsx("button", { onClick: onCopy, className: "rounded-md bg-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600", children: "Copy" }), _jsx("button", { onClick: onRegenerate, disabled: isLoading, className: "rounded-md bg-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-300 disabled:opacity-50 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600", children: "Regenerate" })] }));
}
