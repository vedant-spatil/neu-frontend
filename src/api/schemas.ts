import { z } from "zod";

export const AlertSchema = z.object({
  id: z.number(),
  account_id: z.string(),
  amount: z.number(),
  ts: z.string(),
  risk_score: z.number(),
  rules: z.array(z.string()),
});
export type Alert = z.infer<typeof AlertSchema>;

export const CaseSchema = z.object({
  id: z.number(),
  alert_id: z.number(),
  status: z.string(),
  risk_score: z.number(),
  assignee_id: z.number().nullable().optional(),
  members_changed: z.boolean().optional(),
});
export type Case = z.infer<typeof CaseSchema>;

export const GraphSchema = z.object({
  elements: z.object({
    nodes: z.array(z.object({ data: z.record(z.any()) })),
    edges: z.array(z.object({ data: z.record(z.any()) })),
  }),
});

export const UserSchema = z.object({
  id: z.number(),
  email: z.string(),
  role: z.string(),
  has_avatar: z.boolean().optional(),
});
export const TokenSchema = z.object({ access_token: z.string(), token_type: z.string() });

export const TrendsSchema = z.object({
  alerts_by_day: z.array(z.object({ day: z.string(), alerts: z.number() })),
  activity_by_day: z.array(
    z.object({ day: z.string(), cases_opened: z.number(), approved: z.number(), closed: z.number() }),
  ),
});
export type Trends = z.infer<typeof TrendsSchema>;

// Admin and QA (projects, QA evaluations, admin review). Mirrors app/api/routers/projects.py and users.py.
export const RoleSchema = z.enum(["admin", "qa"]);
export type Role = z.infer<typeof RoleSchema>;

export const ProjectSummarySchema = z.object({
  id: z.number(),
  name: z.string(),
  members: z.number().optional(),
  accounts: z.number().optional(),
  created_at: z.string().nullable().optional(),
});
export type ProjectSummary = z.infer<typeof ProjectSummarySchema>;

export const ProjectDetailSchema = z.object({
  id: z.number(),
  name: z.string(),
  members: z.array(z.object({ user_id: z.number(), email: z.string() })),
  accounts: z.array(z.string()),
});
export type ProjectDetail = z.infer<typeof ProjectDetailSchema>;

export const UserOptionSchema = z.object({ id: z.number(), email: z.string(), role: z.string() });
export type UserOption = z.infer<typeof UserOptionSchema>;

export const EvaluationSchema = z.object({
  id: z.number(),
  project_id: z.number(),
  account_id: z.string(),
  source: z.string(),
  status: z.string(),
  tags: z.array(z.string()),
  notes: z.string(),
  case_id: z.number().nullable(),
  qa_user_id: z.number().nullable(),
  reject_reason: z.string().nullable(),
});
export type Evaluation = z.infer<typeof EvaluationSchema>;

export const TagsSchema = z.object({ tags: z.array(z.string()), typology_prefix: z.string() });

export const QaAccountSchema = z.object({
  account_id: z.string(),
  evaluation_id: z.number().nullable(),
  status: z.string(),
  source: z.string().nullable(),
});
export type QaAccount = z.infer<typeof QaAccountSchema>;

// Case-workflow telemetry from CloudWatch Logs (app/services/observability.py). Optional fields are absent when the
// observability log group is not configured.
/** POST /api/cases/{id}/ask: the assistant's answer (party tokens, mapped to names on the page) and its tool calls. */
export const AskSchema = z.object({
  answer: z.string(),
  cited_txn_ids: z.array(z.number()),
  tool_calls: z.array(z.object({ tool: z.string(), args: z.record(z.any()), ok: z.boolean() })),
});
export type AskAnswer = z.infer<typeof AskSchema>;

export const ObservabilitySchema = z.object({
  enabled: z.boolean(),
  window_hours: z.number().optional(),
  case_runs: z.number().optional(),
  errors: z.number().optional(),
  p95_ms: z.number().nullable().optional(),
  nodes: z
    .array(z.object({ node: z.string(), count: z.number(), p95_ms: z.number().nullable(), errors: z.number() }))
    .optional(),
  error_types: z.array(z.object({ error_type: z.string(), count: z.number() })).optional(),
  recent: z
    .array(
      z.object({
        time: z.string(),
        case_id: z.number().nullable(),
        attempt: z.number(),
        status: z.string(),
        duration_ms: z.number().nullable(),
      }),
    )
    .optional(),
  // Panels whose log query was rejected; the rest of the page still renders.
  skipped_panels: z.array(z.string()).optional(),
  // LLM usage (plan.md section 25, phase 2). All optional, so the page still renders on an older API.
  llm: z
    .object({
      calls: z.number(),
      input_tokens: z.number(),
      output_tokens: z.number(),
      cost_usd: z.number(),
      cache_hits: z.number(),
      cache_hit_rate: z.number().nullable(),
      errors: z.number(),
      throttled: z.number(),
      truncated: z.number(),
      cases: z.number(),
      tokens_per_case_avg: z.number().nullable(),
      tokens_per_case_p95: z.number().nullable(),
      cost_per_case_avg: z.number().nullable(),
      daily_budget: z.number().nullable(),
      budget_used_pct: z.number().nullable(),
      approved_cases: z.number().optional(),
      cost_per_approved_sar: z.number().nullable().optional(),
    })
    .optional(),
  llm_agents: z
    .array(
      z.object({
        agent: z.string(),
        calls: z.number(),
        input_tokens: z.number(),
        output_tokens: z.number(),
        cost_usd: z.number(),
        p95_ms: z.number().nullable(),
        throttled: z.number(),
        retries: z.number(),
        errors: z.number(),
        cache_hits: z.number(),
        truncated: z.number(),
        share: z.number(),
      }),
    )
    .optional(),
  llm_models: z
    .array(z.object({ model: z.string(), calls: z.number(), input_tokens: z.number(), output_tokens: z.number(), cost_usd: z.number() }))
    .optional(),
  llm_trend: z
    .array(z.object({ time: z.string(), input_tokens: z.number(), output_tokens: z.number(), cost_usd: z.number() }))
    .optional(),
  top_cases: z
    .array(z.object({ case_id: z.number(), tokens: z.number(), cost_usd: z.number(), calls: z.number() }))
    .optional(),
  mcp_tools: z
    .array(z.object({ tool: z.string(), calls: z.number(), p95_ms: z.number().nullable(), errors: z.number() }))
    .optional(),
  ask: z
    .object({ questions: z.number(), avg_tool_calls: z.number().nullable(), p95_ms: z.number().nullable() })
    .optional(),
});
export type Observability = z.infer<typeof ObservabilitySchema>;
