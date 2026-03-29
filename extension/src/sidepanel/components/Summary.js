import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function Summary({ summary }) {
    return (_jsxs("div", { className: "space-y-3", children: [_jsxs("div", { children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400", children: "TL;DR" }), _jsx("p", { className: "mt-1 text-sm leading-relaxed", children: summary.tldr })] }), summary.points.length > 0 && (_jsxs("div", { children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400", children: "Key Points" }), _jsx("ul", { className: "mt-1 list-disc space-y-1 pl-4 text-sm", children: summary.points.map((point, i) => (_jsx("li", { children: point }, i))) })] }))] }));
}
