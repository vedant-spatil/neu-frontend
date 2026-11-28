import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ObservabilitySchema } from "../api/schemas";
import LlmPanels, { formatTokens, formatUsd } from "../features/observability/LlmPanels";

// recharts sizes its charts with ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const data = ObservabilitySchema.parse({
  enabled: true,
  llm: {
    calls: 40, input_tokens: 60000, output_tokens: 40000, cost_usd: 0.0264, cache_hits: 4, cache_hit_rate: 0.1,
    errors: 2, throttled: 3, truncated: 1, cases: 20, tokens_per_case_avg: 4952, tokens_per_case_p95: 5675,
    cost_per_case_avg: 0.00132, daily_budget: null, budget_used_pct: null, approved_cases: 4, cost_per_approved_sar: 0.0066,
  },
  llm_agents: [
    { agent: "report_writer", calls: 20, input_tokens: 32000, output_tokens: 25000, cost_usd: 0.0198, p95_ms: 4000,
      throttled: 3, retries: 4, errors: 2, cache_hits: 0, truncated: 0, share: 0.57 },
  ],
  llm_models: [{ model: "openai/gpt-oss-120b", calls: 20, input_tokens: 32000, output_tokens: 25000, cost_usd: 0.0198 }],
  llm_trend: [],
  top_cases: [{ case_id: 3, tokens: 5000, cost_usd: 0.0013, calls: 2 }],
  mcp_tools: [{ tool: "graph_template", calls: 6, p95_ms: 900, errors: 1 }],
  ask: { questions: 3, avg_tool_calls: 2, p95_ms: 8000 },
});

describe("LlmPanels", () => {
  it("shows cost, failures, Ask, agents, models, top cases and tools", () => {
    render(<MemoryRouter><LlmPanels d={data} /></MemoryRouter>);
    expect(screen.getByText("100.0k total")).toBeTruthy();
    expect(screen.getByText("2 of 40")).toBeTruthy();
    expect(screen.getByText("3 questions")).toBeTruthy();
    expect(screen.getByText("$0.03")).toBeTruthy();
    expect(screen.getByText("$0.0066 per approved SAR")).toBeTruthy();
    expect(screen.getAllByText("Report writer").length).toBe(1);
    expect(screen.queryByText("report_writer")).toBeNull();
    expect(screen.getByText("openai/gpt-oss-120b")).toBeTruthy();
    expect(screen.getByRole("link", { name: "#3" }).getAttribute("href")).toBe("/cases/3");
    expect(screen.getByText("Graph pattern")).toBeTruthy();
  });

  it("renders nothing for an API without LLM fields", () => {
    const { container } = render(<MemoryRouter><LlmPanels d={{ enabled: true }} /></MemoryRouter>);
    expect(container.textContent).toBe("");
  });
});

describe("formatTokens and formatUsd", () => {
  it("formats small and large values", () => {
    expect(formatTokens(4952)).toBe("4,952");
    expect(formatTokens(99044)).toBe("99.0k");
    expect(formatTokens(1_200_000)).toBe("1.2M");
    expect(formatUsd(0.00132)).toBe("$0.0013");
    expect(formatUsd(2.5)).toBe("$2.50");
    expect(formatUsd(null)).toBe("-");
  });
});
