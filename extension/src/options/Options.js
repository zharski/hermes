import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
const SETTINGS_KEY = "settings:backendUrl";
const DEFAULT_URL = "http://localhost:3000";
export function Options() {
    const [url, setUrl] = useState(DEFAULT_URL);
    const [saved, setSaved] = useState(false);
    useEffect(() => {
        chrome.storage.local.get(SETTINGS_KEY, (result) => {
            const stored = result[SETTINGS_KEY];
            if (stored)
                setUrl(stored);
        });
    }, []);
    const handleSave = async () => {
        await chrome.storage.local.set({ [SETTINGS_KEY]: url });
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
    };
    return (_jsxs("div", { className: "mx-auto max-w-md p-6", children: [_jsx("h1", { className: "mb-4 text-lg font-semibold", children: "Hermes Settings" }), _jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Backend Server URL" }), _jsx("input", { type: "url", value: url, onChange: (e) => setUrl(e.target.value), placeholder: "http://localhost:3000", className: "mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white" }), _jsx("p", { className: "mt-1 text-xs text-gray-500 dark:text-gray-400", children: "URL of your Hermes backend server (including port)" }), _jsx("button", { onClick: handleSave, className: "mt-4 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700", children: saved ? "Saved!" : "Save" })] }));
}
