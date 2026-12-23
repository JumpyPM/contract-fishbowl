import { useMemo, useState } from "react";
import { money } from "../lib/health";
import { isDemo } from "../lib/mode";
import { Cell, FIELD, FieldKey, FIELDS, Grid, guessMapping, parseDelimited, planImport, PlannedRow, readFile, rememberedMapping, rememberMapping, tidy, Workbook } from "../lib/sheetImport";
import { Contract, KIND_LABEL, Settings, STAGE_LABEL } from "../lib/types";

interface Props {
  all: Contract[];
  settings: Settings;
  onSave: (list: Contract[], summary: string) => void;
  onCancel: () => void;
}

type Source = "file" | "paste" | "smartsheet";

const show = (c: Cell): string => (c instanceof Date ? c.toISOString().slice(0, 10) : c === null || c === undefined ? "" : String(c));
const colName = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26)));
const PREVIEW_LIMIT = 200;

export function SheetImportPanel({ all, settings, onSave, onCancel }: Props) {
  const [source, setSource] = useState<Source>("file");
  const [book, setBook] = useState<Workbook | null>(null);
  const [fileName, setFileName] = useState("");
  const [sheetIdx, setSheetIdx] = useState(0);
  const [pasted, setPasted] = useState("");
  const [headings, setHeadings] = useState(true);
  const [mapping, setMapping] = useState<(FieldKey | null)[]>([]);
  const [step, setStep] = useState<"source" | "map" | "review">("source");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [dragging, setDragging] = useState(false);

  const tidied = useMemo(() => tidy(book?.sheets[sheetIdx]?.rows ?? []), [book, sheetIdx]);
  const grid: Grid = tidied.rows;
  const headers = useMemo(() => (headings ? (grid[0] ?? []).map(show) : (grid[0] ?? []).map((_, i) => `Column ${colName(i)}`)), [grid, headings]);
  const body = useMemo(() => (headings ? grid.slice(1) : grid), [grid, headings]);
  const lines = useMemo(() => (headings ? tidied.lines.slice(1) : tidied.lines), [tidied, headings]);

  // Choose a starting mapping for a sheet: one remembered from last time, else a best guess.
  const startMapping = (g: Grid, withHeadings: boolean) => {
    const hs = withHeadings ? (g[0] ?? []).map(show) : (g[0] ?? []).map((_, i) => `Column ${colName(i)}`);
    // Without headings, assume the template's column order.
    const m = withHeadings ? rememberedMapping(hs) ?? guessMapping(hs) : hs.map((_, i) => FIELDS[i]?.key ?? null);
    setMapping(m);
  };

  const load = (wb: Workbook, name: string) => {
    const idx = Math.max(0, wb.sheets.findIndex((s) => /contract/i.test(s.name)));
    const g = tidy(wb.sheets[idx]?.rows ?? []).rows;
    if (g.length === 0) {
      setError("That sheet looks empty.");
      return;
    }
    // Headings if the first row looks like names of fields we know (or isn't mostly numbers and dates).
    const first = g[0].map(show);
    const known = guessMapping(first).filter(Boolean).length;
    const h = known >= 2 || first.every((c) => !/^\$?[\d,./-]+$/.test(c));
    setBook(wb);
    setFileName(name);
    setSheetIdx(idx);
    setHeadings(h);
    startMapping(g, h);
    setError("");
    setStep("map");
  };

  const openFile = async (f: File) => {
    setBusy(true);
    setError("");
    try {
      load(await readFile(f), f.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that file.");
    } finally {
      setBusy(false);
    }
  };

  const usePasted = async () => {
    const rows = await parseDelimited(pasted);
    load({ sheets: [{ name: "Pasted rows", rows }] }, "Pasted rows");
  };

  const trySample = async () => {
    setBusy(true);
    try {
      const r = await fetch("./templates/contract-import-template.xlsx");
      const blob = await r.blob();
      await openFile(new File([blob], "contract-import-template.xlsx"));
    } finally {
      setBusy(false);
    }
  };

  const plan = useMemo(() => (step === "review" ? planImport(body, mapping, all, settings, lines) : null), [step, body, mapping, all, settings, lines]);
  const canContinue = mapping.includes("number") || mapping.includes("title");
  const dupTargets = FIELDS.filter((f) => mapping.filter((m) => m === f.key).length > 1).map((f) => f.label);

  const save = () => {
    if (!plan) return;
    const list = plan.rows.filter((r) => r.action !== "skip" && r.contract).map((r) => r.contract!);
    if (headings) rememberMapping(headers, mapping);
    const parts = [plan.adds && `${plan.adds} added`, plan.updates && `${plan.updates} updated`, plan.skips && `${plan.skips} skipped`].filter(Boolean);
    onSave(list, `Imported from ${fileName}: ${parts.join(", ")}.`);
  };

  return (
    <section className="page wide">
      <button className="back link" onClick={onCancel}>
        ← Back to contracts
      </button>
      <header className="page-head">
        <div>
          <h1>Import from a spreadsheet</h1>
          <p className="lede">Bring in many contracts at once from Excel, a CSV file or Smartsheet. You check everything before it's saved, and it all stays in this browser.</p>
        </div>
      </header>

      <ol className="import-steps" aria-label="Progress">
        {(["source", "map", "review"] as const).map((s, i) => (
          <li key={s} className={step === s ? "on" : ["source", "map", "review"].indexOf(step) > i ? "done" : ""}>
            <span>{i + 1}</span> {s === "source" ? "Choose data" : s === "map" ? "Match columns" : "Check and import"}
          </li>
        ))}
      </ol>

      {error && <div className="callout error">{error}</div>}

      {step === "source" && (
        <>
          <SheetGuide />
          <div className="segmented" role="tablist" aria-label="Where from">
            {(
              [
                ["file", "Excel or CSV file"],
                ["paste", "Paste rows"],
                ["smartsheet", "From Smartsheet"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={source === k} className={source === k ? "on" : ""} onClick={() => setSource(k)}>
                {l}
              </button>
            ))}
          </div>

          {source === "file" && (
            <div className="card">
              <label
                className={`dropzone ${dragging ? "over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) openFile(f);
                }}
              >
                <strong>{busy ? "Reading…" : "Drop a spreadsheet here, or click to choose one"}</strong>
                <span className="muted small">Excel (.xlsx) or CSV. One row per contract, with a heading row.</span>
                <input
                  type="file"
                  accept=".xlsx,.xlsm,.csv,.tsv,.txt,text/csv"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) openFile(f);
                  }}
                />
              </label>
              <Templates onSample={trySample} busy={busy} />
            </div>
          )}

          {source === "paste" && (
            <div className="card">
              <label className="field">
                <span>Rows copied from Excel, Google Sheets or Smartsheet</span>
                <textarea rows={10} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Select the rows in your spreadsheet, including the heading row if you can, copy, and paste here." />
              </label>
              <div className="row end">
                <button className="btn primary" disabled={!pasted.trim()} onClick={usePasted}>
                  Continue
                </button>
              </div>
            </div>
          )}

          {source === "smartsheet" && (
            <div className="card smartsheet">
              <h2>Bring in a Smartsheet sheet</h2>
              <div className="two-col">
                <div>
                  <h3>Export it (best for a whole sheet)</h3>
                  <ol className="steps">
                    <li>Open the sheet in Smartsheet.</li>
                    <li>
                      Choose <strong>File → Export → Export to Microsoft Excel</strong>.
                    </li>
                    <li>Drop the downloaded file on the Excel or CSV tab here.</li>
                  </ol>
                </div>
                <div>
                  <h3>Or copy and paste (quick for some rows)</h3>
                  <ol className="steps">
                    <li>Select the rows you want, from the first column to the last.</li>
                    <li>Copy, then paste them on the Paste rows tab.</li>
                    <li>Smartsheet doesn't copy the headings, so you'll pick what each column is. Your choices are remembered.</li>
                  </ol>
                </div>
              </div>
              <p className="muted small">
                Any column names work; you match them to Contract Fishbowl's fields on the next step. Use a column such as "Parent" or "IQC" holding the parent's contract number to keep task orders under their IQC, because
                Smartsheet's row indents aren't included in exports. Importing the same sheet again later updates the contracts it already added, by contract number.
              </p>
              <h3>Setting up the sheet in Smartsheet</h3>
              <ul className="bullets small-bullets">
                <li>
                  <strong>Starting fresh?</strong> Download the{" "}
                  <a href="./templates/contract-import-template.xlsx" download>
                    Excel template
                  </a>{" "}
                  and bring it into Smartsheet with its import option for Excel files. The columns are then right from day one.
                </li>
                <li>
                  Make <strong>Type</strong>, <strong>Stage</strong> and <strong>Pricing</strong> drop-down columns with the values in the column guide above, so everyone picks the same words.
                </li>
                <li>
                  Make <strong>PoP start</strong> and <strong>PoP end</strong> date columns, and <strong>Ceiling</strong>, <strong>Obligated</strong> and <strong>Spent</strong> plain number or currency columns, with no notes typed in.
                </li>
                <li>
                  If you group task orders under their IQC with indents, keep that, but also fill in a <strong>Parent number</strong> column. Indents don't survive the export.
                </li>
                <li>Remove summary, total or section rows from the sheet (or from the exported file). Open the exported file once to check it looks like one row per contract.</li>
              </ul>
              <p className="muted small">
                Why not a live connection? Smartsheet doesn't let web pages call its API directly from the browser, and Contract Fishbowl has no server of its own, so your Smartsheet login would have to pass through
                someone else's server. Exporting keeps your data between you and Smartsheet.
              </p>
            </div>
          )}
        </>
      )}

      {step === "map" && book && (
        <div className="card">
          <div className="row wrap map-head">
            <span>
              <strong>{fileName}</strong> <span className="muted">· {body.length} rows</span>
            </span>
            {book.sheets.length > 1 && (
              <label className="inline-field">
                Sheet{" "}
                <select
                  value={sheetIdx}
                  onChange={(e) => {
                    const i = +e.target.value;
                    setSheetIdx(i);
                    startMapping(tidy(book.sheets[i].rows).rows, headings);
                  }}
                >
                  {book.sheets.map((s, i) => (
                    <option key={i} value={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="check small">
              <input
                type="checkbox"
                checked={headings}
                onChange={(e) => {
                  setHeadings(e.target.checked);
                  startMapping(grid, e.target.checked);
                }}
              />{" "}
              First row is headings
            </label>
          </div>
          <p className="muted small">Check what each column holds. Columns set to "Don't import" are left out. You need at least a contract number or a title.</p>
          <div className="map-table" role="table" aria-label="Columns">
            {headers.map((h, i) => (
              <div className="map-row" role="row" key={i}>
                <span role="cell" className="map-col">
                  <strong>{h || `Column ${colName(i)}`}</strong>
                  <span className="muted small">
                    {body
                      .slice(0, 3)
                      .map((r) => show(r[i]))
                      .filter(Boolean)
                      .join(" · ") || "empty"}
                  </span>
                </span>
                <span role="cell" aria-hidden className="map-arrow">
                  →
                </span>
                <span role="cell">
                  <select
                    aria-label={`What "${h}" holds`}
                    value={mapping[i] ?? ""}
                    className={mapping[i] ? "" : "unmapped"}
                    onChange={(e) => setMapping((m) => m.map((x, j) => (j === i ? ((e.target.value || null) as FieldKey | null) : x === e.target.value ? null : x)))}
                  >
                    <option value="">Don't import</option>
                    {FIELDS.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  {mapping[i] && FIELD[mapping[i]!].hint && <span className="muted small map-hint">{FIELD[mapping[i]!].hint}</span>}
                </span>
              </div>
            ))}
          </div>
          {dupTargets.length > 0 && <p className="text-warn small">Two columns are set to {dupTargets.join(", ")}.</p>}
          <div className="row end">
            <button className="btn quiet" onClick={() => setStep("source")}>
              Back
            </button>
            <button className="btn primary" disabled={!canContinue || body.length === 0} onClick={() => setStep("review")}>
              Check {body.length} rows
            </button>
          </div>
        </div>
      )}

      {step === "review" && plan && (
        <div className="card">
          <div className="import-summary">
            <div className="stat">
              <div className="stat-label">New</div>
              <div className="stat-value">{plan.adds}</div>
            </div>
            <div className="stat">
              <div className="stat-label">Updates</div>
              <div className="stat-value">{plan.updates}</div>
              <div className="stat-sub">matched by contract number</div>
            </div>
            <div className="stat">
              <div className="stat-label">With warnings</div>
              <div className={`stat-value ${plan.rows.some((r) => r.problems.length) ? "text-warn" : ""}`}>{plan.rows.filter((r) => r.action !== "skip" && r.problems.length).length}</div>
              <div className="stat-sub">still imported</div>
            </div>
            <div className="stat">
              <div className="stat-label">Skipped</div>
              <div className={`stat-value ${plan.skips ? "text-danger" : ""}`}>{plan.skips}</div>
            </div>
          </div>
          {isDemo() && <div className="callout">Demo: imported contracts join the sample portfolio. Restart the demo to undo.</div>}
          <label className="check small">
            <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} /> Only rows with warnings or skipped
          </label>
          <ReviewTable rows={plan.rows.filter((r) => !onlyProblems || r.problems.length || r.action === "skip")} currency={settings.currency} all={all} plannedRows={plan.rows} />
          <div className="row end">
            <button className="btn quiet" onClick={() => setStep("map")}>
              Back
            </button>
            <button className="btn primary" disabled={plan.adds + plan.updates === 0} onClick={save}>
              Import {plan.adds + plan.updates} contract{plan.adds + plan.updates === 1 ? "" : "s"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function Templates({ onSample, busy }: { onSample: () => void; busy: boolean }) {
  return (
    <div className="templates">
      <span className="muted small">Starting from scratch? Use the template: it has the columns, drop-down lists and examples.</span>
      <div className="row wrap">
        <a className="btn quiet small" href="./templates/contract-import-template.xlsx" download>
          Excel template
        </a>
        <a className="btn quiet small" href="./templates/contract-import-template.csv" download>
          CSV template
        </a>
        <button className="btn quiet small" onClick={onSample} disabled={busy}>
          Try it with the sample
        </button>
      </div>
    </div>
  );
}

function ReviewTable({ rows, plannedRows, all, currency }: { rows: PlannedRow[]; plannedRows: PlannedRow[]; all: Contract[]; currency: string }) {
  const nameOf = (id: string | null) => {
    if (!id) return "";
    const c = plannedRows.find((r) => r.contract?.id === id)?.contract ?? all.find((x) => x.id === id);
    return c?.number || c?.title || "";
  };
  if (rows.length === 0) return <p className="muted">Nothing to show.</p>;
  return (
    <div className="review-table" role="table" aria-label="Rows to import">
      <div className="rrow rhead" role="row">
        <span role="columnheader">Row</span>
        <span role="columnheader">Action</span>
        <span role="columnheader">Contract</span>
        <span role="columnheader">Type · parent</span>
        <span role="columnheader">Stage</span>
        <span role="columnheader" className="num">
          Ceiling
        </span>
        <span role="columnheader">Notes</span>
      </div>
      {rows.slice(0, PREVIEW_LIMIT).map((r) => {
        const c = r.contract;
        return (
          <div key={r.line} className={`rrow ${r.action}`} role="row">
            <span role="cell" className="muted">
              {r.line}
            </span>
            <span role="cell">
              <span className={`tag act-${r.action}`}>{r.action === "add" ? "New" : r.action === "update" ? "Update" : "Skip"}</span>
            </span>
            <span role="cell" className="rcell-main">
              {c ? (
                <>
                  <strong>{c.number || "—"}</strong> {c.title}
                  {c.counterparty && <span className="muted small"> · {c.counterparty}</span>}
                </>
              ) : (
                <span className="muted">—</span>
              )}
            </span>
            <span role="cell">
              {c && (
                <>
                  {KIND_LABEL[c.kind]}
                  {c.parentId && <span className="muted small"> under {nameOf(c.parentId)}</span>}
                </>
              )}
            </span>
            <span role="cell">{c && STAGE_LABEL[c.stage]}</span>
            <span role="cell" className="num">
              {c && money(c.ceiling, currency, true)}
            </span>
            <span role="cell" className="small">
              {r.error && <span className="text-danger">{r.error}</span>}
              {r.problems.map((p, i) => (
                <span key={i} className="text-warn rproblem">
                  {p}
                </span>
              ))}
            </span>
          </div>
        );
      })}
      {rows.length > PREVIEW_LIMIT && <p className="muted small rmore">…and {rows.length - PREVIEW_LIMIT} more rows, which will be imported the same way.</p>}
    </div>
  );
}

const GUIDE_KEY = "fishbowl:import-guide-closed";

/** What a sheet should look like before it's uploaded, so rows and columns line up. */
function SheetGuide() {
  const [open, setOpen] = useState(() => localStorage.getItem(GUIDE_KEY) !== "1");
  return (
    <details
      className="card sheet-guide"
      open={open}
      onToggle={(e) => {
        const o = (e.target as HTMLDetailsElement).open;
        setOpen(o);
        localStorage.setItem(GUIDE_KEY, o ? "0" : "1");
      }}
    >
      <summary>
        <strong>Before you upload: set up your sheet</strong>
        <span className="muted small"> · 2 minutes that save you fixing rows later</span>
      </summary>
      <div className="two-col guide-cols">
        <div>
          <h3>Do</h3>
          <ul className="guide-list do">
            <li>One row per contract, IQC, task order or subcontract.</li>
            <li>One heading row at the top, with each column's name.</li>
            <li>A contract number on every row, written the same way everywhere it appears.</li>
            <li>
              A <strong>Parent number</strong> column for task orders (their IQC) and subcontracts (what they support).
            </li>
            <li>Dates in date columns and amounts in number columns.</li>
          </ul>
        </div>
        <div>
          <h3>Avoid</h3>
          <ul className="guide-list dont">
            <li>Total, subtotal or section-heading rows ("FY26 task orders").</li>
            <li>Two contracts in one cell ("TO-0101 / TO-0102") or one contract over two rows.</li>
            <li>Notes mixed into numbers ("$1.2M pending mod"). Put them in a Notes column.</li>
            <li>Merged cells, or several heading rows stacked on top of each other.</li>
            <li>Showing hierarchy only with indents or colours; they don't come through.</li>
          </ul>
        </div>
      </div>
      <h3>Columns the import understands</h3>
      <p className="muted small">Your names don't have to match: you'll confirm which column is which before anything is saved. Leave out any you don't track.</p>
      <div className="guide-table" role="table" aria-label="Columns">
        <div className="grow-row ghead" role="row">
          <span role="columnheader">Column</span>
          <span role="columnheader">Needed?</span>
          <span role="columnheader">Example or accepted values</span>
        </div>
        {FIELDS.map((f) => (
          <div className="grow-row" role="row" key={f.key}>
            <span role="cell">
              <strong>{f.label}</strong>
              {f.hint && (f.key === "number" || f.key === "parent") && <span className="muted small"> · {f.hint}</span>}
            </span>
            <span role="cell">{f.needed ? <span className="tag tag-need">Yes*</span> : <span className="muted">Optional</span>}</span>
            <span role="cell" className="mono-ish">
              {f.example}
            </span>
          </div>
        ))}
      </div>
      <p className="muted small">* Each row needs a contract number or, failing that, a title. Without a number, re-importing can't recognise the contract and adds a copy.</p>
      <div className="row wrap">
        <a className="btn quiet small" href="./templates/contract-import-template.xlsx" download>
          Download the Excel template (with drop-downs)
        </a>
        <a className="btn quiet small" href="./templates/contract-import-template.csv" download>
          CSV template
        </a>
      </div>
    </details>
  );
}
