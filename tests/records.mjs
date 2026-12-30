import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import test from "node:test";
import { once } from "node:events";

test("isolated account history and logout", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "mikuji-test-"));
  const origin = "http://127.0.0.1:37821";
  const child = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "37821",
    ],
    {
      env: { ...process.env, APP_ORIGIN: origin, MIKUJI_DATA_DIR: dir },
      stdio: "inherit",
    },
  );
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill();
      await once(child, "exit");
    }
    rmSync(dir, { recursive: true, force: true });
  });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw Error("test server exited");
    if (
      await fetch(origin + "/api/records")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await wait(100);
  }
  const sql = new DatabaseSync(join(dir, "mikuji.sqlite"));
  const account = (sub) => {
    const key = randomUUID();
    sql
      .prepare("INSERT INTO sessions VALUES(?,?,?,?)")
      .run(
        createHash("sha256").update(key).digest("base64url"),
        sub,
        "test",
        Date.now() + 60000,
      );
    return "__Host-mikuji_sid=" + key;
  };
  const a = account("a"),
    b = account("b");
  sql.close();
  const api = (cookie, path, body) =>
    fetch(origin + "/api/" + path, {
      method: body ? "POST" : "GET",
      redirect: "manual",
      headers: { cookie, origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  let round = await (await api(a, "game", { start: true })).json();
  for (let i = 0; i < 4; i++) {
    await wait(round.delay + 200);
    const body = { token: round.token };
    assert.equal((await api(b, "game", body)).status, 409);
    const response = await api(a, "game", body);
    assert.equal(response.status, 200);
    round = await response.json();
    assert.equal((await api(a, "game", body)).status, 409);
  }
  assert.equal(round.result.saved, true);
  const history = async (cookie) =>
    (await (await api(cookie, "records")).json()).records;
  assert.deepEqual(await history(b), []);
  const records = await history(a);
  assert.equal(records.length, 1);
  assert.equal(records[0].sig, round.result.sig);
  const ranking = async (cookie, period = "all") =>
    (await api(cookie, "ranking?period=" + period)).json();
  const initial = await ranking(a);
  assert.equal(initial.total, 1);
  assert.equal(initial.mine.score, round.result.average);
  assert.match(initial.mine.name, /^参拝者 /);
  assert.equal((await api("", "ranking", { publish: true })).status, 401);
  assert.equal(
    (await api(a, "ranking", { publish: true, score: 100 })).status,
    400,
  );
  assert.equal((await api(a, "ranking", { publish: true })).status, 200);
  assert.equal((await ranking(b)).leaders[0].name, "test");
  assert.equal((await ranking(b)).mine, null);
  assert.equal((await api(a, "ranking", { publish: false })).status, 200);
  const data = new DatabaseSync(join(dir, "mikuji.sqlite"));
  const add = data.prepare(
    "INSERT INTO records(sub,played,rank,score,seed) VALUES(?,?,?,?,1)",
  );
  const now = Date.now();
  add.run("b", now - 86400000, "大吉", "100.0");
  add.run("b", now, "大凶", "9.0");
  add.run("b", now, "末凶", "10.0");
  add.run("c", now, "大吉", "100.0");
  for (let i = 0; i < 22; i++) add.run("p" + i, now, "大吉", "99.9");
  data.close();
  const all = await ranking(b);
  assert.equal(all.total, 25);
  assert.equal(all.leaders.length, 20);
  assert.equal(all.mine.place, 1);
  assert.equal(all.leaders[1].place, 1);
  assert.match((await ranking(a)).mine.name, /^参拝者 /);
  const today = await ranking(b, "today");
  assert.equal(today.mine.score, "10.0");
  assert.ok(today.mine.place > 20);
  assert.ok(!today.leaders.some((r) => r.mine));
  assert.equal((await ranking("")).mine, null);

  // 全弾必中の印と証明
  const perfect = all.leaders.filter((r) => r.perfect);
  assert.equal(perfect.length, 2);
  assert.equal(perfect[0].played, now - 86400000);
  assert.ok(all.leaders.every((r) => r.perfect === (r.score === "100.0")));
  assert.ok(all.leaders.every((r) => r.perfect || r.played === null));
  assert.ok(!today.mine.perfect);
  const profile = async (cookie) => (await api(cookie, "records")).json();
  assert.equal((await profile(a)).proof, null);
  assert.deepEqual(await profile(""), { name: null, records: [] });
  const { proof } = await profile(b);
  assert.equal(proof.played, now - 86400000);
  const check = async (code) => {
    const res = await api("", "proof?" + new URLSearchParams({ code }));
    return { status: res.status, ...(await res.json()) };
  };
  assert.deepEqual(await check(proof.code), {
    status: 200,
    ok: true,
    name: all.mine.name,
    played: proof.played,
  });
  const [recordId, mac] = proof.code.split("-");
  const flipped = (mac[0] === "0" ? "1" : "0") + mac.slice(1);
  for (const code of [
    "",
    recordId,
    recordId + "-" + flipped,
    Number(recordId) + 1 + "-" + mac,
    "1-" + mac,
    proof.code + "0",
    "0" + proof.code,
  ])
    assert.deepEqual(await check(code), { status: 400, ok: false });

  // 21人以上が達成しても全員がランキングに残る
  const more = new DatabaseSync(join(dir, "mikuji.sqlite"));
  const insert = more.prepare(
    "INSERT INTO records(sub,played,rank,score,seed) VALUES(?,?,'大吉','100.0',1)",
  );
  for (let i = 0; i < 25; i++) insert.run("q" + i, now + i);
  more.close();
  const crowded = await ranking(a);
  assert.equal(crowded.leaders.length, 27);
  assert.ok(crowded.leaders.every((r) => r.perfect && r.place === 1));
  assert.ok(crowded.mine.place > 27);
  assert.equal((await api(a, "auth/logout", {})).status, 303);
  assert.deepEqual(await history(a), []);
});
