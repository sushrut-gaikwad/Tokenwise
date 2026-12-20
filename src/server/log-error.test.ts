import { describe, expect, it } from "vitest";
import { describeError } from "./log-error";

describe("describeError", () => {
  it("keeps the name, code and message but removes connection strings and passwords", () => {
    const error = Object.assign(new Error("connect failed for postgresql://postgres.ab:s3cret@aws-0.pooler.supabase.com:6543/postgres password=s3cret"), {
      code: "ECONNREFUSED",
    });
    const described = describeError(error);
    expect(described).toMatchObject({ name: "Error", code: "ECONNREFUSED" });
    expect(described.message).toContain("connect failed");
    expect(described.message).not.toContain("s3cret");
    expect(described.message).not.toContain("supabase.com:6543");
  });

  it("handles non-Error values", () => {
    expect(describeError("boom")).toMatchObject({ name: "string", code: null, message: "boom" });
  });
});
