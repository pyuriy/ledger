import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, sep } from "node:path";

const port = Number(process.env.PORT || 80);
const root = process.env.STATIC_ROOT || "/app/dist";
const dataFile = process.env.DATA_FILE || "/data/ledger.json";

const types = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 2_000_000) {
        reject(new Error("too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function validate(payload) {
  if (!payload || typeof payload !== "object") return null;
  if (!Array.isArray(payload.transactions) || payload.transactions.length > 5000) return null;
  if (!payload.goal || typeof payload.goal !== "object") return null;

  const transactions = [];
  for (const tx of payload.transactions) {
    if (!tx || typeof tx !== "object") return null;
    if (typeof tx.id !== "string" || tx.id.length === 0 || tx.id.length > 80) return null;
    if (tx.kind !== "income" && tx.kind !== "expense") return null;
    if (!Number.isInteger(tx.amountCents) || tx.amountCents <= 0 || tx.amountCents > 999_999_999) return null;
    if (typeof tx.category !== "string" || tx.category.length > 40) return null;
    if (typeof tx.note !== "string" || tx.note.length > 80) return null;
    if (typeof tx.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) return null;
    if (!Number.isInteger(tx.createdAt)) return null;
    transactions.push({
      id: tx.id,
      kind: tx.kind,
      amountCents: tx.amountCents,
      category: tx.category,
      note: tx.note,
      date: tx.date,
      createdAt: tx.createdAt,
    });
  }

  const name = String(payload.goal.name ?? "").trim().slice(0, 40) || "Savings goal";
  const targetCents = Math.round(Number(payload.goal.targetCents));
  if (!Number.isInteger(targetCents) || targetCents <= 0 || targetCents > 999_999_999) return null;
  return { transactions, goal: { name, targetCents } };
}

function loadLedger() {
  if (!existsSync(dataFile)) return null;
  return validate(JSON.parse(readFileSync(dataFile, "utf8")));
}

function saveLedger(data) {
  mkdirSync(dirname(dataFile), { recursive: true });
  const tmp = `${dataFile}.tmp`;
  writeFileSync(tmp, JSON.stringify(data));
  renameSync(tmp, dataFile);
}

function filePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const relative = decoded.replace(/^\/+/, "");
  if (relative.includes("\0") || relative.split("/").includes("..")) return null;
  const full = join(root, relative);
  if (full !== root && !full.startsWith(root + sep)) return null;
  return full;
}

function serveFile(res, full, fallbackHtml) {
  let target = full;
  if (!existsSync(target) || !statSync(target).isFile()) {
    if (!fallbackHtml) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    target = join(root, "index.html");
  }
  const type = types[extname(target)] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": type, "Cache-Control": target.endsWith(".html") ? "no-cache" : "public, max-age=3600" });
  createReadStream(target).pipe(res);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");

  if (url.pathname === "/api/ledger") {
    try {
      if (req.method === "GET") {
        const data = loadLedger();
        if (!data) {
          sendJson(res, 404, { error: "empty" });
          return;
        }
        sendJson(res, 200, data);
        return;
      }
      if (req.method === "PUT") {
        const data = validate(JSON.parse(await readBody(req)));
        if (!data) {
          sendJson(res, 400, { error: "invalid" });
          return;
        }
        saveLedger(data);
        sendJson(res, 200, { ok: true });
        return;
      }
      res.writeHead(405, { Allow: "GET, PUT" });
      res.end();
      return;
    } catch {
      sendJson(res, 400, { error: "invalid" });
      return;
    }
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    res.end();
    return;
  }

  const full = filePath(url.pathname === "/" ? "/index.html" : url.pathname);
  if (!full) {
    res.writeHead(400);
    res.end();
    return;
  }
  const isAsset = url.pathname.startsWith("/assets/");
  serveFile(res, full, !isAsset);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Ledger listening on ${port}, data file ${dataFile}`);
});
