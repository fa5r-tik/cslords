"use client";
import { useState } from "react";
type Opt = { subject: string; folder: string; label: string };
export default function BulkAdd({ options }: { options: Opt[] }) {
  const [i, setI] = useState(0);
  const [lines, setLines] = useState("");
  const [msg, setMsg] = useState("");
  async function go() {
    const o = options[i];
    const r = await fetch("/api/admin/files", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject: o.subject, folder: o.folder, lines }) });
    const d = await r.json();
    setMsg(r.ok ? `Added ${d.added.length}. Rejected ${d.rejected.length}.` : d.error);
    if (r.ok && !d.rejected.length) setLines("");
  }
  return (
    <div className="flex flex-col gap-3">
      <select value={i} onChange={(e) => setI(+e.target.value)} className="rounded-lg bg-black/60 p-3">{options.map((o, k) => <option key={k} value={k}>{o.label}</option>)}</select>
      <textarea value={lines} onChange={(e) => setLines(e.target.value)} rows={8} dir="ltr" placeholder="Lec5Cal2.pdf | https://drive.google.com/file/d/…/view" className="rounded-lg bg-black/60 p-3" />
      <button onClick={go} className="glass p-3">Add files</button>
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </div>
  );
}
