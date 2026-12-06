import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Question } from "../types";
import { QuestionField } from "./QuestionField";

const base: Question = {
  id: "Q-001",
  text: "How should customers pay?",
  type: "multiple_choice",
  options: ["Online", "In person"],
  linked_requirements: [],
  decision_area: "functions_and_content",
  decision_key: "payment_model",
  source_type: "ai_suggestion",
  parent_question_id: null,
  impact: 4,
  risk: 4,
  effort: 1,
  dependents_count: 5,
  priority: 80,
  state: "open",
  hidden_reason: null,
  answer: null,
  history: [],
};

describe("QuestionField", () => {
  it("answers a multiple-choice question", async () => {
    const onAnswer = vi.fn();
    render(<QuestionField question={base} busy={false} onAnswer={onAnswer} />);
    const save = screen.getByRole("button", { name: "Save answer" });
    expect(save).toBeDisabled();
    await userEvent.click(screen.getByLabelText("In person"));
    await userEvent.click(save);
    expect(onAnswer).toHaveBeenCalledWith({ value: "In person" });
  });

  it("sends a custom answer outside the options", async () => {
    const onAnswer = vi.fn();
    render(<QuestionField question={base} busy={false} onAnswer={onAnswer} />);
    await userEvent.click(screen.getByLabelText("Something else…"));
    await userEvent.type(screen.getByPlaceholderText("Type the client's answer"), "Bank transfer");
    await userEvent.click(screen.getByRole("button", { name: "Save answer" }));
    expect(onAnswer).toHaveBeenCalledWith({ value: "Bank transfer", custom: true });
  });

  it("always offers Not decided yet", async () => {
    const onAnswer = vi.fn();
    render(
      <QuestionField
        question={{ ...base, type: "date", options: [] }}
        busy={false}
        onAnswer={onAnswer}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Not decided yet" }));
    expect(onAnswer).toHaveBeenCalledWith({ not_decided: true });
  });

  it("sends yes/no as a boolean", async () => {
    const onAnswer = vi.fn();
    render(
      <QuestionField
        question={{ ...base, type: "yes_no", options: [] }}
        busy={false}
        onAnswer={onAnswer}
      />,
    );
    await userEvent.click(screen.getByLabelText("No"));
    await userEvent.click(screen.getByRole("button", { name: "Save answer" }));
    expect(onAnswer).toHaveBeenCalledWith({ value: false });
  });
});
