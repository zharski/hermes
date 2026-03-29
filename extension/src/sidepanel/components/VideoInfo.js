import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function VideoInfo({ video }) {
    return (_jsxs("div", { className: "space-y-1", children: [_jsx("h2", { className: "text-sm font-semibold leading-tight", children: video.title }), _jsxs("p", { className: "text-xs text-gray-500 dark:text-gray-400", children: [video.channel, video.duration && ` · ${video.duration}`] })] }));
}
