import { describe, expect, it } from "vitest";
import {
  camelotSteps,
  evaluateHarmony,
  formatCamelotKey,
  harmonicRelation,
  isCamelotKey,
  parseCamelotKey,
} from "../camelot";

describe("Camelot parsing", () => {
  it("validates 1A..12B only", () => {
    expect(isCamelotKey("1A")).toBe(true);
    expect(isCamelotKey("12B")).toBe(true);
    expect(isCamelotKey("13A")).toBe(false);
    expect(isCamelotKey("0B")).toBe(false);
    expect(isCamelotKey("8C")).toBe(false);
    expect(parseCamelotKey(" 8a ")).toBe("8A");
    expect(parseCamelotKey("nope")).toBeNull();
  });

  it("formats musical labels", () => {
    expect(formatCamelotKey("8A")).toBe("8A · Am");
    expect(formatCamelotKey("8B")).toBe("8B · C");
  });
});

describe("Camelot wheel relations", () => {
  it("scores exact matches highest", () => {
    expect(harmonicRelation("8A", "8A")).toMatchObject({
      relation: "same-key",
      score: 100,
    });
  });

  it("treats same-letter neighbours as adjacent, wrapping at 12", () => {
    expect(harmonicRelation("8A", "9A")).toMatchObject({
      relation: "adjacent",
      score: 94,
    });
    expect(harmonicRelation("12A", "1A")).toMatchObject({
      relation: "adjacent",
      score: 94,
    });
    expect(camelotSteps("12A", "1A")).toBe(1);
    expect(camelotSteps("1A", "12A")).toBe(-1);
  });

  it("recognises relative major/minor by same number", () => {
    expect(harmonicRelation("8A", "8B")).toMatchObject({
      relation: "relative",
      score: 90,
    });
    expect(evaluateHarmony("8A", "8B").label).toBe("Relative major/minor");
  });

  it("classifies energy shifts, diagonals, and clashes", () => {
    expect(harmonicRelation("8A", "10A").relation).toBe("two-step");
    expect(harmonicRelation("8A", "9B").relation).toBe("diagonal");
    expect(harmonicRelation("8A", "2A").relation).toBe("tritone");
    expect(harmonicRelation("8A", "2A").score).toBeLessThan(20);
    expect(harmonicRelation("8A", "2A").warning).toContain("Tritone");
    expect(harmonicRelation("8A", "11A").relation).toBe("three-step");
  });
});
