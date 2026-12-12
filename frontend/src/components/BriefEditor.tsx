// Edit & export panel of the brief screen: the editable Markdown and a preview, with Copy,
// Download .md, Download PDF (the browser's "Save as PDF" on a print-only copy) and the JSON data.
// Edits stay in this tab; the server copy is regenerated after every review change.

import { useState } from "react";
import { createPortal } from "react-dom";

import { MarkdownView } from "../lib/markdown";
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

export function BriefEditor({
  brief,
  text,
  onText,
  onCopy,
}: {
  brief: Brief;
  text: string;
  onText: (text: string) => void;
  onCopy: () => void;
}) {
  const [tab, setTab] = useState("markdown");
  const edited = text !== brief.markdown;
  return (
    <section
      aria-labelledby="export-title"
      className="flex flex-col gap-4 rounded-3xl border border-brand-line bg-white p-6 shadow-[0_24px_60px_-36px_rgba(29,53,87,0.35)] sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="export-title" className="m-0 text-xl tracking-[-0.02em]">
            Edit & export
          </h2>
          <p className="m-0 text-sm text-slate-600">
            Your edits show in the copy and the downloads. They are not saved on the server and are
            replaced if you change your answers.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={onCopy} disabled={!text}>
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
            <Button variant="ghost" onClick={() => onText(brief.markdown)}>
              Undo my edits
            </Button>
          )}
        </div>
      </div>
      <Tabs
        label="Brief view"
        active={tab}
        onChange={setTab}
        tabs={[
          {
            id: "markdown",
            label: "Edit Markdown",
            content: (
              <textarea
                aria-label="Brief (Markdown, editable)"
                className="h-[28rem] w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-sm"
                value={text}
                onChange={(e) => onText(e.target.value)}
                spellCheck
              />
            ),
          },
          {
            id: "preview",
            label: "Preview",
            content: (
              <div className="rounded-2xl bg-white p-1 sm:p-2">
                <MarkdownView markdown={text} />
              </div>
            ),
          },
        ]}
      />
      <p className="m-0 text-xs text-slate-600">
        For developers:{" "}
        <button
          type="button"
          className="underline underline-offset-2 hover:text-slate-900"
          onClick={() =>
            download("project-brief.json", "application/json", JSON.stringify(brief.data, null, 2))
          }
        >
          download the brief data (JSON)
        </button>
        . It is the generated brief, without your edits.
      </p>
      {createPortal(
        <div className="print-only" aria-hidden="true">
          <MarkdownView markdown={text} />
        </div>,
        document.body,
      )}
    </section>
  );
}
