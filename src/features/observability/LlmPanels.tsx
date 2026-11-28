import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Observability } from "../../api/schemas";
import { Card, EmptyState, StatCard } from "../../components/ui";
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

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-400">
            {head.map((h, i) => (
              <th key={h} className={`py-2 font-medium ${i === 0 ? "px-5" : "text-right"} ${i === head.length - 1 ? "pr-5" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const td = "py-3 text-right";
const row = "border-b border-line last:border-0";

/** LLM usage, cost, MCP tools and Ask the case, from the llm_call, mcp_call and ask_question log lines. */
export default function LlmPanels({ d }: { d: Observability }) {
  const llm = d.llm;
  if (!llm) return null;
  const agents = d.llm_agents ?? [];
  const models = d.llm_models ?? [];
  const trend = d.llm_trend ?? [];
  const top = d.top_cases ?? [];
  const tools = d.mcp_tools ?? [];
  const budget = llm.budget_used_pct !== null ? `${llm.budget_used_pct}% of the daily budget` : "input / output";

  return (
    <>
      <h2 className="pt-2 text-lg font-semibold text-ink-900">LLM usage</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total tokens"
          value={formatTokens(llm.input_tokens + llm.output_tokens)}
          trend={{ text: `${formatTokens(llm.input_tokens)} in / ${formatTokens(llm.output_tokens)} out · ${budget}`, tone: "neutral" }}
        />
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
          label="LLM cache hit rate"
          value={pct(llm.cache_hit_rate)}
          trend={{
            text: `${llm.throttled} throttled · ${llm.truncated} cut off · ${llm.errors} failed`,
            tone: llm.errors > 0 ? "down" : "neutral",
          }}
        />
      </div>

      <Card title="Tokens per agent" flush>
        {agents.length === 0 ? (
          <EmptyState text="No LLM calls in this window." />
        ) : (
          <Table head={["Agent", "Calls", "Input", "Output", "Share", "Per call", "p95", "Cut off", "Throttled", "Errors", "Cost"]}>
            {agents.map((a) => (
              <tr key={a.agent} className={row}>
                <td className="px-5 py-3 font-mono text-ink-900">{a.agent}</td>
                <td className={td}>{a.calls}</td>
                <td className={td}>{formatTokens(a.input_tokens)}</td>
                <td className={td}>{formatTokens(a.output_tokens)}</td>
                <td className={td}>{pct(a.share)}</td>
                <td className={td}>{a.calls ? formatTokens((a.input_tokens + a.output_tokens) / a.calls) : "-"}</td>
                <td className={td}>{formatMs(a.p95_ms)}</td>
                <td className={td}>{a.truncated}</td>
                <td className={td}>{a.throttled}</td>
                <td className={`${td} ${a.errors > 0 ? "font-semibold text-brand-600" : ""}`}>{a.errors}</td>
                <td className={`${td} pr-5`}>{formatUsd(a.cost_usd)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Tokens by model" flush>
          {models.length === 0 ? (
            <EmptyState text="No LLM calls in this window." />
          ) : (
            <Table head={["Model", "Calls", "Input", "Output", "Cost"]}>
              {models.map((m) => (
                <tr key={m.model} className={row}>
                  <td className="px-5 py-3 font-mono text-ink-900">{m.model}</td>
                  <td className={td}>{m.calls}</td>
                  <td className={td}>{formatTokens(m.input_tokens)}</td>
                  <td className={td}>{formatTokens(m.output_tokens)}</td>
                  <td className={`${td} pr-5`}>{formatUsd(m.cost_usd)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card title="Top cases by tokens" flush>
          {top.length === 0 ? (
            <EmptyState text="No case used the LLM in this window." />
          ) : (
            <Table head={["Case", "Calls", "Tokens", "Cost"]}>
              {top.map((c) => (
                <tr key={c.case_id} className={row}>
                  <td className="px-5 py-3">
                    <Link to={`/cases/${c.case_id}`} className="font-medium text-brand-600 hover:underline">#{c.case_id}</Link>
                  </td>
                  <td className={td}>{c.calls}</td>
                  <td className={td}>{formatTokens(c.tokens)}</td>
                  <td className={`${td} pr-5`}>{formatUsd(c.cost_usd)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Token trend" flush>
          {trend.length === 0 ? (
            <EmptyState text="No LLM calls in this window." />
          ) : (
            <Table head={["Time", "Input", "Output", "Cost"]}>
              {[...trend].reverse().map((t) => (
                <tr key={t.time} className={row}>
                  <td className="px-5 py-3 text-ink-600">{t.time.slice(0, 16)}</td>
                  <td className={td}>{formatTokens(t.input_tokens)}</td>
                  <td className={td}>{formatTokens(t.output_tokens)}</td>
                  <td className={`${td} pr-5`}>{formatUsd(t.cost_usd)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card title="MCP tools and Ask the case" flush>
          {tools.length === 0 && !d.ask?.questions ? (
            <EmptyState text="No tool calls in this window." />
          ) : (
            <>
              <p className="px-5 pb-3 text-sm text-ink-600">
                {d.ask?.questions ?? 0} questions · {d.ask?.avg_tool_calls?.toFixed(1) ?? "-"} tool calls each · p95{" "}
                {formatMs(d.ask?.p95_ms)}
              </p>
              <Table head={["Tool", "Calls", "p95", "Errors"]}>
                {tools.map((t) => (
                  <tr key={t.tool} className={row}>
                    <td className="px-5 py-3 font-mono text-ink-900">{t.tool}</td>
                    <td className={td}>{t.calls}</td>
                    <td className={td}>{formatMs(t.p95_ms)}</td>
                    <td className={`${td} pr-5 ${t.errors > 0 ? "font-semibold text-brand-600" : ""}`}>{t.errors}</td>
                  </tr>
                ))}
              </Table>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
