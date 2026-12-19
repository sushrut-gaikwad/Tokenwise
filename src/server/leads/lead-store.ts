import { sql } from "drizzle-orm";
import type { ExecuteSql } from "../db/sql-guard-store";
import { leads } from "../db/schema";

export const LEAD_EMAIL_STATUSES = ["pending", "sending", "sent", "failed", "not_configured", "limit_reached"] as const;
export type LeadEmailStatus = (typeof LEAD_EMAIL_STATUSES)[number];

export interface NewLead {
  id: string;
  reportId: string;
  /** Already normalised (trimmed, lower-cased). */
  email: string;
  company: string | null;
  role: string | null;
  spendBand: string | null;
  intent: string;
  now: Date;
}

export interface LeadStore {
  /**
   * Inserts the lead, or, if this email already asked for this report with this intent, updates
   * the existing row (optional fields are only overwritten when given) and counts the repeat.
   */
  upsertLead(lead: NewLead): Promise<{ leadId: string; created: boolean; emailStatus: LeadEmailStatus }>;

  /**
   * Atomically takes the right to send this lead's email: only one request can move a row to
   * "sending". A row stuck in "sending" since before `staleBefore` (a crashed request) can be
   * taken again. Returns false if another request holds it, it was already sent, or the attempt
   * limit is reached.
   */
  claimEmail(input: { leadId: string; now: Date; staleBefore: Date; maxAttempts: number }): Promise<boolean>;

  /** Records the outcome. Only the provider's message id or a short error code is stored. */
  recordEmail(input: {
    leadId: string;
    status: Exclude<LeadEmailStatus, "pending" | "sending">;
    messageId?: string;
    error?: string;
    now: Date;
  }): Promise<void>;
}

const isStatus = (value: unknown): value is LeadEmailStatus =>
  typeof value === "string" && (LEAD_EMAIL_STATUSES as readonly string[]).includes(value);

export function createSqlLeadStore(execute: ExecuteSql): LeadStore {
  return {
    async upsertLead(lead) {
      const now = lead.now.toISOString();
      const result = await execute(sql`
        INSERT INTO ${leads} (id, report_id, email, company, role, spend_band, intent, created_at, updated_at)
        VALUES (${lead.id}, ${lead.reportId}, ${lead.email}, ${lead.company}, ${lead.role}, ${lead.spendBand},
                ${lead.intent}, ${now}, ${now})
        ON CONFLICT (report_id, email, intent)
        DO UPDATE SET
          company = COALESCE(EXCLUDED.company, ${leads}.company),
          role = COALESCE(EXCLUDED.role, ${leads}.role),
          spend_band = COALESCE(EXCLUDED.spend_band, ${leads}.spend_band),
          submissions = ${leads}.submissions + 1,
          updated_at = EXCLUDED.updated_at
        RETURNING id, email_status`);
      const row = result.rows[0] as { id?: unknown; email_status?: unknown } | undefined;
      if (!row || typeof row.id !== "string" || !isStatus(row.email_status)) {
        throw new Error("Lead upsert returned an unexpected row");
      }
      return { leadId: row.id, created: row.id === lead.id, emailStatus: row.email_status };
    },

    async claimEmail({ leadId, now, staleBefore, maxAttempts }) {
      const result = await execute(sql`
        UPDATE ${leads}
        SET email_status = 'sending',
            email_attempts = email_attempts + 1,
            email_last_attempt_at = ${now.toISOString()},
            updated_at = ${now.toISOString()}
        WHERE id = ${leadId}
          AND email_attempts < ${maxAttempts}
          AND (
            email_status IN ('pending', 'failed', 'not_configured', 'limit_reached')
            OR (email_status = 'sending' AND email_last_attempt_at < ${staleBefore.toISOString()})
          )
        RETURNING id`);
      return result.rows.length > 0;
    },

    async recordEmail({ leadId, status, messageId, error, now }) {
      await execute(sql`
        UPDATE ${leads}
        SET email_status = ${status},
            email_message_id = COALESCE(${messageId ?? null}, email_message_id),
            email_error = ${error ?? null},
            updated_at = ${now.toISOString()}
        WHERE id = ${leadId}`);
    },
  };
}
