// Every decision, newest first. Any decision can be undone (the server checks the order rules).

import { canUndo } from "../lib/review";
import { useSession } from "../state/SessionContext";
import { Button } from "./ui";

export function DecisionHistory() {
  const { session, undo, busy } = useSession();
  const decisions = session?.decisions ?? [];
  if (decisions.length === 0) {
    return (
      <p className="text-sm text-stone-600">
        No decisions yet. Every action you take is listed here.
      </p>
    );
  }
  const reverted = new Set(decisions.map((d) => d.reverts).filter(Boolean));
  return (
    <ol
      className="divide-y divide-stone-200 rounded-lg bg-white shadow-sm ring-1 ring-stone-200"
      reversed
    >
      {[...decisions].reverse().map((d) => (
        <li
          key={d.id}
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm"
        >
          <div>
            <span className="font-mono text-xs">{d.id}</span>{" "}
            <strong>{d.reverts ? `undo of ${d.reverts}` : d.action}</strong> on{" "}
            <span className="font-mono text-xs">{d.target_id}</span>
            {d.note && <span className="text-stone-600"> · {d.note}</span>}
            {reverted.has(d.id) && <span className="text-stone-500"> · undone</span>}
            <span className="block text-xs text-stone-500">
              {new Date(d.timestamp).toLocaleString()}
            </span>
          </div>
          {canUndo(d, decisions) && (
            <Button size="sm" disabled={busy} onClick={() => undo(d.id)}>
              Undo
            </Button>
          )}
        </li>
      ))}
    </ol>
  );
}
