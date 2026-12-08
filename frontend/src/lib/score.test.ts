/** Same cases as backend/tests/test_health_score.py — the mirror must agree with the server. */
import { describe, expect, it } from "vitest";
import { computeHealthScore, statusForScore, type ScoreInput } from "./score";

const CLEAN: ScoreInput = {
  blockage: false,
  larvae: false,
  stagnation: false,
  smell: false,
  floating_waste: false,
  colour_abnormal: false,
  ph_value: 7,
  turbidity: "Clear",
};
const score = (o: Partial<ScoreInput> = {}) => computeHealthScore({ ...CLEAN, ...o });

describe("health score mirror", () => {
  it("clean site is 10 and Good", () => {
    expect(score()).toMatchObject({ score: 10, status: "Good", deductions: [] });
  });

  it.each([
    ["blockage", 7],
    ["larvae", 7],
    ["stagnation", 8],
    ["smell", 8],
    ["floating_waste", 9],
    ["colour_abnormal", 9],
  ] as const)("deducts for %s", (field, expected) => {
    expect(score({ [field]: true }).score).toBe(expected);
  });

  it.each([
    [6.4, 9],
    [6.5, 10],
    [7.0, 10],
    [8.5, 10],
    [8.6, 9],
    [0, 9],
    [14, 9],
  ])("pH %s → %s", (ph, expected) => {
    expect(score({ ph_value: ph }).score).toBe(expected);
  });

  it.each([
    ["Clear", 10],
    ["Slightly turbid", 10],
    ["Very turbid", 9],
  ] as const)("turbidity %s → %s", (t, expected) => {
    expect(score({ turbidity: t }).score).toBe(expected);
  });

  it("combination keeps report order", () => {
    const r = score({ blockage: true, smell: true, floating_waste: true });
    expect(r.score).toBe(4);
    expect(r.status).toBe("Poor");
    expect(r.deductions.map((d) => d.key)).toEqual(["blockage", "smell", "floating_waste"]);
  });

  it("clamps at zero", () => {
    const r = score({
      blockage: true,
      larvae: true,
      stagnation: true,
      smell: true,
      floating_waste: true,
      colour_abnormal: true,
      ph_value: 4,
      turbidity: "Very turbid",
    });
    expect(r.score).toBe(0);
    expect(r.deductions.reduce((s, d) => s + d.points, 0)).toBe(14);
  });

  it.each([
    [10, "Good"],
    [8, "Good"],
    [7, "Moderate"],
    [5, "Moderate"],
    [4, "Poor"],
    [0, "Poor"],
  ] as const)("band %s → %s", (v, s) => {
    expect(statusForScore(v)).toBe(s);
  });

  it("boundaries 8/7 and 5/4", () => {
    expect(score({ stagnation: true }).status).toBe("Good");
    expect(score({ blockage: true }).status).toBe("Moderate");
    expect(score({ blockage: true, stagnation: true }).status).toBe("Moderate");
    expect(score({ blockage: true, stagnation: true, floating_waste: true }).status).toBe("Poor");
  });
});
