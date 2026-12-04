// A compact, computed view of the whole portfolio: what the dashboard shows and what Claude is given.
import { flagsFor, healthOf, used, utilization } from "./health";
import { Contract, Flag, Health, KIND_LABEL, Settings, STAGE_LABEL } from "./types";

export interface ContractView {
  number: string;
  title: string;
  kind: string;
  counterparty: string;
  stage: string;
  parent: string | null;
  ceiling: number;
  used: number;
  utilization_pct: number;
  pop_end: string | null;
  health: Health;
  flags: Flag[];
  open_steps: { title: string; owner: string; due: string | null }[];
}
export interface Snapshot {
  totals: {
    contracts: number;
    total_ceiling: number;
    at_risk: number;
    watch: number;
    healthy: number;
    overdue_steps: number;
    receivables_past_due: number;
  };
  contracts: ContractView[];
}

export function snapshot(all: Contract[], s: Settings, today: string): Snapshot {
  const live = all.filter((c) => c.stage !== "closed");
  const views: ContractView[] = live.map((c) => {
    const flags = flagsFor(c, all, s);
    return {
      number: c.number,
      title: c.title,
      kind: KIND_LABEL[c.kind],
      counterparty: c.counterparty,
      stage: STAGE_LABEL[c.stage],
      parent: all.find((p) => p.id === c.parentId)?.number ?? null,
      ceiling: c.ceiling,
      used: used(c, all),
      utilization_pct: Math.round(utilization(c, all) * 100),
      pop_end: c.popEnd,
      health: healthOf(flags),
      flags,
      open_steps: c.steps.filter((x) => !x.done).map((x) => ({ title: x.title, owner: x.owner, due: x.due })),
    };
  });
  const count = (h: Health) => views.filter((v) => v.health === h).length;
  return {
    totals: {
      contracts: views.length,
      // IQC ceilings already include their task orders; count only top-level prime work.
      total_ceiling: live.filter((c) => c.kind !== "task_order" && c.kind !== "subcontract").reduce((n, c) => n + c.ceiling, 0),
      at_risk: count("at_risk"),
      watch: count("watch"),
      healthy: count("healthy"),
      overdue_steps: live.reduce((n, c) => n + c.steps.filter((x) => !x.done && x.due && x.due < today).length, 0),
      receivables_past_due: live.reduce(
        (n, c) => n + c.payments.filter((p) => !p.paid && p.direction === "receivable" && p.due < today).reduce((m, p) => m + p.amount, 0),
        0,
      ),
    },
    contracts: views,
  };
}
