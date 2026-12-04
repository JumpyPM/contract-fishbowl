import { Contract, KIND_LABEL, Kind, Pricing, Settings, Stage, STAGE_LABEL, STAGES } from "../lib/types";
import { uid } from "../lib/storage";

export const PRICING: Pricing[] = ["FFP", "CPFF", "T&M", "Labor hour", "Cost reimbursement", "Other"];

export function blankContract(settings: Settings, patch: Partial<Contract> = {}): Contract {
  const now = new Date().toISOString();
  return {
    id: uid(),
    kind: "standalone",
    number: "",
    title: "",
    counterparty: "",
    pricing: "FFP",
    parentId: null,
    stage: "drafting",
    popStart: null,
    popEnd: null,
    ceiling: 0,
    obligated: 0,
    spent: 0,
    owner: settings.myName,
    steps: [],
    payments: [],
    manualFlags: [],
    notes: "",
    createdAt: now,
    updatedAt: now,
    ...patch,
  };
}

/** Which records a contract of this kind can sit under. */
export function parentOptions(kind: Kind, all: Contract[], selfId: string): Contract[] {
  if (kind === "task_order") return all.filter((c) => c.kind === "iqc" && c.id !== selfId);
  if (kind === "subcontract") return all.filter((c) => c.kind !== "subcontract" && c.kind !== "iqc" && c.id !== selfId);
  return [];
}

interface Props {
  value: Contract;
  onChange: (c: Contract) => void;
  all: Contract[];
  settings: Settings;
}

const num = (s: string) => {
  const n = Number(s.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/** The core fields of a contract. Used by "Add contract", "Edit" and "Add from document". */
export function ContractFields({ value: c, onChange, all, settings }: Props) {
  const set = <K extends keyof Contract>(k: K, v: Contract[K]) => onChange({ ...c, [k]: v });
  const parents = parentOptions(c.kind, all, c.id);
  return (
    <div className="contract-fields">
      <div className="field-row">
        <label className="field">
          <span>Type</span>
          <select
            value={c.kind}
            onChange={(e) => {
              const kind = e.target.value as Kind;
              const keep = parentOptions(kind, all, c.id).some((p) => p.id === c.parentId);
              onChange({ ...c, kind, parentId: keep ? c.parentId : null });
            }}
          >
            {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
              <option key={k} value={k}>
                {k === "iqc" ? "IQC (umbrella contract)" : KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        {parents.length > 0 || c.kind === "task_order" || c.kind === "subcontract" ? (
          <label className="field">
            <span>{c.kind === "task_order" ? "Under IQC" : "Supports"}</span>
            <select value={c.parentId ?? ""} onChange={(e) => set("parentId", e.target.value || null)}>
              <option value="">{parents.length ? "Choose…" : c.kind === "task_order" ? "Add an IQC first" : "Not linked"}</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.number} · {p.title}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span />
        )}
      </div>
      <div className="field-row">
        <label className="field">
          <span>Number</span>
          <input value={c.number} onChange={(e) => set("number", e.target.value)} placeholder="e.g. TO-05" />
        </label>
        <label className="field">
          <span>Title</span>
          <input value={c.title} onChange={(e) => set("title", e.target.value)} placeholder="Short description" />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>{c.kind === "subcontract" ? "Subcontractor" : "Client"}</span>
          <input value={c.counterparty} onChange={(e) => set("counterparty", e.target.value)} />
        </label>
        <label className="field">
          <span>Pricing</span>
          <select value={c.pricing} onChange={(e) => set("pricing", e.target.value as Pricing)}>
            {PRICING.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>Stage</span>
          <select value={c.stage} onChange={(e) => set("stage", e.target.value as Stage)}>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Contract manager</span>
          <input list="people" value={c.owner} onChange={(e) => set("owner", e.target.value)} />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>{c.kind === "iqc" ? "Ordering period starts" : "Period of performance starts"}</span>
          <input type="date" value={c.popStart ?? ""} onChange={(e) => set("popStart", e.target.value || null)} />
        </label>
        <label className="field">
          <span>{c.kind === "iqc" ? "Ordering period ends" : "Period of performance ends"}</span>
          <input type="date" value={c.popEnd ?? ""} onChange={(e) => set("popEnd", e.target.value || null)} />
        </label>
      </div>
      <div className="field-row three">
        <label className="field">
          <span>Ceiling ({settings.currency})</span>
          <input inputMode="decimal" value={c.ceiling ? c.ceiling.toLocaleString() : ""} onChange={(e) => set("ceiling", num(e.target.value))} placeholder="0" />
        </label>
        {c.kind !== "iqc" && (
          <>
            <label className="field">
              <span>Obligated / funded</span>
              <input inputMode="decimal" value={c.obligated ? c.obligated.toLocaleString() : ""} onChange={(e) => set("obligated", num(e.target.value))} placeholder="0" />
            </label>
            <label className="field">
              <span>Spent / invoiced to date</span>
              <input inputMode="decimal" value={c.spent ? c.spent.toLocaleString() : ""} onChange={(e) => set("spent", num(e.target.value))} placeholder="0" />
            </label>
          </>
        )}
      </div>
      {c.kind === "iqc" && <p className="muted small">An IQC's utilization is the total ceiling of the task orders placed under it.</p>}
      <PeopleList settings={settings} />
    </div>
  );
}

export function PeopleList({ settings }: { settings: Settings }) {
  return (
    <datalist id="people">
      {settings.people.map((p) => (
        <option key={p.id} value={p.name}>
          {p.role}
        </option>
      ))}
    </datalist>
  );
}
