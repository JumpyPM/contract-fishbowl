import { useMemo, useState } from "react";
import { summarizePortfolio, Summary } from "../lib/claude";
import { flagsFor, healthOf, money } from "../lib/health";
import { snapshot } from "../lib/portfolio";
import { today } from "../lib/storage";
import { Contract, Health, HEALTH_LABEL, Kind, KIND_LABEL, Settings, STAGE_LABEL } from "../lib/types";
import { HABITATS, habitatInfo, useHabitat } from "../lib/habitat";
import { Fishbowl, HEALTH_ICON } from "./Fishbowl";
import { PetGlyph } from "./PetGlyph";

interface Props {
  all: Contract[];
  settings: Settings;
  onOpen: (id: string) => void;
  goSettings: () => void;
  goReminders: () => void;
}

type KindFilter = "all" | Kind;
const BOWL_LIMIT = 80;

export function Dashboard({ all, settings, onOpen, goSettings, goReminders }: Props) {
  const [kind, setKind] = useState<KindFilter>("all");
  const [healthFilter, setHealthFilter] = useState<Health | "all">("all");
  const [showClosed, setShowClosed] = useState(false);
  const [paused, setPausedState] = useState(() => localStorage.getItem("fishbowl:paused") === "1");
  const setPaused = (f: (p: boolean) => boolean) =>
    setPausedState((p) => {
      const n = f(p);
      localStorage.setItem("fishbowl:paused", n ? "1" : "0");
      return n;
    });
  const [habitat, setHabitat] = useHabitat();
  const pets = habitatInfo(habitat);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);

  const t = today();
  const snap = useMemo(() => snapshot(all, settings, t), [all, settings, t]);
  const rated = useMemo(
    () => all.map((c) => ({ c, flags: flagsFor(c, all, settings) })).map((x) => ({ ...x, health: healthOf(x.flags) })),
    [all, settings],
  );
  const matching = rated
    .filter((x) => showClosed || x.c.stage !== "closed")
    .filter((x) => kind === "all" || x.c.kind === kind)
    .filter((x) => healthFilter === "all" || x.health === healthFilter);
  // A big portfolio would fill the bowl. Show the ones that most need attention: at risk, then watch, then the largest.
  const RANK = { at_risk: 0, watch: 1, healthy: 2 } as const;
  const visible =
    matching.length <= BOWL_LIMIT
      ? matching.map((x) => x.c)
      : [...matching]
          .sort((a, b) => RANK[a.health] - RANK[b.health] || b.flags.length - a.flags.length || b.c.ceiling - a.c.ceiling)
          .slice(0, BOWL_LIMIT)
          .map((x) => x.c);

  const attention = rated
    .filter((x) => x.c.stage !== "closed" && x.health !== "healthy")
    .sort((a, b) => (a.health === b.health ? b.flags.length - a.flags.length : a.health === "at_risk" ? -1 : 1));

  const brief = async () => {
    setError("");
    setBusy(true);
    setProgress(0);
    try {
      setSummary(await summarizePortfolio(settings, snap, setProgress));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!all.length)
    return (
      <section className="page">
        <div className="empty card">
          <h2>Your fishbowl is empty</h2>
          <p className="muted">
            Add your first contract on the <strong>Contracts</strong> tab: type it in, or paste the contract text and let
            Claude fill in the details.
          </p>
        </div>
      </section>
    );

  const k = snap.totals;
  return (
    <section className="page wide">
      <div className="stat-row">
        <div className="stat">
          <div className="stat-label">Prime ceiling</div>
          <div className="stat-value">{money(k.total_ceiling, settings.currency, true)}</div>
          <div className="stat-sub">{k.contracts} active records</div>
        </div>
        <button className="stat stat-btn" onClick={() => setHealthFilter(healthFilter === "at_risk" ? "all" : "at_risk")} aria-pressed={healthFilter === "at_risk"}>
          <div className="stat-label">At risk</div>
          <div className="stat-value text-danger">{k.at_risk}</div>
          <div className="stat-sub">
            {k.watch} to watch · {k.healthy} healthy
          </div>
        </button>
        <button className="stat stat-btn" onClick={goReminders}>
          <div className="stat-label">Overdue steps</div>
          <div className={`stat-value ${k.overdue_steps ? "text-warn" : ""}`}>{k.overdue_steps}</div>
          <div className="stat-sub">Send reminders →</div>
        </button>
        <div className="stat">
          <div className="stat-label">Receivables past due</div>
          <div className={`stat-value ${k.receivables_past_due ? "text-danger" : ""}`}>{money(k.receivables_past_due, settings.currency, true)}</div>
          <div className="stat-sub">owed to us</div>
        </div>
      </div>

      <div className="toolbar bowl-toolbar">
        <div className="segmented" role="radiogroup" aria-label="Show">
          {(["all", "iqc", "task_order", "standalone", "subcontract"] as const).map((v) => (
            <button key={v} role="radio" aria-checked={kind === v} className={kind === v ? "on" : ""} onClick={() => setKind(v)}>
              {v === "all" ? "All" : v === "task_order" ? "Task orders" : v === "standalone" ? "Contracts" : `${KIND_LABEL[v]}s`}
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <select aria-label="Health" value={healthFilter} onChange={(e) => setHealthFilter(e.target.value as Health | "all")}>
            <option value="all">Any health</option>
            <option value="at_risk">At risk</option>
            <option value="watch">Watch</option>
            <option value="healthy">Healthy</option>
          </select>
          <label className="check small">
            <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> Closed
          </label>
          <div className="segmented habitat-pick" role="radiogroup" aria-label="Animals">
            {HABITATS.map((h) => (
              <button key={h.id} role="radio" aria-checked={habitat === h.id} aria-label={h.label} title={`${h.label} (${h.home})`} className={habitat === h.id ? "on" : ""} onClick={() => setHabitat(h.id)}>
                <PetGlyph habitat={h.id} />
              </button>
            ))}
          </div>
          <button className="btn quiet small" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
            {paused ? `▶ ${pets.verb}` : "❚❚ Pause"}
          </button>
        </div>
      </div>

      {matching.length > BOWL_LIMIT && (
        <p className="bowl-limit muted small">
          Showing the {BOWL_LIMIT} that most need attention, of {matching.length.toLocaleString()}. Use the filters above to see others, or the Contracts tab for the full list.
        </p>
      )}
      <Fishbowl contracts={visible} all={all} settings={settings} paused={paused} habitat={habitat} onOpen={onOpen} />

      <div className="legend" aria-label="Legend">
        <span>
          <svg width="30" height="14" viewBox="-17 -8 30 16" aria-hidden>
            <ellipse cx="0" cy="0" rx="10" ry="6" className="legend-fish" />
          </svg>
          Size = ceiling
        </span>
        {(["healthy", "watch", "at_risk"] as const).map((h) => (
          <span key={h} className={`health-pill h-${h}`}>
            <span aria-hidden>{HEALTH_ICON[h]}</span> {HEALTH_LABEL[h]}
          </span>
        ))}
        <span>
          <svg width="30" height="14" viewBox="-17 -8 30 16" aria-hidden>
            <ellipse cx="0" cy="0" rx="10" ry="6" className="legend-fish" />
            <path d="M-3.5 -5.5 Q -1.5 0 -3.5 5.5 M0.5 -6 Q 2.5 0 0.5 6" className="legend-stripe" />
          </svg>
          Striped = IQC
        </span>
        <span>
          <svg width="30" height="14" viewBox="-17 -8 30 16" aria-hidden>
            <ellipse cx="0" cy="0" rx="10" ry="6" className="legend-fish dashed" />
          </svg>
          Dashed outline = subcontract
        </span>
        <span className="muted">Task orders {pets.near} their IQC; subcontracts near what they support.</span>
      </div>

      <div className="two-col dash-cols">
        <section className="card">
          <h2>
            Needs attention <span className="muted">{attention.length}</span>
          </h2>
          {attention.length === 0 && <p className="muted">Everything looks healthy.</p>}
          <ul className="attention-list">
            {attention.slice(0, 8).map(({ c, flags, health }) => (
              <li key={c.id}>
                <button className="attention-item" onClick={() => onOpen(c.id)}>
                  <span className={`health-pill h-${health}`} title={HEALTH_LABEL[health]}>
                    <span aria-hidden>{HEALTH_ICON[health]}</span>
                    <span className="sr-only">{HEALTH_LABEL[health]}</span>
                  </span>
                  <span className="attention-main">
                    <strong>{c.number}</strong> {c.title}
                    <span className="sub">
                      {KIND_LABEL[c.kind]} · {STAGE_LABEL[c.stage]} · {flags[0]?.text}
                      {flags.length > 1 && ` (+${flags.length - 1} more)`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {attention.length > 8 && <p className="muted small">and {attention.length - 8} more on the Contracts tab.</p>}
        </section>

        <section className="card">
          <h2>Portfolio briefing</h2>
          {!summary && (
            <>
              <p className="muted small">Claude reads the computed health, flags and open steps and tells you what matters this week.</p>
              <div className="row">
                <button className="btn primary" disabled={busy || !settings.apiKey} onClick={brief}>
                  {busy ? "Writing…" : "Brief me"}
                </button>
              </div>
              {busy && <p className="hint-line">{progress ? `Claude is writing… ${progress.toLocaleString()} characters so far` : "Claude is reading the portfolio…"}</p>}
              {!settings.apiKey && (
                <p className="hint-line text-warn">
                  Add your API key in{" "}
                  <button className="link" onClick={goSettings}>
                    Settings
                  </button>{" "}
                  to use this.
                </p>
              )}
            </>
          )}
          {error && <div className="callout error">{error}</div>}
          {summary && (
            <div className="briefing">
              <p className="summary">{summary.headline}</p>
              {summary.concerns.length > 0 && (
                <>
                  <h3>Concerns</h3>
                  <ul>
                    {summary.concerns.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </>
              )}
              <h3>Next steps</h3>
              <ul>
                {summary.next_steps.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
              <h3>Going well</h3>
              <ul>
                {summary.highlights.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
              <div className="row">
                <button className="link" onClick={() => navigator.clipboard.writeText(briefingText(summary))}>
                  Copy
                </button>
                <button className="link" disabled={busy} onClick={brief}>
                  {busy ? "Writing…" : "Refresh"}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

const briefingText = (s: Summary) =>
  [s.headline, "", "Concerns:", ...s.concerns.map((x) => `- ${x}`), "", "Next steps:", ...s.next_steps.map((x) => `- ${x}`), "", "Going well:", ...s.highlights.map((x) => `- ${x}`)].join("\n");
