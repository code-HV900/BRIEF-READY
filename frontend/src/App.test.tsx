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
    expect(screen.getByRole("note")).toHaveTextContent(
      /do not paste confidential or personal data/i,
    );
    expect(await screen.findByText(/saved responses only/)).toBeInTheDocument();
  });

  it("analyses a request and shows the review with honest labels", async () => {
    const fetchMock = mockApi();
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Use the example request" }));
    await userEvent.click(screen.getByRole("button", { name: "Analyse request" }));

    expect(await screen.findByRole("heading", { name: "Review" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/analyze",
      expect.objectContaining({ body: JSON.stringify({ text: EXAMPLE_REQUEST }) }),
    );
    // rule 10: saved responses are labelled
    expect(screen.getByText(/Saved responses:/)).toBeInTheDocument();
    // the original is shown unchanged
    expect(screen.getByTestId("original-text")).toHaveTextContent(SESSION.original_text);
    // blockers are listed, so nothing looks finished when it is not
    expect(
      screen.getByRole("heading", { name: "Before the brief can be locked" }),
    ).toBeInTheDocument();
    // the top question is first
    const list = screen.getByRole("list", { name: /Questions to ask next/ });
    expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent(QUEUE[0]!.text);
  });

  it("shows a server refusal as an error message", async () => {
    const refusal = { detail: "The AI analysis is unavailable right now. Nothing was generated." };
    mockApi({ "POST /api/analyze": new Response(JSON.stringify(refusal), { status: 503 }) });
    render(<App />);
    await userEvent.type(screen.getByLabelText("Client request"), "A request");
    await userEvent.click(screen.getByRole("button", { name: "Analyse request" }));
    expect(await screen.findByText(/Nothing was generated/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Review" })).not.toBeInTheDocument();
  });
});
