// Paste one client request. The privacy warning is required (CLAUDE.md §3).

import { useState } from "react";
import type { FormEvent } from "react";

import { Button } from "../components/ui";
import { EXAMPLE_REQUEST } from "../lib/example";
import { useSession } from "../state/SessionContext";

export const MAX_CHARS = 5000;

export function InputPage() {
  const { analyze, busy } = useSession();
  const [text, setText] = useState("");
  const tooLong = text.length > MAX_CHARS;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() && !tooLong) void analyze(text);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">
          Turn a vague request into a brief you can trust
        </h1>
        <p className="text-stone-700">
          Paste one client request. BriefReady splits it into requirements, marks each one{" "}
          <strong>Confirmed</strong>, <strong>Unclear</strong> or <strong>Missing</strong> with the
          exact quote as evidence, and asks the few questions that matter most.
        </p>
      </div>

      <div
        role="note"
        className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-300"
      >
        <strong>Privacy:</strong> do not paste confidential or personal data. The request is sent to
        a free-tier AI service (Google Gemini, or Groq as a fallback), and free tiers may use inputs
        to improve their products. Use synthetic or anonymised requests.
      </div>

      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="request" className="block font-medium">
          Client request
        </label>
        <textarea
          id="request"
          className="h-64 w-full rounded-lg border border-stone-300 bg-white p-3 text-[15px] leading-6 shadow-sm"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Hi! We'd like a website for our bakery…"
          aria-describedby="request-count"
          aria-invalid={tooLong}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            id="request-count"
            className={`text-sm ${tooLong ? "font-semibold text-rose-800" : "text-stone-600"}`}
          >
            {text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
            {tooLong && " (too long: shorten the request)"}
          </p>
          <div className="flex gap-2">
            <Button onClick={() => setText(EXAMPLE_REQUEST)} disabled={busy}>
              Use the example request
            </Button>
            <Button type="submit" variant="primary" disabled={busy || !text.trim() || tooLong}>
              {busy ? "Analysing…" : "Analyse request"}
            </Button>
          </div>
        </div>
        <p role="status" aria-live="polite" className="text-sm text-stone-600">
          {busy
            ? "Analysing: the AI reads the request, then code checks every quote. This can take up to a minute."
            : ""}
        </p>
      </form>
    </div>
  );
}
