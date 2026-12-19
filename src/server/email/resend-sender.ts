import "server-only";
import { Resend } from "resend";
import type { EmailConfig } from "../config";
import type { SendEmail } from "./send-email";

/**
 * Resend sender. One attempt, bounded by EMAIL_TIMEOUT_MS. The idempotency key is per lead, so a
 * retry after a timeout (when the first request may have gone through) can't send a second copy
 * while Resend remembers the key.
 */
export function createResendSender(config: EmailConfig): SendEmail {
  const resend = new Resend(config.RESEND_API_KEY);
  return async ({ to, content, idempotencyKey }) => {
    try {
      const { data, error } = await resend.emails.send(
        { from: config.EMAIL_FROM, to, subject: content.subject, text: content.text, html: content.html },
        { idempotencyKey, signal: AbortSignal.timeout(config.EMAIL_TIMEOUT_MS) },
      );
      if (error) return { ok: false, error: error.name };
      return { ok: true, messageId: data.id };
    } catch (caught) {
      const timedOut = caught instanceof Error && (caught.name === "TimeoutError" || caught.name === "AbortError");
      return { ok: false, error: timedOut ? "timeout" : "network_error", uncertain: true };
    }
  };
}
