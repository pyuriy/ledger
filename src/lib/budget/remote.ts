import type { Goal, Transaction } from "./types";

export type LedgerFile = {
  transactions: Transaction[];
  goal: Goal;
};

let pending: LedgerFile | null = null;
let writing = false;

export async function fetchLedger(): Promise<LedgerFile | null | undefined> {
  try {
    const response = await fetch("/api/ledger", { headers: { Accept: "application/json" } });
    if (response.status === 404) return null;
    if (!response.ok) return undefined;
    const data = (await response.json()) as LedgerFile;
    if (!data || !Array.isArray(data.transactions) || !data.goal) return undefined;
    return data;
  } catch {
    return undefined;
  }
}

export function queueSave(data: LedgerFile) {
  pending = data;
  if (writing) return;
  writing = true;
  void (async () => {
    while (pending) {
      const next = pending;
      pending = null;
      try {
        await fetch("/api/ledger", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
      } catch {
        pending = pending ?? next;
        break;
      }
    }
    writing = false;
  })();
}
