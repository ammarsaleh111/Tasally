"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function SetPasswordPage() {
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, token: window.location.hash.slice(1) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message ?? data.error ?? "Could not set your password.");
      window.history.replaceState(null, "", window.location.pathname);
      setDone(true);
      setMessage("Your email is verified and your password is ready.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not set your password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-sm px-5 py-16">
      <h1 className="mb-4 text-2xl font-bold">Set your Tasally password</h1>
      {!done && <form onSubmit={submit} className="grid gap-3">
        <label>
          New password
          <input name="password" type="password" autoComplete="new-password" minLength={8}
            maxLength={72} required className="block w-full rounded border bg-transparent p-2" />
        </label>
        <button disabled={busy} className="rounded bg-amber-400 p-2 font-bold text-black">Save password</button>
      </form>}
      {message && <p className="my-4" role="status">{message}</p>}
      <Link className="mt-4 inline-block underline" href="/login">Return to sign in</Link>
    </main>
  );
}
