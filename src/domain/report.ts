import { z } from "zod";
import { LeadSchema } from "./lead";

/**
 * Public report ids: 16 random bytes, base64url without padding (22 characters). The id is the
 * only thing protecting a report, so anything else is rejected before touching the database.
 */
export const REPORT_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;
export const ReportIdSchema = z.string().regex(REPORT_ID_PATTERN);
export type ReportId = z.infer<typeof ReportIdSchema>;

/** Path of a report's public page. */
export const reportPath = (id: ReportId) => `/reports/${id}`;

/** POST /api/leads body: the lead form plus the saved report it refers to. */
export const LeadSubmissionSchema = LeadSchema.extend({ reportId: ReportIdSchema });
export type LeadSubmissionInput = z.input<typeof LeadSubmissionSchema>;
export type LeadSubmission = z.output<typeof LeadSubmissionSchema>;

/**
 * What happened to the email for a lead. "sent" means the email provider accepted it; delivery
 * to the inbox can't be confirmed from here, and the UI never says it was delivered.
 * "unconfirmed" means the request timed out or the connection dropped, so it may or may not
 * have been accepted.
 */
export const EMAIL_OUTCOMES = [
  "sent",
  "already_sent",
  "in_progress",
  "unconfirmed",
  "failed",
  "not_configured",
  "limit_reached",
] as const;
export type EmailOutcome = (typeof EMAIL_OUTCOMES)[number];

export type CreateReportResponse =
  | { status: "ok"; id: ReportId; path: string }
  | { status: "error"; message: string };

export type LeadResponse =
  | { status: "ok"; email: EmailOutcome; message: string; reportPath: string }
  | { status: "error"; message: string };
