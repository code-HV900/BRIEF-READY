// Every item from the request, grouped as Confirmed / Unclear / Missing, with its evidence.
// One main action per item (Approve); the rest sits under "More". The server decides what each
// action does; the UI only explains the rules up front.

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { api } from "../api/client";
import { flagLabel, humanize, REVIEW_LABEL, SOURCE_LABEL } from "../lib/labels";
import { GROUP_COPY } from "../lib/questions";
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
import { Button, Card, Chip, MoreMenu, StatusBadge } from "./ui";

const ALERT_FLAGS = new Set(["conflict", "impact_review", "injection_suspect"]);
const ORDER: Status[] = ["confirmed", "unclear", "missing"];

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
  const { approveMany, busy } = useSession();
  const [open, setOpen] = useState<{ id: string; panel: "edit" | "meanings" } | null>(null);

  return (
    <div className="space-y-6">
      {ORDER.map((status) => {
        const items = requirements.filter((r) => r.status === status);
        if (items.length === 0) return null;
        const approvable = items.filter(
          (r) => approveBlocker(r) === null && r.review_state !== "rejected",
        );
        return (
          <section key={status} aria-labelledby={`items-${status}`} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 id={`items-${status}`} className="text-base font-extrabold">
                  {GROUP_COPY[status].title} ({items.length})
                </h3>
                <p className="text-xs text-slate-600">{GROUP_COPY[status].description}</p>
              </div>
              {status === "confirmed" && approvable.length > 0 && (
                <Button
                  size="sm"
                  variant="success"
                  disabled={busy}
                  onClick={() => approveMany(approvable.map((r) => r.id))}
                >
                  ✓ Approve all {approvable.length}
                </Button>
              )}
            </div>
            <Card>
              <ul className="divide-y divide-slate-200">
                {items.map((r) => (
                  <Item
                    key={r.id}
                    r={r}
                    selected={r.id === selectedId}
                    panel={open?.id === r.id ? open.panel : null}
                    interpretation={interpretations.find((i) => i.requirement_id === r.id)}
                    onSelect={() => onSelect(r.id)}
                    onPanel={(panel) =>
                      setOpen(
                        open?.id === r.id && open.panel === panel ? null : { id: r.id, panel },
                      )
                    }
                    onClosePanel={() => setOpen(null)}
                  />
                ))}
              </ul>
            </Card>
          </section>
        );
      })}
    </div>
  );
}

function Item({
  r,
  selected,
  panel,
  interpretation,
  onSelect,
  onPanel,
  onClosePanel,
}: {
  r: RequirementRecord;
  selected: boolean;
  panel: "edit" | "meanings" | null;
  interpretation: Interpretation | undefined;
  onSelect: () => void;
  onPanel: (panel: "edit" | "meanings") => void;
  onClosePanel: () => void;
}) {
  const { run, busy } = useSession();
  const ref = useRef<HTMLLIElement>(null);
  const blocker = approveBlocker(r);
  const rejected = r.review_state === "rejected";
  const approved = r.review_state === "approved";

  useEffect(() => {
    if (selected)
      ref.current?.scrollIntoView({
        block: "nearest",
        behavior: prefersMotion() ? "smooth" : "auto",
      });
  }, [selected]);

  const act = (action: "approve" | "reject" | "defer", label: string) =>
    run(`${r.id} ${label}`, (id) => api.decide(id, { action, target_id: r.id }));

  return (
    <li
      ref={ref}
      aria-current={selected ? "true" : undefined}
      className={`p-4 ${selected ? "bg-violet-50" : ""} ${rejected ? "text-slate-500" : ""}`}
    >
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={r.status} />
            <button
              type="button"
              onClick={onSelect}
              className="font-mono text-xs text-slate-500 underline-offset-2 hover:underline"
              aria-label={`Select ${r.id}`}
            >
              {r.id}
            </button>
            {(r.review_state !== "pending" || r.status === "confirmed") && (
              <Chip
                tone={
                  approved
                    ? "emerald"
                    : rejected
                      ? "rose"
                      : r.review_state === "pending"
                        ? "slate"
                        : "amber"
                }
              >
                {approved ? "✓ " : ""}
                {REVIEW_LABEL[r.review_state]}
              </Chip>
            )}
          </div>
          <p className={`font-semibold ${rejected ? "line-through" : "text-slate-900"}`}>
            {r.text}
          </p>
          <p className="text-sm">
            <span className={r.quote ? "text-slate-700 italic" : "text-slate-500"}>
              {evidenceText(r)}
            </span>
            <span className="text-xs text-slate-500"> · {SOURCE_LABEL[r.source_type]}</span>
          </p>
          {r.open_detail && <p className="text-xs text-slate-600">Open: {r.open_detail}</p>}
          <div className="flex flex-wrap gap-1">
            <Chip>{humanize(r.decision_area)}</Chip>
            {r.flags.map((f) => (
              <Chip key={f} tone={ALERT_FLAGS.has(f) ? "rose" : "amber"}>
                {flagLabel(f)}
              </Chip>
            ))}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1">
            {!approved && !blocker && (
              <Button
                size="sm"
                variant="success"
                disabled={busy}
                onClick={() => act("approve", "approved")}
              >
                Approve
              </Button>
            )}
            <MoreMenu
              label={`More actions for ${r.id}`}
              disabled={busy}
              items={[
                { label: "Edit", onSelect: () => onPanel("edit") },
                {
                  label: interpretation?.chosen_option_id
                    ? "Possible meanings ✓"
                    : "Possible meanings",
                  onSelect: () => onPanel("meanings"),
                  hidden: !(interpretation || canInterpret(r)),
                },
                {
                  label: "Decide later",
                  onSelect: () => act("defer", "set to decide later"),
                  hidden: r.review_state === "deferred",
                },
                {
                  label: "Not needed (reject)",
                  danger: true,
                  onSelect: () => act("reject", "rejected"),
                  hidden: rejected,
                },
              ]}
            />
          </div>
          {blocker && !approved && (
            <p className="max-w-52 text-right text-xs text-slate-500">{blocker}</p>
          )}
        </div>
      </div>
      {panel === "edit" && (
        <div className="mt-3 rounded-xl bg-slate-50 p-4">
          <EditForm r={r} onDone={onClosePanel} />
        </div>
      )}
      {panel === "meanings" && (
        <div className="mt-3 rounded-xl bg-slate-50 p-4">
          <InterpretationCards r={r} interpretation={interpretation} />
        </div>
      )}
    </li>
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

  const field = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm";
  return (
    <form onSubmit={submit} className="grid gap-3 md:grid-cols-2" aria-label={`Edit ${r.id}`}>
      <label className="text-sm font-semibold md:col-span-2">
        Requirement text
        <textarea
          className={field}
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <label className="text-sm font-semibold">
        Quote from the request
        <input className={field} value={quote} onChange={(e) => setQuote(e.target.value)} />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          Must appear in the original request. Code checks it. Leave empty to remove it.
        </span>
      </label>
      <label className="text-sm font-semibold">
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
      <label className="text-sm font-semibold md:col-span-2">
        What is still open (optional)
        <input className={field} value={detail} onChange={(e) => setDetail(e.target.value)} />
      </label>
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" variant="dark" disabled={busy}>
          Save edit
        </Button>
        <Button onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}
