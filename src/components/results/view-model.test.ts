import { describe, expect, it } from "vitest";
import type { WorkloadLine } from "@/domain";
import { optimiseWorkload, type OptimisationReport } from "@/engine";
import { FIXTURE_CATALOG, makeLine, rate, STRONG } from "@/engine/test-fixtures";
import { formatIsoDate, formatPercent, formatUsd } from "./format";
import { savingsBand, savingsShare } from "./view-model";

/** Reports come from the real engine on synthetic fixtures; the UI never computes savings. */
function report(line: Partial<WorkloadLine>, rated = true): OptimisationReport {
  return optimiseWorkload({ lines: [makeLine(line)] }, FIXTURE_CATALOG, rated ? [rate(STRONG, "chat", "strong")] : []);
}

describe("savingsBand", () => {
  it("is 'high' above $1,000/month of provider savings", () => {
    // Frontier → Strong: 100,000 × (0.045 − 0.009) = $3,600/month
    expect(savingsBand(report({ requestsPerMonth: 100_000 }))).toBe("high");
  });

  it("is 'medium' between $50 and $1,000", () => {
    // 10,000 requests: 450 − 90 = $360/month
    expect(savingsBand(report({}))).toBe("medium");
  });

  it("is 'low' under $50/month", () => {
    // 1,000 requests: 45 − 9 = $36/month
    expect(savingsBand(report({ requestsPerMonth: 1_000 }))).toBe("low");
  });

  it("is 'efficient' when nothing changes and no lever applies", () => {
    expect(savingsBand(report({ requestsPerMonth: 1_000_000 }, false))).toBe("efficient");
  });

  it("ignores the hypothetical commitment discount", () => {
    const r = report({ requestsPerMonth: 1_000_000 }, false);
    expect(r.totals.leverSavingsMonthlyUsd.commitment).toBeGreaterThan(1_000);
    expect(savingsBand(r)).toBe("efficient");
  });
});

describe("savingsShare", () => {
  it("divides provider savings by current spend and guards zero spend", () => {
    expect(savingsShare(450, 360)).toBeCloseTo(0.8, 12);
    expect(savingsShare(0, 0)).toBeNull();
  });
});

describe("format", () => {
  it("rounds money only for display", () => {
    expect(formatUsd(3600)).toBe("$3,600");
    expect(formatUsd(594.4)).toBe("$594");
    expect(formatUsd(36.123)).toBe("$36.12");
    expect(formatUsd(0.004)).toBe("under $0.01");
    expect(formatUsd(0)).toBe("$0");
    expect(formatUsd(-12.5)).toBe("−$12.50");
  });

  it("formats percentages and dates", () => {
    expect(formatPercent(0.8)).toBe("80%");
    expect(formatPercent(0.9887)).toBe("98.9%");
    expect(formatPercent(0)).toBe("0%");
    expect(formatIsoDate("2026-12-17")).toBe("17 Dec 2026");
  });
});
