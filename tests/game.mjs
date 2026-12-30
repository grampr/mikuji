// Run against a local instance. Uses a new guest cookie only.
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import test from "node:test";

const origin = process.env.TEST_ORIGIN || "http://localhost:3000";
const post = (body, cookie = "", path = "game") =>
  fetch(origin + "/api/" + path, {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
  });

test("four single-use rounds, guest isolation, signed results", async () => {
  assert.equal((await post({ score: 100 })).status, 400);
  const start = await post({ start: true });
  assert.equal(start.status, 200);
  const cookie = start.headers.get("set-cookie").split(";")[0];
  let current = await start.json();
  assert.equal((await post({ token: current.token })).status, 409);
  for (let i = 0; i < 4; i++) {
    const token = current.token;
    assert.equal(current.round, i);
    assert.equal((await post({ token, score: 100 }, cookie)).status, 400);
    await wait(current.delay + 180);
    const pair = await Promise.all([
      post({ token }, cookie),
      post({ token }, cookie),
    ]);
    assert.deepEqual(pair.map((r) => r.status).sort(), [200, 409]);
    current = await pair.find((r) => r.ok).json();
    assert.ok(current.score >= 0 && current.score <= 100);
    if (i < 3)
      assert.equal((await post({ token: current.token }, cookie)).status, 425);
  }
  const { rank, average: score, seed, sig, saved } = current.result;
  assert.equal(saved, false);
  assert.equal(
    (await post({ rank, score, seed, sig }, cookie, "sign")).status,
    200,
  );
  assert.equal(
    (await post({ rank, score, seed: seed + 1, sig }, cookie, "sign")).status,
    400,
  );
  assert.equal((await post({ rank, score, seed }, cookie, "sign")).status, 400);
  assert.deepEqual(
    await (
      await fetch(origin + "/api/records", { headers: { cookie } })
    ).json(),
    { name: null, records: [] },
  );
});
