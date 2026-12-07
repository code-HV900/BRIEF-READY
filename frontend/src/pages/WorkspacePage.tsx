// Step 2: answer the questions, with the original request beside them. The details (every item,
// what-if scenarios, build rules and history) sit in one collapsible area. Step 3 is the sticky
// "Submit & get my brief" bar, which opens the finished brief.

import { useCallback, useId, useRef, useState } from "react";

import { BriefDialog } from "../components/BriefEditor";
import { DecisionHistory } from "../components/DecisionHistory";
import { ImpactFlags } from "../components/ImpactFlags";
import { OriginalRequestPanel } from "../components/OriginalRequestPanel";
import { QuestionQueue } from "../components/QuestionQueue";
import { RequirementTable } from "../components/RequirementTable";
import { ScenarioList } from "../components/ScenarioCard";
import { SemanticLockPanel } from "../components/SemanticLockPanel";
import { Tabs } from "../components/Tabs";
import { Button } from "../components/ui";
import { STATUS_ICON } from "../lib/labels";
import { GROUP_COPY } from "../lib/questions";
import { useSession } from "../state/SessionContext";
import type { Status } from "../types";

const STAT_STYLE: Record<Status, string> = {
  confirmed: "bg-emerald-50 text-emerald-950 ring-emerald-200",
  unclear: "bg-amber-50 text-amber-950 ring-amber-200",
  missing: "bg-rose-50 text-rose-950 ring-rose-200",
};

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
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 font-semibold ${active ? "bg-violet-700 text-white" : done ? "bg-emerald-100 text-emerald-900" : "bg-slate-200 text-slate-700"}`}
            >
              <span aria-hidden="true">{done ? "✓" : n}</span>
              {label}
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

export function WorkspacePage() {
  const { session, reset } = useSession();
  const [tab, setTab] = useState("items");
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
  const answered = session.questions.filter((q) => q.state === "answered").length;
  const open = session.questions.filter((q) => q.state === "open" || q.state === "deferred").length;
  const total = answered + open;
  const selectItem = (id: string) => {
    setSelected(id);
    setTab("items");
    setDetailsOpen(true);
  };

  return (
    <div className="space-y-6">
      {session.used_saved_responses && (
        <div
          role="note"
          className="rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-950 ring-1 ring-sky-200"
        >
          <strong>Demo mode:</strong> this analysis used responses recorded earlier for this exact
          request, not a live AI call.
        </div>
      )}
      {session.notices.map((n) => (
        <p
          key={n}
          role="note"
          className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-800 ring-1 ring-slate-200"
        >
          {n}
        </p>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Steps current={briefOpen ? 3 : 2} />
        <Button variant="ghost" onClick={reset}>
          ↺ Start over
        </Button>
      </div>

      <div>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Here’s what we found</h1>
        <p className="mt-1 text-slate-600">
          {reqs.length} items in your request. Answer the questions below to fill the gaps.
        </p>
      </div>

      <ul className="grid grid-cols-3 gap-2 sm:gap-3" aria-label="Summary">
        {(["confirmed", "unclear", "missing"] as const).map((s) => (
          <li key={s} className={`rounded-2xl p-3 ring-1 sm:p-4 ${STAT_STYLE[s]}`}>
            <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase sm:text-sm">
              <span aria-hidden="true">{STATUS_ICON[s]}</span>
              {GROUP_COPY[s].title}
            </p>
            <p className="text-3xl font-black sm:text-4xl">{count(s)}</p>
            <p className="hidden text-sm opacity-80 sm:block">{GROUP_COPY[s].description}</p>
          </li>
        ))}
      </ul>

      <ImpactFlags
        requirements={reqs}
        conflicts={session.conflicts}
        onSelect={selectItem}
        onSelectQuestion={() => document.getElementById("questions-title")?.scrollIntoView()}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-8">
          <section aria-labelledby="questions-title" className="space-y-4">
            <div>
              <p className="text-xs font-bold tracking-widest text-violet-700 uppercase">Step 2</p>
              <h2 id="questions-title" className="text-2xl font-extrabold tracking-tight">
                Answer these questions
              </h2>
              <p className="text-sm text-slate-600">
                Pick an answer, or press <strong>Use this</strong> to take the suggestion. Not sure?
                Press <strong>Not sure yet</strong> and move on.
              </p>
            </div>
            <QuestionQueue onSelectItem={selectItem} />
          </section>

          <section aria-labelledby={`${detailsId}-title`}>
            <h2 id={`${detailsId}-title`}>
              <button
                type="button"
                aria-expanded={detailsOpen}
                aria-controls={detailsId}
                onClick={() => setDetailsOpen(!detailsOpen)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white p-4 text-left text-lg font-extrabold shadow-sm ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-violet-600"
              >
                <span>
                  Review all items & extras
                  <span className="block text-sm font-normal text-slate-600">
                    Approve items, see what-if scenarios, build rules and your history. Optional.
                  </span>
                </span>
                <span aria-hidden="true" className={detailsOpen ? "rotate-180" : ""}>
                  ▾
                </span>
              </button>
            </h2>
            <div id={detailsId} hidden={!detailsOpen} className="pt-4">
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
                    label: "What-if scenarios",
                    badge: session.scenarios.length ? String(session.scenarios.length) : undefined,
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
            </div>
          </section>
        </div>

        <aside className="lg:sticky lg:top-4 lg:self-start" aria-label="Original request">
          <OriginalRequestPanel
            original={session.original_text}
            requirements={reqs}
            selectedId={selected}
            onSelect={selectItem}
          />
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              {answered} of {total} questions answered
              {open > 0 && (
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
              aria-valuemax={total}
              aria-valuenow={answered}
            >
              <div
                className="h-full rounded-full bg-violet-600 transition-all"
                style={{ width: `${total ? (answered / total) * 100 : 100}%` }}
              />
            </div>
          </div>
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
        </div>
      </div>

      {briefOpen && <BriefDialog onClose={closeBrief} />}
    </div>
  );
}
