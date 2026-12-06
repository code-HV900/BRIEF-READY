// Request/response shapes for the review API (backend/app/api/routes_review.py,
// routes_questions.py, routes_improvements.py, engines/e07_decisions.py). Keep in sync.

import type { Category, QuestionType } from "./enums";
import type { ProjectSession, Question } from "./models";

export interface RequirementChanges {
  text?: string;
  quote?: string | null; // "" or null removes the quote
  category?: Category;
  decision_area?: string;
  open_detail?: string | null;
}

export interface DecisionBody {
  action: "approve" | "reject" | "edit" | "defer";
  target_id: string; // REQ-xxx
  changes?: RequirementChanges; // required for "edit"
  note?: string;
}

export interface AnswerBody {
  value?: string | number | boolean | null;
  not_decided?: boolean; // "Not decided yet"
  custom?: boolean; // free text outside the offered options
}

export interface QuestionDraft {
  text: string;
  type?: QuestionType;
  options?: string[];
  linked_requirements?: string[];
  decision_area?: string | null;
  decision_key?: string | null;
  impact?: number;
  risk?: number;
  effort?: number;
}

export interface QuestionChanges {
  text?: string;
  type?: QuestionType;
  options?: string[];
  linked_requirements?: string[];
  decision_area?: string;
  impact?: number;
  risk?: number;
  effort?: number;
}

export type QuestionOp =
  | { op: "add"; question: QuestionDraft }
  | { op: "edit"; question_id: string; changes: QuestionChanges }
  | { op: "remove" | "defer"; question_id: string };

export interface ReviewResult {
  session: ProjectSession;
  decision_id: string | null; // null when nothing was decided (AI suggestions were generated)
  blockers: string[]; // empty -> ready to lock
  queue: Question[]; // top 5: open first, then deferred
}

export interface QuestionQueue {
  queue: Question[];
  questions: Question[];
  blockers: string[];
}

export interface Brief {
  markdown: string;
  data: Record<string, unknown>;
}

export interface Health {
  status: string;
  llm_provider_order: string[];
  configured_providers: string[];
  active_provider: string | null;
  fixture_mode: boolean;
}
