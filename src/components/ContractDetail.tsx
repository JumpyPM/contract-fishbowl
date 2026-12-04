import { useState } from "react";
import { daysFromToday, dueLabel, formatDate } from "../lib/dates";
import { allSteps, children, elapsed, flagsFor, healthOf, money, pct, used, utilization, waitingFor } from "../lib/health";
import { today, uid } from "../lib/storage";
import { Contract, HEALTH_LABEL, KIND_LABEL, Payment, Settings, STAGE_LABEL, STAGES, Step, STEP_LABEL, StepKind } from "../lib/types";
import { HEALTH_ICON } from "./Fishbowl";
import { PeopleList } from "./ContractForm";

interface Props {
  c: Contract;
  all: Contract[];
  settings: Settings;
  onChange: (c: Contract) => void;
  onEdit: () => void;
  onDelete: () => void;
  onOpen: (id: string) => void;
  onAddChild: (kind: "task_order" | "subcontract") => void;
  onBack: () => void;
  goReminders: (contractId: string) => void;
}

export function ContractDetail({ c, all, settings, onChange, onEdit, onDelete, onOpen, onAddChild, onBack, goReminders }: Props) {
  const flags = flagsFor(c, all, settings);
  const health = healthOf(flags);
  const parent = all.find((p) => p.id === c.parentId);
  const kids = children(c, all);
  const taskOrders = kids.filter((k) => k.kind === "task_order");
  const subks = kids.filter((k) => k.kind === "subcontract");
  const u = utilization(c, all);
  const el = elapsed(c);
  const cur = settings.currency;
  const save = (p: Partial<Contract>) => onChange({ ...c, ...p, updatedAt: new Date().toISOString() });
  const t = today();
  const openSteps = c.steps.filter((s) => !s.done);

  return (
    <section className="page">
      <button className="back link" onClick={onBack}>
        ← All contracts
      </button>

      <header className="detail-head">
        <div>
          <div className="detail-kicker">
            <span className="tag">{KIND_LABEL[c.kind]}</span>
            <span className="muted">{c.number}</span>
            {parent && (
              <>
                <span className="muted">under</span>
                <button className="link" onClick={() => onOpen(parent.id)}>
                  {parent.number}
                </button>
              </>
            )}
          </div>
          <h1>{c.title || "Untitled contract"}</h1>
          <p className="muted">
            {c.counterparty || "No counterparty"} · {c.pricing} · managed by {c.owner || "nobody yet"}
          </p>
        </div>
        <div className="detail-actions">
          <span className={`health-pill big h-${health}`}>
            <span aria-hidden>{HEALTH_ICON[health]}</span> {HEALTH_LABEL[health]}
          </span>
          <div className="row">
            <button className="btn" onClick={onEdit}>
              Edit
            </button>
            <button
              className="btn quiet danger-text"
              onClick={() => {
                const extra = kids.length ? `\n\nIts ${kids.length} linked task order(s)/subcontract(s) will be kept but unlinked.` : "";
                if (confirm(`Delete ${c.number || "this contract"}?${extra}`)) onDelete();
              }}
            >
              Delete
            </button>
          </div>
        </div>
      </header>

      <nav className="stepper" aria-label="Stage">
        {STAGES.map((s, i) => {
          const idx = STAGES.indexOf(c.stage);
          return (
            <button
              key={s}
              className={`stage ${s === c.stage ? "current" : i < idx ? "past" : ""}`}
              aria-current={s === c.stage ? "step" : undefined}
              title={s === c.stage ? "Current stage" : `Move to ${STAGE_LABEL[s]}`}
              onClick={() => s !== c.stage && save({ stage: s })}
            >
              <span className="stage-dot" aria-hidden>
                {i < idx ? "✓" : i + 1}
              </span>
              {STAGE_LABEL[s]}
            </button>
          );
        })}
      </nav>

      <div className="two-col detail-cols">
        <div className="card">
          <h2>Money and time</h2>
          <dl className="facts">
            <dt>Ceiling</dt>
            <dd>{money(c.ceiling, cur)}</dd>
            {c.kind === "iqc" ? (
              <>
                <dt>Ordered (task orders)</dt>
                <dd>{money(used(c, all), cur)}</dd>
                <dt>Remaining capacity</dt>
                <dd>{money(Math.max(0, c.ceiling - used(c, all)), cur)}</dd>
              </>
            ) : (
              <>
                <dt>Obligated</dt>
                <dd>{money(c.obligated, cur)}</dd>
                <dt>Spent to date</dt>
                <dd>{money(c.spent, cur)}</dd>
              </>
            )}
            <dt>{c.kind === "iqc" ? "Ordering period" : "Period of performance"}</dt>
            <dd>
              {c.popStart || c.popEnd ? `${formatDate(c.popStart)} – ${formatDate(c.popEnd)}` : "Not set"}
              {c.popEnd && c.stage !== "closed" && c.stage !== "closeout" && <span className="muted"> · {endsIn(c.popEnd)}</span>}
            </dd>
          </dl>
          <Meter label={c.kind === "iqc" ? "Ceiling ordered" : "Ceiling used"} value={u} />
          {el != null && <Meter label="Time elapsed" value={el} />}
          {c.kind !== "iqc" && c.ceiling > 0 && c.obligated > 0 && <Meter label="Funded (obligated ÷ ceiling)" value={c.obligated / c.ceiling} />}
          {c.kind !== "iqc" && el != null && c.ceiling > 0 && (
            <p className="muted small">
              {u > el + settings.burnWarningPct / 100
                ? `Spending is running ahead of time: ${pct(u)} spent with ${pct(el)} of the period gone.`
                : u < el - 0.25
                  ? `Spending is well behind time (${pct(u)} spent, ${pct(el)} elapsed): check for underrun or late invoicing.`
                  : `Spending is roughly in line with time (${pct(u)} spent, ${pct(el)} elapsed).`}
            </p>
          )}
        </div>

        <div className="card">
          <h2>
            Flags <span className="muted">{flags.length}</span>
          </h2>
          {flags.length === 0 && <p className="muted">No flags. This contract looks healthy.</p>}
          <ul className="flag-list">
            {flags.map((f, i) => (
              <li key={i} className={`sev-${f.severity}`}>
                <span className="flag-icon" aria-hidden>
                  {f.severity === "high" ? "!!" : "!"}
                </span>
                <span>
                  {f.text}
                  <span className="sr-only"> ({f.severity === "high" ? "serious" : "watch"})</span>
                </span>
              </li>
            ))}
          </ul>
          <ManualFlags flags={c.manualFlags} onChange={(manualFlags) => save({ manualFlags })} />
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>
            Steps and owners <span className="muted">{openSteps.length} open</span>
          </h2>
          {openSteps.length > 0 && (
            <button className="btn small" onClick={() => goReminders(c.id)}>
              Send reminders…
            </button>
          )}
        </div>
        <StepList c={c} all={all} onChange={(steps) => save({ steps })} t={t} />
        <AddStep settings={settings} options={stepOptions(c, all)} onAdd={(s) => save({ steps: [...c.steps, s] })} />
      </section>

      <section className="card">
        <h2>Payments</h2>
        <PaymentList payments={c.payments} currency={cur} onChange={(payments) => save({ payments })} t={t} defaultDirection={c.kind === "subcontract" ? "payable" : "receivable"} />
      </section>

      {(c.kind === "iqc" || taskOrders.length > 0) && (
        <section className="card">
          <div className="card-head">
            <h2>
              Task orders <span className="muted">{taskOrders.length}</span>
            </h2>
            {c.kind === "iqc" && (
              <button className="btn small" onClick={() => onAddChild("task_order")}>
                + Task order
              </button>
            )}
          </div>
          <ChildList list={taskOrders} all={all} settings={settings} onOpen={onOpen} />
        </section>
      )}
      {c.kind !== "subcontract" && c.kind !== "iqc" && (
        <section className="card">
          <div className="card-head">
            <h2>
              Subcontracts <span className="muted">{subks.length}</span>
            </h2>
            <button className="btn small" onClick={() => onAddChild("subcontract")}>
              + Subcontract
            </button>
          </div>
          {subks.length === 0 ? <p className="muted small">No subcontracts.</p> : <ChildList list={subks} all={all} settings={settings} onOpen={onOpen} />}
        </section>
      )}

      <section className="card">
        <h2>Notes</h2>
        <textarea
          className="notes-input"
          rows={4}
          defaultValue={c.notes}
          key={c.id}
          placeholder="Anything worth remembering: history, contacts, special terms"
          onBlur={(e) => e.target.value !== c.notes && save({ notes: e.target.value })}
        />
      </section>
      <PeopleList settings={settings} />
    </section>
  );
}

function endsIn(iso: string): string {
  const n = daysFromToday(iso);
  if (n === 0) return "ends today";
  if (n < 0) return `ended ${-n} day${n === -1 ? "" : "s"} ago`;
  return `ends in ${n} day${n === 1 ? "" : "s"}`;
}

function Meter({ label, value }: { label: string; value: number }) {
  const v = Math.max(0, value);
  return (
    <div className="meter">
      <div className="meter-top">
        <span>{label}</span>
        <strong className={v >= 1 ? "text-danger" : ""}>{pct(v)}</strong>
      </div>
      <div className="meter-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
        <div className={`meter-fill ${v >= 1 ? "over" : ""}`} style={{ width: `${Math.min(100, v * 100)}%` }} />
      </div>
    </div>
  );
}

function ManualFlags({ flags, onChange }: { flags: string[]; onChange: (f: string[]) => void }) {
  const [text, setText] = useState("");
  const [serious, setSerious] = useState(false);
  return (
    <details className="advanced manual-flags" open={flags.length > 0}>
      <summary>Your own flags {flags.length > 0 && `(${flags.length})`}</summary>
      <ul className="simple-list">
        {flags.map((f, i) => (
          <li key={i} className="row between">
            <span>
              {f.replace(/^!\s*/, "")} <span className="muted small">{f.startsWith("!") ? "· serious" : "· watch"}</span>
            </span>
            <button className="icon-btn" aria-label="Remove flag" title="Remove" onClick={() => onChange(flags.filter((_, j) => j !== i))}>
              ✕
            </button>
          </li>
        ))}
      </ul>
      <form
        className="row wrap"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          onChange([...flags, `${serious ? "! " : ""}${text.trim()}`]);
          setText("");
          setSerious(false);
        }}
      >
        <input className="grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Audit finding open" aria-label="New flag" />
        <label className="check small">
          <input type="checkbox" checked={serious} onChange={(e) => setSerious(e.target.checked)} /> Serious (at risk)
        </label>
        <button className="btn small" type="submit">
          Add flag
        </button>
      </form>
    </details>
  );
}

/** Steps a step on this contract may wait for: its own steps and those of the contract it sits under. */
function stepOptions(c: Contract, all: Contract[]): { step: Step; contract: Contract }[] {
  const parent = all.find((p) => p.id === c.parentId);
  return [c, ...(parent ? [parent] : [])].flatMap((x) => x.steps.map((step) => ({ step, contract: x })));
}

function stepLoops(all: Contract[], stepId: string, depId: string): boolean {
  if (stepId === depId) return true;
  const index = allSteps(all);
  const seen = new Set<string>();
  const stack = [depId];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === stepId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(index.get(id)?.step.dependsOn ?? []));
  }
  return false;
}

function StepList({ c, all, onChange, t }: { c: Contract; all: Contract[]; onChange: (s: Step[]) => void; t: string }) {
  const steps = c.steps;
  const index = allSteps(all);
  if (!steps.length) return <p className="muted small">No steps yet. Add who has to review, sign, renew or meet, and by when.</p>;
  const sorted = [...steps].sort((a, b) => Number(a.done) - Number(b.done) || (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const patch = (id: string, p: Partial<Step>) => onChange(steps.map((s) => (s.id === id ? { ...s, ...p } : s)));
  return (
    <ul className="step-list">
      {sorted.map((s) => {
        const late = !s.done && s.due && s.due < t;
        return (
          <li key={s.id} className={s.done ? "is-done" : ""}>
            <input
              type="checkbox"
              className="tick"
              checked={s.done}
              aria-label={`Mark "${s.title}" done`}
              onChange={(e) => patch(s.id, { done: e.target.checked, doneAt: e.target.checked ? new Date().toISOString() : null })}
            />
            <span className="step-main">
              <span className="step-title">
                <span className="tag">{STEP_LABEL[s.kind]}</span> {s.title}
              </span>
              {!s.done && waitingFor(s, all, index).length > 0 && (
                <span className="waits">
                  ⧗ Waits for{" "}
                  {waitingFor(s, all, index)
                    .map((w) => `${w.step.title}${w.contract.id !== c.id ? ` (${w.contract.number})` : ""}`)
                    .join("; ")}
                </span>
              )}
              <span className="sub">
                {s.owner || "No owner"} ·{" "}
                <span className={late ? "text-danger" : ""}>{s.done ? `Done ${s.doneAt ? formatDate(s.doneAt.slice(0, 10)) : ""}` : dueLabel(s.due)}</span>
                {s.lastRemindedAt && !s.done && ` · reminded ${formatDate(s.lastRemindedAt.slice(0, 10))}`}
              </span>
            </span>
            {!s.done && (
              <select
                className="waits-select"
                aria-label={`What "${s.title}" waits for`}
                value=""
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  if (v === "__clear") patch(s.id, { dependsOn: [] });
                  else patch(s.id, { dependsOn: [...(s.dependsOn ?? []), v] });
                }}
              >
                <option value="">⧗ Waits for…</option>
                {stepOptions(c, all)
                  .filter((o) => o.step.id !== s.id && !(s.dependsOn ?? []).includes(o.step.id) && !stepLoops(all, s.id, o.step.id))
                  .map((o) => (
                    <option key={o.step.id} value={o.step.id}>
                      {o.contract.id !== c.id ? `${o.contract.number}: ` : ""}
                      {o.step.title}
                    </option>
                  ))}
                {(s.dependsOn ?? []).length > 0 && <option value="__clear">Clear: doesn't wait for anything</option>}
              </select>
            )}
            <button className="icon-btn" aria-label={`Remove "${s.title}"`} title="Remove" onClick={() => onChange(steps.filter((x) => x.id !== s.id).map((x) => (x.dependsOn?.includes(s.id) ? { ...x, dependsOn: x.dependsOn.filter((d) => d !== s.id) } : x)))}>
              ✕
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function AddStep({ settings, options, onAdd }: { settings: Settings; options: { step: Step; contract: Contract }[]; onAdd: (s: Step) => void }) {
  const [after, setAfter] = useState("");
  const [kind, setKind] = useState<StepKind>("review");
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState("");
  const [due, setDue] = useState("");
  return (
    <form
      className="add-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        onAdd({ id: uid(), kind, title: title.trim(), owner: owner.trim(), due: due || null, done: false, lastRemindedAt: null, dependsOn: after ? [after] : [] });
        setTitle("");
        setDue("");
        setAfter("");
      }}
    >
      <select aria-label="Step type" value={kind} onChange={(e) => setKind(e.target.value as StepKind)}>
        {(Object.keys(STEP_LABEL) as StepKind[]).map((k) => (
          <option key={k} value={k}>
            {STEP_LABEL[k]}
          </option>
        ))}
      </select>
      <input className="grow" aria-label="What needs doing" placeholder="What needs doing" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input aria-label="Owner" list="people" placeholder={settings.people.length ? "Owner" : "Owner's name"} value={owner} onChange={(e) => setOwner(e.target.value)} />
      <input aria-label="Due date" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      {options.some((o) => !o.step.done) && (
        <select aria-label="Waits for" value={after} onChange={(e) => setAfter(e.target.value)}>
          <option value="">Can start now</option>
          {options
            .filter((o) => !o.step.done)
            .map((o) => (
              <option key={o.step.id} value={o.step.id}>
                After: {o.contract.number ? `${o.contract.number}: ` : ""}
                {o.step.title.length > 40 ? o.step.title.slice(0, 39) + "…" : o.step.title}
              </option>
            ))}
        </select>
      )}
      <button className="btn small" type="submit">
        Add step
      </button>
    </form>
  );
}

function PaymentList({ payments, currency, onChange, t, defaultDirection }: { payments: Payment[]; currency: string; onChange: (p: Payment[]) => void; t: string; defaultDirection: Payment["direction"] }) {
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [due, setDue] = useState("");
  const [direction, setDirection] = useState<Payment["direction"]>(defaultDirection);
  const sorted = [...payments].sort((a, b) => a.due.localeCompare(b.due));
  return (
    <>
      {payments.length === 0 && <p className="muted small">No payments recorded.</p>}
      {payments.length > 0 && (
        <table className="pay-table">
          <thead>
            <tr>
              <th>Paid</th>
              <th>Invoice / milestone</th>
              <th>Direction</th>
              <th className="num">Amount</th>
              <th>Due</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sorted.map((p) => {
              const late = !p.paid && p.due < t;
              return (
                <tr key={p.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={p.paid}
                      aria-label={`Mark ${p.label} paid`}
                      onChange={(e) => onChange(payments.map((x) => (x.id === p.id ? { ...x, paid: e.target.checked, paidOn: e.target.checked ? t : null } : x)))}
                    />
                  </td>
                  <td>{p.label}</td>
                  <td className="muted">{p.direction === "receivable" ? "Owed to us" : "We owe"}</td>
                  <td className="num">{money(p.amount, currency)}</td>
                  <td className={late ? "text-danger" : "muted"}>
                    {p.paid ? `Paid ${formatDate(p.paidOn ?? null)}` : late ? `${dueLabel(p.due)}` : formatDate(p.due)}
                  </td>
                  <td>
                    <button className="icon-btn" aria-label={`Remove ${p.label}`} title="Remove" onClick={() => onChange(payments.filter((x) => x.id !== p.id))}>
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <form
        className="add-row"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(amount.replace(/[^0-9.]/g, ""));
          if (!label.trim() || !due) return;
          onChange([...payments, { id: uid(), label: label.trim(), amount: n || 0, due, paid: false, direction }]);
          setLabel("");
          setAmount("");
          setDue("");
        }}
      >
        <input className="grow" aria-label="Invoice or milestone" placeholder="Invoice or milestone" value={label} onChange={(e) => setLabel(e.target.value)} />
        <select aria-label="Direction" value={direction} onChange={(e) => setDirection(e.target.value as Payment["direction"])}>
          <option value="receivable">Owed to us</option>
          <option value="payable">We owe</option>
        </select>
        <input aria-label="Amount" inputMode="decimal" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input aria-label="Due date" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <button className="btn small" type="submit">
          Add payment
        </button>
      </form>
    </>
  );
}

function ChildList({ list, all, settings, onOpen }: { list: Contract[]; all: Contract[]; settings: Settings; onOpen: (id: string) => void }) {
  return (
    <ul className="child-list">
      {list.map((k) => {
        const h = healthOf(flagsFor(k, all, settings));
        return (
          <li key={k.id}>
            <button className="attention-item" onClick={() => onOpen(k.id)}>
              <span className={`health-pill h-${h}`} title={HEALTH_LABEL[h]}>
                <span aria-hidden>{HEALTH_ICON[h]}</span>
                <span className="sr-only">{HEALTH_LABEL[h]}</span>
              </span>
              <span className="attention-main">
                <strong>{k.number}</strong> {k.title}
                <span className="sub">
                  {k.counterparty} · {STAGE_LABEL[k.stage]} · ceiling {money(k.ceiling, settings.currency, true)} · {pct(utilization(k, all))} used
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
