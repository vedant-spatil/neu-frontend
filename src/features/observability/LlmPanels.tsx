import { Link } from "react-router-dom";
import type { Observability } from "../../api/schemas";
import { HorizontalBars, StackedColumns } from "../../components/charts";
import DataTable, { type Column } from "../../components/DataTable";
import { Card, StatCard } from "../../components/ui";
import { displayName } from "../../lib/labels";
import { formatMs } from "./ObservabilityPage";

/** Tokens for display: 1,234 under ten thousand, then 12.3k and 1.2M. */
export function formatTokens(value: number | null | undefined): string {
  if (value === null || value === undefined) return "-";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${(value / 1000).toFixed(1)}k`;
  return Math.round(value).toLocaleString("en-US");
}

/** An estimated cost in US dollars, with enough decimals for fractions of a cent. */
export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined) return "-";
  if (value === 0) return "$0";
  return value < 0.01 ? `$${value.toFixed(4)}` : `$${value.toFixed(2)}`;
}

function pct(value: number | null | undefined): string {
  return value === null || value === undefined ? "-" : `${Math.round(value * 100)}%`;
}

/** "2026-11-28T15:00:00" -> "15:00" for one day, "11-28 15:00" for a longer window. */
function hourLabel(time: string, windowHours: number | undefined): string {
  const t = time.replace(" ", "T");
  return (windowHours ?? 24) > 24 ? `${t.slice(5, 10)} ${t.slice(11, 16)}` : t.slice(11, 16);
}

type Agent = NonNullable<Observability["llm_agents"]>[number];
type Model = NonNullable<Observability["llm_models"]>[number];
type TopCase = NonNullable<Observability["top_cases"]>[number];
type Tool = NonNullable<Observability["mcp_tools"]>[number];

const num = { type: "number" as const };
const errorCell = (v: number) => (v > 0 ? "font-semibold text-brand-600" : "");

const AGENT_COLUMNS: Column<Agent>[] = [
  { field: "agent", headerName: "Agent", flex: 1.4, valueFormatter: (v: string) => displayName(v) },
  { field: "calls", headerName: "Calls", ...num },
  {
    field: "tokens", headerName: "Tokens", ...num, valueGetter: (_v, a) => a.input_tokens + a.output_tokens,
    valueFormatter: (v: number) => formatTokens(v),
    description: "Input plus output tokens",
  },
  { field: "share", headerName: "Share", ...num, valueFormatter: (v: number | null) => pct(v) },
  {
    field: "per_call", headerName: "Per call", ...num,
    valueGetter: (_v, a) => (a.calls ? (a.input_tokens + a.output_tokens) / a.calls : null),
    valueFormatter: (v: number | null) => formatTokens(v),
  },
  { field: "p95_ms", headerName: "p95", ...num, valueFormatter: (v: number | null) => formatMs(v) },
  { field: "errors", headerName: "Errors", ...num, cellClassName: (p) => errorCell(p.value as number) },
  { field: "cost_usd", headerName: "Cost", ...num, valueFormatter: (v: number) => formatUsd(v) },
];

const TOOL_COLUMNS: Column<Tool>[] = [
  { field: "tool", headerName: "Tool", flex: 1.4, valueFormatter: (v: string) => displayName(v) },
  { field: "calls", headerName: "Calls", ...num },
  { field: "p95_ms", headerName: "p95", ...num, valueFormatter: (v: number | null) => formatMs(v) },
  { field: "errors", headerName: "Errors", ...num, cellClassName: (p) => errorCell(p.value as number) },
];

const CASE_COLUMNS: Column<TopCase>[] = [
  {
    field: "case_id", headerName: "Case",
    renderCell: ({ row }) => (
      <Link to={`/cases/${row.case_id}`} className="font-medium text-brand-600 hover:underline">#{row.case_id}</Link>
    ),
  },
  { field: "calls", headerName: "Calls", ...num },
  { field: "tokens", headerName: "Tokens", ...num, valueFormatter: (v: number) => formatTokens(v) },
  { field: "cost_usd", headerName: "Cost", ...num, valueFormatter: (v: number) => formatUsd(v) },
];

const MODEL_COLUMNS: Column<Model>[] = [
  { field: "model", headerName: "Model", flex: 2, cellClassName: "font-mono" },
  { field: "calls", headerName: "Calls", ...num },
  { field: "input_tokens", headerName: "Input", ...num, valueFormatter: (v: number) => formatTokens(v) },
  { field: "output_tokens", headerName: "Output", ...num, valueFormatter: (v: number) => formatTokens(v) },
  { field: "cost_usd", headerName: "Cost", ...num, valueFormatter: (v: number) => formatUsd(v) },
];

/**
 * The orchestration view: LLM agents, cost, MCP tools and Ask the case, from the llm_call, mcp_call and ask_question
 * log lines. Headline numbers first, then the charts, then the detail tables.
 */
export default function LlmPanels({ d }: { d: Observability }) {
  const llm = d.llm;
  if (!llm) return null;
  const agents = d.llm_agents ?? [];
  const models = d.llm_models ?? [];
  const trend = d.llm_trend ?? [];
  const top = d.top_cases ?? [];
  const tools = d.mcp_tools ?? [];
  const failRate = llm.calls > 0 ? llm.errors / llm.calls : null;
  const budget = llm.budget_used_pct !== null ? ` · ${llm.budget_used_pct}% of the daily budget` : "";

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Estimated cost"
          value={formatUsd(llm.cost_usd)}
          trend={{
            text: llm.cost_per_approved_sar != null ? `${formatUsd(llm.cost_per_approved_sar)} per approved SAR` : `${llm.calls} calls`,
            tone: "neutral",
          }}
        />
        <StatCard
          label="Tokens per case"
          value={formatTokens(llm.tokens_per_case_avg)}
          trend={{ text: `p95 ${formatTokens(llm.tokens_per_case_p95)} · ${formatUsd(llm.cost_per_case_avg)} a case`, tone: "neutral" }}
        />
        <StatCard
          label="LLM calls failed"
          value={`${llm.errors} of ${llm.calls}`}
          trend={{
            text: `${pct(failRate)} · ${llm.throttled} throttled · ${llm.truncated} cut off · ${pct(llm.cache_hit_rate)} cached`,
            tone: llm.errors > 0 ? "down" : "up",
          }}
        />
        <StatCard
          label="Ask the case"
          value={`${d.ask?.questions ?? 0} questions`}
          trend={{
            text: `${d.ask?.avg_tool_calls?.toFixed(1) ?? "-"} tool calls each · p95 ${formatMs(d.ask?.p95_ms)}`,
            tone: "neutral",
          }}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card
          title="Tokens per hour"
          action={
            <span className="text-sm text-ink-600">
              {formatTokens(llm.input_tokens + llm.output_tokens)} total{budget}
            </span>
          }
        >
          <StackedColumns
            rows={trend.map((t) => ({ label: hourLabel(t.time, d.window_hours), a: t.input_tokens, b: t.output_tokens }))}
            seriesA="Input"
            seriesB="Output"
            empty="No LLM calls in this window."
            format={formatTokens}
          />
        </Card>
        <Card title="Cost by agent">
          <HorizontalBars
            rows={agents.map((a) => ({ name: displayName(a.agent), value: a.cost_usd }))}
            empty="No LLM calls in this window."
            format={formatUsd}
            label="cost"
          />
        </Card>
      </div>

      <Card title="Agents" flush>
        <DataTable<Agent> label="Agents" rows={agents} getRowId={(a) => a.agent} columns={AGENT_COLUMNS}
                          empty="No LLM calls in this window." />
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="MCP tools" flush>
          <DataTable<Tool> label="MCP tools" rows={tools} getRowId={(t) => t.tool} columns={TOOL_COLUMNS}
                           empty="No tool calls in this window." />
        </Card>

        <Card title="Top cases by tokens" flush>
          <DataTable<TopCase> label="Top cases by tokens" rows={top} getRowId={(c) => c.case_id} columns={CASE_COLUMNS}
                              empty="No case used the LLM in this window." />
        </Card>
      </div>

      <Card title="Models" flush>
        <DataTable<Model> label="Models" rows={models} getRowId={(m) => m.model} columns={MODEL_COLUMNS}
                          empty="No LLM calls in this window." />
      </Card>
    </>
  );
}
