import { AppData, DEFAULT_SETTINGS, Settings } from "./types";
import { isDemo } from "./mode";
import { demoData, demoSettings } from "../demo/data";

const OWN_DATA_KEY = "fishbowl:data:v1";
const OWN_SETTINGS_KEY = "fishbowl:settings:v1";
const DEMO_DATA_KEY = "fishbowl:demo:data:v1";
const DEMO_SETTINGS_KEY = "fishbowl:demo:settings:v1";
const SESSION_KEY = "fishbowl:apikey"; // the API key is kept for this tab only unless "remember" is on
const dataKey = () => (isDemo() ? DEMO_DATA_KEY : OWN_DATA_KEY);

export function resetDemo() {
  localStorage.removeItem(DEMO_DATA_KEY);
  localStorage.removeItem(DEMO_SETTINGS_KEY);
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(dataKey());
    if (!raw && isDemo()) return demoData();
    if (raw) return normalizeData(JSON.parse(raw) as Partial<AppData>);
  } catch {
    /* corrupted storage: start fresh */
  }
  return { contracts: [] };
}

export function normalizeData(d: Partial<AppData>): AppData {
  return {
    contracts: (d.contracts ?? []).map((c) => ({ ...c, steps: c.steps ?? [], payments: c.payments ?? [], manualFlags: c.manualFlags ?? [] })),
  };
}

export function saveData(data: AppData): void {
  localStorage.setItem(dataKey(), JSON.stringify(data));
}

export function loadSettings(): Settings {
  if (isDemo()) {
    const raw = localStorage.getItem(DEMO_SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...demoSettings(), ...(raw ? (JSON.parse(raw) as Partial<Settings>) : {}) };
  }
  let s: Settings = { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(OWN_SETTINGS_KEY);
    if (raw) s = { ...s, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    /* ignore */
  }
  if (!s.rememberKey) s.apiKey = sessionStorage.getItem(SESSION_KEY) ?? "";
  return s;
}

export function saveSettings(s: Settings): void {
  if (isDemo()) {
    localStorage.setItem(DEMO_SETTINGS_KEY, JSON.stringify(s));
    return;
  }
  const { apiKey, ...rest } = s;
  if (s.rememberKey) {
    localStorage.setItem(OWN_SETTINGS_KEY, JSON.stringify({ ...rest, apiKey }));
    sessionStorage.removeItem(SESSION_KEY);
  } else {
    localStorage.setItem(OWN_SETTINGS_KEY, JSON.stringify({ ...rest, apiKey: "" }));
    if (apiKey) sessionStorage.setItem(SESSION_KEY, apiKey);
    else sessionStorage.removeItem(SESSION_KEY);
  }
}

export const uid = () => crypto.randomUUID();

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
