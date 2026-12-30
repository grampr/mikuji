import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import {
  randomBytes,
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import type { NextRequest } from "next/server";

export const origin = process.env.APP_ORIGIN || "http://localhost:3000";
export const local = origin === "http://localhost:3000";
export const cookieOptions = {
  httpOnly: true,
  secure: !local,
  sameSite: "lax",
  path: "/",
} as const;
export const sid = local ? "mikuji_sid" : "__Host-mikuji_sid";
export const nonce = () => randomBytes(32).toString("base64url");
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("base64url");
export const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

let connection: DatabaseSync | undefined;
export function db() {
  if (connection) return connection;
  const dir = process.env.MIKUJI_DATA_DIR || ".data";
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const sql = new DatabaseSync(dir + "/mikuji.sqlite");
  sql.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS secrets (id INTEGER PRIMARY KEY, key TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS oauth (state TEXT PRIMARY KEY, browser TEXT, verifier TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, sub TEXT, name TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY, token TEXT, start INTEGER,
      offset INTEGER, round INTEGER, total REAL, expires INTEGER);
    CREATE TABLE IF NOT EXISTS records (id INTEGER PRIMARY KEY, sub TEXT NOT NULL,
      played INTEGER, rank TEXT, score TEXT, seed INTEGER);
    CREATE TABLE IF NOT EXISTS ranking_names (sub TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS daily_records ON records(played);
    CREATE INDEX IF NOT EXISTS history ON records(sub, played DESC);
  `);
  sql.prepare("INSERT OR IGNORE INTO secrets VALUES(1,?)").run(nonce());
  connection = sql;
  return sql;
}

export function session(req: NextRequest) {
  const id = digest(req.cookies.get(sid)?.value || "");
  return db()
    .prepare("SELECT id,sub,name FROM sessions WHERE id=? AND expires>?")
    .get(id, Date.now()) as
    { id: string; sub: string | null; name: string | null } | undefined;
}

export function signingKey() {
  return (
    process.env.SIGNING_SECRET ||
    String(db().prepare("SELECT key FROM secrets WHERE id=1").get()!.key)
  );
}

export function sign(rank: string, score: string, seed: string | number) {
  return createHmac("sha256", signingKey())
    .update(JSON.stringify([rank, score, String(seed)]))
    .digest("hex");
}
export function verifySig(
  rank: string,
  score: string,
  seed: string,
  sig: string | null,
) {
  return (
    !!sig &&
    /^[a-f0-9]{64}$/.test(sig) &&
    timingSafeEqual(Buffer.from(sig), Buffer.from(sign(rank, score, seed)))
  );
}
