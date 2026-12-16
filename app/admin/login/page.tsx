"use client";
import { useState } from "react";
import Logo from "@/components/Logo";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setLoading(true);
    setErr("");
    try {
      const r = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      if (r.ok) {
        location.href = "/admin";
        return;
      }
      const d = await r.json().catch(() => ({}));
      setErr(d.error || "Sign in failed.");
    } catch {
      setErr("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <form
        id="lf"
        onSubmit={submit}
        className="glass-panel w-full max-w-sm p-6 sm:p-8"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo className="mb-3 h-12 w-12" />
          <h1 className="text-xl font-bold text-white">CS Lords Admin</h1>
          <p className="mt-1 text-xs text-zinc-400">Sign in to manage content, staff, and analytics</p>
        </div>

        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-300">
            <span>Username</span>
            <input
              name="u"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              autoComplete="username"
              className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-300">
            <span>Password</span>
            <div className="relative">
              <input
                name="p"
                type={showPw ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete="current-password"
                className="w-full rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2.5 pr-10 text-sm text-white outline-none focus:border-[#1E6EFF]"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-2.5 flex items-center text-xs text-zinc-400 hover:text-white"
              >
                {showPw ? "🙈" : "👁️"}
              </button>
            </div>
          </label>

          {err && (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {err}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-1 rounded-xl bg-[#1E6EFF] py-2.5 text-sm font-semibold text-white transition hover:bg-[#3985FF] disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </div>
      </form>
    </div>
  );
}
