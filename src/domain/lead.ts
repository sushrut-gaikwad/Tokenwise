import { z } from "zod";

/**
 * Lead capture contract, shared by the results page and the (future) lead endpoint. Email is
 * asked for only after the user has seen their results. Company and email are never shown on a
 * public shared report.
 */
export const SPEND_BANDS = ["under_1k", "1k_10k", "10k_50k", "over_50k"] as const;
export const SpendBandSchema = z.enum(SPEND_BANDS);
export type SpendBand = z.infer<typeof SpendBandSchema>;

export const SPEND_BAND_LABELS: Readonly<Record<SpendBand, string>> = {
  under_1k: "Under $1,000 a month",
  "1k_10k": "$1,000–$10,000 a month",
  "10k_50k": "$10,000–$50,000 a month",
  over_50k: "Over $50,000 a month",
};

export const LEAD_INTENTS = ["save_report", "consultation", "price_drop_alert"] as const;
export const LeadIntentSchema = z.enum(LEAD_INTENTS);
export type LeadIntent = z.infer<typeof LeadIntentSchema>;

export const LEAD_LIMITS = { email: 254, company: 100, role: 100 } as const;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .transform((value) => (value === "" ? undefined : value))
    .optional();

export const LeadSchema = z.strictObject({
  email: z.string().trim().max(LEAD_LIMITS.email).pipe(z.email("Enter a valid email address")),
  company: optionalText(LEAD_LIMITS.company),
  role: optionalText(LEAD_LIMITS.role),
  spendBand: z
    .union([SpendBandSchema, z.literal("")])
    .transform((value) => (value === "" ? undefined : value))
    .optional(),
  intent: LeadIntentSchema,
});
export type LeadInput = z.input<typeof LeadSchema>;
export type Lead = z.output<typeof LeadSchema>;
