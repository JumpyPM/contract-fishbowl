import { daysFromToday } from "./dates";
import { today } from "./storage";
import { Contract, Flag, Health, Settings, Step, STEP_LABEL } from "./types";

const DAY = 86_400_000;
const parse = (iso: string) => new Date(iso + "T00:00:00").getTime();

/** Task orders under an IQC. */
export const children = (c: Contract, all: Contract[]) => all.filter((x) => x.parentId === c.id);

/** For an IQC: the ceiling already ordered through task orders. For anything else: spent to date. */
export function used(c: Contract, all: Contract[]): number {
  if (c.kind === "iqc") return children(c, all).filter((t) => t.kind === "task_order").reduce((n, t) => n + t.ceiling, 0);
  return c.spent;
}
export const utilization = (c: Contract, all: Contract[]) => (c.ceiling > 0 ? used(c, all) / c.ceiling : 0);

/** Share of the period of performance that has passed, 0–1, or null without dates. */
export function elapsed(c: Contract): number | null {
  if (!c.popStart || !c.popEnd) return null;
  const s = parse(c.popStart);
  const e = parse(c.popEnd);
  if (e <= s) return null;
  return Math.min(1, Math.max(0, (parse(today()) - s) / (e - s)));
}

const fmtDays = (n: number) => (n === 0 ? "today" : n > 0 ? `in ${n} day${n === 1 ? "" : "s"}` : `${-n} day${n === -1 ? "" : "s"} ago`);

export function flagsFor(c: Contract, all: Contract[], s: Settings): Flag[] {
  if (c.stage === "closed") return [];
  const f: Flag[] = [];
  const t = today();
  const live = c.stage === "active" || c.stage === "renewal";

  for (const p of c.payments) {
    if (p.paid || p.due >= t) continue;
    const late = -daysFromToday(p.due);
    f.push(
      p.direction === "receivable"
        ? { kind: "payment", severity: late > 30 ? "high" : "medium", text: `Payment ${p.label} from ${c.kind === "subcontract" ? "us" : c.counterparty} is ${late} days past due` }
        : { kind: "payment", severity: late > 30 ? "high" : "medium", text: `We owe ${c.counterparty} for ${p.label}, ${late} days past due` },
    );
  }

  const renewals = c.steps.filter((x) => !x.done && x.kind === "renew" && x.due);
  for (const r of renewals) {
    const n = daysFromToday(r.due!);
    if (n < 0) f.push({ kind: "renewal", severity: "high", text: `Renewal past due: ${r.title} (${fmtDays(n)})` });
    else if (n <= s.popWarningDays) f.push({ kind: "renewal", severity: n <= 14 ? "high" : "medium", text: `Renewal due ${fmtDays(n)}: ${r.title}` });
  }

  if (c.popEnd && live) {
    const n = daysFromToday(c.popEnd);
    if (n < 0) f.push({ kind: "pop", severity: "high", text: `Period of performance ended ${fmtDays(n)} but it's still in ${c.stage === "renewal" ? "renewal" : "execution"}` });
    else if (n <= s.popWarningDays && !renewals.length && c.stage !== "renewal")
      f.push({ kind: "pop", severity: "medium", text: `Period of performance ends ${fmtDays(n)}, with no renewal step planned` });
  }

  if (c.popStart && ["drafting", "negotiation", "compliance_review", "signature"].includes(c.stage) && c.popStart < t)
    f.push({ kind: "stage", severity: "high", text: `Planned start date passed ${fmtDays(daysFromToday(c.popStart))}, but it's still in ${c.stage.replace("_", " ")}` });

  const u = utilization(c, all);
  if (c.kind === "iqc") {
    if (u >= 1) f.push({ kind: "ceiling", severity: "high", text: `Task orders exceed the IQC ceiling (${Math.round(u * 100)}% ordered)` });
    else if (u >= 0.9) f.push({ kind: "ceiling", severity: "medium", text: `${Math.round(u * 100)}% of the IQC ceiling already ordered` });
  } else if (c.ceiling > 0) {
    if (u >= 1) f.push({ kind: "ceiling", severity: "high", text: `Spending has reached the ceiling (${Math.round(u * 100)}%)` });
    else if (u >= 0.9) f.push({ kind: "ceiling", severity: "medium", text: `${Math.round(u * 100)}% of the ceiling spent` });
    const el = elapsed(c);
    if (el != null && live && u < 1 && (u - el) * 100 > s.burnWarningPct)
      f.push({ kind: "burn", severity: "medium", text: `Spending is ahead of schedule: ${Math.round(u * 100)}% spent with ${Math.round(el * 100)}% of the period gone` });
    if (c.obligated > 0 && c.spent > c.obligated)
      f.push({ kind: "burn", severity: "high", text: `Spending (${money(c.spent, s.currency)}) exceeds obligated funding (${money(c.obligated, s.currency)})` });
  }

  for (const st of c.steps) {
    if (st.done || st.kind === "renew" || !st.due || st.due >= t) continue;
    const late = -daysFromToday(st.due);
    f.push({ kind: "step", severity: late > 14 ? "high" : "medium", text: `${STEP_LABEL[st.kind]} overdue by ${late} day${late === 1 ? "" : "s"}: ${st.title} (${st.owner || "no owner"})` });
  }

  for (const m of c.manualFlags) if (m.trim()) f.push({ kind: "manual", severity: m.trim().startsWith("!") ? "high" : "medium", text: m.trim().replace(/^!\s*/, "") });

  return f.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "high" ? -1 : 1));
}

export function healthOf(flags: Flag[]): Health {
  if (flags.some((x) => x.severity === "high")) return "at_risk";
  if (flags.length) return "watch";
  return "healthy";
}

export function money(n: number, currency = "USD", compact = false): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: compact ? 1 : 0,
      notation: compact ? "compact" : "standard",
    }).format(n);
  } catch {
    return `${currency} ${Math.round(n).toLocaleString()}`;
  }
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Days until a date, for sorting; far future when missing. */
export const daysUntil = (iso: string | null) => (iso ? Math.round((parse(iso) - parse(today())) / DAY) : 99999);

/** Every step in the portfolio, with the contract it belongs to. */
export function allSteps(all: Contract[]): Map<string, { step: Step; contract: Contract }> {
  const m = new Map<string, { step: Step; contract: Contract }>();
  for (const c of all) for (const st of c.steps) m.set(st.id, { step: st, contract: c });
  return m;
}

/** The unfinished steps this one is waiting for. */
export function waitingFor(st: Step, all: Contract[], index = allSteps(all)): { step: Step; contract: Contract }[] {
  return (st.dependsOn ?? []).map((id) => index.get(id)).filter((x): x is { step: Step; contract: Contract } => !!x && !x.step.done);
}
