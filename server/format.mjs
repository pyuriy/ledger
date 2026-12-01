export const MAX_ITEMS = 50_000;

function readGoal(goal) {
  let name;
  let target;
  if (Array.isArray(goal)) {
    name = goal[0];
    target = goal[1];
  } else if (goal && typeof goal === "object") {
    name = goal.name;
    target = goal.targetCents;
  } else {
    return null;
  }
  const label = String(name ?? "").trim().slice(0, 40) || "Savings goal";
  const targetCents = Math.round(Number(target));
  if (!Number.isInteger(targetCents) || targetCents <= 0 || targetCents > 999_999_999) return null;
  return { name: label, targetCents };
}

function readTx(raw, fallbackStamp) {
  let id;
  let kind;
  let amountCents;
  let category;
  let note;
  let date;
  let stamp;
  if (Array.isArray(raw)) {
    id = raw[0];
    kind = raw[1];
    amountCents = raw[2];
    category = raw[3];
    date = raw[4];
    note = raw[5] ?? "";
    stamp = fallbackStamp;
  } else if (raw && typeof raw === "object") {
    id = raw.id;
    kind = raw.kind;
    amountCents = raw.amountCents;
    category = raw.category;
    note = raw.note ?? "";
    date = raw.date;
    stamp = raw.createdAt;
  } else {
    return null;
  }
  if (kind === "i") kind = "income";
  if (kind === "e") kind = "expense";
  if (typeof id !== "string" || id.length === 0 || id.length > 80) return null;
  if (kind !== "income" && kind !== "expense") return null;
  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > 999_999_999) return null;
  if (typeof category !== "string" || category.length > 40) return null;
  if (typeof note !== "string" || note.length > 80) return null;
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (!Number.isInteger(stamp)) return null;
  return { id, kind, amountCents, category, note, date, createdAt: stamp };
}

export function fromAny(payload) {
  if (!payload || typeof payload !== "object") return null;
  const goal = readGoal(payload.goal);
  if (!goal) return null;
  const rows = payload.v === 1 ? payload.items : payload.transactions;
  if (!Array.isArray(rows) || rows.length > MAX_ITEMS) return null;
  const transactions = [];
  for (let i = 0; i < rows.length; i++) {
    const tx = readTx(rows[i], rows.length - i);
    if (!tx) return null;
    transactions.push(tx);
  }
  return { transactions, goal };
}

export function toFile(data) {
  const items = [...data.transactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .map((tx) => {
      const row = [tx.id, tx.kind === "income" ? "i" : "e", tx.amountCents, tx.category, tx.date];
      if (tx.note) row.push(tx.note);
      return row;
    });
  return { v: 1, goal: [data.goal.name, data.goal.targetCents], items };
}
