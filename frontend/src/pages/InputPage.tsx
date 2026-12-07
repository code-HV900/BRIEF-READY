// Step 1: paste one client request. The privacy warning is required (CLAUDE.md §3).

import { useState } from "react";
import type { FormEvent } from "react";

import { Button, Card } from "../components/ui";
import { EXAMPLE_REQUEST } from "../lib/example";
import { useSession } from "../state/SessionContext";

export const MAX_CHARS = 5000;

const STEPS = [
  { n: 1, title: "Paste", text: "One client email or message, as it is." },
  { n: 2, title: "Answer", text: "Simple questions, with a suggested answer for each." },
  { n: 3, title: "Get your brief", text: "Copy it, or download it as Markdown or PDF." },
];

export function InputPage() {
  const { analyze, busy } = useSession();
  const [text, setText] = useState("");
  const tooLong = text.length > MAX_CHARS;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() && !tooLong) void analyze(text);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="space-y-4 text-center">
        <h1 className="text-4xl font-black tracking-tight text-balance text-slate-950 sm:text-5xl">
          Turn a vague request into a{" "}
          <span className="bg-gradient-to-r from-violet-700 to-fuchsia-600 bg-clip-text text-transparent">
            clear project brief
          </span>
        </h1>
        <p className="mx-auto max-w-2xl text-lg text-slate-600">
          BriefReady finds what is <strong className="text-emerald-800">confirmed</strong>, what is{" "}
          <strong className="text-amber-800">unclear</strong> and what is{" "}
          <strong className="text-rose-800">missing</strong>, then asks only the questions that
          matter.
        </p>
      </div>

      <ol className="grid gap-3 sm:grid-cols-3" aria-label="How it works">
        {STEPS.map((s) => (
          <li
            key={s.n}
            className="flex items-start gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200"
          >
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-violet-700 font-black text-white"
            >
              {s.n}
            </span>
            <span>
              <span className="block font-bold text-slate-900">{s.title}</span>
              <span className="block text-sm text-slate-600">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>

      <Card className="p-5 sm:p-7">
        <form onSubmit={submit} className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <label htmlFor="request" className="text-lg font-extrabold">
              Paste the client’s request
            </label>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setText(EXAMPLE_REQUEST)}
              disabled={busy}
            >
              ✨ Try the example
            </Button>
          </div>
          <textarea
            id="request"
            className="h-60 w-full rounded-2xl border-2 border-slate-200 bg-slate-50 p-4 text-[15px] leading-7 focus:border-violet-500 focus:bg-white focus:outline-none"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Hi! We'd like a website for our bakery…"
            aria-describedby="request-count privacy"
            aria-invalid={tooLong}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p
              id="request-count"
              className={`text-sm ${tooLong ? "font-semibold text-rose-800" : "text-slate-600"}`}
            >
              {text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
              {tooLong && " (too long: please shorten it)"}
            </p>
            <Button
              type="submit"
              size="lg"
              variant="primary"
              disabled={busy || !text.trim() || tooLong}
              aria-busy={busy}
            >
              {busy ? "Analysing…" : "Analyse request →"}
            </Button>
          </div>
          <p role="status" aria-live="polite" className="text-sm font-medium text-violet-800">
            {busy
              ? "Reading your request… the AI drafts the items, then code checks every quote. This can take up to a minute."
              : ""}
          </p>
        </form>
      </Card>

      <p
        id="privacy"
        className="mx-auto max-w-2xl rounded-2xl bg-amber-50 px-4 py-3 text-center text-sm text-amber-950 ring-1 ring-amber-200"
      >
        <strong>🔒 Privacy:</strong> don’t paste confidential or personal data. The request is sent
        to a free AI service (Google Gemini or Groq), which may use it to improve its products.
      </p>
    </div>
  );
}
