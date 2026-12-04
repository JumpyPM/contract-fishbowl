import { useEffect, useMemo, useState } from "react";
import { getMode, hasOwnData, switchMode } from "./lib/mode";
import { loadData, loadSettings, resetDemo, saveData, saveSettings, today } from "./lib/storage";
import { flagsFor, healthOf } from "./lib/health";
import { AppData, Contract, Settings, Stage } from "./lib/types";
import { Landing } from "./components/Landing";
import { Dashboard } from "./components/Dashboard";
import { ContractsPanel, ContractsView } from "./components/ContractsPanel";
import { PipelinePanel } from "./components/PipelinePanel";
import { RemindersPanel } from "./components/RemindersPanel";
import { SettingsPanel } from "./components/SettingsPanel";
import { HelpPanel } from "./components/HelpPanel";

type Tab = "bowl" | "contracts" | "pipeline" | "reminders" | "settings" | "help";

export default function App() {
  const [mode] = useState(getMode);
  const [showLanding, setShowLanding] = useState(() => mode === null);
  if (showLanding)
    return (
      <Landing
        hasOwnData={hasOwnData()}
        onDemo={() => (mode === "demo" ? setShowLanding(false) : switchMode("demo"))}
        onOwn={() => (mode === "own" ? setShowLanding(false) : switchMode("own"))}
      />
    );
  return <Workspace demo={mode === "demo"} onAbout={() => setShowLanding(true)} />;
}

function Workspace({ demo, onAbout }: { demo: boolean; onAbout: () => void }) {
  const [data, setData] = useState<AppData>(loadData);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [tab, setTab] = useState<Tab>(() => (demo || loadData().contracts.length ? "bowl" : "contracts"));
  const [view, setView] = useState<ContractsView>({ mode: "list" });
  const [focusId, setFocusId] = useState<string | null>(null);

  useEffect(() => saveData(data), [data]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);
  useEffect(() => {
    document.title = settings.orgName ? `${settings.orgName} · Contract Fishbowl` : "Contract Fishbowl";
  }, [settings.orgName]);

  const isDark = settings.theme === "dark" || (settings.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const toggleTheme = () => setSettings((s) => ({ ...s, theme: isDark ? "light" : "dark" }));

  const all = data.contracts;
  const t = today();
  const atRisk = useMemo(() => all.filter((c) => healthOf(flagsFor(c, all, settings)) === "at_risk").length, [all, settings]);
  const overdue = useMemo(() => all.reduce((n, c) => n + (c.stage === "closed" ? 0 : c.steps.filter((s) => !s.done && s.owner && s.due && s.due < t).length), 0), [all, t]);

  const upsert = (list: Contract[]) =>
    setData((d) => {
      const ids = new Set(list.map((c) => c.id));
      const kept = d.contracts.map((c) => list.find((x) => x.id === c.id) ?? c);
      const added = list.filter((c) => !d.contracts.some((x) => x.id === c.id));
      return { ...d, contracts: ids.size ? [...kept, ...added] : kept };
    });
  const remove = (id: string) =>
    setData((d) => ({ ...d, contracts: d.contracts.filter((c) => c.id !== id).map((c) => (c.parentId === id ? { ...c, parentId: null } : c)) }));
  const move = (id: string, stage: Stage) =>
    setData((d) => ({ ...d, contracts: d.contracts.map((c) => (c.id === id ? { ...c, stage, updatedAt: new Date().toISOString() } : c)) }));
  const open = (id: string) => {
    setView({ mode: "detail", id });
    setTab("contracts");
    window.scrollTo(0, 0);
  };
  const goReminders = (id: string | null) => {
    setFocusId(id);
    setTab("reminders");
    window.scrollTo(0, 0);
  };

  const tabs: { id: Tab; label: string; badge?: string; warn?: boolean }[] = [
    { id: "bowl", label: "Fishbowl", badge: atRisk ? String(atRisk) : undefined, warn: true },
    { id: "contracts", label: "Contracts" },
    { id: "pipeline", label: "Pipeline" },
    { id: "reminders", label: "Reminders", badge: overdue ? String(overdue) : undefined, warn: true },
    { id: "settings", label: "Settings" },
    { id: "help", label: "Help" },
  ];

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={onAbout} title="About Contract Fishbowl">
          <img src="./favicon.svg" alt="" width={24} height={24} />
          <strong>Contract Fishbowl</strong>
          {settings.orgName && <span className="brand-context">{settings.orgName}</span>}
        </button>
        <div className="nav-right">
          <nav className="tabs" role="tablist">
            {tabs.map((x) => (
              <button
                key={x.id}
                role="tab"
                aria-selected={tab === x.id}
                className={tab === x.id ? "tab active" : "tab"}
                onClick={() => {
                  if (x.id === "contracts") setView({ mode: "list" }); // the tab always opens the list
                  if (x.id === "reminders") setFocusId(null);
                  setTab(x.id);
                }}
              >
                {x.label}
                {x.badge && (
                  <span className={x.warn ? "badge warn" : "badge"} title={x.id === "bowl" ? "Contracts at risk" : "Overdue steps"}>
                    {x.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
          <button className="theme-btn" onClick={toggleTheme} title={isDark ? "Switch to light mode" : "Switch to dark mode"} aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}>
            {isDark ? "☀" : "☾"}
          </button>
        </div>
      </header>

      {demo && (
        <div className="demo-bar">
          <span>
            <strong>Demo</strong> · a sample portfolio with made-up data. Everything works; nothing is sent anywhere.
          </span>
          <span className="demo-bar-actions">
            <button
              className="link"
              onClick={() => {
                if (confirm("Start the demo again from the beginning? Changes you made in the demo are discarded.")) {
                  resetDemo();
                  window.location.reload();
                }
              }}
            >
              Restart demo
            </button>
            <button className="btn small primary" onClick={() => switchMode("own")}>
              Use my own data
            </button>
          </span>
        </div>
      )}

      <main>
        {tab === "bowl" && <Dashboard all={all} settings={settings} onOpen={open} goSettings={() => setTab("settings")} goReminders={() => goReminders(null)} />}
        {tab === "contracts" && (
          <ContractsPanel all={all} settings={settings} view={view} setView={setView} onUpsert={upsert} onDelete={remove} goSettings={() => setTab("settings")} goReminders={goReminders} />
        )}
        {tab === "pipeline" && <PipelinePanel all={all} settings={settings} onMove={move} onOpen={open} />}
        {tab === "reminders" && (
          <RemindersPanel all={all} settings={settings} setSettings={setSettings} onUpsert={upsert} focusId={focusId} clearFocus={() => setFocusId(null)} goSettings={() => setTab("settings")} />
        )}
        {tab === "settings" && <SettingsPanel settings={settings} setSettings={setSettings} data={data} setData={setData} />}
        {tab === "help" && <HelpPanel goSettings={() => setTab("settings")} />}
      </main>

      <footer className="footer">
        {demo ? "Demo data is kept in this browser, separately from your own." : "Your data is saved only in this browser."}{" "}
        <button className="link" onClick={() => setTab("help")}>
          How to keep it safe
        </button>
        {" · "}
        <button className="link" onClick={onAbout}>
          About Contract Fishbowl
        </button>
      </footer>
    </div>
  );
}
