import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import AskPanel, { errorText, withNames } from "../features/cases/AskPanel";

const api = vi.fn(async () => ({
  answer: "PARTY_002 received funds within 24 hours.",
  cited_txn_ids: [7],
  tool_calls: [{ tool: "graph_template", args: { name: "fan_out" }, ok: true }],
}));
vi.mock("../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/client")>()),
  api: (...args: unknown[]) => api(...(args as [])),
}));

describe("AskPanel", () => {
  it("posts the question and shows the answer with names, cited ids and tools", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AskPanel caseId={5} identities={{ PARTY_002: "Acme Trading LLC" }} />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("Question"), { target: { value: "Who received funds?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(await screen.findByText("Acme Trading LLC received funds within 24 hours.")).toBeTruthy();
    expect(screen.getByText("Transactions: 7")).toBeTruthy();
    expect(screen.getByText(/Graph pattern/)).toBeTruthy();
    expect(api).toHaveBeenCalledWith("/api/cases/5/ask", expect.objectContaining({ method: "POST" }));
  });
});

describe("errorText", () => {
  it("shows the API's reason, or a generic line", () => {
    const limited = new ApiError(503, JSON.stringify({ detail: "The LLM provider's rate limit is reached. Try again later." }));
    expect(errorText(limited)).toBe("The LLM provider's rate limit is reached. Try again later.");
    expect(errorText(new ApiError(502, "Bad Gateway"))).toMatch(/could not answer/);
    expect(errorText(new Error("x"))).toMatch(/could not answer/);
  });
});

describe("withNames", () => {
  it("shows a token with no name as Party NNN", () => {
    expect(withNames("PARTY_001 and PARTY_009", { PARTY_001: "A" })).toBe("A and Party 009");
  });
});
