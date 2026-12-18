import type { Lead } from "@/domain";

/**
 * Integration points for lead capture and sharing. The results page calls these; the backend
 * (Neon storage, transactional email, public report URLs) will provide a real implementation.
 * Until then the placeholder says plainly that nothing was sent or stored.
 */
export type ActionResult = { ok: true; message: string } | { ok: false; message: string };

export interface ReportActions {
  submitLead(lead: Lead): Promise<ActionResult>;
  createShareLink(): Promise<ActionResult & { url?: string }>;
}

export const NOT_YET_AVAILABLE: ReportActions = {
  async submitLead(lead) {
    const what =
      lead.intent === "price_drop_alert"
        ? "Price-drop alerts aren't available yet"
        : lead.intent === "consultation"
          ? "Booking a call isn't available yet"
          : "Emailing reports isn't available yet";
    return { ok: false, message: `${what}. Nothing was sent or stored.` };
  },
  async createShareLink() {
    return { ok: false, message: "Shareable links aren't available yet. Nothing was stored." };
  },
};
