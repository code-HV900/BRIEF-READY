// The generated Markdown brief: editable here, copyable, and downloadable as JSON.
// Edits stay in this browser tab; the server copy is regenerated after every review change.

import { useEffect, useState } from "react";

import { api, ApiError } from "../api/client";
import { useSession } from "../state/SessionContext";
import type { Brief } from "../types";
import { Button } from "./ui";

export function BriefEditor() {
  const { session, version } = useSession();
  const [brief, setBrief] = useState<Brief | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const id = session?.session_id;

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

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copy failed. Select the text and copy it manually.");
    }
  };

  const download = () => {
    if (!brief) return;
    const blob = new Blob([JSON.stringify(brief.data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `brief-${id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const edited = brief !== null && text !== brief.markdown;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={copy} disabled={!text}>
          {copied ? "Copied" : "Copy Markdown"}
        </Button>
        <Button onClick={download} disabled={!brief}>
          Download JSON
        </Button>
        {edited && (
          <Button variant="ghost" onClick={() => brief && setText(brief.markdown)}>
            Discard my edits
          </Button>
        )}
        <span role="status" className="text-xs text-stone-600">
          {copied ? "Brief copied to the clipboard." : ""}
        </span>
      </div>
      <p className="text-xs text-stone-600">
        Unknowns read “To be confirmed”. Your edits here are not saved on the server, and are
        replaced when you change the review. The JSON download is the generated data, not your
        edits.
      </p>
      {error && (
        <p role="alert" className="text-sm text-rose-800">
          {error}
        </p>
      )}
      <label className="block">
        <span className="sr-only">Brief (Markdown, editable)</span>
        <textarea
          className="h-[32rem] w-full rounded-lg border border-stone-300 bg-white p-3 font-mono text-sm"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck
        />
      </label>
    </div>
  );
}
