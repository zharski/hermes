import { useEffect, useState } from "react";

const SETTINGS_KEY = "settings:backendUrl";
const DEFAULT_URL = "http://localhost:3000";

export function Options() {
  const [url, setUrl] = useState(DEFAULT_URL);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    chrome.storage.local.get(SETTINGS_KEY, (result) => {
      const stored = result[SETTINGS_KEY] as string | undefined;
      if (stored) setUrl(stored);
    });
  }, []);

  const handleSave = async () => {
    await chrome.storage.local.set({ [SETTINGS_KEY]: url });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="mx-auto max-w-md p-6">
      <h1 className="mb-4 text-lg font-semibold">Hermes Settings</h1>

      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
        Backend Server URL
      </label>
      <input
        type="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="http://localhost:3000"
        className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
      />
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
        URL of your Hermes backend server (including port)
      </p>

      <button
        onClick={handleSave}
        className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
      >
        {saved ? "Saved!" : "Save"}
      </button>
    </div>
  );
}
