// The short ranked question queue (top 5), plus every other question and an "add question" form.
// Ranking is done on the server: P = max(1, D) × impact × risk ÷ effort.

import { useState } from "react";
import type { FormEvent } from "react";

import { api } from "../api/client";
import { humanize, QUESTION_STATE_LABEL } from "../lib/labels";
import { answerText } from "../lib/review";
import { useSession } from "../state/SessionContext";
import { QUESTION_TYPES } from "../types";
import type { AnswerBody, Question, QuestionType, RequirementRecord } from "../types";
import { QuestionField } from "./QuestionField";
import { Button, Chip } from "./ui";

function useQuestionActions() {
  const { run } = useSession();
  return {
    answer: (q: Question, body: AnswerBody) =>
      run(body.not_decided ? `${q.id}: not decided yet` : `${q.id} answered`, (id) =>
        api.answer(id, q.id, body),
      ),
    defer: (q: Question) =>
      run(`${q.id} moved to later`, (id) => api.questionOp(id, { op: "defer", question_id: q.id })),
    remove: (q: Question) =>
      run(`${q.id} removed`, (id) => api.questionOp(id, { op: "remove", question_id: q.id })),
  };
}

function Why({ q }: { q: Question }) {
  return (
    <details className="text-xs text-stone-600">
      <summary className="cursor-pointer">Why this rank? (priority {q.priority ?? "–"})</summary>
      <p className="mt-1">
        Impact {q.impact}/5 × risk of guessing {q.risk}/5 × decisions depending on it{" "}
        {Math.max(1, q.dependents_count)} ÷ effort to answer {q.effort}/5. Impact, risk and effort
        are AI suggestions; the formula is fixed code.
      </p>
    </details>
  );
}

export function QuestionQueue({ onSelectItem }: { onSelectItem: (id: string) => void }) {
  const { session, queue, busy } = useSession();
  const actions = useQuestionActions();
  if (!session) return null;
  const others = session.questions.filter((q) => !queue.some((x) => x.id === q.id));

  return (
    <div className="space-y-6">
      {queue.length === 0 ? (
        <p className="rounded-lg bg-white p-4 text-sm shadow-sm ring-1 ring-stone-200">
          No open questions. Add one below if something still needs the client.
        </p>
      ) : (
        <ol className="space-y-3" aria-label="Questions to ask next, most important first">
          {queue.map((q, i) => (
            <li key={q.id} className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-stone-200">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-stone-600">
                <span className="font-semibold text-stone-900">#{i + 1}</span>
                <span className="font-mono">{q.id}</span>
                {q.state === "deferred" && <Chip tone="amber">Asked later</Chip>}
                {q.decision_area && <Chip>{humanize(q.decision_area)}</Chip>}
                {q.parent_question_id && (
                  <Chip tone="sky">Follow-up to {q.parent_question_id}</Chip>
                )}
                {q.linked_requirements.map((rid) => (
                  <button
                    key={rid}
                    type="button"
                    className="font-mono underline underline-offset-2"
                    onClick={() => onSelectItem(rid)}
                  >
                    {rid}
                  </button>
                ))}
              </div>
              <QuestionField
                key={`${q.id}-${q.state}`}
                question={q}
                busy={busy}
                onAnswer={(b) => actions.answer(q, b)}
                onDefer={q.state === "open" ? () => actions.defer(q) : undefined}
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <Why q={q} />
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => actions.remove(q)}>
                  Remove question
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}

      {others.length > 0 && (
        <details className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-stone-200">
          <summary className="cursor-pointer font-medium">
            All other questions ({others.length})
          </summary>
          <ul className="mt-3 divide-y divide-stone-200">
            {others.map((q) => (
              <OtherQuestion key={q.id} q={q} />
            ))}
          </ul>
        </details>
      )}

      <AddQuestion requirements={session.requirements} />
    </div>
  );
}

function OtherQuestion({ q }: { q: Question }) {
  const { busy } = useSession();
  const actions = useQuestionActions();
  const [changing, setChanging] = useState(false);
  return (
    <li className="py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs">{q.id}</span>
        <Chip tone={q.state === "hidden" ? "sky" : "stone"}>{QUESTION_STATE_LABEL[q.state]}</Chip>
        <span className={q.state === "removed" ? "line-through text-stone-500" : ""}>{q.text}</span>
      </div>
      {q.answer && (
        <p className="mt-1 text-stone-700">
          Answer: <strong>{answerText(q)}</strong>
        </p>
      )}
      {q.hidden_reason && <p className="mt-1 text-xs text-stone-600">{q.hidden_reason}</p>}
      {q.state === "answered" && (
        <div className="mt-2">
          <Button size="sm" onClick={() => setChanging(!changing)} aria-expanded={changing}>
            Change answer
          </Button>
          {changing && (
            <div className="mt-2 rounded-md bg-stone-50 p-3">
              <p className="mb-2 text-xs text-stone-600">
                Changing an answer flags items that depend on it for review. Nothing is deleted.
              </p>
              <QuestionField
                question={q}
                busy={busy}
                onAnswer={async (b) => {
                  if (await actions.answer(q, b)) setChanging(false);
                }}
              />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function AddQuestion({ requirements }: { requirements: RequirementRecord[] }) {
  const { run, busy } = useSession();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [type, setType] = useState<QuestionType>("text");
  const [options, setOptions] = useState("");
  const [link, setLink] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const opts = options
      .split("\n")
      .map((o) => o.trim())
      .filter(Boolean);
    const linked = requirements.find((r) => r.id === link);
    const ok = await run("Question added", (id) =>
      api.questionOp(id, {
        op: "add",
        question: {
          text: text.trim(),
          type,
          options: type === "multiple_choice" ? opts : [],
          linked_requirements: linked ? [linked.id] : [],
          decision_area: linked ? null : "functions_and_content",
        },
      }),
    );
    if (ok) {
      setText("");
      setOptions("");
      setLink("");
      setOpen(false);
    }
  };

  const field = "mt-1 w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm";
  if (!open) {
    return (
      <Button onClick={() => setOpen(true)} aria-expanded={false}>
        Add a question
      </Button>
    );
  }
  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-lg bg-white p-4 shadow-sm ring-1 ring-stone-200"
      aria-label="Add a question"
    >
      <label className="block text-sm font-medium">
        Question
        <input className={field} value={text} onChange={(e) => setText(e.target.value)} required />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Answer type
          <select
            className={field}
            value={type}
            onChange={(e) => setType(e.target.value as QuestionType)}
          >
            {QUESTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {humanize(t)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          About requirement (optional)
          <select className={field} value={link} onChange={(e) => setLink(e.target.value)}>
            <option value="">None</option>
            {requirements.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id}: {r.text.slice(0, 60)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {type === "multiple_choice" && (
        <label className="block text-sm font-medium">
          Options (one per line, at least two)
          <textarea
            className={field}
            rows={3}
            value={options}
            onChange={(e) => setOptions(e.target.value)}
          />
        </label>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={busy || !text.trim()}>
          Add question
        </Button>
        <Button onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}
