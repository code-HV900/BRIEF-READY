import { useEffect, useState } from "react";

import { api } from "./api/client";
import { Button } from "./components/ui";
import { InputPage } from "./pages/InputPage";
import { WorkspacePage } from "./pages/WorkspacePage";
import { SessionProvider, useSession } from "./state/SessionContext";
import type { Health } from "./types";

function ProviderStatus() {
  const [health, setHealth] = useState<Health | null>(null);
  const [down, setDown] = useState(false);
  useEffect(() => {
    api
      .health()
      .then(setHealth)
      .catch(() => setDown(true));
  }, []);
  if (down) return <span className="text-rose-800">Server not reachable</span>;
  if (!health) return null;
  if (!health.active_provider)
    return <span className="text-rose-800">No AI provider configured</span>;
  return (
    <span>
      AI: {health.active_provider}
      {health.fixture_mode && " (saved responses only)"}
    </span>
  );
}

function Notice() {
  const { notice, undo, dismissNotice, busy } = useSession();
  return (
    <div role="status" aria-live="polite" className="fixed bottom-4 left-1/2 z-10 -translate-x-1/2">
      {notice && (
        <div
          className={`flex items-center gap-3 rounded-lg px-4 py-2 text-sm shadow-lg ${notice.kind === "error" ? "bg-rose-900 text-white" : "bg-stone-900 text-white"}`}
        >
          <span>
            {notice.kind === "error" ? "Not done: " : ""}
            {notice.text}
          </span>
          {notice.decisionId && (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => notice.decisionId && undo(notice.decisionId)}
            >
              Undo
            </Button>
          )}
          <button
            type="button"
            className="text-white/80 hover:text-white"
            onClick={dismissNotice}
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

function Shell() {
  const { session } = useSession();
  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded focus:bg-white focus:p-2"
      >
        Skip to content
      </a>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div>
            <p className="text-lg font-bold">BriefReady</p>
            <p className="text-xs text-stone-600">No assumptions disguised as requirements.</p>
          </div>
          <p className="text-xs text-stone-600">
            <ProviderStatus />
          </p>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-7xl px-4 py-8">
        {session ? <WorkspacePage /> : <InputPage />}
      </main>
      <footer className="mx-auto max-w-7xl px-4 pb-16 text-xs text-stone-500">
        AI reads. Code checks. People decide. Quotes are verified against your original text; AI
        suggestions are never treated as client decisions.
      </footer>
      <Notice />
    </div>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <Shell />
    </SessionProvider>
  );
}
