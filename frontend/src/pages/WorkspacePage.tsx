// The review workspace: the original request beside the review, the ranked questions,
// the Semantic Lock, the brief, and the decision history.

import { useState } from "react";

import { BriefEditor } from "../components/BriefEditor";
import { DecisionHistory } from "../components/DecisionHistory";
import { ImpactFlags } from "../components/ImpactFlags";
import { OriginalRequestPanel } from "../components/OriginalRequestPanel";
import { QuestionQueue } from "../components/QuestionQueue";
import { RequirementTable } from "../components/RequirementTable";
import { ScenarioList } from "../components/ScenarioCard";
import { SemanticLockPanel } from "../components/SemanticLockPanel";
import { Tabs } from "../components/Tabs";
import { Button } from "../components/ui";
import { useSession } from "../state/SessionContext";

export function WorkspacePage() {
  const { session, blockers, queue, reset } = useSession();
  const [tab, setTab] = useState("questions");
  const [selected, setSelected] = useState<string | null>(null);
  if (!session) return null;

  const reqs = session.requirements;
  const count = (s: string) => reqs.filter((r) => r.status === s).length;
  const ready = blockers.length === 0;
  const selectItem = (id: string) => {
    setSelected(id);
    setTab("requirements");
  };

  return (
    <div className="space-y-5">
      {session.used_saved_responses && (
        <div
          role="note"
          className="rounded-lg bg-sky-50 p-3 text-sm text-sky-950 ring-1 ring-sky-300"
        >
          <strong>Saved responses:</strong> this analysis used responses recorded earlier for this
          exact request (offline demo mode), not a live AI call.
        </div>
      )}
      {session.notices.map((n) => (
        <p key={n} role="note" className="rounded-lg bg-stone-100 p-3 text-sm">
          {n}
        </p>
      ))}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Review</h1>
          <p className="text-sm text-stone-600">
            {reqs.length} items: {count("confirmed")} confirmed, {count("unclear")} unclear,{" "}
            {count("missing")} missing · model {session.model_used ?? "unknown"}
          </p>
        </div>
        <Button onClick={reset}>Start a new request</Button>
      </div>

      <section
        aria-labelledby="lock-status"
        className={`rounded-lg p-3 text-sm ring-1 ${ready ? "bg-emerald-50 ring-emerald-300" : "bg-white ring-stone-200"}`}
      >
        <h2 id="lock-status" className="font-semibold">
          {ready ? "✓ Ready: nothing blocks the brief" : "Before the brief can be locked"}
        </h2>
        {!ready && (
          <ul className="mt-1 list-disc pl-5 text-stone-700">
            {blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        )}
      </section>

      <ImpactFlags
        requirements={reqs}
        conflicts={session.conflicts}
        onSelect={selectItem}
        onSelectQuestion={() => setTab("questions")}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="lg:sticky lg:top-4 lg:self-start">
          <OriginalRequestPanel
            original={session.original_text}
            requirements={reqs}
            selectedId={selected}
            onSelect={selectItem}
          />
        </div>
        <Tabs
          label="Review sections"
          active={tab}
          onChange={setTab}
          tabs={[
            {
              id: "questions",
              label: "Questions",
              badge: String(queue.length),
              content: <QuestionQueue onSelectItem={selectItem} />,
            },
            {
              id: "requirements",
              label: "Requirements",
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
              badge: session.scenarios.length ? String(session.scenarios.length) : undefined,
              content: <ScenarioList onSelectItem={selectItem} />,
            },
            {
              id: "lock",
              label: "Semantic Lock",
              content: <SemanticLockPanel lock={session.lock} />,
            },
            { id: "brief", label: "Brief", content: <BriefEditor /> },
            {
              id: "history",
              label: "History",
              badge: String(session.decisions.length),
              content: <DecisionHistory />,
            },
          ]}
        />
      </div>
    </div>
  );
}
