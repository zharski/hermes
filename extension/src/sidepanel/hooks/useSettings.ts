import { useEffect, useState, useCallback } from "react";

const SETTINGS_KEY = "settings:backendUrl";
const DEFAULT_URL = "http://localhost:3000";

export function useSettings(): {
  backendUrl: string;
  setBackendUrl: (url: string) => Promise<void>;
} {
  const [backendUrl, setBackendUrlState] = useState(DEFAULT_URL);

  useEffect(() => {
    chrome.storage.local.get(SETTINGS_KEY, (result) => {
      const url = result[SETTINGS_KEY] as string | undefined;
      if (url) setBackendUrlState(url);
    });
  }, []);

  const setBackendUrl = useCallback(async (url: string) => {
    await chrome.storage.local.set({ [SETTINGS_KEY]: url });
    setBackendUrlState(url);
  }, []);

  return { backendUrl, setBackendUrl };
}
