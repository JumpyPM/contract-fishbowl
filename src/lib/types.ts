export type Kind = "iqc" | "task_order" | "standalone" | "subcontract";
export type Pricing = "FFP" | "CPFF" | "T&M" | "Labor hour" | "Cost reimbursement" | "Other";
export type Stage =
  | "drafting"
  | "negotiation"
  | "compliance_review"
  | "signature"
  | "active"
  | "renewal"
  | "closeout"
  | "closed";
export type StepKind = "review" | "sign" | "renew" | "meeting" | "submit" | "pay" | "approve" | "other";

export const KIND_LABEL: Record<Kind, string> = {
  iqc: "IQC",
  task_order: "Task order",
  standalone: "Contract",
  subcontract: "Subcontract",
};
export const STAGES: Stage[] = ["drafting", "negotiation", "compliance_review", "signature", "active", "renewal", "closeout", "closed"];
export const STAGE_LABEL: Record<Stage, string> = {
  drafting: "Drafting",
  negotiation: "Negotiation",
  compliance_review: "Compliance review",
  signature: "Signature",
  active: "Execution",
  renewal: "Renewal / option",
  closeout: "Closeout",
  closed: "Closed",
};
export const STEP_LABEL: Record<StepKind, string> = {
  review: "Review",
  sign: "Sign",
  renew: "Renew / exercise option",
  meeting: "Set meeting",
  submit: "Submit",
  pay: "Payment",
  approve: "Approve",
  other: "Other",
};

/** Something a named person has to do on a contract, with a date. Reminders are sent about these. */
export interface Step {
  id: string;
  kind: StepKind;
  title: string;
  owner: string; // person's name, matched to the people directory
  due: string | null; // YYYY-MM-DD
  done: boolean;
  doneAt?: string | null;
  lastRemindedAt?: string | null;
  dependsOn?: string[]; // ids of steps (on this contract or the one it sits under) that must be done first
}

export interface Payment {
  id: string;
  label: string; // invoice number or milestone
  amount: number;
  due: string; // YYYY-MM-DD
  paid: boolean;
  paidOn?: string | null;
  direction: "receivable" | "payable"; // owed to us (from the client) or owed by us (to a subcontractor)
}

export interface Contract {
  id: string;
  kind: Kind;
  number: string;
  title: string;
  counterparty: string; // client for prime work; subcontractor for a subcontract
  pricing: Pricing;
  parentId: string | null; // task order → its IQC; subcontract → the contract or task order it supports
  stage: Stage;
  popStart: string | null; // period of performance, YYYY-MM-DD
  popEnd: string | null;
  ceiling: number;
  obligated: number; // funded to date
  spent: number; // invoiced / incurred to date
  owner: string; // contract manager
  steps: Step[];
  payments: Payment[];
  manualFlags: string[]; // flags you add yourself, e.g. "Audit finding open"
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Person {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface AppData {
  contracts: Contract[];
}

export interface Settings {
  apiKey: string;
  rememberKey: boolean;
  model: string;
  effort: "low" | "medium" | "high";
  myName: string;
  myRole: string;
  orgName: string;
  people: Person[];
  msClientId: string;
  msAuthority: string;
  theme: "system" | "light" | "dark";
  currency: string; // ISO code, e.g. USD
  popWarningDays: number; // flag a PoP end or renewal this many days ahead
  burnWarningPct: number; // flag when spend runs this many points ahead of time elapsed
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  rememberKey: false,
  model: "claude-opus-5-5",
  effort: "medium",
  myName: "",
  myRole: "",
  orgName: "",
  people: [],
  msClientId: "",
  msAuthority: "https://login.microsoftonline.com/common",
  theme: "system",
  currency: "USD",
  popWarningDays: 60,
  burnWarningPct: 15,
};

// ---------- Health ----------

export type Severity = "high" | "medium";
export interface Flag {
  severity: Severity;
  text: string;
  kind: "payment" | "renewal" | "pop" | "burn" | "ceiling" | "step" | "manual" | "stage";
}
export type Health = "healthy" | "watch" | "at_risk";
export const HEALTH_LABEL: Record<Health, string> = { healthy: "Healthy", watch: "Watch", at_risk: "At risk" };

const norm = (x: string) => x.toLowerCase().replace(/[^a-z\s]/g, "").trim();
/** The directory entry an owner refers to: an exact name, or a unique first-name match. */
export function findPerson(people: Person[], name: string | null): Person | undefined {
  if (!name) return undefined;
  const o = norm(name);
  const exact = people.find((p) => norm(p.name) === o);
  if (exact) return exact;
  const first = o.split(/\s+/)[0];
  const byFirst = people.filter((p) => norm(p.name).split(/\s+/)[0] === first);
  return byFirst.length === 1 ? byFirst[0] : undefined;
}
