import { describe, expect, it } from "vitest";
import { readEmailConfig } from "../config";
import { buildReportEmail } from "./report-email";

describe("report email", () => {
  it("contains the link and a stored figure, escaped in HTML", () => {
    const email = buildReportEmail({
      intent: "save_report",
      reportUrl: "https://tokenwise.example.com/reports/abc?x=<script>",
      monthlySavingsUsd: 1234.4,
    });
    expect(email.text).toContain("https://tokenwise.example.com/reports/abc?x=<script>");
    expect(email.text).toContain("$1,234 a month");
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
  });

  it("leaves out the savings line when there are no savings", () => {
    const email = buildReportEmail({ intent: "price_drop_alert", reportUrl: "https://x.test/r", monthlySavingsUsd: 0 });
    expect(email.text).not.toContain("savings");
    expect(email.subject).toMatch(/price-drop/);
  });
});

describe("email configuration", () => {
  const env = { RESEND_API_KEY: "re_x", EMAIL_FROM: "TokenWise <a@b.com>", SITE_URL: "https://tokenwise.example.com/" };

  it("trims the trailing slash from SITE_URL and applies defaults", () => {
    const config = readEmailConfig(env);
    expect(config).toMatchObject({
      enabled: true,
      config: { SITE_URL: "https://tokenwise.example.com", EMAIL_DAILY_LIMIT: 100, EMAIL_PER_RECIPIENT_DAILY_LIMIT: 3 },
    });
  });

  it("is off when anything required is missing or SITE_URL isn't http(s)", () => {
    expect(readEmailConfig({ ...env, RESEND_API_KEY: "" })).toMatchObject({ enabled: false, missing: ["RESEND_API_KEY"] });
    expect(readEmailConfig({ ...env, SITE_URL: "javascript:alert(1)" })).toMatchObject({ enabled: false });
  });
});
