import { z } from "zod";
import { EMAIL_OUTCOMES, ReportIdSchema, reportPath, type Lead, type Workload } from "@/domain";

/**
 * What the results page can do with a report: email it (lead capture) and share it. Both need a
 * saved report, which is created on first use by sending the workload to POST /api/reports. The
 * server recomputes the results itself; nothing calculated here is stored.
 */
export type ActionResult = { ok: boolean; message: string; url?: string };

export interface ReportActions {
  submitLead(lead: Lead): Promise<ActionResult>;
  createShareLink(): Promise<ActionResult>;
}

const REQUEST_TIMEOUT_MS = 20_000;
const NETWORK_ERROR = "We couldn't reach the server. Check your connection and try again.";

const SavedReportSchema = z.object({ status: z.literal("ok"), id: ReportIdSchema });
const LeadOkSchema = z.object({ status: z.literal("ok"), email: z.enum(EMAIL_OUTCOMES), message: z.string() });
const ErrorSchema = z.object({ message: z.string() });

async function postJson(url: string, body: unknown): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return response.json().catch(() => null);
}

const errorMessage = (body: unknown, fallback: string) => ErrorSchema.safeParse(body).data?.message ?? fallback;

const absoluteUrl = (path: string) => new URL(path, window.location.origin).toString();

/**
 * Actions for a report that is either already saved (shared page) or still only on screen (the
 * calculator). The saved id is remembered, so sharing and then emailing stores one report.
 */
export function createReportActions(source: { reportId: string } | { workload: Workload }): ReportActions {
  let saved: Promise<{ ok: true; id: string } | { ok: false; message: string }> | null =
    "reportId" in source ? Promise.resolve({ ok: true, id: source.reportId }) : null;

  function ensureSaved() {
    if (!saved && "workload" in source) {
      saved = postJson("/api/reports", source.workload)
        .then((body) => {
          const parsed = SavedReportSchema.safeParse(body);
          return parsed.success
            ? ({ ok: true, id: parsed.data.id } as const)
            : ({ ok: false, message: errorMessage(body, "We couldn't save your report. Please try again.") } as const);
        })
        .catch(() => ({ ok: false, message: NETWORK_ERROR }) as const);
      // Let a later click retry after a failure.
      void saved.then((result) => {
        if (!result.ok) saved = null;
      });
    }
    return saved ?? Promise.resolve({ ok: false, message: "We couldn't save your report." } as const);
  }

  return {
    async createShareLink() {
      const report = await ensureSaved();
      if (!report.ok) return { ok: false, message: report.message };
      return { ok: true, message: "Anyone with this link can view the report:", url: absoluteUrl(reportPath(report.id)) };
    },

    async submitLead(lead) {
      const report = await ensureSaved();
      if (!report.ok) return { ok: false, message: `${report.message} Nothing was sent.` };
      const url = absoluteUrl(reportPath(report.id));
      try {
        const body = await postJson("/api/leads", { ...lead, reportId: report.id });
        const parsed = LeadOkSchema.safeParse(body);
        if (!parsed.success) return { ok: false, message: errorMessage(body, "We couldn't save your details. Please try again.") };
        const delivered = parsed.data.email === "sent" || parsed.data.email === "already_sent" || parsed.data.email === "in_progress";
        return { ok: delivered, message: parsed.data.message, url };
      } catch {
        // The request may or may not have reached us, so make no claim about what was stored.
        return { ok: false, message: NETWORK_ERROR };
      }
    },
  };
}
