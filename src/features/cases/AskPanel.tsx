import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../api/client";
import { AskSchema, type AskAnswer } from "../../api/schemas";
import { buttonClass, Card, ErrorState } from "../../components/ui";
import { cleanText, displayName, partyLabel } from "../../lib/labels";

type Turn = { question: string; reply: AskAnswer };

/** The API's reason (for example the LLM rate limit), or a generic line. */
export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    try {
      const detail = (JSON.parse(error.message) as { detail?: unknown }).detail;
      if (typeof detail === "string") return detail;
    } catch {
      // not JSON: fall through
    }
  }
  return "The assistant could not answer. Try again shortly.";
}

/** Replaces party tokens (PARTY_001) with the names from the case's identity map, as the SAR view does ("Party 001"
 * when a token has no name), and cleans ids and dashes out of the model's text. */
export function withNames(text: string, identities: Record<string, string> = {}): string {
  return cleanText(text).replace(/PARTY_\d{3}/g, (t) => identities[t] ?? partyLabel(t));
}

/**
 * "Ask the case" (plan.md section 25, phase 1.4). The backend agent answers with the case's read-only tools and
 * lists the tools it called; every question and tool call is in the audit timeline.
 */
export default function AskPanel({ caseId, identities }: { caseId: number; identities?: Record<string, string> }) {
  const qc = useQueryClient();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const ask = useMutation({
    mutationFn: async (q: string) =>
      AskSchema.parse(await api<unknown>(`/api/cases/${caseId}/ask`, { method: "POST", body: JSON.stringify({ question: q }) })),
    onSuccess: (reply, q) => {
      setTurns((t) => [...t, { question: q, reply }]);
      setQuestion("");
      qc.invalidateQueries({ queryKey: ["events", caseId] });
    },
  });
  const canAsk = question.trim().length >= 3 && !ask.isPending;

  return (
    <Card title="Ask the case">
      <div className="space-y-4 text-sm">
        {turns.map((t, i) => (
          <div key={i} className="space-y-2">
            <p className="font-medium text-ink-900">{t.question}</p>
            <p className="whitespace-pre-wrap text-ink-600">{withNames(t.reply.answer, identities)}</p>
            {t.reply.cited_txn_ids.length > 0 && (
              <p className="text-xs text-ink-400">Transactions: {t.reply.cited_txn_ids.join(", ")}</p>
            )}
            {t.reply.tool_calls.length > 0 && (
              <ul className="text-xs text-ink-400">
                {t.reply.tool_calls.map((c, j) => (
                  <li key={j}>
                    {c.ok ? "✓" : "✗"} {displayName(c.tool)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {ask.isError && <ErrorState text={errorText(ask.error)} />}
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (canAsk) ask.mutate(question.trim());
          }}
        >
          <textarea
            aria-label="Question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={1000}
            rows={2}
            placeholder="For example: which counterparties received funds within 24 hours of the deposit?"
            className="rounded-lg bg-white px-3 py-2 text-ink-900 ring-1 ring-line"
          />
          <div>
            <button type="submit" disabled={!canAsk} className={buttonClass()}>
              {ask.isPending ? "Thinking…" : "Ask"}
            </button>
          </div>
        </form>
      </div>
    </Card>
  );
}
