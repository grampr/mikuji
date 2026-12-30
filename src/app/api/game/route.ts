import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { FORTUNE_RANKS } from "@/app/fortunes";
import { position } from "@/lib/gauge";
import {
  cookieOptions,
  db,
  digest,
  json,
  nonce,
  origin,
  session,
  sid,
  sign,
} from "@/lib/store";

export async function POST(req: NextRequest) {
  if (
    req.headers.get("origin") !== origin ||
    req.headers.get("content-type") !== "application/json"
  )
    return json({}, 403);
  const input = await req.json().catch(() => null);
  if (
    !input ||
    Object.keys(input).length !== 1 ||
    (input.start !== true && typeof input.token !== "string")
  )
    return json({}, 400);

  const sql = db();
  sql.exec("BEGIN IMMEDIATE");
  try {
    const now = Date.now();
    const player = session(req);
    const cookie = nonce();
    const id = player?.id || digest(cookie);
    const token = nonce(),
      offset = randomInt(200);
    if (input.start) {
      sql.prepare("DELETE FROM games WHERE expires<=?").run(now);
      sql.prepare("DELETE FROM sessions WHERE expires<=?").run(now);
      if (
        player?.sub &&
        sql
          .prepare("SELECT 1 FROM records WHERE sub=? AND played>?")
          .get(player.sub, now - 3000)
      )
        return json({}, 429);
      if (player?.sub) {
        // One active ranked game per account, even across multiple devices.
        sql
          .prepare(
            "DELETE FROM games WHERE id IN (SELECT id FROM sessions WHERE sub=?)",
          )
          .run(player.sub);
      } else {
        sql
          .prepare("INSERT OR REPLACE INTO sessions VALUES(?,NULL,NULL,?)")
          .run(id, now + 600000);
      }
      sql
        .prepare("INSERT OR REPLACE INTO games VALUES(?,?,?, ?,0,0,?)")
        .run(id, token, now, offset, now + 60000);
      const res = NextResponse.json({ token, offset, round: 0, delay: 0 });
      if (!player?.sub)
        res.cookies.set(sid, player ? req.cookies.get(sid)!.value : cookie, {
          ...cookieOptions,
          maxAge: 600,
        });
      sql.exec("COMMIT");
      return res;
    }
    // Consume each round once. Only server time and server-generated offsets affect scoring.
    const game = sql
      .prepare(
        "DELETE FROM games WHERE id=? AND token=? AND expires>? RETURNING *",
      )
      .get(id, input.token, now);
    if (!player || !game) return json({}, 409);
    const elapsed = now - Number(game.start);
    if (elapsed < 90) return json({}, 425);
    const round = Number(game.round);
    const gauge = position(Number(game.offset), round, elapsed);
    const distance = Math.abs(gauge - 50);
    const score = distance < 2 ? 100 : 100 - distance * 2;
    const total = Number(game.total) + score;
    if (round < 3) {
      sql
        .prepare("INSERT INTO games VALUES(?,?,?,?,?,?,?)")
        .run(id, token, now + 1000, offset, round + 1, total, now + 61000);
      sql.exec("COMMIT");
      return json({
        score,
        gauge,
        token,
        offset,
        round: round + 1,
        delay: 1000,
      });
    }
    const average = (total / 4).toFixed(1);
    const rank = FORTUNE_RANKS.find(
      (item) => Number(average) >= item.minScore,
    )!.rank;
    const seed = randomInt(10000);
    if (player.sub) {
      if (
        sql
          .prepare("SELECT 1 FROM records WHERE sub=? AND played>?")
          .get(player.sub, now - 3000)
      )
        return json({}, 429);
      sql
        .prepare(
          "INSERT INTO records(sub,played,rank,score,seed) VALUES(?,?,?,?,?)",
        )
        .run(player.sub, now, rank, average, seed);
    }
    const result = {
      rank,
      average,
      seed,
      sig: sign(rank, average, seed),
      saved: !!player.sub,
    };
    sql.exec("COMMIT");
    return json({ score, gauge, result });
  } finally {
    if (sql.isTransaction) sql.exec("ROLLBACK");
  }
}
