import type { NextRequest } from "next/server";
import { db, json, session, sign } from "@/lib/store";

export function GET(req: NextRequest) {
  const player = session(req);
  if (!player?.sub) return json({ name: null, records: [] });
  const rows = db()
    .prepare(
      "SELECT played,rank,score,seed FROM records WHERE sub=? ORDER BY played DESC LIMIT 20",
    )
    .all(player.sub);
  return json({
    name: player.name,
    records: rows.map((row) => ({
      ...row,
      sig: sign(String(row.rank), String(row.score), Number(row.seed)),
    })),
  });
}
