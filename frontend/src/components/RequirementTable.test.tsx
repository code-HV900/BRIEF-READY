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
  const renderTable = () =>
    render(
      <SessionProvider>
        <RequirementTable
          requirements={SESSION.requirements}
          selectedId={null}
          onSelect={() => {}}
        />
      </SessionProvider>,
    );

  it("groups items as Confirmed, Unclear and Missing, with the status as text", () => {
    renderTable();
    for (const status of ["Confirmed", "Unclear", "Missing"]) {
      const n = SESSION.requirements.filter((r) => r.status === status.toLowerCase()).length;
      expect(screen.getByRole("heading", { name: `${status} (${n})` })).toBeInTheDocument();
    }
  });

  it("offers no Approve button without evidence, and says why", () => {
    renderTable();
    const missing = SESSION.requirements.find((r) => r.status === "missing")!;
    const item = screen.getByRole("button", { name: `Select ${missing.id}` }).closest("li")!;
    expect(within(item).getByText("Missing")).toBeInTheDocument();
    expect(within(item).queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(within(item).getByText(/No evidence yet/)).toBeInTheDocument();
  });

  it("offers Approve all only for items that can be approved", () => {
    renderTable();
    const n = SESSION.requirements.filter(
      (r) =>
        r.status === "confirmed" && approveBlocker(r) === null && r.review_state !== "rejected",
    ).length;
    expect(screen.getByRole("button", { name: `✓ Approve all ${n}` })).toBeEnabled();
    const confirmed = req("REQ-001");
    const item = screen.getByRole("button", { name: `Select ${confirmed.id}` }).closest("li")!;
    expect(within(item).getByRole("button", { name: "Approve" })).toBeEnabled();
  });
});
