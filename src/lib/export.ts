import { flagsFor, healthOf, utilization } from "./health";
import { normalizeData } from "./storage";
import { AppData, Contract, HEALTH_LABEL, KIND_LABEL, Settings, STAGE_LABEL } from "./types";

function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const cell = (v: string | number | null | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export function exportContractsCsv(all: Contract[], s: Settings) {
  const byId = new Map(all.map((c) => [c.id, c]));
  const header = ["Number", "Title", "Type", "Parent", "Counterparty", "Pricing", "Stage", "PoP start", "PoP end", "Ceiling", "Obligated", "Spent / ordered", "Utilization %", "Health", "Flags", "Owner"];
  const rows = all.map((c) => {
    const flags = flagsFor(c, all, s);
    return [
      c.number,
      c.title,
      KIND_LABEL[c.kind],
      c.parentId ? byId.get(c.parentId)?.number : "",
      c.counterparty,
      c.pricing,
      STAGE_LABEL[c.stage],
      c.popStart,
      c.popEnd,
      c.ceiling,
      c.obligated,
      c.kind === "iqc" ? Math.round(utilization(c, all) * c.ceiling) : c.spent,
      Math.round(utilization(c, all) * 100),
      HEALTH_LABEL[healthOf(flags)],
      flags.map((f) => f.text).join(" | "),
      c.owner,
    ]
      .map(cell)
      .join(",");
  });
  download("contracts.csv", [header.join(","), ...rows].join("\n"), "text/csv");
}

export function exportBackup(data: AppData) {
  download(`contract-fishbowl-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: "contract-fishbowl", version: 1, ...data }, null, 2), "application/json");
}

export async function readBackup(file: File): Promise<AppData> {
  const parsed = JSON.parse(await file.text()) as Partial<AppData> & { app?: string };
  if (!Array.isArray(parsed.contracts)) throw new Error("That file isn't a Contract Fishbowl backup.");
  return normalizeData(parsed);
}
