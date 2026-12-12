import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useEffect, useState } from "react";

import { api } from "./api/client";
import { HelpSection, openHelp } from "./components/HelpSection";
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
  const pill = "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold";
  if (down) return <span className={`${pill} bg-rose-500/20 text-rose-100`}>● Server offline</span>;
  if (!health) return null;
  if (!health.active_provider)
    return <span className={`${pill} bg-rose-500/20 text-rose-100`}>● No AI configured</span>;
  if (health.fixture_mode)
    return (
      <span className={`${pill} bg-amber-400/20 text-amber-100`} title="Saved responses only">
        ● Demo mode
      </span>
    );
  return (
    <span className={`${pill} bg-emerald-400/20 text-emerald-100`} title={health.active_provider}>
      ● AI ready
    </span>
  );
}

function Notice() {
  const { notice, undo, dismissNotice, busy } = useSession();
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 left-1/2 z-50 w-[min(92vw,36rem)] -translate-x-1/2"
    >
      <AnimatePresence mode="popLayout">
        {notice && (
          <motion.div
            key={notice.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.15 } }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium text-white shadow-xl ${notice.kind === "error" ? "bg-rose-800" : "bg-slate-900"}`}
          >
            <span className="flex-1">
              {notice.kind === "error" ? "Not done: " : "✓ "}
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
              className="rounded p-1 text-white/80 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
              onClick={dismissNotice}
              aria-label="Dismiss"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Shell() {
  const { session, reset } = useSession();
  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:p-2"
      >
        Skip to content
      </a>
      <header className="bg-slate-950 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <button
            type="button"
            onClick={reset}
            className="flex items-center gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-violet-400"
          >
            <motion.span
              aria-hidden="true"
              whileHover={{ rotate: -8, scale: 1.06 }}
              transition={{ type: "spring", stiffness: 400, damping: 15 }}
              className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-xl font-black shadow-lg shadow-violet-900/40"
            >
              B
            </motion.span>
            <span>
              <span className="block text-xl font-black tracking-tight">
                Brief<span className="text-violet-400">Ready</span>
              </span>
              <span className="block text-xs text-slate-400">
                No assumptions disguised as requirements.
              </span>
              <span className="sr-only"> (start over)</span>
            </span>
          </button>
          <div className="flex items-center gap-3">
            <ProviderStatus />
            <button
              type="button"
              onClick={openHelp}
              className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-violet-400"
            >
              ❓ Help
            </button>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-7xl px-4 py-8 sm:py-10">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={session ? "workspace" : "input"}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12, transition: { duration: 0.18 } }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
          >
            {session ? <WorkspacePage /> : <InputPage />}
          </motion.div>
        </AnimatePresence>
      </main>
      <div className="mx-auto max-w-7xl px-4 pb-8">
        <HelpSection />
      </div>
      <footer
        className={`mx-auto max-w-7xl px-4 text-xs text-slate-500 ${session ? "pb-32" : "pb-10"}`}
      >
        AI reads. Code checks. People decide. Quotes are checked against your original text, and AI
        suggestions are never treated as client decisions.
      </footer>
      <Notice />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <SessionProvider>
        <Shell />
      </SessionProvider>
    </MotionConfig>
  );
}
