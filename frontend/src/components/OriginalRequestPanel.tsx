// The client's request exactly as pasted (immutable), with every validated quote highlighted.
// Selecting a highlight selects the matching requirement, and vice versa.

import { useMemo } from "react";

import { segments } from "../lib/highlight";
import { MARK_STYLE, STATUS_LABEL } from "../lib/labels";
import type { RequirementRecord } from "../types";

interface Props {
  original: string;
  requirements: RequirementRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function OriginalRequestPanel({ original, requirements, selectedId, onSelect }: Props) {
  const parts = useMemo(() => segments(original, requirements), [original, requirements]);

  return (
    <section
      aria-labelledby="original-title"
      className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200"
    >
      <h2 id="original-title" className="text-lg font-semibold">
        Original request
      </h2>
      <p className="mb-3 text-xs text-slate-600">
        Unchanged, exactly as pasted. Highlights are exact quotes checked by code. Select one to see
        its requirement.
      </p>
      <p className="whitespace-pre-wrap text-[15px] leading-7" data-testid="original-text">
        {parts.map((seg) => {
          const first = seg.itemIds[0];
          if (!seg.status || first === undefined) return <span key={seg.start}>{seg.text}</span>;
          const selected = selectedId !== null && seg.itemIds.includes(selectedId);
          const label = `${seg.itemIds.join(", ")}: ${STATUS_LABEL[seg.status]}`;
          return (
            <mark
              key={seg.start}
              className={`cursor-pointer rounded-sm underline decoration-2 underline-offset-4 ${MARK_STYLE[seg.status]} ${selected ? "outline-2 outline-offset-1 outline-violet-600" : ""}`}
              title={label}
            >
              <button
                type="button"
                className="cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-violet-600"
                onClick={() => onSelect(first)}
                aria-label={`${seg.text} (${label})`}
                aria-pressed={selected}
              >
                {seg.text}
              </button>
            </mark>
          );
        })}
      </p>
      <p className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600" aria-label="Highlight legend">
        <span>
          <mark className={`rounded-sm px-1 underline decoration-2 ${MARK_STYLE.confirmed}`}>
            Confirmed
          </mark>
        </span>
        <span>
          <mark className={`rounded-sm px-1 underline decoration-2 ${MARK_STYLE.unclear}`}>
            Unclear
          </mark>
        </span>
        <span>Missing items have no quote, so nothing is highlighted for them.</span>
      </p>
    </section>
  );
}
