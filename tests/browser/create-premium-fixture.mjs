import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import postgres from 'postgres';

const database = new URL(process.env.DATABASE_URL);
assert.ok(['127.0.0.1', 'localhost'].includes(database.hostname), 'Use the disposable PostgreSQL service');
const email = process.env.TASALLY_BROWSER_EMAIL;
const password = process.env.TASALLY_BROWSER_PASSWORD;
assert.ok(email?.endsWith('@example.test') && password?.length >= 8, 'Use a dedicated browser fixture');

const db = postgres(database.href);
try {
  const hash = await bcrypt.hash(password, 10);
  await db`
    INSERT INTO users (name, email, display_name, email_verified, password_hash, premium_until)
    VALUES ('Browser fixture', ${email}, 'Browser fixture', now(), ${hash}, now() + interval '1 day')
    ON CONFLICT (email) DO UPDATE SET
      email_verified = excluded.email_verified,
      password_hash = excluded.password_hash,
      premium_until = excluded.premium_until
  `;
} finally {
  await db.end();
}
