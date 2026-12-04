// The demo portfolio: Bluefin Partners, a fictional consulting firm. All names, numbers and
// organizations are invented. Dates are relative to today so the demo always looks current.
import type { AppData, Contract, Payment, Person, Settings, Step } from "../lib/types";

const DAY = 86_400_000;
function d(days: number): string {
  const x = new Date(Date.now() + days * DAY);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

export const DEMO_PEOPLE: Person[] = [
  { id: "p1", name: "Jordan Reyes", email: "jordan.reyes@bluefin.example", role: "Contracts manager" },
  { id: "p2", name: "Priya Nair", email: "priya.nair@bluefin.example", role: "Program director" },
  { id: "p3", name: "Sam Okoro", email: "sam.okoro@bluefin.example", role: "Legal counsel" },
  { id: "p4", name: "Elena Vasquez", email: "elena.vasquez@bluefin.example", role: "Finance lead" },
  { id: "p5", name: "Marcus Chen", email: "marcus.chen@bluefin.example", role: "Compliance officer" },
  { id: "p6", name: "Hannah Brooks", email: "hannah.brooks@bluefin.example", role: "COO, authorized signatory" },
  { id: "p7", name: "Tom Alvarez", email: "tom.alvarez@bluefin.example", role: "Project manager" },
];

export function demoSettings(): Partial<Settings> {
  return {
    apiKey: "demo", // not a real key: in the demo nothing is sent to Anthropic
    myName: "Jordan Reyes",
    myRole: "Contracts manager",
    orgName: "Bluefin Partners",
    people: DEMO_PEOPLE,
  };
}

let n = 0;
const step = (kind: Step["kind"], title: string, owner: string, due: number | null, done = false): Step => ({
  id: `s${++n}`,
  kind,
  title,
  owner,
  due: due == null ? null : d(due),
  done,
  doneAt: done ? d(due ?? 0) : null,
  lastRemindedAt: null,
});
/** Each step waits for the one before it. */
const chain = (steps: Step[]): Step[] => steps.map((x, i) => (i ? { ...x, dependsOn: [steps[i - 1].id] } : x));
const pay = (label: string, amount: number, due: number, paid: boolean, direction: Payment["direction"] = "receivable"): Payment => ({
  id: `pay${++n}`,
  label,
  amount,
  due: d(due),
  paid,
  paidOn: paid ? d(due + 3) : null,
  direction,
});

type Seed = Omit<Contract, "createdAt" | "updatedAt" | "steps" | "payments" | "manualFlags" | "notes" | "owner" | "obligated"> &
  Partial<Pick<Contract, "steps" | "payments" | "manualFlags" | "notes" | "owner" | "obligated">>;
const c = (x: Seed): Contract => ({
  owner: "Jordan Reyes",
  steps: [],
  payments: [],
  manualFlags: [],
  notes: "",
  obligated: x.ceiling,
  ...x,
  createdAt: new Date(Date.now() - 200 * DAY).toISOString(),
  updatedAt: new Date(Date.now() - 2 * DAY).toISOString(),
});

export function demoData(): AppData {
  n = 0;
  const contracts: Contract[] = [
    // ---- IQC 1: coastal resilience ----
    c({
      id: "iqc-coast", kind: "iqc", number: "DCR-IQC-24-0007", title: "Coastal Resilience Advisory Services",
      counterparty: "Department of Coastal Resilience", pricing: "Other", parentId: null, stage: "active",
      popStart: d(-640), popEnd: d(1185), ceiling: 48_000_000, obligated: 0, spent: 0,
      steps: [step("meeting", "Set annual IQC performance review with the contracting officer", "Priya Nair", 21)],
      notes: "Five-year ordering period. Task orders are competed among four holders; we hold four orders so far.",
    }),
    c({
      id: "to-flood", kind: "task_order", number: "TO-01", title: "Flood risk mapping, northern estuary",
      counterparty: "Department of Coastal Resilience", pricing: "CPFF", parentId: "iqc-coast", stage: "active",
      popStart: d(-420), popEnd: d(310), ceiling: 9_500_000, obligated: 7_000_000, spent: 5_400_000,
      steps: [step("submit", "Submit quarterly progress report", "Tom Alvarez", 9), step("submit", "Submit Q3 progress report", "Tom Alvarez", -82, true)],
      payments: [pay("INV-1184", 610_000, -40, true), pay("INV-1203", 585_000, 12, false)],
    }),
    c({
      id: "to-outreach", kind: "task_order", number: "TO-02", title: "Community outreach and engagement",
      counterparty: "Department of Coastal Resilience", pricing: "T&M", parentId: "iqc-coast", stage: "active",
      popStart: d(-300), popEnd: d(130), ceiling: 4_200_000, obligated: 3_100_000, spent: 2_750_000,
      steps: [step("meeting", "Set a meeting with the client's finance office about the unpaid invoice", "Elena Vasquez", -6)],
      payments: [pay("INV-1150", 240_000, -95, true), pay("INV-1171", 228_500, -47, false), pay("INV-1199", 231_000, 8, false)],
      notes: "Client changed finance systems in the summer; two invoices were returned for a new PO reference.",
    }),
    c({
      id: "to-wetland", kind: "task_order", number: "TO-03", title: "Wetland restoration design",
      counterparty: "Department of Coastal Resilience", pricing: "FFP", parentId: "iqc-coast", stage: "renewal",
      popStart: d(-355), popEnd: d(24), ceiling: 12_000_000, obligated: 9_800_000, spent: 8_900_000,
      steps: chain([
        step("review", "Review the option year 1 pricing", "Priya Nair", 2),
        step("renew", "Get option year 1 exercised by the client", "Jordan Reyes", 11),
        step("sign", "Sign the option modification once received", "Hannah Brooks", 20),
      ]),
      payments: [pay("Milestone 3", 1_800_000, -30, true), pay("Milestone 4", 1_500_000, 26, false)],
      notes: "Option year 1 is worth $3.4M. The client needs 10 working days to process an option exercise.",
    }),
    c({
      id: "to-warning", kind: "task_order", number: "TO-04", title: "Early warning systems feasibility study",
      counterparty: "Department of Coastal Resilience", pricing: "FFP", parentId: "iqc-coast", stage: "negotiation",
      popStart: d(30), popEnd: d(395), ceiling: 6_800_000, obligated: 0, spent: 0,
      steps: chain([
        step("review", "Review the client's comments on our technical approach", "Priya Nair", 4),
        step("meeting", "Set the negotiation call with the contracting officer", "Jordan Reyes", 7),
      ]),
    }),

    // ---- IQC 2: transit technology ----
    c({
      id: "iqc-transit", kind: "iqc", number: "MTA-IDIQ-23-114", title: "Transit Technology Support",
      counterparty: "Metro Transit Authority", pricing: "Other", parentId: null, stage: "active",
      popStart: d(-900), popEnd: d(560), ceiling: 25_000_000, obligated: 0, spent: 0,
      manualFlags: ["Ceiling increase request not yet submitted"],
      notes: "Nearly all of the ceiling is ordered. A ceiling increase is needed before the client can place more orders.",
    }),
    c({
      id: "to-fare", kind: "task_order", number: "TO-0001", title: "Fare system integration",
      counterparty: "Metro Transit Authority", pricing: "T&M", parentId: "iqc-transit", stage: "active",
      popStart: d(-500), popEnd: d(230), ceiling: 11_000_000, obligated: 9_000_000, spent: 9_150_000,
      steps: [step("approve", "Approve the funding request for the next increment", "Hannah Brooks", -19)],
      payments: [pay("INV-2207", 720_000, -12, false), pay("INV-2190", 690_000, -42, true)],
    }),
    c({
      id: "to-data", kind: "task_order", number: "TO-0002", title: "Ridership data analytics",
      counterparty: "Metro Transit Authority", pricing: "Labor hour", parentId: "iqc-transit", stage: "compliance_review",
      popStart: d(18), popEnd: d(748), ceiling: 7_500_000, obligated: 0, spent: 0,
      steps: chain([
        step("review", "Complete the data privacy and security compliance review", "Marcus Chen", 3),
        step("review", "Legal review of the data use terms", "Sam Okoro", 6),
      ]),
    }),
    c({
      id: "to-cyber", kind: "task_order", number: "TO-0003", title: "Cybersecurity assessment",
      counterparty: "Metro Transit Authority", pricing: "FFP", parentId: "iqc-transit", stage: "signature",
      popStart: d(-5), popEnd: d(360), ceiling: 4_900_000, obligated: 0, spent: 0,
      steps: [step("sign", "Sign the task order award", "Hannah Brooks", -3)],
    }),

    // ---- Standalone contracts ----
    c({
      id: "c-health", kind: "standalone", number: "HCPH-2025-031", title: "Public health program evaluation",
      counterparty: "Harbor City Public Health", pricing: "FFP", parentId: null, stage: "active",
      popStart: d(-200), popEnd: d(330), ceiling: 2_400_000, obligated: 2_400_000, spent: 820_000,
      steps: [step("submit", "Submit the baseline evaluation report", "Tom Alvarez", 15)],
      payments: [pay("Milestone 1", 480_000, -60, true), pay("Milestone 2", 480_000, 20, false)],
    }),
    c({
      id: "c-it", kind: "standalone", number: "RC-IT-22-09", title: "County IT modernization",
      counterparty: "Riverbend County", pricing: "T&M", parentId: null, stage: "closeout",
      popStart: d(-1100), popEnd: d(-25), ceiling: 3_100_000, obligated: 3_100_000, spent: 3_020_000,
      steps: [
        step("submit", "Submit the final invoice and release of claims", "Elena Vasquez", 10),
        step("submit", "Submit the final property inventory", "Tom Alvarez", -2),
      ],
      payments: [pay("Final invoice", 140_000, 30, false)],
    }),
    c({
      id: "c-training", kind: "standalone", number: "Pending", title: "Utility workforce training program",
      counterparty: "Greenfield Utilities", pricing: "FFP", parentId: null, stage: "drafting",
      popStart: d(75), popEnd: d(440), ceiling: 1_600_000, obligated: 0, spent: 0,
      steps: [step("review", "Draft the statement of work for internal review", "Priya Nair", 14)],
    }),
    c({
      id: "c-port", kind: "standalone", number: "PA-24-552", title: "Port logistics advisory",
      counterparty: "Eastport Port Authority", pricing: "Labor hour", parentId: null, stage: "active",
      popStart: d(-310), popEnd: d(40), ceiling: 1_250_000, obligated: 1_250_000, spent: 1_010_000,
      payments: [pay("INV-3021", 95_000, -10, true)],
      notes: "Client has said they want to extend, but nothing is in writing yet.",
    }),

    // ---- Subcontracts (we are the prime) ----
    c({
      id: "sub-geo", kind: "subcontract", number: "BFP-SUB-118", title: "Survey and LiDAR data collection",
      counterparty: "GeoSurvey Partners", pricing: "FFP", parentId: "to-flood", stage: "active",
      popStart: d(-400), popEnd: d(300), ceiling: 2_100_000, obligated: 1_600_000, spent: 1_150_000,
      payments: [pay("GSP-44", 180_000, -35, true, "payable"), pay("GSP-47", 175_000, 15, false, "payable")],
    }),
    c({
      id: "sub-voices", kind: "subcontract", number: "BFP-SUB-121", title: "Community media and translation",
      counterparty: "Voices Community Media", pricing: "T&M", parentId: "to-outreach", stage: "active",
      popStart: d(-290), popEnd: d(130), ceiling: 800_000, obligated: 650_000, spent: 470_000,
      payments: [pay("VCM-0912", 52_000, -21, false, "payable")],
      notes: "Payment held while we wait for the client to pay INV-1171; check the flow-down terms.",
    }),
    c({
      id: "sub-marsh", kind: "subcontract", number: "BFP-SUB-125", title: "Ecological field surveys",
      counterparty: "Marsh Ecology Lab", pricing: "FFP", parentId: "to-wetland", stage: "renewal",
      popStart: d(-350), popEnd: d(24), ceiling: 1_400_000, obligated: 1_400_000, spent: 1_190_000,
      steps: [step("renew", "Issue the subcontract modification for option year 1", "Jordan Reyes", 25)],
    }),
    c({
      id: "sub-farelogic", kind: "subcontract", number: "BFP-SUB-109", title: "Fare gateway software licences",
      counterparty: "FareLogic Systems", pricing: "FFP", parentId: "to-fare", stage: "active",
      popStart: d(-480), popEnd: d(230), ceiling: 3_600_000, obligated: 3_600_000, spent: 3_420_000,
    }),
    c({
      id: "sub-securegrid", kind: "subcontract", number: "BFP-SUB-130", title: "Penetration testing",
      counterparty: "SecureGrid Labs", pricing: "FFP", parentId: "to-cyber", stage: "negotiation",
      popStart: d(10), popEnd: d(330), ceiling: 1_100_000, obligated: 0, spent: 0,
      steps: [step("review", "Review the subcontractor's insurance certificates", "Marcus Chen", 5)],
    }),
    c({
      id: "sub-databridge", kind: "subcontract", number: "BFP-SUB-127", title: "Survey data processing",
      counterparty: "DataBridge Analytics", pricing: "T&M", parentId: "c-health", stage: "active",
      popStart: d(-180), popEnd: d(330), ceiling: 450_000, obligated: 300_000, spent: 140_000,
      payments: [pay("DBA-07", 28_000, -20, true, "payable")],
    }),
  ];
  // The subcontract's option can only be issued once the client has exercised the prime's option.
  const primeRenew = contracts.find((x) => x.id === "to-wetland")!.steps.find((x) => x.kind === "renew")!;
  const sub = contracts.find((x) => x.id === "sub-marsh")!;
  sub.steps = sub.steps.map((x) => (x.kind === "renew" ? { ...x, dependsOn: [primeRenew.id] } : x));
  return { contracts };
}

/** A pasted award document the demo's "Add from document" starts with. */
export const DEMO_DOCUMENT = `TASK ORDER AWARD
Task Order No.: TO-05
Under IQC No.: DCR-IQC-24-0007 (Coastal Resilience Advisory Services)
Issued by: Department of Coastal Resilience, Contracts Division
Contractor: Bluefin Partners

1. Title: Shoreline monitoring network design
2. Type: Firm-fixed-price
3. Period of performance: ${d(14)} through ${d(379)}
4. Total task order value (ceiling): $3,250,000. Amount obligated at award: $1,000,000.
5. Deliverables:
   a) Kickoff meeting within 10 calendar days of the start date (by ${d(24)}).
   b) Monitoring network design report, draft due ${d(120)}.
   c) Monthly progress reports, the first due ${d(44)}.
6. Payment schedule: Milestone 1, $650,000, on acceptance of the draft design report (expected ${d(150)}).
7. Key personnel: Project lead and senior coastal engineer. Substitution requires 30 days' written notice and Contracting Officer approval.
8. Subcontracting: GeoSurvey Partners, not to exceed $480,000.
9. Limitation of funds: the Contractor shall notify the Contracting Officer when 75% of obligated funds are expended.
10. The Contractor shall countersign and return this award within 5 working days (by ${d(6)}).`;
