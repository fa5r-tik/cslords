"use client";
import { useState } from "react";
export default function LoginPage() {
  const [err, setErr] = useState("");
  async function submit() {
    const f = document.getElementById("lf") as HTMLFormElement;
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: (f.elements.namedItem("u") as HTMLInputElement).value, password: (f.elements.namedItem("p") as HTMLInputElement).value }) });
    if (r.ok) location.href = "/admin"; else setErr((await r.json()).error);
  }
  return (
    <form id="lf" onSubmit={(e) => { e.preventDefault(); void submit(); }} className="glass mx-auto mt-16 flex max-w-sm flex-col gap-3 p-6">
      <h1 className="text-xl font-bold">Admin</h1>
      <input name="u" placeholder="Username" autoComplete="username" className="rounded-lg bg-black/60 p-3" />
      <input name="p" type="password" placeholder="Password" autoComplete="current-password" className="rounded-lg bg-black/60 p-3" />
      {err && <p role="alert" className="text-sm text-neonred">{err}</p>}
      <button className="glass p-3">Sign in</button>
    </form>
  );
}
