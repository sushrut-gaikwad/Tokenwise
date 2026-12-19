import type { EmailContent } from "./report-email";

/**
 * Sends one email. Implemented with Resend in production and with fakes in tests.
 * `uncertain` marks failures where the provider may still have accepted the email (timeouts,
 * dropped connections), so the UI never claims either outcome.
 */
export type SendEmailResult =
  | { ok: true; messageId: string }
  | { ok: false; error: string; uncertain?: boolean };

export type SendEmail = (input: { to: string; content: EmailContent; idempotencyKey: string }) => Promise<SendEmailResult>;
