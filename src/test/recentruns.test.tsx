import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import ObservabilityPage from "../features/observability/ObservabilityPage";

const recent = Array.from({ length: 25 }, (_, i) => ({
  time: `2026-11-28 14:${String(59 - i).padStart(2, "0")}:00.000`,
  case_id: 100 + i,
  attempt: 1,
  status: "ok",
  duration_ms: 1000,
}));
vi.mock("../api/client", () => ({
  api: vi.fn(async () => ({ enabled: true, window_hours: 24, case_runs: 25, errors: 0, p95_ms: 1000, recent })),
}));

describe("Recent case runs", () => {
  it("shows ten runs a page and moves between pages", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ObservabilityPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText("1–10 of 25")).toBeTruthy();
    expect(screen.getByRole("link", { name: "#100" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "#110" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("11–20 of 25")).toBeTruthy();
    expect(screen.getByRole("link", { name: "#110" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("21–25 of 25")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
