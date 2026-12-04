// What "Claude" answers in the demo. Built from the demo data so it always matches the screen.
// Nothing here calls any service.
import type { Extracted, ReminderItem, Reminders, Summary } from "../lib/claude";
import type { Snapshot } from "../lib/portfolio";
import type { Settings } from "../lib/types";
import { money } from "../lib/health";
import { formatDate } from "../lib/dates";

const DAY = 86_400_000;
function d(days: number): string {
  const x = new Date(Date.now() + days * DAY);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

/** The demo always "reads" the sample task order award (DEMO_DOCUMENT). */
export function demoExtract(): Extracted {
  return {
    kind: "task_order",
    number: "TO-05",
    title: "Shoreline monitoring network design",
    counterparty: "Department of Coastal Resilience",
    pricing: "FFP",
    parent_number: "DCR-IQC-24-0007",
    pop_start: d(14),
    pop_end: d(379),
    ceiling: 3_250_000,
    obligated: 1_000_000,
    stage: "signature",
    steps: [
      { kind: "sign", title: "Countersign and return the award", owner: "Hannah Brooks", due: d(6) },
      { kind: "meeting", title: "Hold the kickoff meeting with the client", owner: "", due: d(24) },
      { kind: "submit", title: "Submit the first monthly progress report", owner: "", due: d(44) },
      { kind: "submit", title: "Submit the draft monitoring network design report", owner: "", due: d(120) },
    ],
    payments: [{ label: "Milestone 1 (draft design report accepted)", amount: 650_000, due: d(150) }],
    subcontractors: [{ name: "GeoSurvey Partners", ceiling: 480_000 }],
    flags: [
      "Only 5 working days to countersign the award.",
      "Limitation of funds: notify the Contracting Officer at 75% of obligated funds ($750,000), well before the ceiling.",
      "Key personnel substitution needs 30 days' notice and Contracting Officer approval.",
    ],
    summary:
      "Task order TO-05 under the Coastal Resilience IQC, a firm-fixed-price order from the Department of Coastal Resilience for a shoreline monitoring network design. Ceiling $3.25M with $1M obligated at award, running about a year from two weeks from now. GeoSurvey Partners is named as a subcontractor up to $480,000.",
  };
}

const first = (name: string) => name.split(/\s+/)[0];

export function demoReminders(s: Settings, items: ReminderItem[]): Reminders {
  const today = d(0);
  const byPerson = new Map<string, ReminderItem[]>();
  for (const it of items) byPerson.set(it.person, [...(byPerson.get(it.person) ?? []), it]);
  const emails = [...byPerson.entries()].map(([person, list]) => {
    list.sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
    const overdue = list.filter((x) => x.due && x.due < today);
    const lines = list.map((x, i) => {
      const when = !x.due ? "no date set" : x.due < today ? `was due ${formatDate(x.due)}, now overdue` : `due ${formatDate(x.due)}`;
      return `${i + 1}. ${x.contract}: ${x.title} (${when})`;
    });
    const subject = overdue.length
      ? `Overdue: ${list.length === 1 ? list[0].title : `${list.length} contract steps need you`}`
      : `Reminder: ${list.length === 1 ? list[0].title : `${list.length} contract steps coming up`}`;
    const opener = overdue.length
      ? `A quick follow-up: ${overdue.length === 1 ? "one of these is" : "some of these are"} now past due, and the contracts depend on ${overdue.length === 1 ? "it" : "them"}.`
      : "A friendly reminder about the contract steps you own that are coming up:";
    const body = [
      `Hi ${first(person)},`,
      "",
      opener,
      "",
      ...lines,
      "",
      "Could you reply when it's done, or let me know if something is blocking you and I'll help clear it?",
      "",
      "Thanks,",
      [s.myName || "Contracts", s.myRole].filter(Boolean).join("\n"),
    ].join("\n");
    return { person, step_ids: list.map((x) => x.id), subject, body };
  });
  return { emails };
}

export function demoSummary(p: unknown): Summary {
  const snap = p as Snapshot;
  const t = snap.totals;
  const risky = snap.contracts.filter((c) => c.health === "at_risk");
  const concerns = risky.slice(0, 4).map((c) => `${c.number} ${c.title}: ${c.flags[0]?.text ?? "needs attention"}.`);
  const healthy = snap.contracts.filter((c) => c.health === "healthy");
  return {
    headline: `${t.at_risk} of ${t.contracts} contracts need attention this week, mostly late payments, an option deadline and stuck signatures; the rest are on track.`,
    highlights: [
      `${money(t.total_ceiling, "USD", true)} of prime ceiling across ${t.contracts} active records, ${t.healthy} of them healthy.`,
      `${healthy.slice(0, 2).map((c) => c.number).join(" and ") || "Several contracts"} are on schedule and within funding.`,
      "Task order TO-04 (early warning systems) is moving through negotiation on time.",
    ],
    concerns: concerns.length ? concerns : ["No contracts are at risk."],
    next_steps: [
      "Jordan: get the client to exercise TO-03 option year 1 this week; it needs 10 working days to process.",
      "Hannah: sign the cybersecurity task order award (TO-0003) today; its planned start has passed.",
      `Elena: chase ${money(t.receivables_past_due, "USD", true)} of past-due receivables, starting with INV-1171 on TO-02.`,
      "Hannah and Elena: approve the next funding increment on TO-0001 before spending runs further past obligated funds.",
      "Priya: submit the Transit IQC ceiling increase request before the client needs to place another order.",
    ],
  };
}
