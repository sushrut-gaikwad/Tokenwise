import type { LeadIntent } from "@/domain";

/**
 * Content of the transactional email. Pure, so it can be tested. The only dynamic values are the
 * report link (built from SITE_URL and a validated id) and a figure from the stored report; no
 * visitor-typed text is included, so the form can't be used to send arbitrary content.
 */

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

const usd = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const INTRO: Readonly<Record<LeadIntent, { subject: string; lead: string }>> = {
  save_report: {
    subject: "Your TokenWise report",
    lead: "Here is the link to the LLM cost report you saved on TokenWise.",
  },
  consultation: {
    subject: "Your TokenWise report and call request",
    lead: "Thanks for asking to talk to Meterline about your LLM costs. We've recorded your request. Here is the report it refers to.",
  },
  price_drop_alert: {
    subject: "You're on the TokenWise price-drop list",
    lead: "You asked to hear about price drops for the models in your TokenWise report. Here is the report for reference.",
  },
};

export function buildReportEmail(input: {
  intent: LeadIntent;
  reportUrl: string;
  /** Monthly savings before Meterline's commitment discount, as stored in the report. */
  monthlySavingsUsd: number | null;
}): EmailContent {
  const intro = INTRO[input.intent];
  const savings =
    input.monthlySavingsUsd !== null && Number.isFinite(input.monthlySavingsUsd) && input.monthlySavingsUsd > 0
      ? `The report estimates savings of about ${usd(input.monthlySavingsUsd)} a month before any committed-capacity discount.`
      : null;
  const footer =
    "You received this because this address was entered on TokenWise. If that wasn't you, you can ignore this email.";

  const text = [intro.lead, savings, `View your report: ${input.reportUrl}`, "", footer].filter((l) => l !== null).join("\n\n");

  const url = escapeHtml(input.reportUrl);
  const html = `<!doctype html>
<html lang="en"><body style="font-family:Arial,Helvetica,sans-serif;color:#18181b;line-height:1.5;max-width:560px;margin:0 auto;padding:24px">
<p>${escapeHtml(intro.lead)}</p>
${savings ? `<p>${escapeHtml(savings)}</p>` : ""}
<p><a href="${url}" style="display:inline-block;background:#115e59;color:#ffffff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:bold">View your report</a></p>
<p style="font-size:13px;color:#52525b">Or copy this link: ${url}</p>
<p style="font-size:12px;color:#71717a">${escapeHtml(footer)}</p>
</body></html>`;

  return { subject: intro.subject, text, html };
}
