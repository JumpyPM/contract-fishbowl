import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { demoDelay, isDemo } from "./mode";
import { demoExtract, demoReminders, demoSummary } from "../demo/responses";
import { Contract, KIND_LABEL, Settings, STAGE_LABEL, STEP_LABEL } from "./types";

// ---------- Client ----------

export class ClaudeError extends Error {}

function client(settings: Settings): Anthropic {
  if (!settings.apiKey) throw new ClaudeError("Add your Anthropic API key in Settings first.");
  // The key is supplied by the person using the app and only ever sent to api.anthropic.com.
  return new Anthropic({ apiKey: settings.apiKey, dangerouslyAllowBrowser: true });
}

function describeError(err: unknown): string {
  if (err instanceof ClaudeError) return err.message;
  if (err instanceof Anthropic.AuthenticationError) return "The API key was rejected. Check it in Settings.";
  if (err instanceof Anthropic.PermissionDeniedError) return "This API key is not allowed to use that model.";
  if (err instanceof Anthropic.NotFoundError) return "Model not found. Check the model name in Settings.";
  if (err instanceof Anthropic.RateLimitError) return "Rate limited by the API. Wait a moment and try again.";
  if (err instanceof Anthropic.BadRequestError) return `The API rejected the request: ${err.message}`;
  if (err instanceof Anthropic.APIError) return `API error ${err.status ?? ""}: ${err.message}`;
  if (err instanceof Error) return err.message;
  return String(err);
}

async function runStructured<T extends z.ZodType>(
  settings: Settings,
  schema: T,
  system: string,
  user: string,
  onProgress?: (chars: number) => void,
): Promise<z.infer<T>> {
  try {
    const stream = client(settings).beta.messages.stream({
      model: settings.model,
      max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // if the model declines, the API retries on its default fallback model
      output_config: { effort: settings.effort, format: betaZodOutputFormat(schema) },
      system,
      messages: [{ role: "user", content: user }],
    });
    let chars = 0;
    stream.on("text", (delta) => {
      chars += delta.length;
      onProgress?.(chars);
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new ClaudeError("Claude declined to process this.");
    if (msg.stop_reason === "max_tokens")
      throw new ClaudeError("The response was cut off. Try a shorter document.");
    const parsed = (msg as { parsed_output?: unknown }).parsed_output;
    if (parsed == null) throw new ClaudeError("Claude's response could not be parsed. Please try again.");
    return parsed as z.infer<T>;
  } catch (err) {
    throw new ClaudeError(describeError(err));
  }
}


/** In the demo: wait a moment, reporting progress as if Claude were writing. */
async function simulate(onProgress?: (chars: number) => void, ms = 1600) {
  for (let i = 1; i <= 8; i++) {
    await demoDelay(ms / 8);
    onProgress?.(i * 380);
  }
}

const orgContext = (s: Settings) =>
  [s.orgName && `Organization: ${s.orgName}`, s.myName && `Contracts manager (the user): ${s.myName}${s.myRole ? `, ${s.myRole}` : ""}`]
    .filter(Boolean)
    .join("\n");

// ---------- 1. Read a contract or modification ----------

const StepKindEnum = z.enum(["review", "sign", "renew", "meeting", "submit", "pay", "approve", "other"]);
export const ExtractSchema = z.object({
  kind: z.enum(["iqc", "task_order", "standalone", "subcontract"]).describe("iqc = indefinite quantity umbrella contract; task_order = an order under an IQC; subcontract = we are the prime and this is a sub"),
  number: z.string().describe("Contract, task order or subcontract number; empty if none"),
  title: z.string().describe("Short descriptive title"),
  counterparty: z.string().describe("The client (for prime work) or the subcontractor (for a subcontract)"),
  pricing: z.enum(["FFP", "CPFF", "T&M", "Labor hour", "Cost reimbursement", "Other"]),
  parent_number: z.string().nullable().describe("For a task order, the IQC number; for a subcontract, the prime contract or task order number; else null"),
  pop_start: z.string().nullable().describe("YYYY-MM-DD"),
  pop_end: z.string().nullable().describe("YYYY-MM-DD; the current period, not including unexercised options"),
  ceiling: z.number().describe("Total ceiling / not-to-exceed value; 0 if not stated"),
  obligated: z.number().describe("Amount obligated or funded so far; 0 if not stated"),
  stage: z.enum(["drafting", "negotiation", "compliance_review", "signature", "active", "renewal", "closeout", "closed"]).describe("Best guess from the document: e.g. a signed award is active; a draft is negotiation"),
  steps: z
    .array(
      z.object({
        kind: StepKindEnum,
        title: z.string().describe("What has to be done, starting with a verb"),
        owner: z.string().describe("Person or role responsible if named; empty if not"),
        due: z.string().nullable().describe("YYYY-MM-DD"),
      }),
    )
    .describe("Dated obligations: deliverables, reports, option exercise deadlines, signatures, reviews"),
  payments: z
    .array(z.object({ label: z.string(), amount: z.number(), due: z.string().describe("YYYY-MM-DD") }))
    .describe("Scheduled payments or invoices with amounts and dates, if stated"),
  subcontractors: z.array(z.object({ name: z.string(), ceiling: z.number().describe("0 if not stated") })).describe("Subcontractors named, if any"),
  flags: z.array(z.string()).describe("Unusual or risky terms worth a contracts manager's attention, one line each"),
  summary: z.string().describe("2-3 sentences: what this is, who it's with, value and period"),
});
export type Extracted = z.infer<typeof ExtractSchema>;

const EXTRACT_SYSTEM = `You are an experienced contracts manager's assistant. You read a contract, task order, subcontract or modification and fill in a tracking record.
Rules:
- Only record what the document says. Never invent numbers, dates or names; use 0, null or empty strings when unknown.
- Resolve dates to YYYY-MM-DD. Amounts are plain numbers in the document's currency.
- Steps are dated obligations someone must act on: deliverables, reports, option or renewal deadlines, signatures, reviews, kickoff meetings.
- Flags are terms that deserve attention: short notice periods, unusual penalties, limitation of funds, missing signatures, key personnel restrictions.`;

export async function extractContract(settings: Settings, text: string, onProgress?: (n: number) => void): Promise<Extracted> {
  if (isDemo()) {
    await simulate(onProgress);
    return demoExtract();
  }
  const parts = [`Today's date: ${new Date().toISOString().slice(0, 10)}`, orgContext(settings), `<document>\n${text}\n</document>`].filter(Boolean);
  return runStructured(settings, ExtractSchema, EXTRACT_SYSTEM, parts.join("\n\n"), onProgress);
}

// ---------- 2. Reminder emails ----------

const RemindersSchema = z.object({
  emails: z.array(
    z.object({
      person: z.string().describe("Name exactly as given"),
      step_ids: z.array(z.string()),
      subject: z.string(),
      body: z.string().describe("Plain-text email"),
    }),
  ),
});
export type Reminders = z.infer<typeof RemindersSchema>;

const REMINDER_SYSTEM = `You draft short, polite reminder emails from a contracts manager to the people responsible for contract steps (review, sign, renew, set a meeting, submit, approve, pay).
- One email per person, covering all of their steps, most urgent first, each on a numbered line with the contract number, what is needed and the date.
- Firmer but still courteous for anything overdue; say what is at stake when the record shows it (e.g. the PoP ends, a payment is late).
- Ask them to reply when done or to say what is blocking them.
- Sign off as the contracts manager. Plain text, no markdown. Use only facts given; use step ids exactly as given.`;

export interface ReminderItem {
  id: string;
  person: string;
  kind: string;
  title: string;
  due: string | null;
  contract: string;
  context: string;
}

export async function draftReminders(settings: Settings, items: ReminderItem[], onProgress?: (n: number) => void): Promise<Reminders> {
  if (isDemo()) {
    await simulate(onProgress);
    return demoReminders(settings, items);
  }
  const parts = [
    `Today's date: ${new Date().toISOString().slice(0, 10)}`,
    orgContext(settings),
    `Sender: ${[settings.myName, settings.myRole, settings.orgName].filter(Boolean).join(", ") || "(not given)"}`,
    `Steps to remind about (JSON):\n${JSON.stringify(items, null, 2)}`,
  ].filter(Boolean);
  return runStructured(settings, RemindersSchema, REMINDER_SYSTEM, parts.join("\n\n"), onProgress);
}

export function stepContext(c: Contract): string {
  return `${KIND_LABEL[c.kind]} ${c.number} "${c.title}" with ${c.counterparty}; stage ${STAGE_LABEL[c.stage]}; PoP ends ${c.popEnd ?? "unknown"}`;
}
export const stepLabel = (k: keyof typeof STEP_LABEL) => STEP_LABEL[k];

// ---------- 3. Portfolio summary ----------

const SummarySchema = z.object({
  headline: z.string().describe("One sentence on the state of the portfolio"),
  highlights: z.array(z.string()).describe("2-4 positive or neutral points, with numbers"),
  concerns: z.array(z.string()).describe("The most important problems, most urgent first, each naming the contract"),
  next_steps: z.array(z.string()).describe("3-5 concrete actions for this week, each with who and when"),
});
export type Summary = z.infer<typeof SummarySchema>;

const SUMMARY_SYSTEM = `You brief a contracts manager on their whole portfolio: IQCs and their task orders, standalone contracts and subcontracts.
Use the computed figures and flags as given; do not recalculate. Be specific (contract numbers, amounts, dates) and brief. Plain text, no markdown.`;

export async function summarizePortfolio(settings: Settings, portfolio: unknown, onProgress?: (n: number) => void): Promise<Summary> {
  if (isDemo()) {
    await simulate(onProgress);
    return demoSummary(portfolio);
  }
  const parts = [`Today's date: ${new Date().toISOString().slice(0, 10)}`, orgContext(settings), `Portfolio (JSON):\n${JSON.stringify(portfolio, null, 2)}`].filter(Boolean);
  return runStructured(settings, SummarySchema, SUMMARY_SYSTEM, parts.join("\n\n"), onProgress);
}
