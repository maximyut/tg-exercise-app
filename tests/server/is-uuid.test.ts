import { describe, expect, it } from "vitest";
import { isUuid } from "@/server/utils/is-uuid";

describe("isUuid", () => {
  it("returns true for UUID values", () => {
    expect(isUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
  });

  it("returns false for ExerciseDB public ids", () => {
    expect(isUuid("2Ryn564")).toBe(false);
  });

  it("ignores surrounding whitespace", () => {
    expect(isUuid(" 550e8400-e29b-41d4-a716-446655440000 ")).toBe(true);
  });
});
