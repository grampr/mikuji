import type { NextRequest } from "next/server";
import { ownPerfectQuery, proofCode, type PerfectRecord } from "@/lib/proof";
import { db, json, session, sign, signingKey } from "@/lib/store";

export function GET(req: NextRequest) {
  const player = session(req);
  if (!player?.sub) return json({ name: null, records: [] });
  const rows = db()
    .prepare(
      "SELECT played,rank,score,seed FROM records WHERE sub=? ORDER BY played DESC LIMIT 20",
    )
    .all(player.sub);
  const perfect = db().prepare(ownPerfectQuery).get(player.sub) as
    PerfectRecord | undefined;
  return json({
    name: player.name,
    proof: perfect
      ? { code: proofCode(signingKey(), perfect), played: perfect.played }
      : null,
    records: rows.map((row) => ({
      ...row,
      sig: sign(String(row.rank), String(row.score), Number(row.seed)),
    })),
  });
}
