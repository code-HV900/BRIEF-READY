// What needs attention because of a decision: items flagged after an answer changed, and
// unresolved conflicts. Flags only: nothing was deleted.

import type { Conflict, RequirementRecord } from "../types";

interface Props {
  requirements: RequirementRecord[];
  conflicts: Conflict[];
  onSelect: (id: string) => void;
}

export function ImpactFlags({ requirements, conflicts, onSelect }: Props) {
  const flagged = requirements.filter((r) => r.flags.includes("impact_review"));
  const open = conflicts.filter((c) => !c.resolved);
  if (flagged.length === 0 && open.length === 0) return null;

  const link = (id: string) => (
    <button
      key={id}
      type="button"
      className="font-mono underline underline-offset-2"
      onClick={() => onSelect(id)}
    >
      {id}
    </button>
  );

  return (
    <section
      aria-labelledby="impact-title"
      className="rounded-lg bg-rose-50 p-4 text-sm ring-1 ring-rose-200"
    >
      <h2 id="impact-title" className="font-semibold text-rose-900">
        Needs attention
      </h2>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {open.map((c) => (
          <li key={c.id}>
            <strong>{c.id}</strong>: {c.description} Items:{" "}
            {c.item_ids.map((id, i) => (
              <span key={id}>
                {i > 0 && ", "}
                {link(id)}
              </span>
            ))}
            . Answer the linked question or reject one of them.
          </li>
        ))}
        {flagged.map((r) => (
          <li key={r.id}>
            {link(r.id)} depends on an answer that changed. Check it, then approve it again.
          </li>
        ))}
      </ul>
    </section>
  );
}
