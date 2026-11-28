/** A rule name for display: underscores become spaces, so "R3_fan_in" shows as "R3 fan in". */
export function ruleLabel(rule: string): string {
  return rule.replace(/_/g, " ");
}

// Names that read better than the plain rewrite of their id.
const NAMES: Record<string, string> = {
  // Case workflow nodes (app/orchestration/graph.py) and audit events
  close_low: "Closed as low risk",
  load_counterparties: "Load counterparties",
  screen_one: "Screen party",
  join_branches: "Join branches",
  policy_grounding: "Policy passages",
  policy: "Policy passages",
  report_writer: "Report writer",
  sar_critic: "SAR critic",
  report_revise: "SAR revision",
  sar_skipped: "SAR skipped",
  await_human: "Awaiting review",
  identities_viewed: "Identities viewed",
  mcp: "MCP tool",
  ask: "Ask the case",
  // MCP tools
  graph_template: "Graph pattern",
  screen_party: "Screen party",
  score_account: "Account score",
  query_cases: "Query cases",
  case_events: "Case events",
  counterparties: "Counterparties",
};

const DASHES = /[‐-―−]/g; // hyphen look-alikes, en and em dashes
const SNAKE = /\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g; // report_writer, awaiting_review (not PARTY_001)

/**
 * A name for display from an id such as "report_writer" or "awaiting_review": a known label, or the id with
 * underscores and dashes turned into spaces and a capital first letter ("Report writer"). Never shows an underscore
 * or an em dash.
 */
export function displayName(id: string): string {
  if (NAMES[id]) return NAMES[id];
  const text = id.replace(/[_–—]+/g, " ").replace(DASHES, "-").replace(/\s+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Free text from the API or the model (a SAR narrative, an answer, a failure note): ids inside it are named as
 * displayName would, an em dash becomes a comma, and the other dash look-alikes (en dash, U+2011) become "-".
 * Party tokens (PARTY_001) are left for the identity lookup.
 */
export function cleanText(text: string): string {
  return text
    .replace(SNAKE, (id) => displayName(id).toLowerCase())
    .replace(/\s*—\s*/g, ", ")
    .replace(DASHES, "-");
}

/** A party token with no known name, for display: "PARTY_001" -> "Party 001". */
export function partyLabel(token: string): string {
  return token.replace(/^PARTY_(\d+)$/, "Party $1");
}
