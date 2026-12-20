"use client";
import Link from "next/link";
import { useState } from "react";

const KEYWORDS =
  /\b(int|void|char|bool|float|double|long|short|const|struct|class|public|private|return|if|else|for|while|do|switch|case|break|continue|new|delete|nullptr|NULL|true|false|using|namespace|std|include|def|import|from|async|await|function|let|var|export|SELECT|FROM|WHERE|INSERT|INTO|VALUES|CREATE|TABLE|ALTER|UPDATE|DELETE|JOIN|ORDER|BY|LIMIT)\b/g;

function highlightLine(line: string) {
  const parts: Array<{ text: string; kind: "kw" | "str" | "comment" | "num" | "plain" }> = [];
  const trimmed = line.trim();
  if (trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("--")) {
    return [{ text: line, kind: "comment" as const }];
  }

  let last = 0;
  const regex = /("[^"]*"|'[^']*')|\b(\d+)\b/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(line)) !== null) {
    if (m.index > last) {
      const seg = line.slice(last, m.index);
      splitKeywords(seg, parts);
    }
    if (m[1]) parts.push({ text: m[1], kind: "str" });
    else if (m[2]) parts.push({ text: m[2], kind: "num" });
    last = regex.lastIndex;
  }
  if (last < line.length) splitKeywords(line.slice(last), parts);
  return parts;
}

function splitKeywords(seg: string, out: Array<{ text: string; kind: "kw" | "str" | "comment" | "num" | "plain" }>) {
  let last = 0;
  KEYWORDS.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = KEYWORDS.exec(seg)) !== null) {
    if (m.index > last) out.push({ text: seg.slice(last, m.index), kind: "plain" });
    out.push({ text: m[0], kind: "kw" });
    last = KEYWORDS.lastIndex;
  }
  if (last < seg.length) out.push({ text: seg.slice(last), kind: "plain" });
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  }

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-white/10 bg-[#04060A]" dir="ltr">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] text-zinc-400">
        <span className="font-mono uppercase">{lang || "code"}</span>
        <button type="button" onClick={copy} className="rounded px-2 py-0.5 text-[11px] text-zinc-300 hover:bg-white/10">
          {copied ? "✓ Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed text-zinc-100">
        <code>
          {code.split("\n").map((line, i) => (
            <div key={i}>
              {highlightLine(line).map((tok, j) => {
                const cls =
                  tok.kind === "kw"
                    ? "text-[#3985FF] font-semibold"
                    : tok.kind === "str"
                      ? "text-emerald-400"
                      : tok.kind === "num"
                        ? "text-amber-300"
                        : tok.kind === "comment"
                          ? "text-zinc-500 italic"
                          : "";
                return (
                  <span key={j} className={cls}>
                    {tok.text}
                  </span>
                );
              })}
              {line === "" ? "\u00A0" : null}
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
}

function renderInline(text: string) {
  const tokens: React.ReactNode[] = [];
  const pattern = /(\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let idx = 0;

  while ((m = pattern.exec(text)) !== null) {
    if (m.index > last) tokens.push(text.slice(last, m.index));
    if (m[2] && m[3]) {
      const href = m[3].trim();
      const safe = href.startsWith("/") || href.startsWith("https://") || href.startsWith("http://");
      if (safe && href.startsWith("/") && !href.startsWith("/api/go/")) {
        tokens.push(
          <Link key={idx++} href={href} className="font-semibold text-[#3985FF] underline decoration-[#3985FF]/40 underline-offset-2 hover:text-white">
            {m[2]}
          </Link>
        );
      } else if (safe) {
        tokens.push(
          <a key={idx++} href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#3985FF] underline decoration-[#3985FF]/40 underline-offset-2 hover:text-white">
            {m[2]}
          </a>
        );
      } else {
        tokens.push(m[2]);
      }
    } else if (m[4]) {
      tokens.push(
        <strong key={idx++} className="font-bold text-white">
          {m[4]}
        </strong>
      );
    } else if (m[5]) {
      tokens.push(
        <code key={idx++} dir="ltr" className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[12px] text-emerald-300">
          {m[5]}
        </code>
      );
    }
    last = pattern.lastIndex;
  }

  if (last < text.length) tokens.push(text.slice(last));
  return tokens;
}

export default function MarkdownRenderer({ content }: { content: string }) {
  const blocks = content.split(/```(\w*)\n([\s\S]*?)```/g);
  const elements: React.ReactNode[] = [];

  for (let i = 0; i < blocks.length; i++) {
    if (i % 3 === 0) {
      const textBlock = blocks[i];
      if (!textBlock.trim()) continue;
      const lines = textBlock.split("\n");
      lines.forEach((line, li) => {
        const t = line.trim();
        if (!t) {
          elements.push(<div key={`${i}-${li}`} className="h-2" />);
        } else if (t.startsWith("### ")) {
          elements.push(
            <h4 key={`${i}-${li}`} className="mt-2 mb-1 text-sm font-bold text-white">
              {renderInline(t.slice(4))}
            </h4>
          );
        } else if (t.startsWith("## ") || t.startsWith("# ")) {
          elements.push(
            <h3 key={`${i}-${li}`} className="mt-2 mb-1 text-base font-bold text-white">
              {renderInline(t.replace(/^#+\s+/, ""))}
            </h3>
          );
        } else if (t.startsWith("- ") || t.startsWith("* ")) {
          elements.push(
            <div key={`${i}-${li}`} className="flex gap-2 ps-1 text-sm leading-relaxed">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1E6EFF]" />
              <div className="min-w-0 flex-1">{renderInline(t.slice(2))}</div>
            </div>
          );
        } else if (/^\d+\.\s/.test(t)) {
          const numMatch = t.match(/^(\d+\.)\s+(.*)$/);
          elements.push(
            <div key={`${i}-${li}`} className="flex gap-2 ps-1 text-sm leading-relaxed">
              <span className="shrink-0 font-semibold text-[#3985FF]">{numMatch?.[1]}</span>
              <div className="min-w-0 flex-1">{renderInline(numMatch?.[2] || t)}</div>
            </div>
          );
        } else {
          elements.push(
            <p key={`${i}-${li}`} className="text-sm leading-relaxed">
              {renderInline(line)}
            </p>
          );
        }
      });
    } else if (i % 3 === 1) {
      const lang = blocks[i] || "";
      const code = blocks[i + 1] || "";
      elements.push(<CodeBlock key={`code-${i}`} lang={lang} code={code.replace(/\n$/, "")} />);
      i++; // skip code body index
    }
  }

  return <div className="flex flex-col gap-0.5 break-words">{elements}</div>;
}
