import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import ObservabilityPage from "../features/observability/ObservabilityPage";

// recharts sizes its charts with ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const recent = Array.from({ length: 25 }, (_, i) => ({
  time: `2026-11-28 14:${String(59 - i).padStart(2, "0")}:00.000`,
  case_id: 100 + i,
  attempt: 1,
  status: "ok",
  duration_ms: 1000,
}));
vi.mock("../api/client", () => ({
  api: vi.fn(async () => ({
    enabled: true, window_hours: 24, case_runs: 25, errors: 0, p95_ms: 1000, recent,
    nodes: [{ node: "triage", count: 25, p95_ms: 16, errors: 0 }, { node: "report_writer", count: 25, p95_ms: 9000, errors: 0 }],
  })),
}));

function renderPage(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <ObservabilityPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("View switch", () => {
  it("opens on Orchestration and switches to Fixed, which shows the pipeline", async () => {
    renderPage("/observability");
    const orchestration = await screen.findByRole("button", { name: "Orchestration" });
    expect(orchestration.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("No LLM usage in this window.")).toBeTruthy();
    expect(screen.queryByText("Recent case runs")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Fixed" }));
    expect(screen.getByText("Recent case runs")).toBeTruthy();
    expect(screen.getByText("Report writer (p95)")).toBeTruthy(); // the slowest node, though listed second
  });
});

describe("Recent case runs", () => {
  it("shows ten runs a page and moves between pages", async () => {
    renderPage("/observability?view=fixed");
    expect(await screen.findByText("1–10 of 25")).toBeTruthy();
    expect(screen.getByRole("link", { name: "#100" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "#110" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(screen.getByText("11–20 of 25")).toBeTruthy();
    expect(screen.getByRole("link", { name: "#110" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(screen.getByText("21–25 of 25")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Go to next page" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
