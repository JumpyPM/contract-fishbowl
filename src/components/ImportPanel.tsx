import { useState } from "react";
import { Extracted, extractContract } from "../lib/claude";
import { formatDate } from "../lib/dates";
import { money } from "../lib/health";
import { isDemo } from "../lib/mode";
import { uid } from "../lib/storage";
import { Contract, Settings, STEP_LABEL, StepKind } from "../lib/types";
import { DEMO_DOCUMENT } from "../demo/data";
import { blankContract, ContractFields } from "./ContractForm";

interface Props {
  all: Contract[];
  settings: Settings;
  onSave: (list: Contract[]) => void;
  onCancel: () => void;
  goSettings: () => void;
}

interface DraftStep {
  key: string;
  include: boolean;
  kind: StepKind;
  title: string;
  owner: string;
  due: string | null;
}

export function ImportPanel({ all, settings, onSave, onCancel, goSettings }: Props) {
  const [text, setText] = useState(() => (isDemo() ? DEMO_DOCUMENT : ""));
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [x, setX] = useState<Extracted | null>(null);
  const [draft, setDraft] = useState<Contract | null>(null);
  const [steps, setSteps] = useState<DraftStep[]>([]);
  const [payOn, setPayOn] = useState<boolean[]>([]);
  const [subOn, setSubOn] = useState<boolean[]>([]);
  const [flagOn, setFlagOn] = useState<boolean[]>([]);

  const read = async () => {
    setError("");
    setBusy(true);
    setProgress(0);
    try {
      const r = await extractContract(settings, text, setProgress);
      const norm = (s: string | null) => (s ?? "").toLowerCase().replace(/\s+/g, "");
      const parent = r.parent_number ? all.find((c) => norm(c.number) === norm(r.parent_number)) : undefined;
      setX(r);
      setDraft(
        blankContract(settings, {
          kind: r.kind,
          number: r.number,
          title: r.title,
          counterparty: r.counterparty,
          pricing: r.pricing,
          parentId: parent && (r.kind === "task_order" ? parent.kind === "iqc" : parent.kind !== "subcontract") ? parent.id : null,
          stage: r.stage,
          popStart: r.pop_start,
          popEnd: r.pop_end,
          ceiling: r.ceiling,
          obligated: r.obligated,
          notes: r.summary,
        }),
      );
      setSteps(r.steps.map((s) => ({ key: uid(), include: true, kind: s.kind, title: s.title, owner: s.owner, due: s.due })));
      setPayOn(r.payments.map(() => true));
      setSubOn(r.subcontractors.map(() => true));
      setFlagOn(r.flags.map(() => true));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!draft || !x) return;
    const main: Contract = {
      ...draft,
      steps: steps.filter((s) => s.include).map((s) => ({ id: uid(), kind: s.kind, title: s.title, owner: s.owner, due: s.due, done: false, lastRemindedAt: null })),
      payments: x.payments
        .filter((_, i) => payOn[i])
        .map((p) => ({ id: uid(), label: p.label, amount: p.amount, due: p.due, paid: false, direction: draft.kind === "subcontract" ? ("payable" as const) : ("receivable" as const) })),
      manualFlags: x.flags.filter((_, i) => flagOn[i]),
    };
    const subs = x.subcontractors
      .filter((_, i) => subOn[i])
      .map((s) =>
        blankContract(settings, {
          kind: "subcontract",
          number: "",
          title: `Subcontract under ${draft.number || draft.title}`,
          counterparty: s.name,
          parentId: main.id,
          stage: "drafting",
          popStart: draft.popStart,
          popEnd: draft.popEnd,
          ceiling: s.ceiling,
          obligated: 0,
        }),
      );
    onSave([main, ...subs]);
  };

  return (
    <section className="page narrow">
      <button className="back link" onClick={onCancel}>
        ← All contracts
      </button>
      <header className="page-head">
        <div>
          <h1>Add from a document</h1>
          <p className="lede">
            Paste the text of a contract, task order, subcontract or modification. Claude fills in the record and lists
            deadlines, payments and unusual terms. You check everything before it's saved.
          </p>
        </div>
      </header>

      {!x && (
        <div className="card">
          {isDemo() && <div className="callout">Demo: a sample task order award is filled in below. In the demo, Claude's reading of it is simulated.</div>}
          <label className="field">
            <span>Contract text</span>
            <textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the award, task order or modification here. From a PDF or Word file, select all, copy and paste." />
          </label>
          <div className="row wrap">
            <label className="btn quiet">
              Open a text file
              <input
                type="file"
                accept=".txt,.md,.csv,text/plain"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) setText(await f.text());
                }}
              />
            </label>
            <span className="grow" />
            <button className="btn primary" disabled={busy || text.trim().length < 40 || !settings.apiKey} onClick={read}>
              {busy ? "Reading…" : "Read with Claude"}
            </button>
          </div>
          {busy && <p className="hint-line">{progress ? `Claude is writing… ${progress.toLocaleString()} characters so far` : "Claude is reading the document…"}</p>}
          {!settings.apiKey && (
            <p className="hint-line text-warn">
              Add your API key in{" "}
              <button className="link" onClick={goSettings}>
                Settings
              </button>{" "}
              first, or add the contract by hand.
            </p>
          )}
          <p className="muted small">The text is sent only to Anthropic's API with your key. Remove anything you're not allowed to share before pasting.</p>
        </div>
      )}
      {error && <div className="callout error">{error}</div>}

      {x && draft && (
        <>
          <p className="summary">{x.summary}</p>
          {x.parent_number && !draft.parentId && (
            <div className="callout">
              The document refers to <strong>{x.parent_number}</strong>, which isn't in your list yet. Pick the parent below if it's under a different number, or add it later.
            </div>
          )}
          <div className="card">
            <h2>Record</h2>
            <ContractFields value={draft} onChange={setDraft} all={all} settings={settings} />
          </div>

          {steps.length > 0 && (
            <div className="card">
              <h2>Steps and deadlines</h2>
              <p className="muted small">Add an owner so reminders can go to the right person.</p>
              <ul className="review-list">
                {steps.map((s) => (
                  <li key={s.key} className={s.include ? "" : "is-skipped"}>
                    <input type="checkbox" checked={s.include} aria-label={`Include "${s.title}"`} onChange={(e) => setSteps((ss) => ss.map((y) => (y.key === s.key ? { ...y, include: e.target.checked } : y)))} />
                    <span className="tag">{STEP_LABEL[s.kind]}</span>
                    <input className="grow" aria-label="Step" value={s.title} onChange={(e) => setSteps((ss) => ss.map((y) => (y.key === s.key ? { ...y, title: e.target.value } : y)))} />
                    <input aria-label="Owner" list="people" placeholder="Owner" value={s.owner} onChange={(e) => setSteps((ss) => ss.map((y) => (y.key === s.key ? { ...y, owner: e.target.value } : y)))} />
                    <input aria-label="Due" type="date" value={s.due ?? ""} onChange={(e) => setSteps((ss) => ss.map((y) => (y.key === s.key ? { ...y, due: e.target.value || null } : y)))} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {x.payments.length > 0 && (
            <div className="card">
              <h2>Payments</h2>
              <ul className="review-list">
                {x.payments.map((p, i) => (
                  <li key={i} className={payOn[i] ? "" : "is-skipped"}>
                    <input type="checkbox" checked={payOn[i]} aria-label={`Include ${p.label}`} onChange={(e) => setPayOn((a) => a.map((v, j) => (j === i ? e.target.checked : v)))} />
                    <span className="grow">{p.label}</span>
                    <span>{money(p.amount, settings.currency)}</span>
                    <span className="muted">{formatDate(p.due)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {x.subcontractors.length > 0 && (
            <div className="card">
              <h2>Subcontractors named</h2>
              <p className="muted small">Ticked ones are added as subcontracts in Drafting, linked to this record.</p>
              <ul className="review-list">
                {x.subcontractors.map((s, i) => (
                  <li key={i} className={subOn[i] ? "" : "is-skipped"}>
                    <input type="checkbox" checked={subOn[i]} aria-label={`Add ${s.name}`} onChange={(e) => setSubOn((a) => a.map((v, j) => (j === i ? e.target.checked : v)))} />
                    <span className="grow">{s.name}</span>
                    <span>{s.ceiling ? `up to ${money(s.ceiling, settings.currency)}` : ""}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {x.flags.length > 0 && (
            <div className="card">
              <h2>Terms worth attention</h2>
              <p className="muted small">Ticked ones are kept as flags on the contract, so it shows as "Watch" until you remove them.</p>
              <ul className="review-list">
                {x.flags.map((f, i) => (
                  <li key={i} className={flagOn[i] ? "" : "is-skipped"}>
                    <input type="checkbox" checked={flagOn[i]} aria-label={`Keep flag: ${f}`} onChange={(e) => setFlagOn((a) => a.map((v, j) => (j === i ? e.target.checked : v)))} />
                    <span className="grow">{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="send-bar">
            <button className="btn quiet" onClick={() => setX(null)}>
              ← Back to the text
            </button>
            <button className="btn primary" disabled={!draft.title.trim() && !draft.number.trim()} onClick={save}>
              Save contract
            </button>
          </div>
        </>
      )}
    </section>
  );
}
