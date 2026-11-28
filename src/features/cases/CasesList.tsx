import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { api, ApiError } from "../../api/client";
import { CaseSchema, ProjectSummarySchema } from "../../api/schemas";
import { useMe } from "../../auth/useAuth";
import DataTable, { type Column } from "../../components/DataTable";
import { buttonClass, Card, ErrorState, PageHeader, StatusBadge } from "../../components/ui";
import { validProjectName } from "../projects/helpers";
import { useDebounced } from "../../lib/useDebounced";
import { useToast } from "../../components/Toast";

const STATUS_NAMES: Record<string, string> = {
  pending: "Not started",
  open: "Running",
  awaiting_review: "Awaiting review",
};

const PageSchema = z.object({
  total: z.number(),
  offset: z.number(),
  limit: z.number(),
  items: z.array(CaseSchema),
});
const ProjectListSchema = z.array(ProjectSummarySchema);
const AddResultSchema = z.object({
  project_name: z.string(),
  added: z.array(z.string()),
  already_present: z.array(z.string()),
  missing_case_ids: z.array(z.number()),
});

const BuildStatusSchema = z.object({
  running: z.boolean(),
  done: z.number(),
  total: z.number(),
  summary: z.object({
    created: z.number(),
    added: z.number(),
    merged: z.number(),
    deferred: z.number(),
    unchanged: z.number(),
  }).nullable(),
  error: z.string().nullable(),
});
const RunResultSchema = z.object({
  queued: z.number(),
  skipped: z.array(z.object({ case_id: z.number(), reason: z.string() })),
});

type Case = z.infer<typeof CaseSchema>;

const PAGE_SIZE = 25;
const STATUSES = ["pending", "open", "awaiting_review", "approved", "closed", "failed", "superseded"];

export default function CasesList() {
  const me = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isAdmin = me.data?.role === "admin";

  const [page, setPage] = useState(0);
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState(searchParams.get("status") ?? "");
  const [search, setSearch] = useState("");
  const searchQuery = useDebounced(search.trim());
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [panelOpen, setPanelOpen] = useState(false);
  const [projectChoice, setProjectChoice] = useState<string>("new");
  const [newName, setNewName] = useState("");
  const toast = useToast();

  const query = new URLSearchParams({
    offset: String(page * PAGE_SIZE),
    limit: String(PAGE_SIZE),
    ...(status ? { status } : {}),
    ...(searchQuery ? { q: searchQuery } : {}),
  }).toString();

  const cases = useQuery({
    queryKey: ["cases", page, status, searchQuery],
    queryFn: async () => PageSchema.parse(await api<unknown>(`/api/cases?${query}`)),
    placeholderData: keepPreviousData,
  });

  const projects = useQuery({
    queryKey: ["projects"],
    enabled: isAdmin && panelOpen,
    queryFn: async () => ProjectListSchema.parse(await api<unknown>("/api/projects")),
  });

  const addToProject = useMutation({
    mutationFn: async () => {
      const ids = [...selected];
      const body = projectChoice === "new"
        ? { case_ids: ids, project_name: newName.trim() }
        : { case_ids: ids, project_id: Number(projectChoice) };
      return AddResultSchema.parse(await api<unknown>("/api/projects/accounts-from-cases", {
        method: "POST",
        body: JSON.stringify(body),
      }));
    },
    onSuccess: (r) => {
      toast.success(
        `Added ${r.added.length} account${r.added.length === 1 ? "" : "s"} to ${r.project_name}. ` +
        `${r.already_present.length} already in the project` +
        (r.missing_case_ids.length ? `; ${r.missing_case_ids.length} case(s) not found.` : "."),
      );
      setSelected(new Set());
      setPanelOpen(false);
      setNewName("");
      qc.invalidateQueries({ queryKey: ["projects"] });
    },
  });

  // The build runs on the server. This query polls its progress while it runs, and reports the result when it ends.
  const buildStatus = useQuery({
    queryKey: ["cases-build-status"],
    enabled: isAdmin,
    queryFn: async () => BuildStatusSchema.parse(await api<unknown>("/api/cases/build/status")),
    refetchInterval: (q) => (q.state.data?.running ? 1000 : false),
  });
  const buildRunning = buildStatus.data?.running ?? false;
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !buildRunning) {
      const s = buildStatus.data;
      if (s?.error) toast.error(`Case build failed: ${s.error}`);
      else if (s?.summary) {
        toast.success(
          `Built cases: ${s.summary.created} new, ${s.summary.added} updated, ${s.summary.merged} merged, ` +
          `${s.summary.unchanged} unchanged` +
          (s.summary.deferred ? `, ${s.summary.deferred} waiting for a running case` : "") + ".",
        );
      }
      qc.invalidateQueries({ queryKey: ["cases"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    }
    wasRunning.current = buildRunning;
  }, [buildRunning, buildStatus.data, qc, toast]);

  const build = useMutation({
    mutationFn: async () => { await api<unknown>("/api/cases/build", { method: "POST" }); },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cases-build-status"] });
    },
    onError: (e) => {
      toast.error(e instanceof ApiError && e.status === 409
        ? "A case build is already running."
        : "Could not start the case build.");
    },
  });

  const runSelected = useMutation({
    mutationFn: async () => RunResultSchema.parse(await api<unknown>("/api/cases/run", {
      method: "POST",
      body: JSON.stringify({ case_ids: [...selected] }),
    })),
    onSuccess: (r) => {
      const skipped = r.skipped.length;
      toast.success(`Started ${r.queued} audit timeline${r.queued === 1 ? "" : "s"}.` +
        (skipped ? ` ${skipped} skipped (not waiting to start).` : ""));
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["cases"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: () => toast.error("Could not start the audit timelines."),
  });

  const canAdd = projectChoice !== "new" || validProjectName(newName);

  const columns: Column<Case>[] = [
    { field: "id", headerName: "Case", cellClassName: "font-semibold", valueFormatter: (v: number) => `Case ${v}` },
    { field: "alert_id", headerName: "Alert", cellClassName: "text-ink-600", valueFormatter: (v: number) => `Alert ${v}` },
    { field: "status", headerName: "Status", renderCell: ({ row }) => <StatusBadge status={row.status} plain /> },
    {
      field: "risk_score", headerName: "Score", type: "number", align: "left", headerAlign: "left",
      cellClassName: "font-semibold", valueFormatter: (v: number) => v.toFixed(2),
    },
    {
      field: "open", headerName: "", width: 90, align: "right",
      renderCell: () => <span className="font-medium text-brand-600">Open</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Cases (${cases.data?.total ?? 0})`}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {isAdmin && (
              <button className={buttonClass("secondary")} disabled={build.isPending || buildRunning}
                      onClick={() => build.mutate()}>
                {build.isPending || buildRunning ? "Building…" : "Build cases"}
              </button>
            )}
            <input
              type="search"
              aria-label="Search cases"
              placeholder="Search case or alert number…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); setSelected(new Set()); }}
              className="w-64 rounded-lg bg-white px-3 py-2 text-sm text-ink-900 ring-1 ring-line outline-none focus:ring-2 focus:ring-brand-500"
            />
            <div className="relative">
              <select
                aria-label="Status"
                value={status}
                onChange={(e) => { setStatus(e.target.value); setPage(0); setSelected(new Set()); }}
                className="appearance-none rounded-lg bg-white py-2 pl-3 pr-9 text-sm text-ink-900 ring-1 ring-line outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="">All statuses</option>
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_NAMES[s] ?? s.replace(/_/g, " ")}</option>)}
              </select>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                   strokeLinecap="round" strokeLinejoin="round" aria-hidden
                   className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-400">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>
        }
      />

      {buildRunning && (
        <Card>
          <div role="progressbar" aria-label="Case build progress" aria-valuemin={0} aria-valuemax={buildStatus.data?.total ?? 0}
               aria-valuenow={buildStatus.data?.done ?? 0} className="space-y-2 text-sm">
            <div className="flex items-center justify-between text-ink-600">
              <span>Building cases…</span>
              <span>
                {buildStatus.data && buildStatus.data.total > 0
                  ? `${buildStatus.data.done} of ${buildStatus.data.total} account groups`
                  : "Reading alerts…"}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-brand-600 transition-all"
                style={{
                  width: buildStatus.data && buildStatus.data.total > 0
                    ? `${Math.round((buildStatus.data.done / buildStatus.data.total) * 100)}%`
                    : "5%",
                }}
              />
            </div>
          </div>
        </Card>
      )}
      {cases.isError && <ErrorState text="Could not load cases." />}
      {cases.isLoading && <p className="text-ink-600">Loading cases...</p>}

      {isAdmin && selected.size > 0 && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="font-medium text-ink-900">{selected.size} case{selected.size === 1 ? "" : "s"} selected</span>
            <div className="flex gap-2">
              <button className={buttonClass()} disabled={runSelected.isPending}
                      onClick={() => runSelected.mutate()}>
                {runSelected.isPending ? "Starting…" : "Run audit timeline"}
              </button>
              <button className={buttonClass("secondary")} onClick={() => setSelected(new Set())}>Clear</button>
              <button className={buttonClass()} onClick={() => setPanelOpen((open) => !open)}>Add to project</button>
            </div>
          </div>
          {panelOpen && (
            <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4 text-sm">
              <label className="flex min-w-56 flex-col font-medium text-ink-900">
                Project
                <select
                  className="mt-1.5 rounded-lg bg-white px-3 py-2 text-ink-900 ring-1 ring-line"
                  value={projectChoice}
                  onChange={(e) => setProjectChoice(e.target.value)}
                >
                  <option value="new">New project…</option>
                  {projects.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              {projectChoice === "new" && (
                <label className="flex min-w-64 flex-1 flex-col font-medium text-ink-900">
                  New project name (3+ characters)
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    maxLength={120}
                    className="mt-1.5 rounded-lg bg-white px-3 py-2 text-ink-900 ring-1 ring-line outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </label>
              )}
              <button
                className={buttonClass()}
                disabled={!canAdd || addToProject.isPending}
                onClick={() => addToProject.mutate()}
              >
                Add accounts
              </button>
              {addToProject.isError && <span className="text-brand-600">Could not add the accounts.</span>}
            </div>
          )}
        </Card>
      )}

      {cases.data && (
        <Card flush>
          <DataTable<Case>
            label="Cases"
            rows={cases.data.items}
            columns={columns}
            empty="No cases match this filter."
            onRowClick={(c) => navigate(`/cases/${c.id}`)}
            loading={cases.isFetching}
            server={{
              total: cases.data.total, page, pageSize: PAGE_SIZE,
              onPageChange: (p) => { setPage(p); setSelected(new Set()); },
            }}
            selection={isAdmin ? { ids: [...selected], onChange: (ids) => setSelected(new Set(ids.map(Number))) } : undefined}
          />
        </Card>
      )}
    </div>
  );
}
