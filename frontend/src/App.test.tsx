import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import App from "./App";
import { EXAMPLE_REQUEST } from "./lib/example";
import { BLOCKERS, QUEUE, SESSION } from "./test/fixtures";

function mockApi(overrides: Record<string, unknown> = {}) {
  const routes: Record<string, unknown> = {
    "GET /api/health": {
      status: "ok",
      llm_provider_order: ["fixture"],
      configured_providers: ["fixture"],
      active_provider: "fixture",
      fixture_mode: true,
    },
    "POST /api/analyze": { ...SESSION, used_saved_responses: true },
    [`GET /api/sessions/${SESSION.session_id}/questions`]: {
      queue: QUEUE,
      questions: SESSION.questions,
      blockers: BLOCKERS,
    },
    [`GET /api/sessions/${SESSION.session_id}/brief`]: {
      markdown: "# Project brief (draft)",
      data: {},
    },
    ...overrides,
  };
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url}`;
    const body = routes[key];
    if (body instanceof Response) return body;
    if (body === undefined) {
      return new Response(JSON.stringify({ detail: `no mock for ${key}` }), { status: 404 });
    }
    return new Response(JSON.stringify(body), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("App", () => {
  it("shows the privacy warning before anything is pasted", async () => {
    mockApi();
    render(<App />);
    expect(screen.getByText(/don’t paste confidential or personal data/i)).toBeInTheDocument();
    expect(await screen.findByText(/Demo mode/)).toBeInTheDocument();
  });

  it("analyses a request and shows the questions grouped by status", async () => {
    const fetchMock = mockApi();
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /Try the example/ }));
    await userEvent.click(screen.getByRole("button", { name: /Analyse request/ }));

    expect(
      await screen.findByRole("heading", { name: "Here’s what we found" }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/analyze",
      expect.objectContaining({ body: JSON.stringify({ text: EXAMPLE_REQUEST }) }),
    );
    // rule 10: saved responses are labelled
    expect(screen.getByText(/responses recorded earlier/)).toBeInTheDocument();
    // the original is shown unchanged
    expect(screen.getByTestId("original-text")).toHaveTextContent(SESSION.original_text);
    // questions are grouped Missing → Unclear → Confirmed, each with a count
    const groups = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent ?? "")
      .filter((t) => /^\W*(Missing|Unclear|Confirmed)\s*\(\d+\)/.test(t));
    expect(groups.map((t) => t.replace(/[^A-Za-z]/g, ""))).toEqual(
      expect.arrayContaining(["Missing"]),
    );
    expect(groups.findIndex((t) => t.includes("Missing"))).toBe(0);
    // the most important question comes first and is marked
    const first = within(screen.getByRole("region", { name: /Missing/ })).getAllByRole(
      "listitem",
    )[0]!;
    expect(first).toHaveTextContent(QUEUE[0]!.text);
    expect(first).toHaveTextContent("Most important");
    // nothing is answered for the user
    expect(screen.getByText(/0 of \d+ questions answered/)).toBeInTheDocument();
  });

  it("opens the brief from the Submit button and shows the Markdown", async () => {
    mockApi({
      [`GET /api/sessions/${SESSION.session_id}/brief`]: {
        markdown: "# Project brief (draft)\n\n## Summary\n\n- Goal: **To be confirmed**",
        data: {},
      },
    });
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /Try the example/ }));
    await userEvent.click(screen.getByRole("button", { name: /Analyse request/ }));
    await userEvent.click(await screen.findByRole("button", { name: /^Submit/ }));
    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByRole("heading", { name: "Project brief (draft)" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Copy Markdown" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Download PDF" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a server refusal as an error message", async () => {
    const refusal = { detail: "The AI analysis is unavailable right now. Nothing was generated." };
    mockApi({ "POST /api/analyze": new Response(JSON.stringify(refusal), { status: 503 }) });
    render(<App />);
    await userEvent.type(screen.getByLabelText("Paste the client’s request"), "A request");
    await userEvent.click(screen.getByRole("button", { name: /Analyse request/ }));
    expect(await screen.findByText(/Nothing was generated/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Here’s what we found" })).not.toBeInTheDocument();
  });
});
