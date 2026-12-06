import { render, screen, within } from "@testing-library/react";

import { SessionProvider } from "../state/SessionContext";
import { req, SESSION } from "../test/fixtures";
import { approveBlocker, evidenceText } from "../lib/review";
import { RequirementTable } from "./RequirementTable";

describe("approveBlocker", () => {
  it("mirrors the server's evidence rule", () => {
    const missing = SESSION.requirements.find((r) => r.status === "missing")!;
    expect(approveBlocker(missing)).toMatch(/No evidence/);
    const confirmed = SESSION.requirements.find((r) => r.status === "confirmed")!;
    expect(approveBlocker(confirmed)).toBeNull();
    const conflict = SESSION.requirements.find((r) => r.flags.includes("conflict"))!;
    expect(approveBlocker(conflict)).toMatch(/conflict/);
    expect(approveBlocker({ ...confirmed, review_state: "approved" })).toMatch(/Already/);
  });
});

describe("evidenceText", () => {
  it("shows quotes, answers and missing evidence honestly", () => {
    const confirmed = SESSION.requirements.find((r) => r.quote)!;
    expect(evidenceText(confirmed)).toBe(`“${confirmed.quote}”`);
    const missing = SESSION.requirements.find((r) => r.status === "missing")!;
    expect(evidenceText(missing)).toBe("Not in the request");
    expect(
      evidenceText({
        ...missing,
        status: "confirmed",
        source_type: "client_answer",
        linked_questions: ["Q-009"],
      }),
    ).toBe("Client answer to Q-009");
  });
});

describe("RequirementTable", () => {
  it("shows status as text and disables approve without evidence", () => {
    render(
      <SessionProvider>
        <RequirementTable
          requirements={SESSION.requirements}
          selectedId={null}
          onSelect={() => {}}
        />
      </SessionProvider>,
    );
    const missing = SESSION.requirements.find((r) => r.status === "missing")!;
    const row = screen.getByRole("button", { name: missing.id }).closest("tr")!;
    expect(within(row).getByText("Missing")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Approve" })).toBeDisabled();
    expect(within(row).getByText(/No evidence yet/)).toBeInTheDocument();
    expect(req("REQ-001").id).toBe("REQ-001");
  });
});
