// One question as a form field. Every type also allows a custom answer and "Not decided yet".

import { useId, useState } from "react";
import type { FormEvent } from "react";

import type { AnswerBody, Question } from "../types";
import { Button } from "./ui";

interface Props {
  question: Question;
  busy: boolean;
  onAnswer: (body: AnswerBody) => void;
  onDefer?: () => void;
}

const OTHER = "__other__";

function initialChoice(q: Question): string {
  const a = q.answer;
  if (!a || a.not_decided || a.value === null) return "";
  if (a.custom) return OTHER;
  if (typeof a.value === "boolean") return a.value ? "yes" : "no";
  return String(a.value);
}

export function QuestionField({ question: q, busy, onAnswer, onDefer }: Props) {
  const id = useId();
  const [choice, setChoice] = useState(initialChoice(q));
  const [custom, setCustom] = useState(q.answer?.custom ? String(q.answer.value ?? "") : "");
  const usesChoices = q.type === "multiple_choice" || q.type === "yes_no";
  const choices =
    q.type === "yes_no"
      ? [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
        ]
      : q.options.map((o) => ({ value: o, label: o }));

  const body = (): AnswerBody | null => {
    if (choice === OTHER || (!usesChoices && q.type === "text")) {
      const text = (choice === OTHER ? custom : choice).trim();
      return text ? { value: text, custom: choice === OTHER } : null;
    }
    if (!choice) return null;
    if (q.type === "yes_no") return { value: choice === "yes" };
    if (q.type === "number") {
      const n = Number(choice);
      return Number.isFinite(n) ? { value: n } : null;
    }
    return { value: choice };
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b = body();
    if (b) onAnswer(b);
  };
  const ready = body() !== null;

  return (
    <form onSubmit={submit} className="space-y-2" aria-labelledby={`${id}-q`}>
      <p id={`${id}-q`} className="font-medium">
        {q.text}
      </p>
      {usesChoices ? (
        <fieldset className="space-y-1">
          <legend className="sr-only">{q.text}</legend>
          {[...choices, { value: OTHER, label: "Something else…" }].map((c) => (
            <label key={c.value} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name={`${id}-choice`}
                value={c.value}
                checked={choice === c.value}
                onChange={() => setChoice(c.value)}
              />
              {c.label}
            </label>
          ))}
          {choice === OTHER && (
            <label className="block text-sm">
              <span className="sr-only">Custom answer</span>
              <input
                className="mt-1 w-full rounded-md border border-stone-300 px-2 py-1.5"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder="Type the client's answer"
                autoFocus
              />
            </label>
          )}
        </fieldset>
      ) : (
        <label className="block text-sm">
          <span className="sr-only">Answer</span>
          {q.type === "text" ? (
            <textarea
              className="w-full rounded-md border border-stone-300 px-2 py-1.5"
              rows={2}
              value={choice}
              onChange={(e) => setChoice(e.target.value)}
              placeholder="The client's answer"
            />
          ) : (
            <input
              type={q.type === "number" ? "number" : "date"}
              className="rounded-md border border-stone-300 px-2 py-1.5"
              value={choice}
              onChange={(e) => setChoice(e.target.value)}
            />
          )}
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={busy || !ready}>
          Save answer
        </Button>
        <Button size="sm" disabled={busy} onClick={() => onAnswer({ not_decided: true })}>
          Not decided yet
        </Button>
        {onDefer && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={onDefer}>
            Ask later
          </Button>
        )}
      </div>
    </form>
  );
}
