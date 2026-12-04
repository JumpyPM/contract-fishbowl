import { useState } from "react";
import { BUILT_IN_MS_CLIENT_ID } from "../config";
import { exportBackup, readBackup } from "../lib/export";
import { isDemo } from "../lib/mode";
import { redirectUri } from "../lib/outlook";
import { uid } from "../lib/storage";
import { AppData, Person, Settings } from "../lib/types";

interface Props {
  settings: Settings;
  setSettings: (s: Settings) => void;
  data: AppData;
  setData: (d: AppData) => void;
}

export function SettingsPanel({ settings, setSettings, data, setData }: Props) {
  const [showKey, setShowKey] = useState(false);
  const [msg, setMsg] = useState("");
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setSettings({ ...settings, [k]: v });
  const setPerson = (id: string, p: Partial<Person>) => set("people", settings.people.map((m) => (m.id === id ? { ...m, ...p } : m)));

  return (
    <section className="page narrow">
      <header className="page-head">
        <h1>Settings</h1>
      </header>

      {isDemo() && (
        <div className="callout">
          You're in the demo. These are sample settings, and no API key or Outlook account is needed: Claude's replies and the Outlook account are simulated. Change anything you like; use{" "}
          <strong>Restart demo</strong> in the bar above to start over.
        </div>
      )}

      <div className="card">
        <h2>You</h2>
        <p className="muted small">Used to sign reminder emails and given to Claude as background.</p>
        <div className="field-row three">
          <label className="field">
            <span>Organization</span>
            <input value={settings.orgName} onChange={(e) => set("orgName", e.target.value)} placeholder="Your company" />
          </label>
          <label className="field">
            <span>Your name</span>
            <input value={settings.myName} onChange={(e) => set("myName", e.target.value)} />
          </label>
          <label className="field">
            <span>Your role</span>
            <input value={settings.myRole} onChange={(e) => set("myRole", e.target.value)} placeholder="Contracts manager" />
          </label>
        </div>
      </div>

      <div className="card" id="people">
        <h2>People</h2>
        <p className="muted small">Who owns contract steps: reviewers, signatories, finance, legal, subcontract managers. Their emails address the reminders. Emails you type on a reminder are saved here automatically.</p>
        {settings.people.length > 0 && (
          <div className="team-table">
            <div className="team-row team-header" aria-hidden>
              <span>Name</span>
              <span>Email</span>
              <span>Role</span>
              <span />
            </div>
            {settings.people.map((m) => (
              <div key={m.id} className="team-row">
                <input aria-label="Name" placeholder="Full name" value={m.name} onChange={(e) => setPerson(m.id, { name: e.target.value })} />
                <input aria-label="Email" type="email" placeholder="name@company.com" value={m.email} onChange={(e) => setPerson(m.id, { email: e.target.value.trim() })} />
                <input aria-label="Role" placeholder="Role (optional)" value={m.role} onChange={(e) => setPerson(m.id, { role: e.target.value })} />
                <button className="icon-btn" aria-label={`Remove ${m.name || "person"}`} title="Remove" onClick={() => set("people", settings.people.filter((x) => x.id !== m.id))}>
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
        <button className="btn quiet add-member" onClick={() => set("people", [...settings.people, { id: uid(), name: "", email: "", role: "" }])}>
          + Add person
        </button>
      </div>

      <div className="card">
        <h2>Health rules</h2>
        <p className="muted small">
          A contract is <strong>at risk</strong> if it has any serious flag, <strong>watch</strong> if it has other flags, and <strong>healthy</strong> otherwise. Flags come from past-due payments,
          renewals, the period of performance, spending, overdue steps and your own flags. Help explains each one.
        </p>
        <div className="field-row three">
          <label className="field">
            <span>Warn about PoP ends and renewals (days ahead)</span>
            <input type="number" min={7} max={365} value={settings.popWarningDays} onChange={(e) => set("popWarningDays", Math.max(1, Number(e.target.value) || 60))} />
          </label>
          <label className="field">
            <span>Flag spending ahead of time by (percentage points)</span>
            <input type="number" min={1} max={100} value={settings.burnWarningPct} onChange={(e) => set("burnWarningPct", Math.max(1, Number(e.target.value) || 15))} />
          </label>
          <label className="field">
            <span>Currency</span>
            <select value={settings.currency} onChange={(e) => set("currency", e.target.value)}>
              {["USD", "EUR", "GBP", "CAD", "AUD", "CHF", "JPY", "INR", "ZAR", "KES", "AED"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="card">
        <h2>Claude</h2>
        <p className="muted small">
          Optional: used to read contracts, draft reminders and brief you on the portfolio. Create a key in the{" "}
          <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">
            Claude Console
          </a>
          . It is only sent to Anthropic. Set a spending limit there.
        </p>
        <label className="field">
          <span>Anthropic API key</span>
          <div className="row">
            <input className="grow" type={showKey ? "text" : "password"} autoComplete="off" placeholder="sk-ant-…" value={settings.apiKey} onChange={(e) => set("apiKey", e.target.value.trim())} />
            <button className="btn quiet" onClick={() => setShowKey((s) => !s)}>
              {showKey ? "Hide" : "Show"}
            </button>
          </div>
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.rememberKey} onChange={(e) => set("rememberKey", e.target.checked)} />
          Remember on this device
        </label>
        <details className="advanced">
          <summary>Advanced</summary>
          <div className="field-row">
            <label className="field">
              <span>Model</span>
              <input value={settings.model} onChange={(e) => set("model", e.target.value.trim())} />
            </label>
            <label className="field">
              <span>Effort</span>
              <select value={settings.effort} onChange={(e) => set("effort", e.target.value as Settings["effort"])}>
                <option value="low">Low — fastest, cheapest</option>
                <option value="medium">Medium — balanced</option>
                <option value="high">High — most careful</option>
              </select>
            </label>
          </div>
        </details>
      </div>

      <div className="card">
        <h2>Outlook</h2>
        <p className="muted small">
          Optional: lets you save reminders as Outlook drafts or send them, always after you confirm. This tool never reads your mail. You sign in from the Reminders tab.
        </p>
        <details className="advanced" open={!BUILT_IN_MS_CLIENT_ID}>
          <summary>{BUILT_IN_MS_CLIENT_ID ? "Use your own Microsoft app instead" : "Microsoft app details"}</summary>
          <label className="field">
            <span>Redirect URI to register</span>
            <input readOnly value={redirectUri()} onFocus={(e) => e.target.select()} />
          </label>
          <label className="field">
            <span>Application (client) ID</span>
            <input
              placeholder={BUILT_IN_MS_CLIENT_ID ? `Built in: ${BUILT_IN_MS_CLIENT_ID}` : "00000000-0000-0000-0000-000000000000"}
              value={settings.msClientId}
              onChange={(e) => set("msClientId", e.target.value.trim())}
            />
          </label>
          <label className="field">
            <span>Authority (change only if your organization requires a specific tenant)</span>
            <input value={settings.msAuthority} onChange={(e) => set("msAuthority", e.target.value.trim())} />
          </label>
        </details>
      </div>

      <div className="card">
        <h2>Appearance</h2>
        <div className="segmented" role="radiogroup" aria-label="Theme">
          {(
            [
              ["light", "Light"],
              ["dark", "Dark"],
              ["system", "Match my computer"],
            ] as const
          ).map(([v, label]) => (
            <button key={v} role="radio" aria-checked={settings.theme === v} className={settings.theme === v ? "on" : ""} onClick={() => set("theme", v)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Your data</h2>
        <p className="muted small">
          {data.contracts.length} contract records are stored in this browser only. They are lost if you clear your browser data or use a private window, so download a backup now and then. A backup
          also moves your data to another browser or computer.
        </p>
        <div className="row wrap">
          <button className="btn" onClick={() => exportBackup(data)}>
            Download backup
          </button>
          <label className="btn">
            Restore backup
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  const d = await readBackup(f);
                  if (confirm(`Replace current data with ${d.contracts.length} contract records?`)) {
                    setData(d);
                    setMsg("Backup restored.");
                  }
                } catch (err) {
                  setMsg(err instanceof Error ? err.message : String(err));
                }
              }}
            />
          </label>
          <button className="btn danger" onClick={() => confirm("Delete all contracts from this browser?") && setData({ contracts: [] })}>
            Clear all data
          </button>
        </div>
        {msg && <div className="callout ok">{msg}</div>}
      </div>
    </section>
  );
}
