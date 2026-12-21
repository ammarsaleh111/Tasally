import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { sql } from "drizzle-orm";
import { getCairoDateKey, getMillisecondsUntilCairoReset, shiftDateKey } from "../src/data/all-data/utils/date";

if (process.env.TASALLY_TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TASALLY_TEST_DATABASE_URL;
  after(async () => (await import("../src/db")).sql_client.end());
}

test("Cairo puzzle days roll over at midnight in winter and summer", () => {
  for (const [before, after, date] of [
    ["2026-12-31T21:59:59.999Z", "2026-12-31T22:00:00Z", "2027-01-01"],
    ["2027-06-30T20:59:59.999Z", "2027-06-30T21:00:00Z", "2027-07-01"],
  ]) {
    assert.equal(getCairoDateKey(new Date(after)), date);
    assert.equal(getCairoDateKey(new Date(before)), shiftDateKey(date, -1));
    assert.equal(getMillisecondsUntilCairoReset(new Date(before)), 1);
  }
});

test("ranked results derive number and trivia outcomes from answers", async () => {
  const { verifyEvidence } = await import("../src/server/rankedResults");
  assert.deepEqual(
    verifyEvidence("numbers", { numbers: [1, 2, 6], target: 12 }, [{ num1: 2, num2: 6, operator: "×" }]),
    { won: true, moves: 1, metadata: { exact: true, offset: 0, moves: 1 } },
  );
  assert.equal(verifyEvidence("numbers", { numbers: [1, 2, 6], target: 12 }, [{ num1: 6, num2: 6, operator: "+" }]), null);
  const questions = [{ answer: "Cairo" }, { answer: "Nile" }];
  assert.deepEqual(verifyEvidence("trivia", questions, ["cairo", "Nile"]), { won: true, moves: 2, metadata: { correct: 2, total: 2 } });
  assert.equal(verifyEvidence("trivia", questions, ["Cairo"]), null);
});

test("verification sets the first password and a reset invalidates other links", {
  skip: !process.env.TASALLY_TEST_DATABASE_URL,
}, async t => {
  const { db } = await import("../src/db");
  const { requestEmailLink, setPassword } = await import("../src/lib/emailAuth");
  const email = `${randomUUID()}@example.test`;
  const ip = randomUUID();
  Object.assign(process.env, { RESEND_API_KEY: "test", AUTH_EMAIL_FROM: "accounts@example.test", AUTH_EMAIL_ORIGIN: "https://example.test" });
  let link = "";
  const provider = t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init?: RequestInit) => {
    link = JSON.parse(String(init?.body)).text.match(/https:\/\/example.test\/set-password#[A-Za-z0-9_-]+/)[0];
    return Response.json({ id: "email-fixture" });
  });
  const request = (data: Record<string, string>) => new Request("https://example.test", {
    method: "POST", headers: { "X-Real-IP": ip }, body: JSON.stringify(data),
  });
  t.after(async () => {
    await db.execute(sql`DELETE FROM verification_tokens WHERE identifier IN (SELECT id::text FROM users WHERE email = ${email})`);
    await db.execute(sql`DELETE FROM users WHERE email = ${email}`);
  });
  assert.equal((await requestEmailLink(request({ email }), "register")).status, 200);
  let [user] = await db.execute(sql`SELECT email_verified, password_hash, auth_version FROM users WHERE email = ${email}`);
  assert.equal(user.email_verified, null);
  assert.equal(user.password_hash, null);
  const registerToken = new URL(link).hash.slice(1);
  assert.equal((await setPassword(request({ token: registerToken, password: "initial-password" }))).status, 200);
  assert.equal((await setPassword(request({ token: registerToken, password: "initial-password" }))).status, 400);

  assert.equal((await requestEmailLink(request({ email }), "reset")).status, 200);
  const reset = new URL(link).hash.slice(1);
  assert.equal((await setPassword(request({ token: reset, password: "replacement-password" }))).status, 200);
  [user] = await db.execute(sql`SELECT email_verified, password_hash, auth_version FROM users WHERE email = ${email}`);
  const bcrypt = await import("bcrypt");
  assert.ok(user.email_verified);
  assert.equal(user.auth_version, 2);
  assert.equal(await bcrypt.compare("replacement-password", String(user.password_hash)), true);
  assert.equal(provider.mock.callCount(), 2);
});

test("an online ranked round stores answers and can finish only once", {
  skip: !process.env.TASALLY_TEST_DATABASE_URL,
}, async t => {
  const { db } = await import("../src/db");
  const { startRound, finishRound, recordRankedAnswer } = await import("../src/server/rankedResults");
  const id = randomUUID();
  await db.execute(sql`INSERT INTO identities (id, display_name, display_name_norm) VALUES (${id}, ${id}, ${id})`);
  t.after(async () => {
    await db.execute(sql`DELETE FROM identities WHERE id = ${id}`);
  });

  const round = await startRound(id, { gameKey: "wordle", mode: "unlimited" });
  assert.ok(round);
  assert.equal(round.puzzle, undefined);
  const [stored] = await db.execute(sql`SELECT puzzle->>'answer' AS solution FROM ranked_rounds WHERE id = ${round.roundId}`);
  const answer = String(stored.solution);
  const move = { roundId: round.roundId, index: 0, answer };
  assert.equal((await recordRankedAnswer(id, move))?.won, true);
  assert.equal((await recordRankedAnswer(id, move))?.won, true);

  const finish = () => db.transaction(tx => finishRound(tx, id, "global", "wordle", round.roundId, null));
  const [first, second] = await Promise.all([finish(), finish()]);
  const results = [first, second].filter(result => result !== null);
  assert.equal(results.length, 1);
  assert.equal(results[0].won, true);
  assert.equal(results[0].moves, 1);
  assert.ok(results[0].timeMs >= 0);
});
