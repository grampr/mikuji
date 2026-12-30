import type { D1Database, PagesFunction } from "@cloudflare/workers-types";
import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { FORTUNE_RANKS } from "../../src/app/fortunes";
import { position } from "../../src/lib/gauge";
import {
  ownPerfectQuery,
  perfectByIdQuery,
  proofCode,
  proofId,
  verifyProof,
  type PerfectRecord,
} from "../../src/lib/proof";
import { rankingQuery } from "../../src/lib/ranking";

type Env = { DB: D1Database; NHPORT_CLIENT_ID?: string };
type Player = { id: string; sub: string | null; name: string | null };
type Game = { start: number; offset: number; round: number; total: number };
const hosts = new Set([
  "https://mikuji.nhnh.jp",
  "https://nhnh-mikuji.pages.dev",
]);
const issuer = "https://auth.nehaverse.net";
const resource = issuer + "/oauth/userinfo";
const sid = "__Host-mikuji_sid";
const flow = "__Host-mikuji_flow";
const nonce = () => randomBytes(32).toString("base64url");
const hash = (v: string) => createHash("sha256").update(v).digest("base64url");
const cookie = (name: string, value: string, ttl: number) =>
  name +
  "=" +
  value +
  "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
  ttl;
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};
const json = (data: unknown, status = 200, setCookie?: string) =>
  Response.json(data, {
    status,
    headers: { ...headers, ...(setCookie ? { "Set-Cookie": setCookie } : {}) },
  });
function redirect(location: string, ...cookies: string[]) {
  const response = new Response(null, {
    status: 303,
    headers: { ...headers, Location: location },
  });
  for (const item of cookies) response.headers.append("Set-Cookie", item);
  return response;
}
async function signingKey(db: D1Database) {
  const key = await db
    .prepare("SELECT key FROM secrets WHERE id=1")
    .first<string>("key");
  if (!key) throw Error("Missing signing key");
  return key;
}
async function signer(db: D1Database) {
  const key = await signingKey(db);
  return (rank: string, score: string, seed: number) =>
    createHmac("sha256", key)
      .update(JSON.stringify([rank, score, String(seed)]))
      .digest("hex");
}

async function authenticate(
  url: URL,
  clientId: string,
  db: D1Database,
  browser: string,
  oldId: string,
) {
  const origin = url.origin;
  const callback = origin + "/api/auth/callback";
  const params = url.searchParams;
  const clear = cookie(flow, "", 0);
  let phase = "callback";
  const fail = (reason = phase) =>
    redirect(origin + "/?login=error&step=" + reason, clear);
  const code = params.get("code");
  if (!browser || params.get("iss") !== issuer || !code) return fail();
  const verifier = await db
    .prepare(
      "DELETE FROM oauth WHERE state=? AND browser=? AND expires>? RETURNING verifier",
    )
    .bind(params.get("state"), hash(browser), Date.now())
    .first<string>("verifier");
  if (!verifier) return fail("state");
  phase = "exchange";
  try {
    const res = await fetch(issuer + "/oauth/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        code,
        redirect_uri: callback,
        code_verifier: verifier,
        resource,
      }).toString(),
    });
    if (!res.ok) return fail("exchange-" + res.status);
    const { access_token } = await res.json();
    if (!access_token || typeof access_token !== "string") return fail();
    phase = "profile";
    const info = await fetch(resource, {
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
      headers: { Authorization: "Bearer " + access_token },
    });
    if (!info.ok) return fail("profile-" + info.status);
    const user = await info.json();
    if (
      user.client_id !== clientId ||
      typeof user.sub !== "string" ||
      !user.sub
    )
      return fail();
    phase = "session";
    const token = nonce();
    await db.batch([
      db.prepare("DELETE FROM sessions WHERE id=?").bind(oldId),
      db
        .prepare("INSERT INTO sessions VALUES(?,?,?,?)")
        .bind(
          hash(token),
          user.sub,
          user.name || "プレイヤー",
          Date.now() + 86400000,
        ),
    ]);
    return redirect(origin + "/", clear, cookie(sid, token, 86400));
  } catch {
    return fail();
  }
}

async function play(
  db: D1Database,
  player: Player | null,
  input: Record<string, unknown>,
  now: number,
) {
  if (
    Object.keys(input).length !== 1 ||
    (input.start !== true && typeof input.token !== "string")
  )
    return json({}, 400);
  const token = nonce(),
    offset = randomInt(200);
  if (input.start === true) {
    const session = nonce();
    const id = player?.sub ? player.id : hash(session);
    const statements = [
      db.prepare("DELETE FROM games WHERE expires<=?").bind(now),
      db.prepare("DELETE FROM sessions WHERE expires<=?").bind(now),
    ];
    if (player?.sub) {
      statements.push(
        db
          .prepare(
            "DELETE FROM games WHERE id IN (SELECT id FROM sessions WHERE sub=?)",
          )
          .bind(player.sub),
      );
    } else {
      statements.push(
        db
          .prepare("INSERT INTO sessions VALUES(?,NULL,NULL,?)")
          .bind(id, now + 600000),
      );
    }
    statements.push(
      db
        .prepare("INSERT OR REPLACE INTO games VALUES(?,?,?,?,0,0,?)")
        .bind(id, token, now, offset, now + 60000),
    );
    await db.batch(statements);
    return json(
      { token, offset, round: 0, delay: 0 },
      200,
      player?.sub ? undefined : cookie(sid, session, 600),
    );
  }
  if (!player || typeof input.token !== "string") return json({}, 409);
  const game = await db
    .prepare(
      "SELECT start,offset,round,total FROM games WHERE id=? AND token=? AND expires>?",
    )
    .bind(player.id, input.token, now)
    .first<Game>();
  if (!game) return json({}, 409);
  if (now - game.start < 90) return json({}, 425);
  const gauge = position(game.offset, game.round, now - game.start);
  const distance = Math.abs(gauge - 50);
  const score = distance < 2 ? 100 : 100 - distance * 2;
  const total = game.total + score;
  // Compare-and-swap the challenge so concurrent taps cannot advance twice.
  if (game.round < 3) {
    const updated = await db
      .prepare(
        "UPDATE games SET token=?,start=?,offset=?,round=round+1,total=?,expires=? WHERE id=? AND token=?",
      )
      .bind(
        token,
        now + 1000,
        offset,
        total,
        now + 61000,
        player.id,
        input.token,
      )
      .run();
    if (!updated.meta.changes) return json({}, 409);
    return json({
      score,
      gauge,
      round: game.round + 1,
      delay: 1000,
      offset,
      token,
    });
  }
  const average = (total / 4).toFixed(1);
  const rank = FORTUNE_RANKS.find((r) => Number(average) >= r.minScore)!.rank;
  const seed = randomInt(10000);
  const sign = await signer(db);
  const consume = db
    .prepare("DELETE FROM games WHERE id=? AND token=?")
    .bind(player.id, input.token);
  if (player.sub) {
    // Both the insert and consumption run inside one D1 transaction.
    const [inserted, deleted] = await db.batch([
      db
        .prepare(
          `INSERT INTO records(sub,played,rank,score,seed)
        SELECT s.sub,?,?,?,? FROM games g JOIN sessions s ON s.id=g.id
        WHERE g.id=? AND g.token=? AND g.round=3 AND s.expires>? AND s.sub=?
        AND NOT EXISTS(SELECT 1 FROM records WHERE sub=s.sub AND played>?)`,
        )
        .bind(
          now,
          rank,
          average,
          seed,
          player.id,
          input.token,
          now,
          player.sub,
          now - 3000,
        ),
      consume,
    ]);
    if (!deleted.meta.changes) return json({}, 409);
    if (!inserted.meta.changes) return json({}, 429);
  } else if (!(await consume.run()).meta.changes) return json({}, 409);
  return json({
    score,
    gauge,
    result: {
      rank,
      average,
      seed,
      sig: sign(rank, average, seed),
      saved: !!player.sub,
    },
  });
}

export async function onRequest({
  request,
  env,
}: Parameters<PagesFunction<Env>>[0]) {
  const now = Date.now();
  const url = new URL(request.url);
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  const origin = url.origin;
  const callback = origin + "/api/auth/callback";
  if (!local && !hosts.has(origin)) return json({}, 403);
  const route = request.method + " " + url.pathname;
  const db = env.DB;
  const read = (name: string) =>
    request.headers
      .get("cookie")
      ?.split(/;\s*/)
      .find((c) => c.startsWith(name + "="))
      ?.slice(name.length + 1) || "";
  const id = hash(read(sid));
  const clientId = env.NHPORT_CLIENT_ID;
  if (request.method === "POST" && request.headers.get("origin") !== url.origin)
    return json({}, 403);
  if (route === "POST /api/auth/logout") {
    await db.prepare("DELETE FROM sessions WHERE id=?").bind(id).run();
    return redirect(origin + "/", cookie(sid, "", 0), cookie(flow, "", 0));
  }
  if (route === "POST /api/auth/login") {
    if (!clientId) return redirect(origin + "/?login=error");
    const state = nonce(),
      verifier = nonce(),
      browser = nonce();
    await db.batch([
      db.prepare("DELETE FROM oauth WHERE expires<=?").bind(now),
      db
        .prepare("INSERT INTO oauth VALUES(?,?,?,?)")
        .bind(state, hash(browser), verifier, now + 600000),
    ]);
    const params = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: callback,
      scope: "profile",
      state,
      resource,
      code_challenge_method: "S256",
      code_challenge: hash(verifier),
    });
    return redirect(
      issuer + "/authorize?" + params,
      cookie(flow, browser, 600),
    );
  }
  if (route === "GET /api/auth/callback" && clientId)
    return authenticate(url, clientId, db, read(flow), id);
  const player = read(sid)
    ? await db
        .prepare("SELECT id,sub,name FROM sessions WHERE id=? AND expires>?")
        .bind(id, now)
        .first<Player>()
    : null;
  const sub = player?.sub ?? null;
  if (route === "GET /api/records") {
    if (!sub) return json({ name: null, records: [] });
    const { results } = await db
      .prepare(
        "SELECT played,rank,score,seed FROM records WHERE sub=? ORDER BY played DESC LIMIT 20",
      )
      .bind(sub)
      .all<{ played: number; rank: string; score: string; seed: number }>();
    const sign = await signer(db);
    const perfect = await db
      .prepare(ownPerfectQuery)
      .bind(sub)
      .first<PerfectRecord>();
    return json({
      name: player?.name,
      proof: perfect
        ? {
            code: proofCode(await signingKey(db), perfect),
            played: perfect.played,
          }
        : null,
      records: results.map((r) => ({
        ...r,
        sig: sign(r.rank, r.score, r.seed),
      })),
    });
  }
  if (route === "GET /api/proof") {
    const code = url.searchParams.get("code");
    const recordId = proofId(code);
    const record =
      recordId === null
        ? null
        : await db
            .prepare(perfectByIdQuery)
            .bind(recordId)
            .first<PerfectRecord & { name: string }>();
    if (!code || !record || !verifyProof(await signingKey(db), record, code))
      return json({ ok: false }, 400);
    return json({ ok: true, name: record.name, played: record.played });
  }
  if (route === "GET /api/ranking") {
    const today = Math.floor((now + 32400000) / 86400000) * 86400000 - 32400000;
    const { results } = await db
      .prepare(rankingQuery)
      .bind(
        url.searchParams.get("period") === "today" ? today : 0,
        today + 86400000,
        sub,
        sub,
      )
      .all();
    const rows = results.map((r) => ({
      name: r.name,
      place: r.place,
      score: Number(r.accuracy).toFixed(1),
      perfect: !!r.perfect,
      played: r.perfect ? r.played : null,
      mine: !!r.mine,
      rank: r.rank,
    }));
    const published = sub
      ? await db
          .prepare("SELECT name FROM ranking_names WHERE sub=?")
          .bind(sub)
          .first<string>("name")
      : null;
    return json({
      total: results[0]?.total ?? 0,
      leaders: rows.filter((r, i) => i < 20 || r.perfect),
      mine: rows.find((r) => r.mine) ?? null,
      loggedIn: !!sub,
      published,
    });
  }
  if (
    request.method !== "POST" ||
    request.headers.get("content-type") !== "application/json"
  )
    return json({}, 400);
  const input = await request.json<Record<string, unknown>>().catch(() => null);
  if (!input || typeof input !== "object") return json({}, 400);
  if (route === "POST /api/game") return play(db, player, input, now);
  if (route === "POST /api/ranking") {
    if (!sub || !player?.name) return json({}, 401);
    if (typeof input.publish !== "boolean" || Object.keys(input).length !== 1)
      return json({}, 400);
    if (input.publish)
      await db
        .prepare("INSERT OR REPLACE INTO ranking_names VALUES(?,?)")
        .bind(sub, player.name)
        .run();
    else
      await db.prepare("DELETE FROM ranking_names WHERE sub=?").bind(sub).run();
    return json({ ok: true });
  }
  if (route === "POST /api/sign") {
    const { rank, score, seed, sig } = input;
    const ok =
      typeof rank === "string" &&
      typeof score === "string" &&
      typeof seed === "number" &&
      Number.isSafeInteger(seed) &&
      typeof sig === "string" &&
      /^[a-f0-9]{64}$/.test(sig) &&
      timingSafeEqual(
        Buffer.from(sig),
        Buffer.from((await signer(db))(rank, score, seed)),
      );
    return json({ ok }, ok ? 200 : 400);
  }
  return json({}, 404);
}
