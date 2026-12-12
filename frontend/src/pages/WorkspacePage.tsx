// Step 2: answer, one thing at a time, with the original request beside it. The guided flow holds
// everything needed (questions, comparisons, meanings, follow-ups and scenarios). The details
// (every item, scenarios list, build rules and history) sit in one collapsible area. Step 3 is the
// sticky "Submit & get my brief" bar, which opens the finished brief.

import { animate, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { BriefDialog } from "../components/BriefEditor";
import { DecisionHistory } from "../components/DecisionHistory";
import { GuidedFlow } from "../components/GuidedFlow";
import { ImpactFlags } from "../components/ImpactFlags";
import { OriginalRequestPanel } from "../components/OriginalRequestPanel";
import { QuestionQueue } from "../components/QuestionQueue";
import { RequirementTable } from "../components/RequirementTable";
import { ScenarioList } from "../components/ScenarioCard";
import { SemanticLockPanel } from "../components/SemanticLockPanel";
import { Tabs } from "../components/Tabs";
import { Button } from "../components/ui";
import { progress } from "../lib/flow";
import { STATUS_ICON } from "../lib/labels";
import { quick, rise, softSpring, stagger } from "../lib/motion";
import { GROUP_COPY } from "../lib/questions";
import { useSession } from "../state/SessionContext";
import type { Status } from "../types";

const STAT_STYLE: Record<Status, string> = {
  confirmed: "bg-emerald-50 text-emerald-950 ring-emerald-200",
  unclear: "bg-amber-50 text-amber-950 ring-amber-200",
  missing: "bg-rose-50 text-rose-950 ring-rose-200",
};
const TIPS_KEY = "briefready.tips_dismissed";

function Steps({ current }: { current: 2 | 3 }) {
  const steps = ["Paste", "Answer", "Get your brief"];
  return (
    <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="Progress">
      {steps.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              aria-current={active ? "step" : undefined}
              className={`relative inline-flex items-center gap-2 rounded-full px-3 py-1 font-semibold ${active ? "text-white" : done ? "bg-emerald-100 text-emerald-900" : "bg-slate-200 text-slate-700"}`}
            >
              {active && (
                <motion.span
                  layoutId="active-step"
                  className="absolute inset-0 rounded-full bg-violet-700"
                  transition={softSpring}
                />
              )}
              <span aria-hidden="true" className="relative">
                {done ? "✓" : n}
              </span>
              <span className="relative">{label}</span>
              {done && <span className="sr-only"> (done)</span>}
            </span>
            {n < steps.length && (
              <span aria-hidden="true" className="text-slate-400">
                →
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** A number that counts up when it first appears or changes. Plain text for reduced motion. */
function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const from = useRef(0);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (reduce) {
      node.textContent = String(value);
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.8,
      ease: "easeOut",
      onUpdate: (v) => {
        node.textContent = String(Math.round(v));
      },
    });
    from.current = value;
    return () => controls.stop();
  }, [value, reduce]);
  return <span ref={ref}>{value}</span>;
}

function Tips() {
  const [hidden, setHidden] = useState(() => localStorage.getItem(TIPS_KEY) === "1");
  const tips = [
    [
      "1",
      "Answer one question at a time",
      "Pick a choice, use the 💡 suggestion, or type your own.",
    ],
    [
      "2",
      "Not sure? Compare first",
      "🔮 Compare answers shows what each choice changes, before you pick.",
    ],
    [
      "3",
      "Too vague? It gets easier",
      "If an answer is not specific, you get a simpler follow-up.",
    ],
  ];
  return (
    <AnimatePresence initial={false}>
      {!hidden && (
        <motion.section
          aria-label="How this works"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0, transition: quick }}
          className="overflow-hidden"
        >
          <div className="relative rounded-2xl bg-gradient-to-r from-violet-700 to-fuchsia-600 p-4 text-white shadow-lg sm:p-5">
            <button
              type="button"
              onClick={() => {
                localStorage.setItem(TIPS_KEY, "1");
                setHidden(true);
              }}
              className="absolute top-2 right-2 rounded-full px-2 py-1 text-sm text-white/90 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
              aria-label="Hide these tips"
            >
              ✕
            </button>
            <motion.ol
              variants={stagger(0.08, 0.1)}
              initial="hidden"
              animate="show"
              className="grid gap-3 pr-6 sm:grid-cols-3"
            >
              {tips.map(([n, title, text]) => (
                <motion.li key={n} variants={rise} className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-full bg-white/20 font-black"
                  >
                    {n}
                  </span>
                  <span>
                    <span className="block font-bold">{title}</span>
                    <span className="block text-sm text-white/90">{text}</span>
                  </span>
                </motion.li>
              ))}
            </motion.ol>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

export function WorkspacePage() {
  const { session, reset } = useSession();
  const [tab, setTab] = useState("items");
  const [view, setView] = useState<"guided" | "list">("guided");
  const [selected, setSelected] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const submitRef = useRef<HTMLButtonElement>(null);
  const detailsId = useId();
  const closeBrief = useCallback(() => {
    setBriefOpen(false);
    submitRef.current?.focus();
  }, []);
  if (!session) return null;

  const reqs = session.requirements;
  const count = (s: Status) => reqs.filter((r) => r.status === s).length;
  const p = progress(session);
  const selectItem = (id: string) => {
    setSelected(id);
    setTab("items");
    setDetailsOpen(true);
  };

  return (
    <motion.div variants={stagger(0.06)} initial="hidden" animate="show" className="space-y-6">
      {session.used_saved_responses && (
        <motion.div
          variants={rise}
          role="note"
          className="rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-950 ring-1 ring-sky-200"
        >
          <strong>Demo mode:</strong> this analysis used responses recorded earlier for this exact
          request, not a live AI call.
        </motion.div>
      )}
      {session.notices.map((n) => (
        <motion.p
          variants={rise}
          key={n}
          role="note"
          className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-800 ring-1 ring-slate-200"
        >
          {n}
        </motion.p>
      ))}

      <motion.div variants={rise} className="flex flex-wrap items-center justify-between gap-3">
        <Steps current={briefOpen ? 3 : 2} />
        <Button variant="ghost" onClick={reset}>
          ↺ Start over
        </Button>
      </motion.div>

      <motion.div variants={rise}>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Here’s what we found</h1>
        <p className="mt-1 text-slate-600">
          {reqs.length} items in your request. Answer the questions below to fill the gaps.
        </p>
      </motion.div>

      <motion.ul
        variants={stagger(0.08)}
        className="grid grid-cols-3 gap-2 sm:gap-3"
        aria-label="Summary"
      >
        {(["confirmed", "unclear", "missing"] as const).map((s) => (
          <motion.li
            key={s}
            variants={rise}
            whileHover={{ y: -2 }}
            className={`rounded-2xl p-3 ring-1 sm:p-4 ${STAT_STYLE[s]}`}
          >
            <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase sm:text-sm">
              <span aria-hidden="true">{STATUS_ICON[s]}</span>
              {GROUP_COPY[s].title}
            </p>
            <p className="text-3xl font-black tabular-nums sm:text-4xl">
              <CountUp value={count(s)} />
            </p>
            <p className="hidden text-sm opacity-80 sm:block">{GROUP_COPY[s].description}</p>
          </motion.li>
        ))}
      </motion.ul>

      <motion.div variants={rise}>
        <Tips />
      </motion.div>

      <ImpactFlags
        requirements={reqs}
        conflicts={session.conflicts}
        onSelect={selectItem}
        onSelectQuestion={() => document.getElementById("questions-title")?.scrollIntoView()}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-8">
          <motion.section variants={rise} aria-labelledby="questions-title" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold tracking-widest text-violet-700 uppercase">
                  Step 2
                </p>
                <h2 id="questions-title" className="text-2xl font-extrabold tracking-tight">
                  Answer these questions
                </h2>
              </div>
              <div
                role="group"
                aria-label="How to show the questions"
                className="relative inline-flex rounded-full bg-slate-200 p-1 text-sm font-semibold"
              >
                {(
                  [
                    ["guided", "One at a time"],
                    ["list", "All questions"],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={`relative rounded-full px-3.5 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-violet-600 ${view === v ? "text-white" : "text-slate-700 hover:text-slate-950"}`}
                  >
                    {view === v && (
                      <motion.span
                        layoutId="view-pill"
                        className="absolute inset-0 rounded-full bg-slate-900"
                        transition={softSpring}
                      />
                    )}
                    <span className="relative">{label}</span>
                  </button>
                ))}
              </div>
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={view}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8, transition: quick }}
              >
                {view === "guided" ? (
                  <GuidedFlow onSelectItem={selectItem} onFinish={() => setBriefOpen(true)} />
                ) : (
                  <>
                    <p className="mb-4 text-sm text-slate-600">
                      Pick an answer, or press <strong>Use this</strong> to take the suggestion. Not
                      sure? Press <strong>Not sure yet</strong> and move on.
                    </p>
                    <QuestionQueue onSelectItem={selectItem} />
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </motion.section>

          <motion.section variants={rise} aria-labelledby={`${detailsId}-title`}>
            <h2 id={`${detailsId}-title`}>
              <button
                type="button"
                aria-expanded={detailsOpen}
                aria-controls={detailsId}
                onClick={() => setDetailsOpen(!detailsOpen)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white p-4 text-left text-lg font-extrabold shadow-sm ring-1 ring-slate-200 transition-shadow hover:bg-slate-50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-violet-600"
              >
                <span>
                  Review all items & extras
                  <span className="block text-sm font-normal text-slate-600">
                    Approve items, see every scenario, the build rules and your history. Optional.
                  </span>
                </span>
                <motion.span
                  aria-hidden="true"
                  animate={{ rotate: detailsOpen ? 180 : 0 }}
                  transition={quick}
                >
                  ▾
                </motion.span>
              </button>
            </h2>
            <div id={detailsId} hidden={!detailsOpen} className="pt-4">
              {detailsOpen && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                  <Tabs
                    label="Details"
                    active={tab}
                    onChange={setTab}
                    tabs={[
                      {
                        id: "items",
                        label: "All items",
                        badge: String(reqs.length),
                        content: (
                          <RequirementTable
                            requirements={reqs}
                            interpretations={session.interpretations}
                            selectedId={selected}
                            onSelect={setSelected}
                          />
                        ),
                      },
                      {
                        id: "scenarios",
                        label: "Scenarios",
                        badge: session.scenarios.length
                          ? String(session.scenarios.length)
                          : undefined,
                        content: <ScenarioList onSelectItem={selectItem} />,
                      },
                      {
                        id: "lock",
                        label: "Build rules",
                        content: <SemanticLockPanel lock={session.lock} />,
                      },
                      {
                        id: "history",
                        label: "History",
                        badge: String(session.decisions.length),
                        content: <DecisionHistory />,
                      },
                    ]}
                  />
                </motion.div>
              )}
            </div>
          </motion.section>
        </div>

        <motion.aside
          variants={rise}
          className="lg:sticky lg:top-4 lg:self-start"
          aria-label="Original request"
        >
          <OriginalRequestPanel
            original={session.original_text}
            requirements={reqs}
            selectedId={selected}
            onSelect={selectItem}
          />
        </motion.aside>
      </div>

      <motion.div
        initial={{ y: 80 }}
        animate={{ y: 0 }}
        transition={{ ...softSpring, delay: 0.3 }}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/90 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] backdrop-blur"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              {p.done} of {p.total} answered
              {p.done < p.total && (
                <span className="hidden font-normal text-slate-600 sm:inline">
                  {" "}
                  · open ones stay “To be confirmed”
                </span>
              )}
            </p>
            <div
              className="mt-1.5 h-2 max-w-md overflow-hidden rounded-full bg-slate-200"
              role="progressbar"
              aria-label="Questions answered"
              aria-valuemin={0}
              aria-valuemax={p.total}
              aria-valuenow={p.done}
            >
              <motion.div
                className="h-full rounded-full bg-violet-600"
                initial={false}
                animate={{ width: `${p.total ? (p.done / p.total) * 100 : 100}%` }}
                transition={softSpring}
              />
            </div>
          </div>
          <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
            <Button
              ref={submitRef}
              variant="primary"
              className="shrink-0 sm:px-5 sm:py-3 sm:text-base"
              onClick={() => setBriefOpen(true)}
            >
              <span>
                Submit<span className="hidden sm:inline"> &amp; get my brief</span> →
              </span>
            </Button>
          </motion.div>
        </div>
      </motion.div>

      <AnimatePresence>{briefOpen && <BriefDialog onClose={closeBrief} />}</AnimatePresence>
    </motion.div>
  );
}
