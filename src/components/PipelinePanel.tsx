import { useMemo, useState } from "react";
import { dueLabel } from "../lib/dates";
import { flagsFor, healthOf, money } from "../lib/health";
import { today } from "../lib/storage";
import { Contract, HEALTH_LABEL, Kind, KIND_LABEL, Settings, Stage, STAGE_LABEL, STAGES } from "../lib/types";
import { HEALTH_ICON } from "./Fishbowl";

interface Props {
  all: Contract[];
  settings: Settings;
  onMove: (id: string, stage: Stage) => void;
  onOpen: (id: string) => void;
}

export function PipelinePanel({ all, settings, onMove, onOpen }: Props) {
  const [kind, setKind] = useState<Kind | "all">("all");
  const [showClosed, setShowClosed] = useState(false);
  const [dragOver, setDragOver] = useState<Stage | null>(null);
  const t = today();
  const rated = useMemo(() => new Map(all.map((c) => [c.id, flagsFor(c, all, settings)])), [all, settings]);
  const stages = STAGES.filter((s) => showClosed || s !== "closed");
  const list = all.filter((c) => kind === "all" || c.kind === kind);

  return (
    <section className="page full">
      <header className="page-head">
        <div>
          <h1>Pipeline</h1>
          <p className="lede">Every contract by stage. Drag a card to another column, or use its menu, to move it along.</p>
        </div>
        <div className="row wrap">
          <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value as Kind | "all")}>
            <option value="all">All types</option>
            {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}s
              </option>
            ))}
          </select>
          <label className="check small">
            <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> Show closed
          </label>
        </div>
      </header>

      <div className="board">
        {stages.map((s) => {
          const col = list.filter((c) => c.stage === s);
          const total = col.reduce((n, c) => n + (c.kind === "subcontract" ? 0 : c.ceiling), 0);
          return (
            <div
              key={s}
              className={`board-col ${dragOver === s ? "drag-over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(s);
              }}
              onDragLeave={() => setDragOver((d) => (d === s ? null : d))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const id = e.dataTransfer.getData("text/plain");
                if (id) onMove(id, s);
              }}
            >
              <div className="board-head">
                <h2>{STAGE_LABEL[s]}</h2>
                <span className="muted small">
                  {col.length}
                  {total > 0 && ` · ${money(total, settings.currency, true)}`}
                </span>
              </div>
              {col.length === 0 && <p className="board-empty">None</p>}
              {col.map((c) => {
                const flags = rated.get(c.id)!;
                const h = healthOf(flags);
                const next = c.steps.filter((x) => !x.done).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"))[0];
                return (
                  <article key={c.id} className={`board-card h-edge-${h}`} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", c.id)}>
                    <button className="board-card-main" onClick={() => onOpen(c.id)}>
                      <span className="board-card-top">
                        <span className="tag">{KIND_LABEL[c.kind]}</span>
                        <span className={`health-pill h-${h}`} title={HEALTH_LABEL[h]}>
                          <span aria-hidden>{HEALTH_ICON[h]}</span>
                          <span className="sr-only">{HEALTH_LABEL[h]}</span>
                        </span>
                      </span>
                      <strong>{c.number || "—"}</strong>
                      <span className="board-title">{c.title}</span>
                      <span className="sub">
                        {c.counterparty} · {money(c.ceiling, settings.currency, true)}
                      </span>
                      {next && (
                        <span className={`sub next-step ${next.due && next.due < t ? "text-danger" : ""}`}>
                          Next: {next.title} · {next.owner || "no owner"} · {dueLabel(next.due)}
                        </span>
                      )}
                      {flags[0] && <span className={`sub flag-line sev-${flags[0].severity}`}>{flags[0].text}</span>}
                    </button>
                    <select className="board-move" aria-label={`Move ${c.number} to stage`} value={c.stage} onChange={(e) => onMove(c.id, e.target.value as Stage)}>
                      {STAGES.map((x) => (
                        <option key={x} value={x}>
                          {x === c.stage ? `Stage: ${STAGE_LABEL[x]}` : `Move to ${STAGE_LABEL[x]}`}
                        </option>
                      ))}
                    </select>
                  </article>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
