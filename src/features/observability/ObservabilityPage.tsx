import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import { ObservabilitySchema, type Observability } from "../../api/schemas";
import { CHART_COLORS, HorizontalBars } from "../../components/charts";
import DataTable from "../../components/DataTable";
import { displayName } from "../../lib/labels";
import { Card, EmptyState, ErrorState, PageHeader, StatCard, StatusBadge } from "../../components/ui";
import LlmPanels from "./LlmPanels";

type Node = NonNullable<Observability["nodes"]>[number];
type Run = NonNullable<Observability["recent"]>[number] & { id: number };

const WINDOWS = [
  { hours: 24, label: "Last 24 hours" },
  { hours: 168, label: "Last 7 days" },
];
const RUNS_PER_PAGE = 10;
// Orchestration: the LLM agents, cost, MCP tools and Ask. Fixed: the pipeline itself (case runs, nodes, errors).
const VIEWS = [
  { id: "orchestration", label: "Orchestration" },
  { id: "fixed", label: "Fixed" },
] as const;
type View = (typeof VIEWS)[number]["id"];

/** A duration for display: milliseconds under a second, seconds above. Missing values show a dash. */
export function formatMs(value: number | null | undefined): string {
  if (value === null || value === undefined) return "-";
  return value >= 1000 ? `${(value / 1000).toFixed(1)} s` : `${Math.round(value)} ms`;
}

/** Admin view of the case workflow from the API's JSON logs in CloudWatch (app/services/telemetry.py). */
export default function ObservabilityPage() {
  const [hours, setHours] = useState(24);
  // The view is in the URL (?view=fixed), so a link or a reload keeps it. Orchestration is the default.
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "fixed" ? "fixed" : "orchestration";
  const data = useQuery({
    queryKey: ["observability", hours],
    queryFn: async () => ObservabilitySchema.parse(await api<unknown>(`/api/observability/summary?hours=${hours}`)),
    refetchInterval: 60_000,
  });

  const selector = (
    <select
      aria-label="Time window"
      value={hours}
      onChange={(e) => setHours(Number(e.target.value))}
      className="rounded-xl bg-white px-3 py-2 text-sm text-ink-900 ring-1 ring-line"
    >
      {WINDOWS.map((w) => <option key={w.hours} value={w.hours}>{w.label}</option>)}
    </select>
  );

  const switcher = (
    <div role="group" aria-label="View" className="inline-flex rounded-xl bg-white p-1 ring-1 ring-line">
      {VIEWS.map((v) => (
        <button
          key={v.id}
          type="button"
          aria-pressed={view === v.id}
          onClick={() => setParams(v.id === "orchestration" ? {} : { view: v.id }, { replace: true })}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
            view === v.id ? "bg-ink-900 text-white" : "text-ink-600 hover:text-ink-900"
          }`}
        >
          {v.label}
        </button>
      ))}
    </div>
  );

  if (data.isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="Observability" actions={selector} />
        <ErrorState text="Could not load the logs summary." />
      </div>
    );
  }
  if (!data.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Observability" actions={selector} />
        <p className="text-ink-600">Loading…</p>
      </div>
    );
  }

  const d = data.data;
  if (!d.enabled) {
    return (
      <div className="space-y-6">
        <PageHeader title="Observability" />
        <Card>
          <EmptyState text="Observability is not configured. Set OBSERVABILITY_LOG_GROUP on the API to read case runs from CloudWatch Logs." />
        </Card>
      </div>
    );
  }

  // Runs carry no id; their position in the list is one.
  const recent = (d.recent ?? []).map((r, i) => ({ ...r, id: i }));
  const runs = d.case_runs ?? 0;
  const errors = d.errors ?? 0;
  const errorRate = runs > 0 ? `${Math.round((errors / runs) * 100)}%` : "-";
  const nodes = [...(d.nodes ?? [])].sort((a, b) => (b.p95_ms ?? 0) - (a.p95_ms ?? 0));
  const slowest = nodes[0];

  return (
    <div className="space-y-6">
      <PageHeader title="Observability" actions={<div className="flex flex-wrap items-center gap-3">{switcher}{selector}</div>} />

      {(d.skipped_panels ?? []).length > 0 && (
        <p className="text-sm text-warn-600">
          Some panels could not be loaded: {(d.skipped_panels ?? []).join(", ")}. Run{" "}
          <code className="font-mono">python -m app.services.observability</code> on the API to check each query.
        </p>
      )}

      {view === "orchestration" ? (
        d.llm ? <LlmPanels d={d} /> : <Card><EmptyState text="No LLM usage in this window." /></Card>
      ) : (
      <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Case runs" value={runs} trend={{ text: d.window_hours === 24 ? "last 24 hours" : "last 7 days", tone: "neutral" }} />
        <StatCard
          label="Error rate"
          value={errorRate}
          trend={{ text: errors > 0 ? `${errors} failed runs` : "no failures", tone: errors > 0 ? "down" : "up" }}
        />
        <StatCard label="p95 duration" value={formatMs(d.p95_ms)} trend={{ text: "per case run", tone: "neutral" }} />
        <StatCard
          label="Slowest node"
          value={slowest ? formatMs(slowest.p95_ms) : "-"}
          trend={{ text: slowest ? `${displayName(slowest.node)} (p95)` : "no node runs", tone: "neutral" }}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="p95 time per node">
          <HorizontalBars
            rows={nodes.map((n) => ({ name: displayName(n.node), value: n.p95_ms ?? 0 }))}
            empty="No node runs in this window."
            color={CHART_COLORS.INFO}
            format={formatMs}
            label="p95"
          />
        </Card>

        <Card title="Errors by type">
          {(d.error_types ?? []).length === 0 ? (
            <EmptyState text="No errors in this window." />
          ) : (
            <ul className="divide-y divide-line text-sm">
              {(d.error_types ?? []).map((e) => (
                <li key={e.error_type} className="flex items-center justify-between py-2.5">
                  <span className="text-ink-900">{displayName(e.error_type)}</span>
                  <span className="font-semibold text-brand-600">{e.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Per node" flush>
        <DataTable<Node>
          label="Per node"
          rows={nodes}
          getRowId={(n) => n.node}
          empty="No node runs in this window."
          columns={[
            { field: "node", headerName: "Node", flex: 1.5, valueFormatter: (v: string) => displayName(v) },
            { field: "count", headerName: "Runs", type: "number" },
            { field: "p95_ms", headerName: "p95", type: "number", valueFormatter: (v: number | null) => formatMs(v) },
            {
              field: "errors", headerName: "Errors", type: "number",
              cellClassName: (p) => ((p.value as number) > 0 ? "font-semibold text-brand-600" : ""),
            },
          ]}
          pageSize={20}
        />
      </Card>

      <Card title="Recent case runs" flush>
        <DataTable<Run>
          label="Recent case runs"
          rows={recent}
          empty="No case runs in this window."
          pageSize={RUNS_PER_PAGE}
          columns={[
            {
              field: "time", headerName: "Time", flex: 1.5, cellClassName: "text-ink-600",
              valueFormatter: (v: string) => v.replace("T", " ").slice(0, 19),
            },
            {
              field: "case_id", headerName: "Case",
              renderCell: ({ row }) => row.case_id !== null ? (
                <Link to={`/cases/${row.case_id}`} className="font-medium text-brand-600 hover:underline">#{row.case_id}</Link>
              ) : <span className="text-ink-400">-</span>,
            },
            { field: "attempt", headerName: "Attempt", type: "number", align: "left", headerAlign: "left" },
            { field: "status", headerName: "Status", renderCell: ({ row }) => <StatusBadge status={row.status} /> },
            { field: "duration_ms", headerName: "Duration", type: "number", valueFormatter: (v: number | null) => formatMs(v) },
          ]}
        />
      </Card>
      </>
      )}
    </div>
  );
}
