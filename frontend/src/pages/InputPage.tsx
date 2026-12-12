// Step 1: paste one client request. The privacy warning is required (CLAUDE.md §3).

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { Button, Card } from "../components/ui";
import { EXAMPLE_REQUEST } from "../lib/example";
import { rise, stagger } from "../lib/motion";
import { useSession } from "../state/SessionContext";

export const MAX_CHARS = 5000;

const STEPS = [
  { n: 1, title: "Paste", text: "One client email or message, as it is." },
  { n: 2, title: "Answer", text: "Simple questions, with a suggested answer for each." },
  { n: 3, title: "Get your brief", text: "Copy it, or download it as Markdown or PDF." },
];

const WORK = [
  "The AI reads the request and lists each requirement it finds.",
  "Code checks every quote against your exact text, and flags vague words.",
  "Questions are written for what is unclear or missing, most important first.",
];

/** Shown while the analysis runs. It says what happens, without pretending to track it. */
function Analysing() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className="overflow-hidden"
    >
      <div className="relative overflow-hidden rounded-2xl bg-violet-50 p-4 ring-1 ring-violet-200">
        <motion.div
          aria-hidden="true"
          className="absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/70 to-transparent"
          animate={{ x: ["0%", "400%"] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        />
        <p className="relative text-sm font-bold text-violet-950">
          Analysing your request… <span className="font-normal tabular-nums">{seconds}s</span>
        </p>
        <ul className="relative mt-2 space-y-1 text-sm text-violet-950">
          {WORK.map((w, i) => (
            <motion.li
              key={w}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 * i }}
              className="flex gap-2"
            >
              <motion.span
                aria-hidden="true"
                className="mt-1.5 size-2 shrink-0 rounded-full bg-violet-600"
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 1.2, repeat: Infinity, delay: 0.3 * i }}
              />
              {w}
            </motion.li>
          ))}
        </ul>
        <p className="relative mt-2 text-xs text-violet-800">
          Usually 10–40 seconds. On a free AI plan it can take up to a minute.
        </p>
      </div>
    </motion.div>
  );
}

export function InputPage() {
  const { analyze, busy } = useSession();
  const [text, setText] = useState("");
  const tooLong = text.length > MAX_CHARS;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() && !tooLong) void analyze(text);
  };

  return (
    <motion.div
      variants={stagger(0.08)}
      initial="hidden"
      animate="show"
      className="mx-auto max-w-4xl space-y-8"
    >
      <motion.div variants={rise} className="space-y-4 text-center">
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
      </motion.div>

      <motion.ol
        variants={stagger(0.08)}
        className="grid gap-3 sm:grid-cols-3"
        aria-label="How it works"
      >
        {STEPS.map((s) => (
          <motion.li
            key={s.n}
            variants={rise}
            whileHover={{ y: -3 }}
            className="flex items-start gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 transition-shadow hover:shadow-md"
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
          </motion.li>
        ))}
      </motion.ol>

      <motion.div variants={rise}>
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
              className="h-60 w-full rounded-2xl border-2 border-slate-200 bg-slate-50 p-4 text-[15px] leading-7 transition-[border-color,background-color,box-shadow] duration-200 focus:border-violet-500 focus:bg-white focus:shadow-[0_0_0_4px_rgba(139,92,246,0.15)] focus:outline-none"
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
            <div role="status" aria-live="polite">
              <AnimatePresence>{busy && <Analysing key="busy" />}</AnimatePresence>
            </div>
          </form>
        </Card>
      </motion.div>

      <motion.p
        variants={rise}
        id="privacy"
        className="mx-auto max-w-2xl rounded-2xl bg-amber-50 px-4 py-3 text-center text-sm text-amber-950 ring-1 ring-amber-200"
      >
        <strong>🔒 Privacy:</strong> don’t paste confidential or personal data. The request is sent
        to a free AI service (Google Gemini or Groq), which may use it to improve its products.
      </motion.p>
    </motion.div>
  );
}
