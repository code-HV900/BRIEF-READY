// The finished brief, opened by "Submit & get my brief": a readable preview, the editable
// Markdown, and Copy / Download .md / Download PDF. The PDF uses the browser's "Save as PDF" on a
// print-only copy of the preview. Edits stay in this tab; the server copy is regenerated after
// every review change.

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { api, ApiError } from "../api/client";
import { typoHints } from "../lib/brief";
import { MarkdownView } from "../lib/markdown";
import { approveBlocker } from "../lib/review";
import { useSession } from "../state/SessionContext";
import type { Brief } from "../types";
import { Tabs } from "./Tabs";
import { Button } from "./ui";

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function BriefDialog({ onClose }: { onClose: () => void }) {
  const { session, version, approveMany, busy } = useSession();
  const [brief, setBrief] = useState<Brief | null>(null);
  const [text, setText] = useState("");
  const [tab, setTab] = useState("preview");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const id = session?.session_id;

  useEffect(() => {
    heading.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  useEffect(() => {
    if (!id) return;
    let live = true;
    api
      .brief(id)
      .then((b) => {
        if (!live) return;
        setBrief(b);
        setText(b.markdown);
        setError(null);
      })
      .catch((e: unknown) => live && setError(e instanceof ApiError ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [id, version]);

  if (!session) return null;
  const approvable = session.requirements.filter(
    (r) => r.status === "confirmed" && r.review_state === "pending" && approveBlocker(r) === null,
  );
  const openQuestions = session.questions.filter(
    (q) => q.state === "open" || q.state === "deferred",
  ).length;
  const openConflicts = session.conflicts.filter((c) => !c.resolved).length;
  const edited = brief !== null && text !== brief.markdown;
  const typos = typoHints(brief?.data);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Brief copied to the clipboard.");
    } catch {
      setError("Copy failed. Open the Markdown tab, select the text and copy it.");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-950/60 p-2 backdrop-blur-sm sm:p-6"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="brief-title"
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98, transition: { duration: 0.15 } }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        className="w-full max-w-4xl rounded-3xl bg-white shadow-2xl"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 p-5 sm:p-6">
          <div>
            <p className="text-xs font-bold tracking-widest text-violet-700 uppercase">Step 3</p>
            <h2
              id="brief-title"
              ref={heading}
              tabIndex={-1}
              className="text-2xl font-extrabold tracking-tight focus:outline-none"
            >
              Your project brief
            </h2>
          </div>
          <Button variant="ghost" onClick={onClose} aria-label="Close the brief">
            ✕ Close
          </Button>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          {(approvable.length > 0 ||
            openQuestions > 0 ||
            openConflicts > 0 ||
            typos.length > 0) && (
            <div className="space-y-2 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200">
              {approvable.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p>
                    <strong>{approvable.length} items</strong> are confirmed by the request but not
                    signed off by you yet, so they are not in “Must implement”.
                  </p>
                  <Button
                    size="sm"
                    variant="success"
                    disabled={busy}
                    onClick={() => approveMany(approvable.map((r) => r.id))}
                  >
                    ✓ Approve all {approvable.length}
                  </Button>
                </div>
              )}
              {openConflicts > 0 && (
                <p>
                  <strong>
                    {openConflicts} {openConflicts === 1 ? "conflict needs" : "conflicts need"}
                  </strong>{" "}
                  a decision: an answer and the request disagree. Both are kept in the brief under
                  “Conflicts to resolve”. Settle {openConflicts === 1 ? "it" : "them"} under{" "}
                  <strong>Needs attention</strong> on the main page.
                </p>
              )}
              {openQuestions > 0 && (
                <p>
                  <strong>{openQuestions} questions</strong> are still open. They are listed as “To
                  be confirmed”, with the suggested answer shown as a suggestion, not a decision.
                </p>
              )}
              {typos.length > 0 && (
                <div>
                  <p>
                    <strong>Possible spelling mistakes</strong> in typed answers. The brief shows
                    answers exactly as typed, so fix them with <strong>Change</strong> under “Your
                    answers”:
                  </p>
                  <ul className="mt-1 list-disc pl-5">
                    {typos.map((t) => (
                      <li key={`${t.question_id}-${t.word}`}>
                        “{t.word}” in {t.question_id}: did you mean “{t.suggestion}”?
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={copy} disabled={!text}>
              Copy Markdown
            </Button>
            <Button
              onClick={() => download("project-brief.md", "text/markdown", text)}
              disabled={!text}
            >
              Download .md
            </Button>
            <Button onClick={() => window.print()} disabled={!text}>
              Download PDF
            </Button>
            {edited && (
              <Button variant="ghost" onClick={() => brief && setText(brief.markdown)}>
                Undo my edits
              </Button>
            )}
          </div>
          <p role="status" aria-live="polite" className="text-sm text-emerald-800">
            {status}
          </p>
          {error && (
            <p role="alert" className="text-sm text-rose-800">
              {error}
            </p>
          )}

          <Tabs
            label="Brief view"
            active={tab}
            onChange={setTab}
            tabs={[
              {
                id: "preview",
                label: "Preview",
                content: (
                  <div className="rounded-2xl bg-white p-1 sm:p-2">
                    {brief ? (
                      <MarkdownView markdown={text} />
                    ) : (
                      <p className="text-sm text-slate-600">Preparing your brief…</p>
                    )}
                  </div>
                ),
              },
              {
                id: "markdown",
                label: "Edit Markdown",
                content: (
                  <label className="block">
                    <span className="mb-2 block text-xs text-slate-600">
                      Your edits show in the preview, the copy and the downloads. They are not saved
                      on the server and are replaced if you change your answers.
                    </span>
                    <textarea
                      aria-label="Brief (Markdown, editable)"
                      className="h-[28rem] w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-sm"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      spellCheck
                    />
                  </label>
                ),
              },
            ]}
          />

          {brief && (
            <p className="text-xs text-slate-500">
              For developers:{" "}
              <button
                type="button"
                className="underline underline-offset-2 hover:text-slate-800"
                onClick={() =>
                  download(
                    "project-brief.json",
                    "application/json",
                    JSON.stringify(brief.data, null, 2),
                  )
                }
              >
                download the brief data (JSON)
              </button>
              . It is the generated brief, without your edits.
            </p>
          )}
        </div>
      </motion.div>
      {brief &&
        createPortal(
          <div className="print-only" aria-hidden="true">
            <MarkdownView markdown={text} />
          </div>,
          document.body,
        )}
    </motion.div>
  );
}
