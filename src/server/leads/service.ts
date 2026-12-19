import { LeadSubmissionSchema, reportPath, type EmailOutcome, type LeadResponse } from "@/domain";
import type { EmailConfigResult, StorageConfigResult } from "../config";
import { buildReportEmail } from "../email/report-email";
import type { SendEmail } from "../email/send-email";
import type { GuardStore } from "../guard-store";
import { consumeClientRateLimit, hashEmailKey, utcDayStart } from "../request-guard";
import type { ReportStore } from "../reports/report-store";
import { getPublicReport, newRandomId, type ServiceResult } from "../reports/service";
import type { LeadStore } from "./lead-store";

/**
 * Lead capture. Order: validate → config → per-IP rate limit → the report must exist → store the
 * lead (a repeat updates the same row) → email. The lead is always stored before any email is
 * attempted, and an email failure never removes it. The response says exactly what happened to
 * the email; "sent" means the provider accepted it, which is all we can know.
 */

/** A request still "sending" after this long is assumed to have crashed and may be retried. */
export const EMAIL_STALE_AFTER_MS = 2 * 60 * 1000;
/** Send attempts per lead, across repeat submissions. */
export const MAX_EMAIL_ATTEMPTS = 3;

export interface LeadDeps {
  storage: StorageConfigResult;
  email: EmailConfigResult;
  reports: ReportStore | null;
  leads: LeadStore | null;
  guard: GuardStore | null;
  sendEmail: SendEmail | null;
  clientIp: string | null;
  now: Date;
  newId?: () => string;
}

const error = (httpStatus: number, message: string): ServiceResult<LeadResponse> => ({
  httpStatus,
  body: { status: "error", message },
});

const SAVED = "We've saved your details.";
const EMAIL_MESSAGES: Readonly<Record<EmailOutcome, string>> = {
  sent: "We've sent the report link to your inbox. If it hasn't arrived in a few minutes, check your spam folder.",
  already_sent: "We've already sent this report to that address, so we haven't sent it again.",
  in_progress: `${SAVED} Your email is already being sent.`,
  unconfirmed: `${SAVED} We couldn't confirm that the email was sent. If it doesn't arrive, here is the link to your report:`,
  failed: `${SAVED} We couldn't send the email, so here is the link to your report:`,
  not_configured: `${SAVED} Email isn't set up on this site yet, so nothing was sent. Here is the link to your report:`,
  limit_reached: `${SAVED} We've reached today's email limit, so nothing was sent. Here is the link to your report:`,
};

export async function submitLead(body: unknown, deps: LeadDeps): Promise<ServiceResult<LeadResponse>> {
  const parsed = LeadSubmissionSchema.safeParse(body);
  if (!parsed.success) return error(400, "Please check your email address and try again.");
  const lead = parsed.data;

  if (!deps.storage.enabled || !deps.reports || !deps.leads || !deps.guard) {
    return error(503, "We can't save your details right now. Nothing was stored. Please try again later.");
  }
  const { guard, leads, storage } = { guard: deps.guard, leads: deps.leads, storage: deps.storage.config };

  const allowed = await consumeClientRateLimit(guard, {
    scope: "lead",
    clientIp: deps.clientIp,
    salt: storage.RATE_LIMIT_SALT,
    limit: storage.LEAD_RATE_LIMIT_PER_HOUR,
    now: deps.now,
  });
  if (!allowed) return error(429, "Too many requests from your network. Nothing was stored. Please try again later.");

  const report = await getPublicReport(lead.reportId, deps.reports);
  if (!report) return error(404, "We couldn't find that report. Nothing was stored.");

  const email = lead.email.trim().toLowerCase();
  const { leadId, emailStatus } = await leads.upsertLead({
    id: (deps.newId ?? newRandomId)(),
    reportId: report.id,
    email,
    company: lead.company ?? null,
    role: lead.role ?? null,
    spendBand: lead.spendBand ?? null,
    intent: lead.intent,
    now: deps.now,
  });

  const path = reportPath(report.id);
  const ok = (outcome: EmailOutcome): ServiceResult<LeadResponse> => ({
    httpStatus: 200,
    body: { status: "ok", email: outcome, message: EMAIL_MESSAGES[outcome], reportPath: path },
  });

  if (emailStatus === "sent") return ok("already_sent");

  if (!deps.email.enabled || !deps.sendEmail) {
    if (emailStatus !== "sending") await leads.recordEmail({ leadId, status: "not_configured", now: deps.now });
    return ok("not_configured");
  }
  const emailConfig = deps.email.config;

  // Daily limits before claiming, so a refused send doesn't use up one of the lead's attempts.
  // Both are counted in rate_limits; the recipient key is a salted hash, never the address.
  const day = utcDayStart(deps.now);
  const recipientOk = await guard.consumeRateLimit({
    scope: "email_recipient",
    keyHash: hashEmailKey(email, storage.RATE_LIMIT_SALT),
    windowStart: day,
    limit: emailConfig.EMAIL_PER_RECIPIENT_DAILY_LIMIT,
  });
  const globalOk =
    recipientOk &&
    (await guard.consumeRateLimit({
      scope: "email_daily",
      keyHash: "global",
      windowStart: day,
      limit: emailConfig.EMAIL_DAILY_LIMIT,
    }));
  if (!globalOk) {
    if (emailStatus !== "sending") await leads.recordEmail({ leadId, status: "limit_reached", now: deps.now });
    return ok("limit_reached");
  }

  const claimed = await leads.claimEmail({
    leadId,
    now: deps.now,
    staleBefore: new Date(deps.now.getTime() - EMAIL_STALE_AFTER_MS),
    maxAttempts: MAX_EMAIL_ATTEMPTS,
  });
  if (!claimed) return ok(emailStatus === "sending" ? "in_progress" : "failed");

  const content = buildReportEmail({
    intent: lead.intent,
    reportUrl: `${emailConfig.SITE_URL}${path}`,
    monthlySavingsUsd: report.report.totals.savingsMonthlyUsd.beforeCommitment,
  });
  const sent = await deps.sendEmail({ to: email, content, idempotencyKey: `lead-${leadId}` });

  if (sent.ok) {
    await leads.recordEmail({ leadId, status: "sent", messageId: sent.messageId, now: deps.now });
    return ok("sent");
  }
  await leads.recordEmail({ leadId, status: "failed", error: sent.error.slice(0, 64), now: deps.now });
  return ok(sent.uncertain ? "unconfirmed" : "failed");
}
