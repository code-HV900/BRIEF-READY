// Confirmed / Unclear / Missing table with evidence and review actions.
// The server decides what each action does; the UI only explains the rules up front.

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { api } from "../api/client";
import { flagLabel, humanize, REVIEW_LABEL, SOURCE_LABEL } from "../lib/labels";
import { approveBlocker, canInterpret, evidenceText } from "../lib/review";
import { useSession } from "../state/SessionContext";
import { CATEGORIES } from "../types";
import type {
  Category,
  Interpretation,
  RequirementChanges,
  RequirementRecord,
  Status,
} from "../types";
import { InterpretationCards } from "./InterpretationCards";
import { Button, Chip, StatusBadge } from "./ui";

type Filter = "all" | Status;

const ALERT_FLAGS = new Set(["conflict", "impact_review", "injection_suspect"]);

const prefersMotion = () => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

interface Props {
  requirements: RequirementRecord[];
  interpretations?: Interpretation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function RequirementTable({
  requirements,
  interpretations = [],
  selectedId,
  onSelect,
}: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const shown = requirements.filter((r) => filter === "all" || r.status === filter);
  const count = (s: Status) => requirements.filter((r) => r.status === s).length;

  return (
    <div className="space-y-3">
      <fieldset className="flex flex-wrap gap-2 text-sm">
        <legend className="sr-only">Filter by status</legend>
        {(["all", "confirmed", "unclear", "missing"] as const).map((f) => (
          <label
            key={f}
            className={`cursor-pointer rounded-full px-3 py-1 ring-1 ring-inset has-focus-visible:outline-2 has-focus-visible:outline-sky-600 ${filter === f ? "bg-stone-900 text-white ring-stone-900" : "bg-white ring-stone-300"}`}
          >
            <input
              type="radio"
              name="status-filter"
              className="sr-only"
              checked={filter === f}
              onChange={() => setFilter(f)}
            />
            {f === "all" ? `All (${requirements.length})` : `${humanize(f)} (${count(f)})`}
          </label>
        ))}
      </fieldset>

      <div className="overflow-x-auto rounded-lg bg-white shadow-sm ring-1 ring-stone-200">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            Requirements with status, evidence and review actions
          </caption>
          <thead className="bg-stone-100 text-xs uppercase tracking-wide text-stone-600">
            <tr>
              <th scope="col" className="px-3 py-2">
                ID
              </th>
              <th scope="col" className="px-3 py-2">
                Status
              </th>
              <th scope="col" className="px-3 py-2">
                Requirement
              </th>
              <th scope="col" className="px-3 py-2">
                Evidence
              </th>
              <th scope="col" className="px-3 py-2">
                Review
              </th>
              <th scope="col" className="px-3 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200">
            {shown.map((r) => (
              <Row
                key={r.id}
                r={r}
                selected={r.id === selectedId}
                editing={editing === r.id}
                reading={reading === r.id}
                interpretation={interpretations.find((i) => i.requirement_id === r.id)}
                onSelect={() => onSelect(r.id)}
                onEdit={() => setEditing(editing === r.id ? null : r.id)}
                onReading={() => setReading(reading === r.id ? null : r.id)}
                onDoneEditing={() => setEditing(null)}
              />
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-stone-500">
                  No items with this status.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Row({
  r,
  selected,
  editing,
  reading,
  interpretation,
  onSelect,
  onEdit,
  onReading,
  onDoneEditing,
}: {
  r: RequirementRecord;
  selected: boolean;
  editing: boolean;
  reading: boolean;
  interpretation: Interpretation | undefined;
  onSelect: () => void;
  onEdit: () => void;
  onReading: () => void;
  onDoneEditing: () => void;
}) {
  const { run, busy } = useSession();
  const ref = useRef<HTMLTableRowElement>(null);
  const blocker = approveBlocker(r);
  const rejected = r.review_state === "rejected";

  useEffect(() => {
    if (selected)
      ref.current?.scrollIntoView({
        block: "nearest",
        behavior: prefersMotion() ? "smooth" : "auto",
      });
  }, [selected]);

  const act = (action: "approve" | "reject" | "defer") =>
    run(`${r.id} ${action === "defer" ? "deferred" : `${action}d`}`, (id) =>
      api.decide(id, { action, target_id: r.id }),
    );

  return (
    <>
      <tr
        ref={ref}
        className={`align-top ${selected ? "bg-sky-50" : ""} ${rejected ? "text-stone-400" : ""}`}
        aria-selected={selected}
      >
        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">
          <button type="button" className="underline-offset-2 hover:underline" onClick={onSelect}>
            {r.id}
          </button>
        </td>
        <td className="px-3 py-2">
          <StatusBadge status={r.status} />
        </td>
        <td className="max-w-md px-3 py-2">
          <p className={rejected ? "line-through" : ""}>{r.text}</p>
          {r.open_detail && <p className="mt-1 text-xs text-stone-600">Open: {r.open_detail}</p>}
          <div className="mt-1 flex flex-wrap gap-1">
            <Chip>{humanize(r.decision_area)}</Chip>
            {r.flags.map((f) => (
              <Chip key={f} tone={ALERT_FLAGS.has(f) ? "rose" : "amber"}>
                {flagLabel(f)}
              </Chip>
            ))}
          </div>
        </td>
        <td className="max-w-xs px-3 py-2">
          <p className={r.quote ? "italic" : "text-stone-500"}>{evidenceText(r)}</p>
          <p className="mt-1 text-xs text-stone-500">{SOURCE_LABEL[r.source_type]}</p>
        </td>
        <td className="px-3 py-2 text-xs font-medium">{REVIEW_LABEL[r.review_state]}</td>
        <td className="px-3 py-2">
          <div className="flex flex-wrap justify-end gap-1">
            <Button
              size="sm"
              variant="primary"
              disabled={busy || blocker !== null}
              onClick={() => act("approve")}
              aria-describedby={blocker ? `${r.id}-why` : undefined}
            >
              Approve
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={busy || rejected}
              onClick={() => act("reject")}
            >
              Reject
            </Button>
            <Button
              size="sm"
              disabled={busy || r.review_state === "deferred"}
              onClick={() => act("defer")}
            >
              Defer
            </Button>
            <Button size="sm" disabled={busy} onClick={onEdit} aria-expanded={editing}>
              Edit
            </Button>
            {(interpretation || canInterpret(r)) && (
              <Button size="sm" onClick={onReading} aria-expanded={reading}>
                Meanings{interpretation?.chosen_option_id ? " ✓" : ""}
              </Button>
            )}
          </div>
          {blocker && r.review_state !== "approved" && (
            <p id={`${r.id}-why`} className="mt-1 text-right text-xs text-stone-500">
              {blocker}
            </p>
          )}
        </td>
      </tr>
      {editing && (
        <tr className="bg-stone-50">
          <td colSpan={6} className="px-3 py-3">
            <EditForm r={r} onDone={onDoneEditing} />
          </td>
        </tr>
      )}
      {reading && (
        <tr className="bg-stone-50">
          <td colSpan={6} className="px-3 py-3">
            <InterpretationCards r={r} interpretation={interpretation} />
          </td>
        </tr>
      )}
    </>
  );
}

function EditForm({ r, onDone }: { r: RequirementRecord; onDone: () => void }) {
  const { run, busy } = useSession();
  const [text, setText] = useState(r.text);
  const [quote, setQuote] = useState(r.quote ?? "");
  const [category, setCategory] = useState<Category>(r.category);
  const [detail, setDetail] = useState(r.open_detail ?? "");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const changes: RequirementChanges = {};
    if (text.trim() !== r.text) changes.text = text.trim();
    if (quote.trim() !== (r.quote ?? "")) changes.quote = quote.trim();
    if (category !== r.category) changes.category = category;
    if (detail.trim() !== (r.open_detail ?? "")) changes.open_detail = detail.trim();
    if (Object.keys(changes).length === 0) return onDone();
    const ok = await run(`${r.id} edited`, (id) =>
      api.decide(id, { action: "edit", target_id: r.id, changes }),
    );
    if (ok) onDone();
  };

  const field = "mt-1 w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm";
  return (
    <form onSubmit={submit} className="grid gap-3 md:grid-cols-2" aria-label={`Edit ${r.id}`}>
      <label className="text-sm font-medium md:col-span-2">
        Requirement text
        <textarea
          className={field}
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <label className="text-sm font-medium">
        Quote from the request
        <input className={field} value={quote} onChange={(e) => setQuote(e.target.value)} />
        <span className="mt-1 block text-xs font-normal text-stone-500">
          Must appear in the original request. It is checked by code; leave empty to remove it.
        </span>
      </label>
      <label className="text-sm font-medium">
        Category
        <select
          className={field}
          value={category}
          onChange={(e) => setCategory(e.target.value as Category)}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {humanize(c)}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium md:col-span-2">
        What is still open (optional)
        <input className={field} value={detail} onChange={(e) => setDetail(e.target.value)} />
      </label>
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" variant="primary" disabled={busy}>
          Save edit
        </Button>
        <Button onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}
