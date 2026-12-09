import { describe, expect, it } from "vitest";
import {
  clampBpm,
  clampDurationSec,
  clampEnergy,
  evaluateTempo,
  formatBpm,
  formatBpmDelta,
} from "../bpm";

const options = { bpmTolerance: 4, allowHalfDoubleTime: true };

describe("BPM validation", () => {
  it("clamps decimals and rejects nonsense", () => {
    expect(clampBpm(126.54)).toBe(126.5);
    expect(clampBpm(10)).toBe(20);
    expect(clampBpm(999)).toBe(300);
    expect(clampBpm(Number.NaN)).toBe(120);
    expect(clampEnergy(10.7)).toBe(10);
    expect(clampEnergy(-1)).toBe(1);
    expect(clampDurationSec(0)).toBe(300);
    expect(formatBpm(128)).toBe("128");
    expect(formatBpm(126.5)).toBe("126.5");
    expect(formatBpmDelta(-1.5)).toBe("-1.5 BPM");
    expect(formatBpmDelta(0)).toBe("0 BPM");
  });
});

describe("tempo scoring", () => {
  it("scores close tempos highly", () => {
    const result = evaluateTempo(124, 125.5, options);
    expect(result.mode).toBe("direct");
    expect(result.score).toBeGreaterThan(90);
    expect(result.delta).toBe(1.5);
    expect(result.warning).toBeNull();
  });

  it("scores a small drift lower but usable", () => {
    const result = evaluateTempo(124, 128, options);
    expect(result.score).toBeGreaterThan(80);
    expect(result.score).toBeLessThan(100);
  });

  it("supports half/double-time matching only when enabled", () => {
    const enabled = evaluateTempo(64, 128, {
      ...options,
      allowHalfDoubleTime: true,
    });
    expect(enabled.score).toBeGreaterThan(80);
    expect(enabled.effectiveDelta).toBe(0);
    expect(enabled.playbackFactor).not.toBe(1);

    const disabled = evaluateTempo(64, 128, {
      ...options,
      allowHalfDoubleTime: false,
    });
    expect(disabled.score).toBeLessThan(20);
    expect(disabled.mode).toBe("clash");
  });

  it("flags large tempo jumps with a warning", () => {
    const result = evaluateTempo(118, 134, options);
    expect(result.score).toBeLessThan(50);
    expect(result.warning).toContain("Tempo clash");
  });
});
