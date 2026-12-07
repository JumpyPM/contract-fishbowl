import { useMemo, useState } from "react";
import { exportContractsCsv } from "../lib/export";
import { elapsed, flagsFor, healthOf, money, pct, utilization } from "../lib/health";
import { Contract, Health, HEALTH_LABEL, Kind, KIND_LABEL, Settings, Stage, STAGE_LABEL, STAGES } from "../lib/types";
import { HEALTH_ICON } from "./Fishbowl";
import { ContractDetail } from "./ContractDetail";
import { blankContract, ContractFields } from "./ContractForm";
import { SheetImportPanel } from "./SheetImportPanel";
import { ImportPanel } from "./ImportPanel";

export type ContractsView = { mode: "list" } | { mode: "detail"; id: string } | { mode: "edit"; draft: Contract; isNew: boolean; back: ContractsView } | { mode: "import" } | { mode: "sheet" };

interface Props {
  all: Contract[];
  settings: Settings;
  view: ContractsView;
  setView: (v: ContractsView) => void;
  onUpsert: (list: Contract[]) => void;
  onDelete: (id: string) => void;
  goSettings: () => void;
  goReminders: (contractId: string) => void;
}

const HEALTH_RANK: Record<Health, number> = { at_risk: 0, watch: 1, healthy: 2 };

export function ContractsPanel({ all, settings, view, setView, onUpsert, onDelete, goSettings, goReminders }: Props) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Kind | "all">("all");
  const [stage, setStage] = useState<Stage | "all" | "open">("all");
  const [closedOpen, setClosedOpen] = useState(true);
  const [notice, setNotice] = useState("");
  const [health, setHealth] = useState<Health | "all">("all");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const rated = useMemo(() => new Map(all.map((c) => [c.id, healthOf(flagsFor(c, all, settings))])), [all, settings]);

  if (view.mode === "import")
    return (
      <ImportPanel
        all={all}
        settings={settings}
        onCancel={() => setView({ mode: "list" })}
        goSettings={goSettings}
        onSave={(list) => {
          onUpsert(list);
          setView({ mode: "detail", id: list[0].id });
        }}
      />
    );

  if (view.mode === "sheet")
    return (
      <SheetImportPanel
        all={all}
        settings={settings}
        onCancel={() => setView({ mode: "list" })}
        onSave={(list, summary) => {
          onUpsert(list);
          setNotice(summary);
          setView({ mode: "list" });
        }}
      />
    );

  if (view.mode === "edit")
    return (
      <EditView
        draft={view.draft}
        isNew={view.isNew}
        all={all}
        settings={settings}
        onCancel={() => setView(view.back)}
        onSave={(c) => {
          onUpsert([{ ...c, updatedAt: new Date().toISOString() }]);
          setView({ mode: "detail", id: c.id });
        }}
      />
    );

  if (view.mode === "detail") {
    const c = all.find((x) => x.id === view.id);
    if (c)
      return (
        <ContractDetail
          c={c}
          all={all}
          settings={settings}
          onChange={(n) => onUpsert([n])}
          onEdit={() => setView({ mode: "edit", draft: c, isNew: false, back: view })}
          onDelete={() => {
            onDelete(c.id);
            setView({ mode: "list" });
          }}
          onOpen={(id) => setView({ mode: "detail", id })}
          onAddChild={(k) =>
            setView({
              mode: "edit",
              isNew: true,
              back: view,
              draft: blankContract(settings, {
                kind: k,
                parentId: c.id,
                counterparty: k === "task_order" ? c.counterparty : "",
                stage: k === "task_order" ? "negotiation" : "drafting",
              }),
            })
          }
          onBack={() => setView({ mode: "list" })}
          goReminders={goReminders}
        />
      );
  }

  // ---------- List ----------
  const ql = q.trim().toLowerCase();
  const matches = (c: Contract) =>
    (!ql || `${c.number} ${c.title} ${c.counterparty} ${c.owner}`.toLowerCase().includes(ql)) &&
    (kind === "all" || c.kind === kind) &&
    (stage === "all" || (stage === "open" ? c.stage !== "closed" : c.stage === stage)) &&
    (health === "all" || rated.get(c.id) === health);
  const filtering = !!ql || kind !== "all" || health !== "all" || (stage !== "all" && stage !== "open");
  const sortFn = (a: Contract, b: Contract) => HEALTH_RANK[rated.get(a.id)!] - HEALTH_RANK[rated.get(b.id)!] || a.number.localeCompare(b.number);

  // Hierarchy: top-level records with their task orders and subcontracts beneath.
  const byParent = new Map<string, Contract[]>();
  for (const c of all) if (c.parentId) byParent.set(c.parentId, [...(byParent.get(c.parentId) ?? []), c]);
  const ids = new Set(all.map((c) => c.id));
  const byId = new Map(all.map((c) => [c.id, c]));
  // With "All stages", closed records move to their own section at the bottom.
  const splitClosed = stage === "all";
  const inMain = (c: Contract) => matches(c) && (!splitClosed || c.stage !== "closed");
  const closedRows = splitClosed ? all.filter((c) => c.stage === "closed" && matches(c)).sort((a, b) => a.number.localeCompare(b.number)) : [];
  const rows: { c: Contract; depth: number; hasKids: boolean }[] = [];
  if (filtering) all.filter(inMain).sort(sortFn).forEach((c) => rows.push({ c, depth: 0, hasKids: false }));
  else {
    const walk = (c: Contract, depth: number) => {
      const kids = (byParent.get(c.id) ?? []).filter(inMain).sort((a, b) => (a.kind === b.kind ? sortFn(a, b) : a.kind === "task_order" ? -1 : 1));
      rows.push({ c, depth, hasKids: kids.length > 0 });
      if (!collapsed.has(c.id)) kids.forEach((k) => walk(k, depth + 1));
    };
    all
      .filter((c) => !c.parentId || !ids.has(c.parentId) || (splitClosed && byId.get(c.parentId)?.stage === "closed"))
      .filter(inMain)
      .sort(sortFn)
      .forEach((c) => walk(c, 0));
  }

  const toggle = (id: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const renderRow = ({ c, depth, hasKids, under }: { c: Contract; depth: number; hasKids: boolean; under?: string }) => {
            const h = rated.get(c.id)!;
            const u = utilization(c, all);
            const el = c.kind === "iqc" ? null : elapsed(c);
            return (
              <div key={c.id} className={`crow depth-${Math.min(depth, 2)}`} role="row">
                <span role="cell" className="ccell-main" style={{ paddingLeft: depth * 22 }}>
                  {hasKids ? (
                    <button className="chevron-btn" aria-expanded={!collapsed.has(c.id)} aria-label={`${collapsed.has(c.id) ? "Show" : "Hide"} what's under ${c.number}`} onClick={() => toggle(c.id)}>
                      {collapsed.has(c.id) ? "▸" : "▾"}
                    </button>
                  ) : (
                    <span className="chevron-space" />
                  )}
                  <button className="crow-link" onClick={() => setView({ mode: "detail", id: c.id })}>
                    <span className="crow-title">
                      <span className="tag">{KIND_LABEL[c.kind]}</span> <strong>{c.number || "—"}</strong> {c.title}
                    </span>
                    <span className="sub">
                      {c.counterparty} · {c.pricing}
                      {under && ` · under ${under}`}
                    </span>
                  </button>
                </span>
                <span role="cell">{STAGE_LABEL[c.stage]}</span>
                <span role="cell" className="muted">
                  {shortDate(c.popEnd)}
                </span>
                <span role="cell" className="num">
                  {money(c.ceiling, settings.currency, true)}
                </span>
                <span role="cell">
                  <span className="ubar" title={el != null ? `${pct(u)} used, ${pct(el)} of the period elapsed` : `${pct(u)} ${c.kind === "iqc" ? "ordered" : "used"}`}>
                    <span className="ubar-track">
                      <span className={`ubar-fill ${u >= 1 ? "over" : ""}`} style={{ width: `${Math.min(100, u * 100)}%` }} />
                      {el != null && <span className="ubar-time" style={{ left: `${el * 100}%` }} aria-hidden />}
                    </span>
                    <span className="ubar-val">{pct(u)}</span>
                  </span>
                </span>
                <span role="cell">
                  <span className={`health-pill h-${h}`}>
                    <span aria-hidden>{HEALTH_ICON[h]}</span> {HEALTH_LABEL[h]}
                  </span>
                </span>
              </div>
            );
  };

  return (
    <section className="page wide">
      <header className="page-head">
        <div>
          <h1>Contracts</h1>
          <p className="lede">IQCs with their task orders and subcontracts, standalone contracts, and their health.</p>
        </div>
        <div className="row wrap">
          <button className="btn" onClick={() => setView({ mode: "sheet" })}>
            Import spreadsheet
          </button>
          <button className="btn" onClick={() => setView({ mode: "import" })}>
            Add from document
          </button>
          <button className="btn primary" onClick={() => setView({ mode: "edit", isNew: true, back: { mode: "list" }, draft: blankContract(settings) })}>
            + Add contract
          </button>
        </div>
      </header>

      {notice && (
        <div className="callout ok row" role="status">
          <span className="grow">{notice}</span>
          <button className="link" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      )}

      <div className="toolbar">
        <input className="search" type="search" placeholder="Search number, title, client, subcontractor…" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="toolbar-right">
          <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value as Kind | "all")}>
            <option value="all">All types</option>
            {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}s
              </option>
            ))}
          </select>
          <select aria-label="Stage" value={stage} onChange={(e) => setStage(e.target.value as Stage | "all" | "open")}>
            <option value="all">All stages</option>
            <option value="open">Hide closed</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </select>
          <select aria-label="Health" value={health} onChange={(e) => setHealth(e.target.value as Health | "all")}>
            <option value="all">Any health</option>
            <option value="at_risk">At risk</option>
            <option value="watch">Watch</option>
            <option value="healthy">Healthy</option>
          </select>
          <button className="btn quiet small" onClick={() => exportContractsCsv(all, settings)} disabled={!all.length}>
            Export CSV
          </button>
        </div>
      </div>

      {all.length === 0 ? (
        <div className="empty card">
          <h2>No contracts yet</h2>
          <p className="muted">
            Start with <strong>+ Add contract</strong>, bring in many at once with <strong>Import spreadsheet</strong> (Excel, CSV or Smartsheet), or paste a contract's text with <strong>Add from document</strong>. Add an IQC first, then its task orders.
          </p>
        </div>
      ) : rows.length === 0 && closedRows.length === 0 ? (
        <p className="muted">Nothing matches these filters.</p>
      ) : (
        <div className="ctable" role="table" aria-label="Contracts">
          <div className="crow chead" role="row">
            <span role="columnheader">Contract</span>
            <span role="columnheader">Stage</span>
            <span role="columnheader">PoP ends</span>
            <span role="columnheader" className="num">
              Ceiling
            </span>
            <span role="columnheader">Utilization</span>
            <span role="columnheader">Health</span>
          </div>
          {rows.map(renderRow)}
          {closedRows.length > 0 && (
            <div className="crow csection" role="row">
              <span role="cell">
                <button className="chevron-btn" aria-expanded={closedOpen} onClick={() => setClosedOpen((o) => !o)}>
                  {closedOpen ? "▾" : "▸"}
                </button>{" "}
                <strong>Closed</strong> <span className="muted">· {closedRows.length}</span>
              </span>
            </div>
          )}
          {closedOpen && closedRows.map((c) => renderRow({ c, depth: 0, hasKids: false, under: c.parentId ? byId.get(c.parentId)?.number : undefined }))}
        </div>
      )}
      {rows.length > 0 && <p className="muted small table-note">The bar shows how much of the ceiling is used (for IQCs, ordered through task orders). The thin mark shows how much of the period of performance has passed.</p>}
    </section>
  );
}

function EditView({ draft, isNew, all, settings, onCancel, onSave }: { draft: Contract; isNew: boolean; all: Contract[]; settings: Settings; onCancel: () => void; onSave: (c: Contract) => void }) {
  const [c, setC] = useState(draft);
  return (
    <section className="page narrow">
      <button className="back link" onClick={onCancel}>
        ← Back
      </button>
      <header className="page-head">
        <h1>{isNew ? `New ${KIND_LABEL[c.kind].toLowerCase()}` : `Edit ${c.number || c.title}`}</h1>
      </header>
      <div className="card">
        <ContractFields value={c} onChange={setC} all={all} settings={settings} />
        <div className="row end">
          <button className="btn quiet" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn primary" disabled={!c.number.trim() && !c.title.trim()} onClick={() => onSave(c)}>
            {isNew ? "Add" : "Save"}
          </button>
        </div>
        {isNew && <p className="muted small">After adding it, you can add steps, payments, flags{c.kind === "iqc" ? " and task orders" : ""} on its page.</p>}
      </div>
    </section>
  );
}

const shortDate = (iso: string | null) =>
  iso ? new Date(iso + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—";
