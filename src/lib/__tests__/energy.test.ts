import { describe, expect, it } from "vitest";
import {
  arcLabelForSlot,
  createCustomTargets,
  energyFitScore,
  energyTargetForSlot,
  evaluateEnergy,
} from "../energy";

describe("energy curves", () => {
  it("rises to a peak and cools down for the default curve", () => {
    const targets = Array.from({ length: 12 }, (_, index) =>
      energyTargetForSlot("warmup-peak-cooldown", index, 12),
    );
    expect(targets[0]).toBeLessThan(4);
    expect(Math.max(...targets)).toBeGreaterThan(9);
    expect(targets[targets.length - 1]).toBeLessThan(5);
    expect(targets.indexOf(Math.max(...targets))).toBeGreaterThan(6);
  });

  it("keeps steady build mostly rising", () => {
    const targets = Array.from({ length: 8 }, (_, index) =>
      energyTargetForSlot("steady-build", index, 8),
    );
    for (let i = 1; i < targets.length; i += 1) {
      expect(targets[i]).toBeGreaterThanOrEqual(targets[i - 1] ?? 0);
    }
  });

  it("oscillates for the roller curve", () => {
    const targets = Array.from({ length: 16 }, (_, index) =>
      energyTargetForSlot("roller", index, 16),
    );
    const max = Math.max(...targets);
    const min = Math.min(...targets);
    expect(max - min).toBeGreaterThan(2);
  });

  it("uses custom targets and falls back safely", () => {
    expect(energyTargetForSlot("custom", 0, 3, [2, 5, 9])).toBe(2);
    expect(energyTargetForSlot("custom", 1, 3, [2, 5, 9])).toBe(5);
    expect(energyTargetForSlot("custom", 2, 3, [2])).toBeGreaterThan(1);
    expect(createCustomTargets(5)).toHaveLength(5);
  });

  it("labels positions for the UI", () => {
    expect(arcLabelForSlot("warmup-peak-cooldown", 0, 10)).toBe("Warm-up");
    expect(arcLabelForSlot("roller", 5, 16)).toBeTruthy();
    expect(arcLabelForSlot("custom", 0, 1)).toBe("Custom target");
  });
});

describe("energy fit and movement", () => {
  it("scores exact energy fits at 100", () => {
    expect(energyFitScore(6, 6)).toBe(100);
    expect(energyFitScore(1, 10)).toBe(0);
  });

  it("rewards energy movement aligned with the arc", () => {
    const aligned = evaluateEnergy(4, 6, 4, 6);
    const opposed = evaluateEnergy(4, 4, 4, 7);
    expect(aligned.score).toBeGreaterThan(opposed.score);
    expect(aligned.movementScore).toBe(100);
    expect(opposed.label).toBe("Plateau");
  });
});
