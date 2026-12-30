import { rankingQuery } from "@/lib/ranking";
import type { NextRequest } from "next/server";
import { db, json, origin, session } from "@/lib/store";

const day = 86400000;
const jst = 9 * 3600000;

export function GET(req: NextRequest) {
  const sub = session(req)?.sub ?? null;
  const today = Math.floor((Date.now() + jst) / day) * day - jst;
  const daily = req.nextUrl.searchParams.get("period") === "today";
  const sql = db();
  // Resolve personal bests first. Only the score determines a tie.
  const rows = sql
    .prepare(rankingQuery)
    .all(daily ? today : 0, today + day, sub, sub);
  const results = rows.map((row) => ({
    place: row.place,
    name: row.name,
    mine: !!row.mine,
    rank: row.rank,
    score: Number(row.accuracy).toFixed(1),
    perfect: !!row.perfect,
    played: row.perfect ? row.played : null,
  }));
  const published = sub
    ? sql.prepare("SELECT name FROM ranking_names WHERE sub=?").get(sub)
    : null;
  return json({
    total: rows[0]?.total ?? 0,
    leaders: results.filter((r, i) => i < 20 || r.perfect),
    mine: results.find((r) => r.mine) ?? null,
    loggedIn: !!sub,
    published: published?.name ?? null,
  });
}

export async function POST(req: NextRequest) {
  if (
    req.headers.get("origin") !== origin ||
    req.headers.get("content-type") !== "application/json"
  )
    return json({}, 403);
  const player = session(req);
  if (!player?.sub || !player.name) return json({}, 401);
  const input = await req.json().catch(() => null);
  if (typeof input?.publish !== "boolean" || Object.keys(input).length !== 1)
    return json({}, 400);
  if (input.publish)
    db()
      .prepare("INSERT OR REPLACE INTO ranking_names VALUES(?,?)")
      .run(player.sub, player.name);
  else db().prepare("DELETE FROM ranking_names WHERE sub=?").run(player.sub);
  return json({ ok: true });
}
