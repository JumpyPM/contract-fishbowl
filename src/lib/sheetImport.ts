/** Bulk import from a spreadsheet (Excel, CSV, or rows pasted from Excel or Smartsheet). Runs entirely in the browser. */
import { blankContract } from "../components/ContractForm";
import { Contract, Kind, Pricing, Settings, Stage } from "./types";

export type FieldKey =
  | "number"
  | "title"
  | "kind"
  | "parent"
  | "counterparty"
  | "pricing"
  | "stage"
  | "popStart"
  | "popEnd"
  | "ceiling"
  | "obligated"
  | "spent"
  | "owner"
  | "notes";

export interface FieldInfo {
  key: FieldKey;
  label: string;
  hint: string;
  aliases: string[];
  example: string;
  needed?: boolean;
}

/** The columns the import understands, with the headings people (and Smartsheet sheets) commonly use for them. */
export const FIELDS: FieldInfo[] = [
  { key: "number", label: "Contract number", hint: "Used to match rows to contracts already in the app", aliases: ["contract number", "contract no", "contract #", "contract id", "number", "no", "award number", "award no", "piid", "contract", "id"], example: "IDIQ-25-0100", needed: true },
  { key: "title", label: "Title", hint: "", aliases: ["title", "contract title", "contract name", "name", "project", "project name", "description"], example: "Treatment plant assessment" },
  { key: "kind", label: "Type", hint: "IQC, Task order, Contract or Subcontract", aliases: ["type", "contract type", "record type", "kind", "vehicle", "category"], example: "IQC · Task order · Contract · Subcontract" },
  { key: "parent", label: "Parent number", hint: "For a task order, its IQC; for a subk, what it supports", aliases: ["parent", "parent number", "parent contract", "parent contract number", "under", "iqc", "idiq", "iqc number", "idiq number", "prime", "prime contract", "supports", "task order"], example: "IDIQ-25-0100" },
  { key: "counterparty", label: "Client / subcontractor", hint: "", aliases: ["client", "customer", "agency", "client agency", "subcontractor", "sub", "vendor", "counterparty", "partner", "company", "organization"], example: "State Water Board" },
  { key: "pricing", label: "Pricing", hint: "FFP, CPFF, T&M, Labor hour, Cost reimbursement", aliases: ["pricing", "pricing type", "price type", "pricing structure", "contract pricing", "payment type", "compensation"], example: "FFP · CPFF · T&M · Labor hour · Cost reimbursement" },
  { key: "stage", label: "Stage", hint: "Drafting … Execution … Closed", aliases: ["stage", "status", "phase", "contract status", "contract stage"], example: "Drafting · Negotiation · Compliance review · Signature · Execution · Renewal / option · Closeout · Closed" },
  { key: "popStart", label: "PoP start", hint: "", aliases: ["pop start", "pop start date", "start", "start date", "period of performance start", "effective date", "begin date"], example: "2026-03-01 or 3/1/2026" },
  { key: "popEnd", label: "PoP end", hint: "", aliases: ["pop end", "pop end date", "end", "end date", "period of performance end", "expiration", "expiration date", "expiry", "completion date"], example: "2027-02-28" },
  { key: "ceiling", label: "Ceiling", hint: "", aliases: ["ceiling", "ceiling value", "contract ceiling", "value", "contract value", "total value", "tcv", "max value", "maximum value", "award amount", "amount"], example: "1200000 or $1.2M" },
  { key: "obligated", label: "Obligated", hint: "", aliases: ["obligated", "obligation", "funded", "funding", "funded amount", "obligated amount"], example: "600000" },
  { key: "spent", label: "Spent", hint: "", aliases: ["spent", "invoiced", "billed", "expended", "incurred", "actuals", "burn", "spent to date", "invoiced to date", "billed to date"], example: "450000" },
  { key: "owner", label: "Contract manager", hint: "", aliases: ["owner", "contract manager", "manager", "cm", "contracts manager", "assigned to", "poc", "point of contact", "responsible"], example: "Priya Nair" },
  { key: "notes", label: "Notes", hint: "", aliases: ["notes", "note", "comments", "comment", "remarks"], example: "Option year 1 due in March" },
];

export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.key, f])) as Record<FieldKey, FieldInfo>;

export type Cell = string | number | boolean | Date | null | undefined;
export type Grid = Cell[][];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9#]+/g, " ").trim();
export const numKey = (s: string) => s.toLowerCase().replace(/[\s\-_./]+/g, "");
/** Looser match for numbers written differently: ignores punctuation and leading zeros (IDIQ 25-100 ≈ IDIQ-25-0100). */
export const looseKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\b0+(\d)/g, "$1").replace(/\s+/g, "");
/** A cell that seems to hold two contract numbers, like "TO-0101 / TO-0102". */
const twoNumbers = (s: string) => s.split(/\s*(?:[/;,&+|]|\band\b)\s*/i).filter((x) => /\d/.test(x) && x.length >= 3).length >= 2;
const TOTAL_ROW = /^(grand\s+)?(sub)?totals?\b|^sum\b|^summary\b/i;

/** Best guess of which field each column holds. Exact heading matches first, then headings that contain a known name. */
export function guessMapping(headers: string[]): (FieldKey | null)[] {
  const out: (FieldKey | null)[] = headers.map(() => null);
  const used = new Set<FieldKey>();
  const tryPass = (match: (h: string, a: string) => boolean) =>
    headers.forEach((raw, i) => {
      if (out[i]) return;
      const h = norm(String(raw ?? ""));
      if (!h) return;
      for (const f of FIELDS) {
        if (used.has(f.key)) continue;
        if (f.aliases.some((a) => match(h, a))) {
          out[i] = f.key;
          used.add(f.key);
          return;
        }
      }
    });
  tryPass((h, a) => h === a);
  tryPass((h, a) => a.length > 3 && (h.startsWith(a + " ") || h.endsWith(" " + a)));
  return out;
}

/** Remembered column choices for a set of headings, so the same sheet maps itself next time. */
const MAP_KEY = "fishbowl:import-mapping";
export const headerSignature = (headers: string[]) => headers.map((h) => norm(String(h ?? ""))).join("|");
export function rememberedMapping(headers: string[]): (FieldKey | null)[] | null {
  try {
    const all = JSON.parse(localStorage.getItem(MAP_KEY) ?? "{}") as Record<string, (FieldKey | null)[]>;
    const m = all[headerSignature(headers)];
    return m && m.length === headers.length ? m : null;
  } catch {
    return null;
  }
}
export function rememberMapping(headers: string[], m: (FieldKey | null)[]) {
  try {
    const all = JSON.parse(localStorage.getItem(MAP_KEY) ?? "{}") as Record<string, (FieldKey | null)[]>;
    all[headerSignature(headers)] = m;
    localStorage.setItem(MAP_KEY, JSON.stringify(all));
  } catch {
    /* storage full or blocked: not worth failing the import over */
  }
}

// ---------- Reading files ----------

export interface Workbook {
  sheets: { name: string; rows: Grid }[];
}

export async function readFile(file: File): Promise<Workbook> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx") || name.endsWith(".xlsm")) {
    const { default: readXlsx } = await import("read-excel-file/browser");
    const sheets = (await readXlsx(file)) as unknown as { sheet: string; data: Grid }[];
    return { sheets: sheets.map((s) => ({ name: s.sheet, rows: s.data })) };
  }
  if (name.endsWith(".xls")) throw new Error("Old .xls files can't be read. In Excel, use File → Save As → Excel Workbook (.xlsx), or save as CSV.");
  const text = await file.text();
  return { sheets: [{ name: file.name, rows: await parseDelimited(text) }] };
}

/** CSV, or tab-separated text pasted from Excel, Google Sheets or Smartsheet. */
export async function parseDelimited(text: string): Promise<Grid> {
  const Papa = (await import("papaparse")).default;
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = firstLine.includes("\t") ? "\t" : undefined;
  const r = Papa.parse<string[]>(text.replace(/^﻿/, ""), { delimiter, skipEmptyLines: "greedy" });
  return r.data;
}

export interface Tidy {
  rows: Grid;
  lines: number[]; // the spreadsheet row number of each kept row, for messages
}

/** Drop empty rows, empty columns on the right, and any title rows above the heading row. */
export function tidy(rows: Grid): Tidy {
  const filled = (c: Cell) => c !== null && c !== undefined && String(c).trim() !== "";
  let r = rows.map((row, i) => ({ row, line: i + 1 })).filter((x) => x.row.some(filled));
  // A heading row is usually the first row with at least 3 filled cells.
  const most = Math.max(0, ...r.map((x) => x.row.filter(filled).length));
  const start = r.findIndex((x) => x.row.filter(filled).length >= Math.min(3, most));
  if (start > 0) r = r.slice(start);
  // Trim empty columns on the right only: columns in the middle keep their place, so column order still means something.
  let width = Math.max(0, ...r.map((x) => x.row.length));
  while (width > 0 && !r.some((x) => filled(x.row[width - 1]))) width--;
  return { rows: r.map((x) => Array.from({ length: width }, (_, i) => x.row[i])), lines: r.map((x) => x.line) };
}

// ---------- Cleaning values ----------

const text = (c: Cell): string => (c instanceof Date ? isoDate(c) ?? "" : c === null || c === undefined ? "" : String(c).trim());

function isoDate(d: Date): string | null {
  if (isNaN(d.getTime())) return null;
  // Spreadsheet dates have no time zone; read them as calendar dates.
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Returns YYYY-MM-DD, null for an empty cell, or undefined if the value isn't a date we can read. */
export function parseDate(c: Cell): string | null | undefined {
  if (c instanceof Date) return isoDate(c) ?? undefined;
  if (typeof c === "number") {
    // Excel serial date (days since 1899-12-30)
    if (c > 20000 && c < 80000) return isoDate(new Date(Date.UTC(1899, 11, 30) + Math.round(c) * 86400000)) ?? undefined;
    return undefined;
  }
  const s = text(c);
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/); // US style: month/day/year
  if (m) return ymd(year(+m[3]), +m[1], +m[2]);
  m = s.match(/^(\d{1,2})[\s-]([a-z]{3})[a-z]*[\s-,]+(\d{2,4})$/i); // 30-Sep-2027
  if (m && MONTHS.includes(m[2].toLowerCase())) return ymd(year(+m[3]), MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  m = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/i); // Sep 30, 2027
  if (m && MONTHS.includes(m[1].toLowerCase())) return ymd(+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
  return undefined;
}
const year = (y: number) => (y < 100 ? 2000 + y : y);
function ymd(y: number, mo: number, d: number): string | undefined {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return undefined;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCMonth() === mo - 1 ? isoDate(dt)! : undefined;
}

/** $1,234,567 · 1.2M · 450K · (100) · 1 234,5 → number; null if empty; undefined if unreadable. */
export function parseMoney(c: Cell): number | null | undefined {
  if (typeof c === "number") return c;
  let s = text(c);
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || s.startsWith("-");
  s = s.replace(/[()$€£\s,-]|usd|eur|gbp/gi, "");
  const m = s.match(/^(\d*\.?\d+)\s*(k|m|mm|b|bn)?$/i);
  if (!m) return undefined;
  const mult = { k: 1e3, m: 1e6, mm: 1e6, b: 1e9, bn: 1e9 }[(m[2] ?? "").toLowerCase() as "k"] ?? 1;
  const n = parseFloat(m[1]) * mult;
  return neg ? -n : n;
}

export function parseKind(c: Cell): Kind | undefined {
  const s = norm(text(c));
  if (!s) return undefined;
  if (/\b(iqc|idiq|iq|bpa|gwac|ma ?idiq|indefinite)/.test(s)) return "iqc";
  if (/\b(task order|to|delivery order|do|call order)\b/.test(s)) return "task_order";
  if (/\b(sub|subk|subcontract|subaward|consultant agreement)/.test(s)) return "subcontract";
  if (/\b(contract|prime|standalone|stand alone|definitive|grant|cooperative)/.test(s)) return "standalone";
  return undefined;
}

export function parsePricing(c: Cell): Pricing | undefined {
  const s = norm(text(c));
  if (!s) return undefined;
  if (/\b(ffp|firm fixed|fixed price|fixed)/.test(s)) return "FFP";
  if (/\b(cpff|cost plus fixed|cost plus)/.test(s)) return "CPFF";
  if (/\b(t ?& ?m|t m|tm|time and material|time materials)/.test(s)) return "T&M";
  if (/\b(lh|labor hour|labour hour)/.test(s)) return "Labor hour";
  if (/\b(cr|cost reimburs|cost type|cost share)/.test(s)) return "Cost reimbursement";
  return "Other";
}

export function parseStage(c: Cell): Stage | undefined {
  const s = norm(text(c));
  if (!s) return undefined;
  if (/(closeout|close out|closing)/.test(s)) return "closeout";
  if (/(closed|complete|expired|terminated|ended|inactive)/.test(s)) return "closed";
  if (/(draft|pipeline|proposal|planning|pre award|new)/.test(s)) return "drafting";
  if (/(negotiat)/.test(s)) return "negotiation";
  if (/(compliance|legal|review)/.test(s)) return "compliance_review";
  if (/(signature|sign|pending award|awaiting)/.test(s)) return "signature";
  if (/(renew|option|extension|modification)/.test(s)) return "renewal";
  if (/(execut|active|in progress|performance|ongoing|awarded|open|current)/.test(s)) return "active";
  return undefined;
}

// ---------- Building the import ----------

export type RowAction = "add" | "update" | "skip";

export interface PlannedRow {
  line: number; // spreadsheet row number, for messages
  action: RowAction;
  contract: Contract | null; // what would be saved
  existing?: Contract;
  problems: string[]; // shown as warnings; the row still imports
  error?: string; // the row is skipped
  parentNumber?: string;
  typed?: boolean; // the sheet gave a type we understood
}

export interface Plan {
  rows: PlannedRow[];
  adds: number;
  updates: number;
  skips: number;
}

/**
 * Turns spreadsheet rows into contracts. Rows whose contract number already exists update that contract
 * (only the columns you mapped and filled in; steps, payments and notes added in the app are kept).
 */
export function planImport(body: Grid, mapping: (FieldKey | null)[], all: Contract[], settings: Settings, lines: number[]): Plan {
  const col = (k: FieldKey) => mapping.indexOf(k);
  const get = (row: Cell[], k: FieldKey): Cell => (col(k) >= 0 ? row[col(k)] : undefined);
  const has = (k: FieldKey) => col(k) >= 0;

  const existingByNum = new Map(all.filter((c) => c.number).map((c) => [numKey(c.number), c]));
  const seen = new Map<string, number>();
  const rows: PlannedRow[] = [];

  // Pass 1: build each contract (without parents yet)
  body.forEach((row, i) => {
    const line = lines[i] ?? i + 1;
    const problems: string[] = [];
    const number = text(get(row, "number"));
    const title = text(get(row, "title"));
    if (!number && !title) {
      rows.push({ line, action: "skip", contract: null, problems, error: "No contract number or title" });
      return;
    }
    if (TOTAL_ROW.test(number) || TOTAL_ROW.test(title)) {
      rows.push({ line, action: "skip", contract: null, problems, error: "Looks like a total row, not a contract" });
      return;
    }
    // A row with only one filled cell (when the sheet has several columns) is usually a section heading, like "FY26 task orders".
    const filledCells = mapping.filter((m, j) => m && text(row[j])).length;
    if (filledCells === 1 && mapping.filter(Boolean).length >= 4) {
      rows.push({ line, action: "skip", contract: null, problems, error: `Looks like a section heading ("${number || title}"), not a contract. If it is one, add more details to the row.` });
      return;
    }
    if (number && twoNumbers(number)) problems.push(`Contract number "${number}" looks like more than one number; give each contract its own row`);
    const key = number ? numKey(number) : "";
    if (key && seen.has(key)) {
      const prev = rows[seen.get(key)!];
      prev.action = "skip";
      prev.error = `Same contract number again on row ${line}; the later row is used`;
    }
    const existing = key ? existingByNum.get(key) : undefined;
    const patch: Partial<Contract> = {};
    if (number) patch.number = number;
    if (title) patch.title = title;
    if (has("counterparty") && text(get(row, "counterparty"))) patch.counterparty = text(get(row, "counterparty"));
    if (has("owner") && text(get(row, "owner"))) patch.owner = text(get(row, "owner"));
    if (has("notes") && text(get(row, "notes"))) patch.notes = text(get(row, "notes"));

    const kindRaw = get(row, "kind");
    if (has("kind") && text(kindRaw)) {
      const k = parseKind(kindRaw);
      if (k) patch.kind = k;
      else problems.push(`Type "${text(kindRaw)}" not recognised`);
    }
    const priceRaw = get(row, "pricing");
    if (has("pricing") && text(priceRaw)) {
      const p = parsePricing(priceRaw);
      patch.pricing = p;
      if (p === "Other") problems.push(`Pricing "${text(priceRaw)}" saved as Other`);
    }
    const stageRaw = get(row, "stage");
    if (has("stage") && text(stageRaw)) {
      const st = parseStage(stageRaw);
      if (st) patch.stage = st;
      else problems.push(`Stage "${text(stageRaw)}" not recognised; ${existing ? "kept as it was" : "set to Execution"}`);
    }
    for (const k of ["popStart", "popEnd"] as const) {
      if (!has(k)) continue;
      const d = parseDate(get(row, k));
      if (d === undefined) problems.push(`${FIELD[k].label} "${text(get(row, k))}" isn't a date`);
      else if (d) patch[k] = d;
    }
    for (const k of ["ceiling", "obligated", "spent"] as const) {
      if (!has(k)) continue;
      let n = parseMoney(get(row, k));
      if (n === undefined) {
        // "$1.2M (pending mod)": use the amount at the start and say so
        const lead = text(get(row, k)).match(/^\(?-?[$€£]?\s*[\d,]*\.?\d+\s*(?:k|m|mm|b|bn)?\b/i)?.[0];
        const v = lead ? parseMoney(lead) : undefined;
        if (v !== undefined && v !== null) {
          n = v;
          problems.push(`${FIELD[k].label} read as ${lead!.trim()}; the rest of "${text(get(row, k))}" was ignored`);
        }
      }
      if (n === undefined) problems.push(`${FIELD[k].label} "${text(get(row, k))}" isn't an amount`);
      else if (n !== null) {
        patch[k] = n;
        if (n < 0) problems.push(`${FIELD[k].label} is negative`);
      }
    }

    const contract: Contract = existing
      ? { ...existing, ...patch, updatedAt: new Date().toISOString() }
      : blankContract(settings, { owner: settings.myName, stage: "active", ...patch });
    if (contract.popStart && contract.popEnd && contract.popEnd < contract.popStart) problems.push("PoP ends before it starts");
    if (contract.ceiling > 0 && contract.spent > contract.ceiling) problems.push("Spent is more than the ceiling");

    if (!existing && number) {
      const near = all.find((c) => c.number && looseKey(c.number) === looseKey(number));
      if (near) problems.push(`Looks like ${near.number}, already in the app, written differently; added as a new contract. Use the same number to update it instead.`);
    }
    if (key) seen.set(key, rows.length);
    rows.push({ line, action: existing ? "update" : "add", contract, existing, problems, parentNumber: text(get(row, "parent")) || undefined, typed: !!patch.kind });
  });

  // Pass 2: link parents (to contracts in the sheet or already in the app), then settle types
  const live = rows.filter((r) => r.action !== "skip" && r.contract);
  const sheetByNum = new Map(live.filter((r) => r.contract!.number).map((r) => [numKey(r.contract!.number), r.contract!]));
  const findParent = (n: string) => sheetByNum.get(numKey(n)) ?? existingByNum.get(numKey(n));
  const looseIndex = new Map<string, Contract>();
  for (const c of [...all, ...live.map((r) => r.contract!)]) if (c.number) looseIndex.set(looseKey(c.number), c);
  for (const r of live) {
    const c = r.contract!;
    if (r.parentNumber) {
      if (twoNumbers(r.parentNumber)) r.problems.push(`Parent "${r.parentNumber}" looks like more than one number; only one parent is allowed`);
      let p = findParent(r.parentNumber);
      if (!p) {
        const near = looseIndex.get(looseKey(r.parentNumber));
        if (near && near.id !== c.id) {
          p = near;
          r.problems.push(`Parent "${r.parentNumber}" matched to ${near.number} (written differently)`);
        }
      }
      if (!p) r.problems.push(`Parent "${r.parentNumber}" not found; imported at the top level`);
      else if (p.id === c.id) r.problems.push("Lists itself as its parent; ignored");
      else c.parentId = p.id;
    }
  }
  // A row with no type takes one from its parent: under an IQC it's a task order, under anything else a subcontract.
  const byIdAll = new Map([...all, ...live.map((r) => r.contract!)].map((c) => [c.id, c]));
  for (const r of live) {
    const c = r.contract!;
    const parent = c.parentId ? byIdAll.get(c.parentId) : undefined;
    if (parent && !r.typed && !r.existing) c.kind = parent.kind === "iqc" ? "task_order" : "subcontract";
    if (parent && c.kind === "task_order" && parent.kind !== "iqc") r.problems.push(`Task order under ${parent.number}, which isn't an IQC`);
    if (!parent && c.kind === "task_order" && !r.parentNumber) r.problems.push("Task order with no parent IQC");
  }
  // Break any loops (A under B under A)
  const byId = byIdAll;
  for (const r of live) {
    const c = r.contract!;
    const visited = new Set<string>([c.id]);
    let p = c.parentId ? byId.get(c.parentId) : undefined;
    while (p) {
      if (visited.has(p.id)) {
        c.parentId = null;
        r.problems.push("Parent chain loops back to itself; imported at the top level");
        break;
      }
      visited.add(p.id);
      p = p.parentId ? byId.get(p.parentId) : undefined;
    }
  }

  return {
    rows,
    adds: rows.filter((r) => r.action === "add").length,
    updates: rows.filter((r) => r.action === "update").length,
    skips: rows.filter((r) => r.action === "skip").length,
  };
}
